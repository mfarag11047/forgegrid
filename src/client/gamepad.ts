export type InputMode = 'kbm' | 'gamepad';

export interface GamepadFrameState {
  connected: boolean;
  controllerName: string | null;
  moveX: number; // -1..1 (strafe)
  moveY: number; // -1..1 (forward/back; +1 = stick pushed forward/up)
  lookX: number; // -1..1 (turn right/left)
  lookY: number; // -1..1 (look up/down)
  sprint: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  primaryPressed: boolean; // RT rising edge
  primaryHeld: boolean; // RT held down (for continuous mining)
  dismantlePressed: boolean; // LT rising edge
  dismantleHeld: boolean; // LT held down (for hold-to-dismantle)
  rotatePressed: boolean; // X
  inspectPressed: boolean; // Y
  cancelPressed: boolean; // B
  prevToolPressed: boolean; // LB
  nextToolPressed: boolean; // RB
  tabPrevPressed: boolean; // LB (for modal category tabs / map zoom out)
  tabNextPressed: boolean; // RB (for modal category tabs / map zoom in)
  lbHeld: boolean; // LB held down (continuous map zoom out)
  rbHeld: boolean; // RB held down (continuous map zoom in)
  scanPressed: boolean; // R3 (Right Stick Click — Telemetry Compass Scan)
  buildTogglePressed: boolean; // View button
  dpadUpPressed: boolean; // D-Pad Up
  dpadUpHeld: boolean; // D-Pad Up held down (hold to dismiss active briefing toast)
  dpadDownPressed: boolean; // D-Pad Down
  dpadLeftPressed: boolean; // D-Pad Left
  dpadRightPressed: boolean; // D-Pad Right
  craftTogglePressed: boolean; // Menu button
  anyActivity: boolean;
}

const STICK_DEADZONE = 0.16;
const TRIGGER_THRESHOLD = 0.45;
const ACTIVITY_AXIS_THRESHOLD = 0.24;

/**
 * Polls the W3C Gamepad API (standard Xbox mapping) and automatically detects
 * whether the user is actively using Keyboard/Mouse or an Xbox Controller.
 */
export class InputDeviceManager {
  public mode: InputMode = 'kbm';
  public connectedGamepadName: string | null = null;

  private prevButtons = new Map<number, boolean>();
  private sprintToggled = false;
  private lastMouseX: number | null = null;
  private lastMouseY: number | null = null;

  private onModeChangeListeners: Array<(mode: InputMode) => void> = [];
  private onConnectionListeners: Array<(connected: boolean, name: string) => void> = [];

  constructor() {
    // Detect Keyboard / Mouse activity -> switch seamlessly to 'kbm'
    window.addEventListener('keydown', () => this.setMode('kbm'));
    window.addEventListener('mousedown', () => this.setMode('kbm'));
    window.addEventListener('wheel', () => this.setMode('kbm'), { passive: true });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement) {
        if (Math.hypot(e.movementX, e.movementY) > 4) {
          this.setMode('kbm');
        }
        return;
      }
      if (this.lastMouseX === null || this.lastMouseY === null) {
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        return;
      }
      const dist = Math.hypot(e.clientX - this.lastMouseX, e.clientY - this.lastMouseY);
      if (dist > 10) {
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.setMode('kbm');
      }
    });

    window.addEventListener('gamepadconnected', (e) => {
      this.connectedGamepadName = this.formatName(e.gamepad.id);
      this.setMode('gamepad');
      for (const cb of this.onConnectionListeners) {
        cb(true, this.connectedGamepadName);
      }
    });

    window.addEventListener('gamepaddisconnected', (e) => {
      const remaining = this.findActiveGamepad();
      if (!remaining) {
        const oldName = this.connectedGamepadName ?? this.formatName(e.gamepad.id);
        this.connectedGamepadName = null;
        this.prevButtons.clear();
        this.setMode('kbm');
        for (const cb of this.onConnectionListeners) {
          cb(false, oldName);
        }
      }
    });
  }

  public onModeChange(cb: (mode: InputMode) => void): void {
    this.onModeChangeListeners.push(cb);
  }

  public onConnectionChange(cb: (connected: boolean, name: string) => void): void {
    this.onConnectionListeners.push(cb);
  }

  public setMode(next: InputMode): void {
    if (this.mode === next) return;
    this.mode = next;
    for (const cb of this.onModeChangeListeners) {
      cb(next);
    }
  }

  public poll(dt: number): GamepadFrameState {
    const gp = this.findActiveGamepad();
    if (!gp) {
      this.prevButtons.clear();
      return this.emptyFrame();
    }

    this.connectedGamepadName = this.formatName(gp.id);

    // Apply radial deadzones to Left Stick (axes 0,1) and Right Stick (axes 2,3)
    const ls = this.radialDeadzone(gp.axes[0] ?? 0, gp.axes[1] ?? 0, STICK_DEADZONE);
    const rs = this.radialDeadzone(gp.axes[2] ?? 0, gp.axes[3] ?? 0, STICK_DEADZONE);

    // Non-linear response curve on Right Stick for fine aim + quick turning
    const lookX = Math.sign(rs.x) * Math.pow(Math.abs(rs.x), 1.65);
    const lookY = Math.sign(-rs.y) * Math.pow(Math.abs(rs.y), 1.65);

    const isDown = (idx: number, threshold = 0.5): boolean => {
      const b = gp.buttons[idx];
      return Boolean(b && (b.pressed || b.value >= threshold));
    };

    const risingEdge = (idx: number, threshold = 0.5): boolean => {
      const now = isDown(idx, threshold);
      const was = this.prevButtons.get(idx) ?? false;
      this.prevButtons.set(idx, now);
      return now && !was;
    };

    // Standard W3C Xbox layout:
    // 0:A, 1:B, 2:X, 3:Y, 4:LB, 5:RB, 6:LT, 7:RT, 8:View, 9:Menu, 10:L3, 11:R3, 12:Up, 13:Down, 14:Left, 15:Right
    const jumpHeld = isDown(0);
    const jumpPressed = risingEdge(0);
    const cancelPressed = risingEdge(1);
    const rotatePressed = risingEdge(2);
    const inspectPressed = risingEdge(3);
    const lbHeld = isDown(4);
    const rbHeld = isDown(5);
    const lbPressed = risingEdge(4);
    const rbPressed = risingEdge(5);
    const dpadLeftPressed = risingEdge(14);
    const dpadRightPressed = risingEdge(15);
    const prevToolPressed = lbPressed;
    const nextToolPressed = rbPressed;
    const dismantleHeld = isDown(6, TRIGGER_THRESHOLD);
    const dismantlePressed = risingEdge(6, TRIGGER_THRESHOLD);
    const primaryHeld = isDown(7, TRIGGER_THRESHOLD);
    const primaryPressed = risingEdge(7, TRIGGER_THRESHOLD);
    const viewPressed = risingEdge(8);
    const menuPressed = risingEdge(9);
    const l3Pressed = risingEdge(10);
    const scanPressed = risingEdge(11);
    const dpadUpHeld = isDown(12);
    const dpadUpPressed = risingEdge(12);
    const dpadDownPressed = risingEdge(13);
    const buildTogglePressed = viewPressed;
    const craftTogglePressed = menuPressed;

    // Console-friendly L3 sprint toggle (auto-resets when Left Stick returns to neutral; holding L3 also works)
    if (l3Pressed) {
      this.sprintToggled = !this.sprintToggled;
    }
    if (Math.hypot(ls.x, ls.y) < 0.08) {
      this.sprintToggled = false;
    }
    const sprint = this.sprintToggled || isDown(10);

    // Check if any button or axis shows deliberate controller activity
    const anyBtnDown = gp.buttons.some((b) => b.pressed || b.value > 0.3);
    const anyAxisActive = gp.axes.some((a) => Math.abs(a) > ACTIVITY_AXIS_THRESHOLD);
    const anyActivity = anyBtnDown || anyAxisActive;

    if (anyActivity) {
      this.setMode('gamepad');
    }

    return {
      connected: true,
      controllerName: this.connectedGamepadName,
      moveX: ls.x,
      moveY: -ls.y, // invert Y so pushing stick up is +1 forward
      lookX,
      lookY,
      sprint,
      jumpPressed,
      jumpHeld,
      primaryPressed,
      primaryHeld,
      dismantlePressed,
      dismantleHeld,
      rotatePressed,
      inspectPressed,
      cancelPressed,
      prevToolPressed,
      nextToolPressed,
      tabPrevPressed: lbPressed,
      tabNextPressed: rbPressed,
      lbHeld,
      rbHeld,
      scanPressed,
      buildTogglePressed,
      dpadUpPressed,
      dpadUpHeld,
      dpadDownPressed,
      dpadLeftPressed,
      dpadRightPressed,
      craftTogglePressed,
      anyActivity,
    };
  }

  private findActiveGamepad(): Gamepad | null {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (const gp of pads) {
      if (gp && gp.connected) return gp;
    }
    return null;
  }

  private radialDeadzone(x: number, y: number, deadzone: number): { x: number; y: number } {
    const mag = Math.hypot(x, y);
    if (mag < deadzone) return { x: 0, y: 0 };
    const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
    return { x: (x / mag) * scaled, y: (y / mag) * scaled };
  }

  private formatName(rawId: string): string {
    if (/xbox|xinput|045e/i.test(rawId)) return 'Xbox Controller';
    const clean = rawId.replace(/\s*\(.*?\)\s*/g, '').trim();
    return clean || 'Gamepad';
  }

  private emptyFrame(): GamepadFrameState {
    return {
      connected: false,
      controllerName: null,
      moveX: 0,
      moveY: 0,
      lookX: 0,
      lookY: 0,
      sprint: false,
      jumpPressed: false,
      jumpHeld: false,
      primaryPressed: false,
      primaryHeld: false,
      dismantlePressed: false,
      dismantleHeld: false,
      rotatePressed: false,
      inspectPressed: false,
      cancelPressed: false,
      prevToolPressed: false,
      nextToolPressed: false,
      tabPrevPressed: false,
      tabNextPressed: false,
      lbHeld: false,
      rbHeld: false,
      scanPressed: false,
      buildTogglePressed: false,
      dpadUpPressed: false,
      dpadUpHeld: false,
      dpadDownPressed: false,
      dpadLeftPressed: false,
      dpadRightPressed: false,
      craftTogglePressed: false,
      anyActivity: false,
    };
  }
}
