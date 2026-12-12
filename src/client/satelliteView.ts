import {
  ARTILLERY_MAX_RANGE_M,
  ARTILLERY_MIN_RANGE_M,
  CLUSTER_STRIKE_ZONE_RADIUS_M,
  CLUSTER_SUBMUNITION_COUNT,
  CLUSTER_SUBMUNITION_SPLASH_M,
  COMBAT_UNIT_SPECS,
  getActiveArtilleryBatteries,
  getActiveArtilleryShellProfile,
  getActiveMissileSilos,
  getBuildingMaxHp,
  getUnitDisplayCode,
  getUnitTeam,
  isTurretType,
  MISSILE_WARHEAD_SPECS,
} from '../shared/combatUnits';
import { BUILDINGS, getBuildingCenterWorld, isElectronicallyEnabledBuilding } from '../shared/recipes';
import { GameTransport } from '../shared/transport';
import { WorldState } from '../shared/types';
import {
  getBiomeAt,
  getTerrainHeight,
  UESC_BASE_CENTER_X,
  UESC_BASE_CENTER_Z,
  WORLD_PLAYABLE_RADIUS,
} from '../shared/worldGen';
import { BIOME_MAP_META, MapWaypoint, WorldMapTracker } from '../shared/worldMap';
import { audioEngine } from './audio';
import { GamepadFrameState, InputMode } from './gamepad';
import { WorldRenderer } from './renderer';

export type SatelliteToolMode = 'scout' | 'artillery' | 'missile' | 'attack' | 'patrol' | 'pin';

export interface SatelliteViewCallbacks {
  onShowToast: (msg: string) => void;
  onWaypointChanged: (wp: MapWaypoint | null) => void;
  onSwitchToMap: (centerX: number, centerZ: number) => void;
  onGetTargetUnitIds: (state: WorldState) => string[];
  onGetSalvoCount: () => number;
  onSetSalvoCount: (count: number) => void;
  onStateChanged?: () => void;
}

const SAT_MIN_ALTITUDE = 42;
const SAT_MAX_ALTITUDE = 240;
const SAT_BOUNDS_M = WORLD_PLAYABLE_RADIUS - 24;
const SAT_MODE_ORDER: readonly SatelliteToolMode[] = ['scout', 'artillery', 'missile', 'attack', 'patrol', 'pin'];
const SAT_SALVO_OPTIONS: readonly number[] = [1, 3, 5, 10];

/**
 * Live Real-Time Top-Down SAT-07 Orbital Recon Satellite Controller (Late-Game Tier 7 Upgrade).
 * Drives the live Three.js overhead camera + 2D screen-projected tactical target brackets & pinpoint
 * Artillery, Strategic Missile, Friendly Army, and Compass Pin targeting directly over live 3D video.
 */
export class SatelliteViewController {
  public active = false;
  public satX = 0;
  public satZ = 0;
  public altitude = 120;
  private targetAltitude = 120;
  public mode: SatelliteToolMode = 'scout';
  public flirEnabled = false;
  public showTags = true;

  private hudRootEl = document.getElementById('hud')!;
  private gameCanvasEl = document.getElementById('game-canvas') as HTMLCanvasElement;
  private satHudEl = document.getElementById('satellite-hud')!;
  private overlayCanvas = document.getElementById('sat-overlay-canvas') as HTMLCanvasElement;
  private overlayCtx = this.overlayCanvas.getContext('2d')!;

  private biomePillEl = document.getElementById('sat-biome-pill')!;
  private coordsPillEl = document.getElementById('sat-coords-pill')!;
  private altPillEl = document.getElementById('sat-alt-pill')!;
  private contactsPillEl = document.getElementById('sat-contacts-pill')!;
  private opticsBtnEl = document.getElementById('sat-btn-optics') as HTMLButtonElement;
  private tagsBtnEl = document.getElementById('sat-btn-tags') as HTMLButtonElement;
  private exitBtnEl = document.getElementById('sat-btn-exit') as HTMLButtonElement;
  private controlsHintEl = document.getElementById('sat-controls-hint')!;
  private missileConfirmEl = document.getElementById('sat-missile-confirm')!;
  private missileConfirmTextEl = document.getElementById('sat-missile-confirm-text')!;
  private missileConfirmFireBtn = document.getElementById('sat-missile-confirm-fire') as HTMLButtonElement;
  private artySalvoGroupEl = document.getElementById('sat-arty-salvo-group')!;
  private inputMode: InputMode = 'kbm';
  private jumpPresetIdx = 0;

  private modeButtons: Record<SatelliteToolMode, HTMLButtonElement> = {
    scout: document.getElementById('sat-mode-scout') as HTMLButtonElement,
    artillery: document.getElementById('sat-mode-artillery') as HTMLButtonElement,
    missile: document.getElementById('sat-mode-missile') as HTMLButtonElement,
    attack: document.getElementById('sat-mode-attack') as HTMLButtonElement,
    patrol: document.getElementById('sat-mode-patrol') as HTMLButtonElement,
    pin: document.getElementById('sat-mode-pin') as HTMLButtonElement,
  };

  private keysDown = new Set<string>();
  private isDragging = false;
  private dragMovedPx = 0;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginSatX = 0;
  private dragOriginSatZ = 0;
  private hoverClientX = window.innerWidth * 0.5;
  private hoverClientY = window.innerHeight * 0.5;
  private hoverActive = false;

  private lockedMissileTarget: { wx: number; wz: number; label: string } | null = null;
  private lockedClusterPlan: {
    zoneX: number;
    zoneZ: number;
    zoneLabel: string;
    subTargets: Array<{ wx: number; wz: number; label: string }>;
  } | null = null;
  private outpostCycleIdx = 0;
  private orderPulses: Array<{ wx: number; wz: number; color: string; startedAt: number }> = [];
  private lastNowSec = 0;
  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private lastWorldState: WorldState | null = null;

  constructor(
    private renderer: WorldRenderer,
    private transport: GameTransport,
    private worldMap: WorldMapTracker,
    private callbacks: SatelliteViewCallbacks
  ) {
    this.bindEvents();
  }

  public open(
    state: WorldState,
    targetX: number,
    targetZ: number,
    opts?: { altitude?: number; initialMode?: SatelliteToolMode }
  ): void {
    this.lastWorldState = state;
    this.satX = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, targetX));
    this.satZ = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, targetZ));
    this.altitude = Math.max(SAT_MIN_ALTITUDE, Math.min(SAT_MAX_ALTITUDE, opts?.altitude ?? 120));
    this.targetAltitude = this.altitude;
    this.lockedMissileTarget = null;
    this.lockedClusterPlan = null;
    this.missileConfirmEl.classList.add('hidden');
    this.setMode(opts?.initialMode ?? 'scout');

    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    this.active = true;
    this.hudRootEl.classList.add('hidden');
    this.satHudEl.classList.remove('hidden');
    this.gameCanvasEl.classList.toggle('sat-flir', this.flirEnabled);

    this.renderer.chunkStreamer.preloadTerrainAround(this.satX, this.satZ);
    this.renderer.setSatelliteCamera(true, this.satX, this.satZ, this.altitude);
    this.worldMap.revealAround(this.satX, this.satZ);
    if (this.inputMode === 'gamepad') {
      this.hoverClientX = window.innerWidth * 0.5;
      this.hoverClientY = window.innerHeight * 0.5;
      this.hoverActive = true;
    }
    this.syncOverlayCanvasSize();
    this.syncSalvoChips();
    this.syncInputModeLabels();
    audioEngine.play('sfx_ui_click');
  }

  /** Syncs SAT-07 controls hints & button badges between KB/Mouse and Xbox Controller. */
  public setInputMode(mode: InputMode): void {
    if (this.inputMode === mode) return;
    this.inputMode = mode;
    if (mode === 'gamepad') {
      this.hoverClientX = window.innerWidth * 0.5;
      this.hoverClientY = window.innerHeight * 0.5;
      this.hoverActive = true;
    }
    this.syncInputModeLabels();
  }

  private syncMissileConfirmBar(): void {
    const isGp = this.inputMode === 'gamepad';
    if (this.lockedClusterPlan) {
      const n = this.lockedClusterPlan.subTargets.length;
      const rem = CLUSTER_SUBMUNITION_COUNT - n;
      this.missileConfirmEl.classList.remove('hidden');
      if (n < CLUSTER_SUBMUNITION_COUNT) {
        this.missileConfirmTextEl.textContent = isGp
          ? `🎯 MIRV CLUSTER [${n}/${CLUSTER_SUBMUNITION_COUNT}] — Aim & press [A/RT] for ${rem} more precision target${rem === 1 ? '' : 's'} • [B] Undo`
          : `🎯 MIRV CLUSTER [${n}/${CLUSTER_SUBMUNITION_COUNT}] — Click ${rem} precision target${rem === 1 ? '' : 's'} inside 65m zone (RMB Undo)`;
        this.missileConfirmFireBtn.textContent =
          n === 0 ? '🚀 AUTO-SPREAD & LAUNCH' : `🚀 LAUNCH (${n}/${CLUSTER_SUBMUNITION_COUNT} + AUTO)`;
      } else {
        this.missileConfirmTextEl.textContent = `🎯 MIRV CLUSTER [4/4 PRECISION TARGETS LOCKED] → ${this.lockedClusterPlan.zoneLabel}`;
        this.missileConfirmFireBtn.textContent = isGp ? '🚀 CONFIRM 4× MIRV [A / RT]' : '🚀 CONFIRM 4× MIRV LAUNCH';
      }
      return;
    }
    if (this.lockedMissileTarget) {
      this.missileConfirmEl.classList.remove('hidden');
      this.missileConfirmTextEl.textContent = `☢ ICBM TARGET LOCKED → ${this.lockedMissileTarget.label}`;
      this.missileConfirmFireBtn.textContent = isGp ? '☢ CONFIRM [A / RT]' : '☢ CONFIRM ICBM LAUNCH';
      return;
    }
    this.missileConfirmEl.classList.add('hidden');
  }

  private syncInputModeLabels(): void {
    const isGp = this.inputMode === 'gamepad';
    this.exitBtnEl.textContent = isGp ? '✕ Exit [B]' : '✕ Exit [O]';
    this.syncMissileConfirmBar();
    if (isGp) {
      this.controlsHintEl.innerHTML =
        '<span class="xb-shoulder">LS</span> Pan (L3 Fast) • <span class="xb-shoulder">RS</span> Zoom • <span class="xb-shoulder">LB</span>/<span class="xb-shoulder">RB</span> Mode • <span class="xb-btn xb-a">A</span>/<span class="xb-shoulder">RT</span> Execute • <span class="xb-btn xb-x">X</span> FLIR • <span class="xb-btn xb-y">Y</span> UESC • <span class="xb-shoulder">D-Pad</span> Jump/Salvo • <span class="xb-shoulder">LT</span> Tags • <span class="xb-btn xb-b">B</span> Exit';
    } else {
      this.controlsHintEl.innerHTML =
        '<strong>WASD / DRAG</strong> Pan • <strong>SCROLL</strong> Zoom • <strong>CLICK</strong> Target / Order • <strong>RMB</strong> Pan / Cancel';
    }
  }

  /**
   * Native Xbox / standard controller input handler for SAT-07 Orbital Recon Satellite View.
   * Locks live pinpoint targeting reticle to the center optical crosshair so LS pans onto any target cleanly.
   */
  public handleGamepadInput(dt: number, gp: GamepadFrameState, _state: WorldState): void {
    if (!this.active) return;

    // Keep targeting reticle, blast radius preview & coordinate telemetry centered on optical crosshair
    this.hoverClientX = window.innerWidth * 0.5;
    this.hoverClientY = window.innerHeight * 0.5;
    this.hoverActive = true;

    // 1. Left Stick: Smooth camera pan (L3 sprint = 2.05x fast recon sweep)
    if (Math.abs(gp.moveX) > 0.01 || Math.abs(gp.moveY) > 0.01) {
      const panSpeed = this.altitude * (gp.sprint ? 2.25 : 1.15);
      this.satX = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, this.satX + gp.moveX * panSpeed * dt));
      this.satZ = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, this.satZ - gp.moveY * panSpeed * dt));
    }

    // 2. Right Stick Vertical: Smooth continuous optical zoom (Up = zoom in closer, Down = zoom out wider)
    if (Math.abs(gp.lookY) > 0.04) {
      const zoomFactor = Math.pow(0.28, gp.lookY * dt);
      this.targetAltitude = Math.max(SAT_MIN_ALTITUDE, Math.min(SAT_MAX_ALTITUDE, this.targetAltitude * zoomFactor));
    }

    // 3. LB / RB: Cycle targeting modes (Scout <-> Artillery <-> Missile <-> Army Attack <-> Army Patrol <-> Drop Pin)
    if (gp.tabPrevPressed) {
      const idx = SAT_MODE_ORDER.indexOf(this.mode);
      this.setMode(SAT_MODE_ORDER[(idx - 1 + SAT_MODE_ORDER.length) % SAT_MODE_ORDER.length]);
      audioEngine.play('sfx_ui_click');
    } else if (gp.tabNextPressed) {
      const idx = SAT_MODE_ORDER.indexOf(this.mode);
      this.setMode(SAT_MODE_ORDER[(idx + 1) % SAT_MODE_ORDER.length]);
      audioEngine.play('sfx_ui_click');
    }

    // 4. B: Undo MIRV submunition / Cancel armed ICBM lock first, otherwise exit Satellite View cleanly
    if (gp.cancelPressed) {
      if (this.lockedClusterPlan) {
        if (this.lockedClusterPlan.subTargets.length > 0) {
          this.lockedClusterPlan.subTargets.pop();
        } else {
          this.lockedClusterPlan = null;
        }
        this.syncMissileConfirmBar();
        audioEngine.play('sfx_ui_click');
      } else if (this.lockedMissileTarget) {
        this.lockedMissileTarget = null;
        this.syncMissileConfirmBar();
        audioEngine.play('sfx_ui_click');
      } else {
        this.close(this.lastPlayerX, this.lastPlayerZ);
      }
      return;
    }

    // 5. A or RT: Execute pinpoint order / Fire Artillery / Mark 4 MIRV targets or Confirm ICBM at center crosshair
    if (gp.jumpPressed || gp.primaryPressed) {
      if (this.lockedClusterPlan && this.lockedClusterPlan.subTargets.length >= CLUSTER_SUBMUNITION_COUNT) {
        this.confirmLockedMissile();
      } else if (this.lockedClusterPlan) {
        this.executeViewportClick(window.innerWidth * 0.5, window.innerHeight * 0.5, false, 'missile');
      } else if (this.lockedMissileTarget) {
        this.confirmLockedMissile();
      } else if (this.mode === 'scout') {
        // In Scout mode, A/RT drops a quick precision compass recon pin at the center crosshair
        this.executeViewportClick(window.innerWidth * 0.5, window.innerHeight * 0.5, false, 'pin');
      } else {
        this.executeViewportClick(window.innerWidth * 0.5, window.innerHeight * 0.5, false);
      }
    }

    // 6. X: Toggle OPTICAL <-> FLIR THERMAL optics
    if (gp.rotatePressed) {
      this.toggleOptics();
    }

    // 7. Y: Jump straight to Next UESC Outpost / HQ-07
    if (gp.inspectPressed) {
      this.jumpToNextOutpost();
    }

    // 8. LT: Toggle live target callout brackets (TAGS ON / OFF)
    if (gp.dismantlePressed) {
      this.toggleTags();
    }

    // 9. R3: Center directly on Runner (Me)
    if (gp.scanPressed) {
      this.jumpToPlayer();
    }

    // 10. D-Pad Left / Right: Cycle Quick Sector Jumps (Me <-> Base <-> UESC HQ-07 <-> Next Outpost <-> Pin)
    if (gp.dpadLeftPressed || gp.dpadRightPressed) {
      const dir = gp.dpadRightPressed ? 1 : -1;
      this.jumpPresetIdx = (this.jumpPresetIdx + dir + 5) % 5;
      if (this.jumpPresetIdx === 0) this.jumpToPlayer();
      else if (this.jumpPresetIdx === 1) this.jumpToBase();
      else if (this.jumpPresetIdx === 2) this.jumpToHq();
      else if (this.jumpPresetIdx === 3) this.jumpToNextOutpost();
      else this.jumpToPin();
    }

    // 11. D-Pad Up / Down: Cycle HT-155 Salvo Size (1/3/5/10) in Artillery mode, or crisp Zoom step in other modes
    if (gp.dpadUpPressed || gp.dpadDownPressed) {
      if (this.mode === 'artillery') {
        const cur = this.callbacks.onGetSalvoCount();
        const curIdx = Math.max(0, SAT_SALVO_OPTIONS.indexOf(cur));
        const nextIdx = (curIdx + (gp.dpadUpPressed ? 1 : -1) + SAT_SALVO_OPTIONS.length) % SAT_SALVO_OPTIONS.length;
        this.callbacks.onSetSalvoCount(SAT_SALVO_OPTIONS[nextIdx]);
        this.syncSalvoChips();
        audioEngine.play('sfx_ui_click');
      } else {
        this.targetAltitude = gp.dpadUpPressed
          ? Math.max(SAT_MIN_ALTITUDE, this.targetAltitude * 0.8)
          : Math.min(SAT_MAX_ALTITUDE, this.targetAltitude * 1.25);
      }
    }
  }

  public close(playerX: number, playerZ: number): void {
    if (!this.active) return;
    this.active = false;
    this.isDragging = false;
    this.keysDown.clear();
    this.lockedMissileTarget = null;
    this.lockedClusterPlan = null;
    this.missileConfirmEl.classList.add('hidden');
    this.satHudEl.classList.remove('dragging');
    this.satHudEl.classList.add('hidden');
    this.hudRootEl.classList.remove('hidden');
    this.gameCanvasEl.classList.remove('sat-flir');
    this.renderer.setSatelliteCamera(false);
    this.renderer.chunkStreamer.preloadTerrainAround(playerX, playerZ);
  }

  public setMode(next: SatelliteToolMode): void {
    this.mode = next;
    if (next !== 'missile') {
      this.lockedMissileTarget = null;
      this.lockedClusterPlan = null;
      this.missileConfirmEl.classList.add('hidden');
    }
    for (const [k, btn] of Object.entries(this.modeButtons)) {
      btn.classList.toggle('active', k === next);
    }
    this.artySalvoGroupEl.classList.toggle('hidden', next !== 'artillery');
    this.syncSalvoChips();
  }

  public jumpTo(wx: number, wz: number, altitude?: number): void {
    this.satX = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, wx));
    this.satZ = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, wz));
    if (altitude !== undefined) {
      this.targetAltitude = Math.max(SAT_MIN_ALTITUDE, Math.min(SAT_MAX_ALTITUDE, altitude));
    }
    this.renderer.chunkStreamer.preloadTerrainAround(this.satX, this.satZ);
    this.worldMap.revealAround(this.satX, this.satZ);
    audioEngine.play('sfx_ui_click');
  }

  private syncSalvoChips(): void {
    const cur = this.callbacks.onGetSalvoCount();
    this.artySalvoGroupEl.querySelectorAll<HTMLButtonElement>('.sat-chip-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.salvo) === cur);
    });
  }

  private syncOverlayCanvasSize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    if (this.overlayCanvas.width !== Math.round(w * dpr) || this.overlayCanvas.height !== Math.round(h * dpr)) {
      this.overlayCanvas.width = Math.round(w * dpr);
      this.overlayCanvas.height = Math.round(h * dpr);
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      if (this.active) this.syncOverlayCanvasSize();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' || e.code.startsWith('Arrow')) {
        this.keysDown.add(e.code);
        e.preventDefault();
      } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        this.targetAltitude = Math.max(SAT_MIN_ALTITUDE, this.targetAltitude * 0.84);
      } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        this.targetAltitude = Math.min(SAT_MAX_ALTITUDE, this.targetAltitude * 1.18);
      } else if (e.code === 'Digit1') {
        this.setMode('scout');
      } else if (e.code === 'Digit2') {
        this.setMode('artillery');
      } else if (e.code === 'Digit3') {
        this.setMode('missile');
      } else if (e.code === 'Digit4') {
        this.setMode('attack');
      } else if (e.code === 'Digit5') {
        this.setMode('patrol');
      } else if (e.code === 'Digit6') {
        this.setMode('pin');
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    this.satHudEl.addEventListener('contextmenu', (e) => {
      if (this.active) e.preventDefault();
    });

    this.satHudEl.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.15 : 0.86;
      this.targetAltitude = Math.max(SAT_MIN_ALTITUDE, Math.min(SAT_MAX_ALTITUDE, this.targetAltitude * factor));
    }, { passive: false });

    this.satHudEl.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if ((e.target as HTMLElement).closest('.sat-topbar, .sat-bottombar, .sat-missile-confirm')) return;

      if (e.button === 2) {
        if (this.lockedClusterPlan) {
          if (this.lockedClusterPlan.subTargets.length > 0) {
            this.lockedClusterPlan.subTargets.pop();
          } else {
            this.lockedClusterPlan = null;
          }
          this.syncMissileConfirmBar();
          audioEngine.play('sfx_ui_click');
          return;
        }
        if (this.lockedMissileTarget) {
          this.lockedMissileTarget = null;
          this.syncMissileConfirmBar();
          return;
        }
        // Right-drag pans in any mode, or quick right-click resets to Scout mode
        this.isDragging = true;
        this.dragMovedPx = 0;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.dragOriginSatX = this.satX;
        this.dragOriginSatZ = this.satZ;
        this.satHudEl.classList.add('dragging');
        return;
      }

      if (e.button === 1 || (e.button === 0 && this.mode === 'scout')) {
        this.isDragging = true;
        this.dragMovedPx = 0;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.dragOriginSatX = this.satX;
        this.dragOriginSatZ = this.satZ;
        this.satHudEl.classList.add('dragging');
        return;
      }

      if (e.button === 0) {
        this.executeViewportClick(e.clientX, e.clientY, e.shiftKey);
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      this.hoverClientX = e.clientX;
      this.hoverClientY = e.clientY;
      this.hoverActive = !(e.target as HTMLElement)?.closest?.('.sat-topbar, .sat-bottombar, .sat-missile-confirm');

      if (!this.isDragging) return;
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      this.dragMovedPx = Math.max(this.dragMovedPx, Math.hypot(dx, dy));
      // Convert screen pixel drag into exact world meters at current altitude & 44° FOV
      const visibleHeightM = 2 * this.altitude * Math.tan((44 * Math.PI) / 360);
      const metersPerPx = visibleHeightM / Math.max(1, window.innerHeight);
      this.satX = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, this.dragOriginSatX - dx * metersPerPx));
      this.satZ = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, this.dragOriginSatZ - dy * metersPerPx));
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.active || !this.isDragging) return;
      const moved = this.dragMovedPx;
      this.isDragging = false;
      this.satHudEl.classList.remove('dragging');
      if (e.button === 2 && moved < 6 && this.mode !== 'scout') {
        this.setMode('scout');
      }
    });

    // Topbar buttons (wired to shared helpers used by both mouse clicks & Xbox controller)
    document.getElementById('sat-jump-player')?.addEventListener('click', () => this.jumpToPlayer());
    document.getElementById('sat-jump-base')?.addEventListener('click', () => this.jumpToBase());
    document.getElementById('sat-jump-hq')?.addEventListener('click', () => this.jumpToHq());
    document.getElementById('sat-jump-outpost')?.addEventListener('click', () => this.jumpToNextOutpost());
    document.getElementById('sat-jump-pin')?.addEventListener('click', () => this.jumpToPin());
    this.opticsBtnEl.addEventListener('click', () => this.toggleOptics());
    this.tagsBtnEl.addEventListener('click', () => this.toggleTags());

    document.getElementById('sat-btn-to-map')?.addEventListener('click', () => {
      const cx = this.satX;
      const cz = this.satZ;
      this.close(this.lastPlayerX, this.lastPlayerZ);
      this.callbacks.onSwitchToMap(cx, cz);
    });

    document.getElementById('sat-btn-exit')?.addEventListener('click', () => {
      this.close(this.lastPlayerX, this.lastPlayerZ);
    });

    // Bottom mode buttons
    (Object.keys(this.modeButtons) as SatelliteToolMode[]).forEach((m) => {
      this.modeButtons[m].addEventListener('click', () => {
        this.setMode(m);
      });
    });

    this.artySalvoGroupEl.querySelectorAll<HTMLButtonElement>('.sat-chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cnt = Number(btn.dataset.salvo) || 3;
        this.callbacks.onSetSalvoCount(cnt);
        this.syncSalvoChips();
      });
    });

    document.getElementById('sat-zoom-in')?.addEventListener('click', () => {
      this.targetAltitude = Math.max(SAT_MIN_ALTITUDE, this.targetAltitude * 0.8);
    });

    document.getElementById('sat-zoom-out')?.addEventListener('click', () => {
      this.targetAltitude = Math.min(SAT_MAX_ALTITUDE, this.targetAltitude * 1.25);
    });

    // ICBM safety confirmation bar
    this.missileConfirmFireBtn.addEventListener('click', () => this.confirmLockedMissile());

    document.getElementById('sat-missile-confirm-cancel')?.addEventListener('click', () => {
      this.lockedMissileTarget = null;
      this.missileConfirmEl.classList.add('hidden');
    });
  }

  private jumpToPlayer(): void {
    this.jumpTo(this.lastPlayerX, this.lastPlayerZ, 95);
    this.callbacks.onShowToast('◎ SAT-07 centered on Runner');
  }

  private jumpToBase(): void {
    const st = this.transport.getWorldState();
    const myTeam = st.players[this.transport.localPlayerId]?.teamId ?? 'player';
    let bx = 0;
    let bz = 0;
    for (const b of Object.values(st.buildings)) {
      if ((b.teamId ?? 'player') !== myTeam) continue;
      if (b.type === 'orbital_uplink') {
        const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
        bx = c.cx;
        bz = c.cz;
        break;
      }
    }
    this.jumpTo(bx, bz, 125);
    this.callbacks.onShowToast('🏠 SAT-07 centered on Home Base');
  }

  private jumpToHq(): void {
    const st = this.transport.getWorldState();
    let hqx = UESC_BASE_CENTER_X;
    let hqz = UESC_BASE_CENTER_Z;
    for (const b of Object.values(st.buildings)) {
      if (b.type === 'uesc_command_core') {
        const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
        hqx = c.cx;
        hqz = c.cz;
        break;
      }
    }
    this.jumpTo(hqx, hqz, 165);
    this.callbacks.onShowToast('☠ SAT-07 locked onto UESC Sector 07 HQ');
  }

  private jumpToNextOutpost(): void {
    const st = this.transport.getWorldState();
    const myTeam = st.players[this.transport.localPlayerId]?.teamId ?? 'player';
    const outposts: Array<{ x: number; z: number; label: string }> = [];
    for (const b of Object.values(st.buildings)) {
      if ((b.teamId ?? 'player') === myTeam) continue;
      if (
        b.type === 'uesc_node_extractor' ||
        b.type === 'uesc_power_relay' ||
        b.type === 'unit_fabricator' ||
        b.type === 'uesc_command_core'
      ) {
        const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
        outposts.push({ x: c.cx, z: c.cz, label: b.type.replace(/_/g, ' ').toUpperCase() });
      }
    }
    if (outposts.length === 0) {
      this.callbacks.onShowToast('No active UESC installations detected across Tau Ceti IV');
      return;
    }
    const target = outposts[this.outpostCycleIdx % outposts.length];
    this.outpostCycleIdx = (this.outpostCycleIdx + 1) % outposts.length;
    this.jumpTo(target.x, target.z, 115);
    this.callbacks.onShowToast(`🎯 SAT-07 tracked: ${target.label}`);
  }

  private jumpToPin(): void {
    const wp = this.worldMap.getWaypoint();
    if (!wp) {
      this.callbacks.onShowToast('No active Compass Pin set');
      return;
    }
    this.jumpTo(wp.wx, wp.wz, 105);
    this.callbacks.onShowToast(`📍 SAT-07 centered on ${wp.label}`);
  }

  private toggleOptics(): void {
    this.flirEnabled = !this.flirEnabled;
    this.gameCanvasEl.classList.toggle('sat-flir', this.flirEnabled);
    this.opticsBtnEl.textContent = this.flirEnabled ? 'FLIR THERMAL' : 'OPTICAL';
    this.opticsBtnEl.classList.toggle('active', this.flirEnabled);
    audioEngine.play('sfx_ui_click');
  }

  private toggleTags(): void {
    this.showTags = !this.showTags;
    this.tagsBtnEl.textContent = this.showTags ? 'TAGS ON' : 'TAGS OFF';
    this.tagsBtnEl.classList.toggle('active', this.showTags);
    audioEngine.play('sfx_ui_click');
  }

  private confirmLockedMissile(): void {
    if (this.lockedClusterPlan) {
      const plan = this.lockedClusterPlan;
      this.lockedClusterPlan = null;
      this.lockedMissileTarget = null;
      this.missileConfirmEl.classList.add('hidden');
      const subTargets = plan.subTargets.map((pt) => ({ x: pt.wx, z: pt.wz }));
      const res = this.transport.sendCommand({
        type: 'LAUNCH_MISSILE',
        playerId: this.transport.localPlayerId,
        targetX: plan.zoneX,
        targetZ: plan.zoneZ,
        subTargets: subTargets.length > 0 ? subTargets : undefined,
      });
      if (res.ok) {
        audioEngine.play('sfx_map_waypoint');
        for (const pt of plan.subTargets) {
          this.orderPulses.push({ wx: pt.wx, wz: pt.wz, color: '#f97316', startedAt: this.lastNowSec });
        }
        if (plan.subTargets.length === 0) {
          this.orderPulses.push({ wx: plan.zoneX, wz: plan.zoneZ, color: '#f97316', startedAt: this.lastNowSec });
        }
      }
      if (res.message) this.callbacks.onShowToast(res.message);
      this.callbacks.onStateChanged?.();
      return;
    }

    if (!this.lockedMissileTarget) return;
    const { wx, wz } = this.lockedMissileTarget;
    this.lockedMissileTarget = null;
    this.lockedClusterPlan = null;
    this.missileConfirmEl.classList.add('hidden');
    const res = this.transport.sendCommand({
      type: 'LAUNCH_MISSILE',
      playerId: this.transport.localPlayerId,
      targetX: wx,
      targetZ: wz,
    });
    if (res.ok) {
      audioEngine.play('sfx_map_waypoint');
      this.orderPulses.push({ wx, wz, color: '#e62e4d', startedAt: this.lastNowSec });
    }
    if (res.message) this.callbacks.onShowToast(res.message);
    this.callbacks.onStateChanged?.();
  }

  /** Resolves cursor position to exact ground world coordinates, snapping onto nearby hostile UESC units or buildings! */
  private resolveSnapTarget(
    clientX: number,
    clientY: number,
    state: WorldState,
    snapHostiles: boolean
  ): { wx: number; wz: number; snappedLabel?: string } | null {
    const myTeam = state.players[this.transport.localPlayerId]?.teamId ?? 'player';
    if (snapHostiles) {
      let bestDistPx = 24;
      let snapped: { wx: number; wz: number; snappedLabel: string } | null = null;

      for (const u of Object.values(state.enemies)) {
        if (getUnitTeam(u) === myTeam) continue;
        const proj = this.renderer.projectWorldToScreen(u.x, u.y + 1.0, u.z);
        if (!proj.visible) continue;
        const d = Math.hypot(proj.sx - clientX, proj.sy - clientY);
        if (d < bestDistPx) {
          bestDistPx = d;
          const spec = COMBAT_UNIT_SPECS[u.kind] ?? COMBAT_UNIT_SPECS.trooper;
          snapped = { wx: u.x, wz: u.z, snappedLabel: spec.uescName };
        }
      }
      for (const b of Object.values(state.buildings)) {
        if ((b.teamId ?? 'player') === myTeam) continue;
        const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
        const by = getTerrainHeight(c.cx, c.cz) + 2.5;
        const proj = this.renderer.projectWorldToScreen(c.cx, by, c.cz);
        if (!proj.visible) continue;
        const d = Math.hypot(proj.sx - clientX, proj.sy - clientY);
        if (d < bestDistPx) {
          bestDistPx = d;
          snapped = { wx: c.cx, wz: c.cz, snappedLabel: b.type.replace(/_/g, ' ').toUpperCase() };
        }
      }
      if (snapped) return snapped;
    }

    const ground = this.renderer.screenToGroundWorld(clientX, clientY);
    if (!ground) return null;
    return { wx: ground.wx, wz: ground.wz };
  }

  private executeViewportClick(
    clientX: number,
    clientY: number,
    shiftHeld: boolean,
    overrideMode?: SatelliteToolMode
  ): void {
    const activeMode = overrideMode ?? this.mode;
    const state = this.transport.getWorldState();
    const snapHostiles = activeMode === 'artillery' || activeMode === 'missile' || activeMode === 'attack' || activeMode === 'pin';
    const hit = this.resolveSnapTarget(clientX, clientY, state, snapHostiles);
    if (!hit) return;

    if (activeMode === 'artillery') {
      const salvo = this.callbacks.onGetSalvoCount();
      const res = this.transport.sendCommand({
        type: 'ORDER_ARTILLERY_STRIKE',
        playerId: this.transport.localPlayerId,
        targetX: hit.wx,
        targetZ: hit.wz,
        salvoCount: salvo,
      });
      if (res.ok) {
        audioEngine.play('sfx_map_waypoint');
        this.orderPulses.push({ wx: hit.wx, wz: hit.wz, color: '#f97316', startedAt: this.lastNowSec });
      }
      if (res.message) this.callbacks.onShowToast(res.message);
      this.callbacks.onStateChanged?.();
      return;
    }

    if (activeMode === 'missile') {
      const myTeam = state.players[this.transport.localPlayerId]?.teamId ?? 'player';
      const readySilos = getActiveMissileSilos(state, myTeam).filter((s) => s.ready);
      const nextWarhead = readySilos[0]?.building.missileWarheadType ?? 'he';
      const label = hit.snappedLabel
        ? `${hit.snappedLabel} (${Math.round(hit.wx)}, ${Math.round(hit.wz)})`
        : `(${Math.round(hit.wx)}, ${Math.round(hit.wz)})`;

      // 2-Step MIRV Cluster ICBM (WH-HE): Step 1 sets 65m general area -> Step 2 picks 4 precise submunition strike locations!
      if (nextWarhead === 'he') {
        if (!this.lockedClusterPlan) {
          if (shiftHeld) {
            const res = this.transport.sendCommand({
              type: 'LAUNCH_MISSILE',
              playerId: this.transport.localPlayerId,
              targetX: hit.wx,
              targetZ: hit.wz,
            });
            if (res.ok) {
              audioEngine.play('sfx_map_waypoint');
              this.orderPulses.push({ wx: hit.wx, wz: hit.wz, color: '#f97316', startedAt: this.lastNowSec });
            }
            if (res.message) this.callbacks.onShowToast(res.message);
            this.callbacks.onStateChanged?.();
          } else {
            this.lockedMissileTarget = null;
            this.lockedClusterPlan = {
              zoneX: hit.wx,
              zoneZ: hit.wz,
              zoneLabel: label,
              subTargets: [],
            };
            this.syncMissileConfirmBar();
            this.orderPulses.push({ wx: hit.wx, wz: hit.wz, color: '#f97316', startedAt: this.lastNowSec });
            audioEngine.play('sfx_ui_click');
          }
          return;
        }

        // Already inside 65m MIRV zone: mark up to 4 precise submunition points!
        const distFromZone = Math.hypot(hit.wx - this.lockedClusterPlan.zoneX, hit.wz - this.lockedClusterPlan.zoneZ);
        if (distFromZone > CLUSTER_STRIKE_ZONE_RADIUS_M + 4) {
          this.callbacks.onShowToast('Pick precision targets inside the 65m orange MIRV zone (RMB to undo/reset)');
          audioEngine.play('sfx_ui_click');
          return;
        }
        if (this.lockedClusterPlan.subTargets.length < CLUSTER_SUBMUNITION_COUNT) {
          this.lockedClusterPlan.subTargets.push({ wx: hit.wx, wz: hit.wz, label });
          this.orderPulses.push({ wx: hit.wx, wz: hit.wz, color: '#f97316', startedAt: this.lastNowSec });
          this.syncMissileConfirmBar();
          audioEngine.play('sfx_map_waypoint');
        } else {
          this.confirmLockedMissile();
        }
        return;
      }

      if (shiftHeld) {
        const res = this.transport.sendCommand({
          type: 'LAUNCH_MISSILE',
          playerId: this.transport.localPlayerId,
          targetX: hit.wx,
          targetZ: hit.wz,
        });
        if (res.ok) {
          audioEngine.play('sfx_map_waypoint');
          this.orderPulses.push({ wx: hit.wx, wz: hit.wz, color: '#e62e4d', startedAt: this.lastNowSec });
        }
        if (res.message) this.callbacks.onShowToast(res.message);
        this.callbacks.onStateChanged?.();
      } else {
        this.lockedClusterPlan = null;
        this.lockedMissileTarget = { wx: hit.wx, wz: hit.wz, label };
        this.syncMissileConfirmBar();
        audioEngine.play('sfx_ui_click');
      }
      return;
    }

    if (activeMode === 'attack' || activeMode === 'patrol') {
      const unitIds = this.callbacks.onGetTargetUnitIds(state);
      if (unitIds.length === 0) {
        this.callbacks.onShowToast('No friendly combat units deployed — build a UF-01 Unit Fabricator Bay!');
        return;
      }
      const res = this.transport.sendCommand({
        type: 'ORDER_UNITS',
        playerId: this.transport.localPlayerId,
        unitIds,
        mode: activeMode,
        targetX: hit.wx,
        targetZ: hit.wz,
        patrolRadius: activeMode === 'patrol' ? 25 : undefined,
      });
      if (res.ok) {
        audioEngine.play('sfx_unit_select_order');
        this.orderPulses.push({
          wx: hit.wx,
          wz: hit.wz,
          color: activeMode === 'attack' ? '#f97316' : '#15d4b6',
          startedAt: this.lastNowSec,
        });
      }
      if (res.message) this.callbacks.onShowToast(res.message);
      this.callbacks.onStateChanged?.();
      return;
    }

    if (activeMode === 'pin') {
      const wp: MapWaypoint = {
        wx: hit.wx,
        wz: hit.wz,
        label: hit.snappedLabel ? `SAT PIN: ${hit.snappedLabel}` : `SAT RECON (${Math.round(hit.wx)}, ${Math.round(hit.wz)})`,
        color: '#15d4b6',
      };
      this.worldMap.setWaypoint(wp);
      this.callbacks.onWaypointChanged(wp);
      this.orderPulses.push({ wx: hit.wx, wz: hit.wz, color: '#15d4b6', startedAt: this.lastNowSec });
      this.callbacks.onShowToast(`◎ Compass Pin dropped at (${Math.round(hit.wx)}, ${Math.round(hit.wz)})`);
    }
  }

  public update(state: WorldState, playerX: number, playerZ: number, dt: number, nowSec: number): void {
    this.lastPlayerX = playerX;
    this.lastPlayerZ = playerZ;
    this.lastWorldState = state;
    this.lastNowSec = nowSec;
    if (!this.active) return;

    // 1. Keyboard pan (scales smoothly with altitude so close-ups & wide views feel natural)
    const panSpeed = this.altitude * 1.15;
    let moveX = 0;
    let moveZ = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveZ -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveZ += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveX -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveX += 1;
    if (moveX !== 0 || moveZ !== 0) {
      const len = Math.hypot(moveX, moveZ);
      this.satX = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, this.satX + (moveX / len) * panSpeed * dt));
      this.satZ = Math.max(-SAT_BOUNDS_M, Math.min(SAT_BOUNDS_M, this.satZ + (moveZ / len) * panSpeed * dt));
    }

    // 2. Smooth altitude zoom interpolation + update live Three.js overhead camera
    const zoomRate = 1 - Math.exp(-12 * Math.min(0.1, dt));
    this.altitude += (this.targetAltitude - this.altitude) * zoomRate;
    this.renderer.setSatelliteCamera(true, this.satX, this.satZ, this.altitude);
    this.worldMap.revealAround(this.satX, this.satZ);

    // 3. Refresh topbar telemetry & bottombar ready counters
    const myTeam = state.players[this.transport.localPlayerId]?.teamId ?? 'player';
    const readyBats = getActiveArtilleryBatteries(state, myTeam).filter(
      (b) =>
        b.building.powerStatus === 'powered' &&
        (b.building.empDisabledSec ?? 0) <= 0 &&
        getActiveArtilleryShellProfile(b.building) !== null
    );
    const readySilos = getActiveMissileSilos(state, myTeam).filter((s) => s.ready);
    this.modeButtons.artillery.textContent = `🎯 HT-155 Artillery (${readyBats.length})`;
    this.modeButtons.missile.textContent = `🚀 MS-01 Missile (${readySilos.length})`;

    const hoverGround = this.hoverActive
      ? this.renderer.screenToGroundWorld(this.hoverClientX, this.hoverClientY)
      : null;
    const dispX = hoverGround ? hoverGround.wx : this.satX;
    const dispZ = hoverGround ? hoverGround.wz : this.satZ;
    const elev = getTerrainHeight(dispX, dispZ);
    const biome = getBiomeAt(dispX, dispZ);
    const zoomFactor = (240 / Math.max(SAT_MIN_ALTITUDE, this.altitude)).toFixed(1);
    this.biomePillEl.textContent = BIOME_MAP_META[biome].name.toUpperCase();
    this.coordsPillEl.textContent = `X ${Math.round(dispX)} • Z ${Math.round(dispZ)} • ELEV ${elev.toFixed(0)}m`;
    this.altPillEl.textContent = `ALT ${Math.round(this.altitude)}m • ${zoomFactor}×`;

    // 4. Render 2D screen-projected real-time tactical brackets, blast previews & airborne ordnance
    this.renderOverlay(state, myTeam, readyBats, readySilos, hoverGround, nowSec);
  }

  private renderOverlay(
    state: WorldState,
    myTeam: string,
    readyBats: ReturnType<typeof getActiveArtilleryBatteries>,
    readySilos: ReturnType<typeof getActiveMissileSilos>,
    hoverGround: { wx: number; wy: number; wz: number } | null,
    nowSec: number
  ): void {
    this.syncOverlayCanvasSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ctx = this.overlayCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Exact screen pixels per world meter at ground level
    const centerGroundY = getTerrainHeight(this.satX, this.satZ);
    const p0 = this.renderer.projectWorldToScreen(this.satX, centerGroundY, this.satZ);
    const p1 = this.renderer.projectWorldToScreen(this.satX + 20, centerGroundY, this.satZ);
    const pxPerMeter = Math.max(0.5, Math.abs(p1.sx - p0.sx) / 20);

    // A. Subtle Optical Frame Brackets, Center Micro-Crosshair (brightened drone aim reticle in Gamepad mode) & Scale Bar
    const isGp = this.inputMode === 'gamepad';
    ctx.strokeStyle = isGp ? 'rgba(184, 230, 23, 0.92)' : 'rgba(21, 212, 182, 0.42)';
    ctx.lineWidth = isGp ? 2.0 : 1.5;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const armOut = isGp ? 24 : 18;
    const armIn = isGp ? 7 : 6;
    ctx.beginPath();
    ctx.moveTo(cx - armOut, cy);
    ctx.lineTo(cx - armIn, cy);
    ctx.moveTo(cx + armIn, cy);
    ctx.lineTo(cx + armOut, cy);
    ctx.moveTo(cx, cy - armOut);
    ctx.lineTo(cx, cy - armIn);
    ctx.moveTo(cx, cy + armIn);
    ctx.lineTo(cx, cy + armOut);
    ctx.stroke();
    if (isGp) {
      ctx.fillStyle = '#b8e617';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bottom-left physical 50m scale bar & North arrow
    const scaleM = this.altitude < 85 ? 25 : 50;
    const scalePx = scaleM * pxPerMeter;
    const sbX = 22;
    const sbY = h - 72;
    ctx.fillStyle = 'rgba(13, 18, 26, 0.72)';
    ctx.fillRect(sbX - 8, sbY - 22, Math.max(82, scalePx + 16), 30);
    ctx.strokeStyle = '#15d4b6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sbX, sbY - 5);
    ctx.lineTo(sbX, sbY);
    ctx.lineTo(sbX + scalePx, sbY);
    ctx.lineTo(sbX + scalePx, sbY - 5);
    ctx.stroke();
    ctx.fillStyle = '#d9f99d';
    ctx.font = 'bold 10px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${scaleM}m • N ↑`, sbX, sbY - 9);

    // B. Real-Time Screen-Projected Hostile & Friendly Combat Units
    let visibleHostiles = 0;
    const drawCornerBox = (sx: number, sy: number, r: number, color: string, lineW = 1.8) => {
      const c = Math.max(4, r * 0.48);
      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      ctx.beginPath();
      ctx.moveTo(sx - r, sy - r + c);
      ctx.lineTo(sx - r, sy - r);
      ctx.lineTo(sx - r + c, sy - r);
      ctx.moveTo(sx + r - c, sy - r);
      ctx.lineTo(sx + r, sy - r);
      ctx.lineTo(sx + r, sy - r + c);
      ctx.moveTo(sx + r, sy + r - c);
      ctx.lineTo(sx + r, sy + r);
      ctx.lineTo(sx + r - c, sy + r);
      ctx.moveTo(sx - r + c, sy + r);
      ctx.lineTo(sx - r, sy + r);
      ctx.lineTo(sx - r, sy + r - c);
      ctx.stroke();
    };

    for (const u of Object.values(state.enemies)) {
      const dist = Math.hypot(u.x - this.satX, u.z - this.satZ);
      if (dist > 280) continue;
      const proj = this.renderer.projectWorldToScreen(u.x, u.y + 1.0, u.z);
      if (!proj.visible) continue;
      const isFriendly = getUnitTeam(u) === myTeam;
      const spec = COMBAT_UNIT_SPECS[u.kind] ?? COMBAT_UNIT_SPECS.trooper;
      const unitCode = getUnitDisplayCode(u.kind, getUnitTeam(u));
      const boxR =
        u.kind === 'apex_mech' ? 15 : u.kind === 'siege_walker' ? 12 : u.kind === 'heavy_trooper' ? 11 : 9;

      if (!isFriendly) {
        visibleHostiles++;
        if (this.flirEnabled) {
          // Bright thermal signature glow so enemies under trees pop immediately!
          ctx.fillStyle = 'rgba(255, 220, 90, 0.85)';
          ctx.beginPath();
          ctx.arc(proj.sx, proj.sy, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        drawCornerBox(proj.sx, proj.sy, boxR, '#ff3355', 1.8);
        if (this.showTags) {
          const hpPct = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
          ctx.fillStyle = 'rgba(13, 18, 26, 0.78)';
          ctx.fillRect(proj.sx - 23, proj.sy - boxR - 14, 46, 11);
          ctx.fillStyle = '#ff6b81';
          ctx.font = 'bold 9px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(unitCode, proj.sx, proj.sy - boxR - 6);
          ctx.fillStyle = 'rgba(0,0,0,0.65)';
          ctx.fillRect(proj.sx - 12, proj.sy + boxR + 2, 24, 3);
          ctx.fillStyle = '#ff3355';
          ctx.fillRect(proj.sx - 12, proj.sy + boxR + 2, 24 * hpPct, 3);
        }
      } else {
        drawCornerBox(proj.sx, proj.sy, boxR, '#b8e617', 1.5);
        if (this.showTags) {
          const tag =
            u.orderMode === 'follow'
              ? `${spec.code} 🏃`
              : u.orderMode === 'patrol'
                ? `${spec.code} 🛡`
                : u.orderMode === 'hold'
                  ? `${spec.code} ⚓`
                  : spec.code;
          ctx.fillStyle = '#d9f99d';
          ctx.font = 'bold 9px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(tag, proj.sx, proj.sy - boxR - 4);
        }
      }
    }

    // C. Real-Time Screen-Projected High-Value UESC & Friendly Military Buildings
    for (const b of Object.values(state.buildings)) {
      const c = getBuildingCenterWorld(b.type, b.gx, b.gz, b.dir);
      const dist = Math.hypot(c.cx - this.satX, c.cz - this.satZ);
      if (dist > 310) continue;
      const isHostile = (b.teamId ?? 'player') !== myTeam;
      let label: string | null = null;
      let color = '#ff3355';
      let boxR = 13;

      if (isHostile) {
        if (b.type === 'uesc_command_core') {
          label = '☠ HQ-07 CORE';
          boxR = 22;
        } else if (b.type === 'uesc_power_relay') {
          label = '⚡ UESC RELAY';
          boxR = 15;
        } else if (b.type === 'unit_fabricator') {
          label = '🤖 UESC UF-01';
          boxR = 16;
        } else if (b.type === 'uesc_node_extractor') {
          label = '⛏ UESC RIG';
          boxR = 14;
        } else if (b.type === 'point_defense') {
          label = 'UESC CIWS';
          boxR = 11;
          color = '#38bdf8';
        } else if (isTurretType(b.type)) {
          label = 'TURRET';
          boxR = 9;
          color = '#f97316';
        } else if (b.type === 'shield_generator') {
          label = 'UESC SHIELD';
          boxR = 15;
          color = '#15d4b6';
        }
      } else if (this.showTags) {
        if (b.type === 'artillery_battery') {
          label = '🎯 HT-155';
          color = '#f97316';
          boxR = 12;
        } else if (b.type === 'missile_silo') {
          label = b.missileReady ? '🚀 MS-01 ARMED' : 'MS-01';
          color = '#e62e4d';
          boxR = 14;
        } else if (b.type === 'shield_generator') {
          label = '🛡 SG-01';
          color = '#15d4b6';
          boxR = 13;
        } else if (b.type === 'unit_fabricator') {
          label = '🤖 UF-01';
          color = '#b8e617';
          boxR = 12;
        }
      }
      const empSec = Math.ceil(b.empDisabledSec ?? 0);
      const isEmpGlitched = empSec > 0 && isElectronicallyEnabledBuilding(b.type);
      if (!label && isEmpGlitched) {
        label = BUILDINGS[b.type]?.code ?? b.type.toUpperCase();
        color = '#38bdf8';
        boxR = 10;
      }
      if (!label) continue;

      const by = getTerrainHeight(c.cx, c.cz) + 3.0;
      const proj = this.renderer.projectWorldToScreen(c.cx, by, c.cz);
      if (!proj.visible) continue;
      if (isHostile) visibleHostiles++;

      const glitchTick = Math.floor(nowSec * 14 + b.gx * 3.1 + b.gz * 1.7);
      const glitchJit = isEmpGlitched && glitchTick % 5 === 0 ? (glitchTick % 2 === 0 ? 2.5 : -2.5) : 0;
      const boxCol = isEmpGlitched ? (glitchTick % 4 === 0 ? '#eb3678' : '#38bdf8') : color;
      drawCornerBox(proj.sx + glitchJit, proj.sy, boxR, boxCol, isHostile || isEmpGlitched ? 2.0 : 1.3);
      if (this.showTags || isEmpGlitched) {
        const maxHp = b.maxHp ?? getBuildingMaxHp(b.type);
        const hpPct = Math.round(((b.hp ?? maxHp) / Math.max(1, maxHp)) * 100);
        const baseTxt = isHostile ? `${label} ${hpPct}%` : label;
        const txt = isEmpGlitched ? `⚡ EMP ${empSec}s • ${baseTxt}` : baseTxt;
        ctx.font = 'bold 9.5px Consolas, monospace';
        const tw = ctx.measureText(txt).width + 8;
        ctx.fillStyle = isEmpGlitched ? 'rgba(8, 22, 38, 0.88)' : 'rgba(12, 16, 24, 0.84)';
        ctx.fillRect(proj.sx + glitchJit - tw * 0.5, proj.sy - boxR - 15, tw, 13);
        ctx.fillStyle = isEmpGlitched ? '#7dd3fc' : color;
        ctx.textAlign = 'center';
        ctx.fillText(txt, proj.sx + glitchJit, proj.sy - boxR - 5);
      }
    }

    this.contactsPillEl.textContent = `HOSTILES IN VIEW: ${visibleHostiles}`;

    // D. Friendly Runner Position Beacon ("YOU")
    const playerProj = this.renderer.projectWorldToScreen(
      this.lastPlayerX,
      getTerrainHeight(this.lastPlayerX, this.lastPlayerZ) + 1.5,
      this.lastPlayerZ
    );
    if (playerProj.visible) {
      ctx.strokeStyle = '#15d4b6';
      ctx.fillStyle = '#15d4b6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(playerProj.sx, playerProj.sy, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', playerProj.sx, playerProj.sy - 12);
    }

    // E. Live Airborne Artillery Shells & Strategic Missiles
    for (const s of state.artilleryShells ?? []) {
      const p = this.renderer.projectWorldToScreen(s.x, s.y, s.z);
      const t = this.renderer.projectWorldToScreen(s.targetX, s.targetY, s.targetZ);
      if (p.visible || t.visible) {
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(p.sx, p.sy);
        ctx.lineTo(t.sx, t.sy);
        ctx.stroke();
        ctx.setLineDash([]);
        if (p.visible) {
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    for (const m of state.strategicMissiles ?? []) {
      const p = this.renderer.projectWorldToScreen(m.x, m.y, m.z);
      const t = this.renderer.projectWorldToScreen(m.targetX, m.targetY, m.targetZ);
      const hasSubs = !m.isSubmunition && Array.isArray(m.subTargets) && m.subTargets.length > 0;
      if (p.visible || t.visible || hasSubs) {
        const col = m.color || '#e62e4d';
        if (hasSubs && m.subTargets) {
          for (let si = 0; si < m.subTargets.length; si++) {
            const st = m.subTargets[si];
            const sp = this.renderer.projectWorldToScreen(st.x, getTerrainHeight(st.x, st.z) + 1.0, st.z);
            ctx.strokeStyle = 'rgba(249, 115, 22, 0.72)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.moveTo(p.sx, p.sy);
            ctx.lineTo(sp.sx, sp.sy);
            ctx.stroke();
            ctx.setLineDash([]);
            if (sp.visible) {
              const rPx = CLUSTER_SUBMUNITION_SPLASH_M * pxPerMeter;
              ctx.strokeStyle = 'rgba(249, 115, 22, 0.85)';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillStyle = '#fed7aa';
              ctx.font = 'bold 9.5px Consolas, monospace';
              ctx.textAlign = 'center';
              ctx.fillText(`RV-${si + 1}`, sp.sx, sp.sy - rPx - 4);
            }
          }
        } else {
          ctx.strokeStyle = col;
          ctx.lineWidth = m.isSubmunition ? 1.7 : 2.0;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy);
          ctx.lineTo(t.sx, t.sy);
          ctx.stroke();
          ctx.setLineDash([]);
          if (t.visible) {
            const rPx = m.splashRadius * pxPerMeter;
            ctx.strokeStyle = m.isSubmunition ? 'rgba(249, 115, 22, 0.88)' : 'rgba(230, 46, 77, 0.78)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(t.sx, t.sy, rPx, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        if (p.visible) {
          const totalFlight = (m.launchPrepSec ?? 0) + m.flightDurationSec;
          const eta = Math.max(0, totalFlight - m.elapsedSec);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, m.isSubmunition ? 4.8 : 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 10px Consolas, monospace';
          ctx.textAlign = 'center';
          const tag = m.isSubmunition
            ? `🎯 RV-${(m.submunitionIndex ?? 0) + 1} ${eta.toFixed(1)}s`
            : hasSubs
              ? `🚀 MIRV 4× ${eta.toFixed(1)}s`
              : `🚀 ${MISSILE_WARHEAD_SPECS[m.warheadType]?.code ?? 'ICBM'} ${eta.toFixed(1)}s`;
          ctx.fillText(tag, p.sx, p.sy - 11);
        }
      }
    }

    // E2. Lingering Tactical Fission Isotope Fallout Radiation Zones
    for (const fz of state.falloutZones ?? []) {
      if (fz.remainingSec <= 0) continue;
      const fp = this.renderer.projectWorldToScreen(fz.x, getTerrainHeight(fz.x, fz.z) + 1.0, fz.z);
      const rPx = fz.radius * pxPerMeter;
      if (fp.sx < -rPx - 40 || fp.sx > w + rPx + 40 || fp.sy < -rPx - 40 || fp.sy > h + rPx + 40) continue;
      const fade = Math.min(1, fz.remainingSec / 12);
      const pulse = 0.78 + 0.22 * Math.sin(nowSec * 3.6);

      ctx.save();
      ctx.fillStyle = `rgba(184, 230, 23, ${(0.1 * fade * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(fp.sx, fp.sy, rPx, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(184, 230, 23, ${(0.88 * fade * pulse).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(fp.sx, fp.sy, rPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ground-zero radiation marker & countdown badge
      ctx.strokeStyle = `rgba(217, 249, 157, ${(0.9 * fade).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fp.sx - 7, fp.sy);
      ctx.lineTo(fp.sx + 7, fp.sy);
      ctx.moveTo(fp.sx, fp.sy - 7);
      ctx.lineTo(fp.sx, fp.sy + 7);
      ctx.stroke();

      const lbl = `☢ ISOTOPE FALLOUT • ${Math.ceil(fz.remainingSec)}s`;
      ctx.font = 'bold 10px Consolas, monospace';
      const tw = ctx.measureText(lbl).width + 12;
      ctx.fillStyle = `rgba(14, 20, 12, ${(0.86 * fade).toFixed(3)})`;
      ctx.fillRect(fp.sx - tw / 2, fp.sy - 26, tw, 17);
      ctx.strokeStyle = `rgba(184, 230, 23, ${(0.85 * fade).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(fp.sx - tw / 2, fp.sy - 26, tw, 17);
      ctx.fillStyle = `rgba(217, 249, 157, ${(0.98 * fade).toFixed(3)})`;
      ctx.textAlign = 'center';
      ctx.fillText(lbl, fp.sx, fp.sy - 14);
      ctx.restore();
    }

    // F. Locked ICBM Target Ring / 2-Step MIRV Cluster Strike Zone + 4 Precision Submunition Pins
    if (this.lockedClusterPlan) {
      const zp = this.renderer.projectWorldToScreen(
        this.lockedClusterPlan.zoneX,
        getTerrainHeight(this.lockedClusterPlan.zoneX, this.lockedClusterPlan.zoneZ) + 1.0,
        this.lockedClusterPlan.zoneZ
      );
      const zonePx = CLUSTER_STRIKE_ZONE_RADIUS_M * pxPerMeter;
      ctx.save();
      ctx.fillStyle = 'rgba(249, 115, 22, 0.08)';
      ctx.beginPath();
      ctx.arc(zp.sx, zp.sy, zonePx, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(zp.sx, zp.sy, zonePx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Zone header label
      ctx.fillStyle = '#fdba74';
      ctx.font = 'bold 10.5px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `🎯 MIRV CLUSTER STRIKE ZONE (${CLUSTER_STRIKE_ZONE_RADIUS_M}m) • ${this.lockedClusterPlan.subTargets.length}/${CLUSTER_SUBMUNITION_COUNT} LOCKED`,
        zp.sx,
        zp.sy - zonePx - 8
      );

      // Each marked precision submunition pin (RV-1 .. RV-4)
      const pulse = 1 + 0.07 * Math.sin(nowSec * 9);
      const subPx = CLUSTER_SUBMUNITION_SPLASH_M * pxPerMeter;
      this.lockedClusterPlan.subTargets.forEach((pt, idx) => {
        const sp = this.renderer.projectWorldToScreen(pt.wx, getTerrainHeight(pt.wx, pt.wz) + 1.1, pt.wz);
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(zp.sx, zp.sy);
        ctx.lineTo(sp.sx, sp.sy);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, subPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff6a13';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, subPx * pulse, 0, Math.PI * 2);
        ctx.stroke();

        // Numbered RV pill badge
        const badge = `RV-${idx + 1}`;
        ctx.font = 'bold 10px Consolas, monospace';
        const bw = ctx.measureText(badge).width + 10;
        ctx.fillStyle = 'rgba(18, 12, 8, 0.92)';
        ctx.fillRect(sp.sx - bw / 2, sp.sy - 8, bw, 16);
        ctx.strokeStyle = '#ff6a13';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(sp.sx - bw / 2, sp.sy - 8, bw, 16);
        ctx.fillStyle = '#fed7aa';
        ctx.textAlign = 'center';
        ctx.fillText(badge, sp.sx, sp.sy + 3.5);
      });
      ctx.restore();
    } else if (this.lockedMissileTarget) {
      const lp = this.renderer.projectWorldToScreen(
        this.lockedMissileTarget.wx,
        getTerrainHeight(this.lockedMissileTarget.wx, this.lockedMissileTarget.wz) + 1.0,
        this.lockedMissileTarget.wz
      );
      if (lp.visible) {
        const pulse = 1 + 0.08 * Math.sin(nowSec * 9);
        const wh = readySilos[0]?.building.missileWarheadType ?? 'he';
        const rPx = (MISSILE_WARHEAD_SPECS[wh]?.splashRadiusM ?? 28) * pxPerMeter;
        ctx.fillStyle = 'rgba(230, 46, 77, 0.16)';
        ctx.beginPath();
        ctx.arc(lp.sx, lp.sy, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff3355';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(lp.sx, lp.sy, rPx * pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // G. Live Pinpoint Cursor Reticle & True-Scale Blast / Patrol Radius Preview
    if (this.hoverActive && hoverGround && this.mode !== 'scout') {
      const snapHit = this.resolveSnapTarget(
        this.hoverClientX,
        this.hoverClientY,
        state,
        this.mode === 'artillery' || this.mode === 'missile' || this.mode === 'attack'
      );
      const tx = snapHit ? snapHit.wx : hoverGround.wx;
      const tz = snapHit ? snapHit.wz : hoverGround.wz;
      const sp = this.renderer.projectWorldToScreen(tx, getTerrainHeight(tx, tz) + 1.2, tz);

      if (this.mode === 'artillery') {
        const gunsInRange = readyBats.filter((bat) => {
          const d = Math.hypot(tx - bat.cx, tz - bat.cz);
          return d >= ARTILLERY_MIN_RANGE_M && d <= ARTILLERY_MAX_RANGE_M;
        }).length;
        const ok = gunsInRange > 0;
        const col = ok ? '#f97316' : '#ff3355';
        const rPx = 15 * pxPerMeter;
        ctx.fillStyle = ok ? 'rgba(249, 115, 22, 0.15)' : 'rgba(230, 46, 77, 0.14)';
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = col;
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          ok
            ? `🎯 FIRE ${this.callbacks.onGetSalvoCount()} RDS (${gunsInRange} GUN${gunsInRange === 1 ? '' : 'S'} IN RANGE)`
            : 'OUT OF HT-155 RANGE (45–420m)',
          sp.sx,
          sp.sy - rPx - 8
        );
      } else if (this.mode === 'missile') {
        const wh = readySilos[0]?.building.missileWarheadType ?? 'he';
        const spec = MISSILE_WARHEAD_SPECS[wh];
        if (wh === 'he' && this.lockedClusterPlan) {
          const inZone =
            Math.hypot(tx - this.lockedClusterPlan.zoneX, tz - this.lockedClusterPlan.zoneZ) <=
            CLUSTER_STRIKE_ZONE_RADIUS_M + 4;
          const rPx = CLUSTER_SUBMUNITION_SPLASH_M * pxPerMeter;
          const n = this.lockedClusterPlan.subTargets.length;
          ctx.fillStyle = inZone ? 'rgba(249, 115, 22, 0.18)' : 'rgba(230, 46, 77, 0.16)';
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = inZone ? '#ff6a13' : '#ff3355';
          ctx.lineWidth = 2.0;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = inZone ? '#fdba74' : '#ff8093';
          ctx.font = 'bold 11px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            !inZone
              ? 'OUTSIDE 65m MIRV STRIKE ZONE'
              : n < CLUSTER_SUBMUNITION_COUNT
                ? `🎯 MARK PRECISION RV-${n + 1} (${CLUSTER_SUBMUNITION_SPLASH_M}m)`
                : '🚀 CLICK TO LAUNCH ALL 4 SUBMUNITIONS',
            sp.sx,
            sp.sy - rPx - 8
          );
        } else if (wh === 'he') {
          const rPx = CLUSTER_STRIKE_ZONE_RADIUS_M * pxPerMeter;
          ctx.fillStyle = 'rgba(249, 115, 22, 0.10)';
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff6a13';
          ctx.lineWidth = 2.0;
          ctx.setLineDash([9, 5]);
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fdba74';
          ctx.font = 'bold 11px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            readySilos.length > 0
              ? `🎯 CLICK TO SET ${CLUSTER_STRIKE_ZONE_RADIUS_M}m MIRV ZONE (THEN PICK 4 TARGETS)`
              : 'NO ARMED MS-01 SILO READY',
            sp.sx,
            sp.sy - rPx - 8
          );
        } else {
          const rPx = spec.splashRadiusM * pxPerMeter;
          ctx.fillStyle = 'rgba(230, 46, 77, 0.14)';
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ff3355';
          ctx.lineWidth = 2.0;
          ctx.setLineDash([7, 4]);
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#ff8093';
          ctx.font = 'bold 11px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            readySilos.length > 0
              ? `🚀 CLICK TO LOCK ${spec.code} (${spec.splashRadiusM}m BLAST)`
              : 'NO ARMED MS-01 SILO READY',
            sp.sx,
            sp.sy - rPx - 8
          );
        }
      } else if (this.mode === 'patrol') {
        const rPx = 25 * pxPerMeter;
        ctx.fillStyle = 'rgba(21, 212, 182, 0.12)';
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#15d4b6';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#7bf4e2';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('🛡 CLICK TO ASSIGN 25m PATROL ZONE', sp.sx, sp.sy - rPx - 8);
      } else if (this.mode === 'attack') {
        drawCornerBox(sp.sx, sp.sy, 16, '#f97316', 2.2);
        ctx.fillStyle = '#fdba74';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          snapHit?.snappedLabel ? `⚔ ASSAULT ${snapHit.snappedLabel}` : '⚔ CLICK TO ATTACK-MOVE SQUAD',
          sp.sx,
          sp.sy - 22
        );
      } else if (this.mode === 'pin') {
        ctx.strokeStyle = '#15d4b6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#7bf4e2';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('◎ CLICK TO DROP COMPASS PIN', sp.sx, sp.sy - 18);
      }
    }

    // H. Expanding Order Confirmation Pulses
    for (let i = this.orderPulses.length - 1; i >= 0; i--) {
      const pulse = this.orderPulses[i];
      const age = nowSec - pulse.startedAt;
      if (age > 1.4) {
        this.orderPulses.splice(i, 1);
        continue;
      }
      const u = Math.max(0, age / 1.4);
      const p = this.renderer.projectWorldToScreen(
        pulse.wx,
        getTerrainHeight(pulse.wx, pulse.wz) + 1.0,
        pulse.wz
      );
      if (p.visible) {
        ctx.globalAlpha = 1 - u;
        ctx.strokeStyle = pulse.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 10 + u * 48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
}
