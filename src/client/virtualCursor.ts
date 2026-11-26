import { GamepadFrameState } from './gamepad';

const CLICKABLE_SELECTOR = 'button:not(:disabled), .cat-tab, .icon-btn, input[type="text"]';

/**
 * Console-grade virtual analog cursor for Xbox Controller menu parity (Destiny / Satisfactory style):
 * - Left Stick glides smoothly with magnetic friction over clickable targets.
 * - Right Stick smoothly scrolls scrollable lists/grids under the cursor or inside the active modal.
 * - D-Pad snaps the cursor cleanly onto the nearest clickable button/slot in that direction.
 * - Floating Marathon tooltip displays the hovered slot's item name & stack count.
 * - A (or RT) clicks the hovered target identically to a mouse click.
 */
export class VirtualGamepadCursor {
  private cursorEl: HTMLElement;
  private tooltipEl: HTMLElement;
  private x = window.innerWidth / 2;
  private y = window.innerHeight / 2;
  private visible = false;
  private hoveredEl: HTMLElement | null = null;
  private clickPulseTimer = 0;

  constructor() {
    this.cursorEl = document.getElementById('gp-cursor')!;
    this.tooltipEl = document.getElementById('gp-tooltip')!;
  }

  public showCentered(modalEl: HTMLElement | null): void {
    this.visible = true;
    if (modalEl) {
      const card = modalEl.querySelector<HTMLElement>('.modal-card') ?? modalEl;
      const rect = card.getBoundingClientRect();
      this.x = rect.left + rect.width * 0.5;
      this.y = rect.top + Math.min(rect.height * 0.4, 220);
    } else {
      this.x = window.innerWidth * 0.5;
      this.y = window.innerHeight * 0.5;
    }
    this.cursorEl.classList.remove('hidden');
    this.updateDomPosition();
    this.refreshHover();
  }

  public hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.cursorEl.classList.add('hidden');
    this.tooltipEl.classList.add('hidden');
    this.clearHover();
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public getPosition(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }

  public pulseClick(): void {
    this.clickPulseTimer = 0.16;
    this.cursorEl.classList.add('clicking');
  }

  public update(
    dt: number,
    gp: GamepadFrameState,
    activeModalEl: HTMLElement | null,
    skipRightStickScroll = false
  ): void {
    if (!this.visible) return;

    // 1. Left Stick free analog cursor glide with magnetic precision slowdown over clickable elements
    const mag = Math.hypot(gp.moveX, gp.moveY);
    if (mag > 0.01) {
      const baseSpeed = 760; // px/sec at full stick deflection
      const friction = this.hoveredEl ? 0.52 : 1.0;
      // Exponential precision curve so gentle nudges hit small 64px slots effortlessly
      const speedCurve = Math.pow(mag, 1.35);
      const vx = (gp.moveX / mag) * speedCurve * baseSpeed * friction;
      const vy = (-gp.moveY / mag) * speedCurve * baseSpeed * friction;
      this.x = Math.max(8, Math.min(window.innerWidth - 8, this.x + vx * dt));
      this.y = Math.max(8, Math.min(window.innerHeight - 8, this.y + vy * dt));
    }

    // 2. D-Pad directional smart snap between clickable elements inside the active modal
    if (activeModalEl) {
      if (gp.dpadUpPressed) this.snapInDirection(activeModalEl, 0, -1);
      else if (gp.dpadDownPressed) this.snapInDirection(activeModalEl, 0, 1);
      else if (gp.dpadLeftPressed) this.snapInDirection(activeModalEl, -1, 0);
      else if (gp.dpadRightPressed) this.snapInDirection(activeModalEl, 1, 0);
    }

    // 3. Right Stick smooth vertical scrolling inside scrollable modal panes (skipped when panning map)
    if (!skipRightStickScroll && Math.abs(gp.lookY) > 0.05 && activeModalEl) {
      const scrollTarget = this.findScrollContainer(activeModalEl);
      if (scrollTarget) {
        scrollTarget.scrollTop -= gp.lookY * 680 * dt;
      }
    }

    // 4. Refresh hovered target & floating tooltip
    this.refreshHover();

    // 5. A button or RT clicks the hovered element identically to mouse left-click
    if (gp.jumpPressed || gp.primaryPressed) {
      this.clickHovered();
    }

    // 6. Click pulse feedback animation
    if (this.clickPulseTimer > 0) {
      this.clickPulseTimer = Math.max(0, this.clickPulseTimer - dt);
      this.cursorEl.classList.toggle('clicking', this.clickPulseTimer > 0);
    }

    this.updateDomPosition();
  }

  private clickHovered(): void {
    this.clickPulseTimer = 0.14;
    this.cursorEl.classList.add('clicking');
    const el = this.hoveredEl;
    if (!el) return;

    if (el instanceof HTMLInputElement) {
      el.focus();
      return;
    }

    el.click();
    // Re-evaluate hover after click (e.g. if a slot emptied or a button disabled)
    window.requestAnimationFrame(() => {
      if (this.visible) this.refreshHover();
    });
  }

  private snapInDirection(modalEl: HTMLElement, dirX: number, dirY: number): void {
    const candidates = Array.from(modalEl.querySelectorAll<HTMLElement>(CLICKABLE_SELECTOR)).filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && el !== this.hoveredEl;
    });
    if (candidates.length === 0) return;

    let best: HTMLElement | null = null;
    let bestScore = Infinity;

    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = cx - this.x;
      const dy = cy - this.y;

      const along = dx * dirX + dy * dirY;
      if (along <= 8) continue; // must lie strictly in the requested direction

      const perp = Math.abs(dx * -dirY + dy * dirX);
      // Strongly prefer aligned neighbors in the same row/column
      const score = along + perp * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    if (best) {
      best.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const r = best.getBoundingClientRect();
      this.x = Math.max(8, Math.min(window.innerWidth - 8, r.left + r.width / 2));
      this.y = Math.max(8, Math.min(window.innerHeight - 8, r.top + r.height / 2));
    }
  }

  private findScrollContainer(modalEl: HTMLElement): HTMLElement | null {
    // Prefer scrollable ancestor directly under cursor first
    const under = document.elementFromPoint(this.x, this.y) as HTMLElement | null;
    let cur = under;
    while (cur && modalEl.contains(cur)) {
      if (cur.scrollHeight > cur.clientHeight + 6) {
        const ov = window.getComputedStyle(cur).overflowY;
        if (ov === 'auto' || ov === 'scroll') return cur;
      }
      cur = cur.parentElement;
    }
    // Fallback to modal card itself
    const card = modalEl.querySelector<HTMLElement>('.modal-card');
    if (card && card.scrollHeight > card.clientHeight + 6) return card;
    return null;
  }

  private refreshHover(): void {
    const raw = document.elementFromPoint(this.x, this.y) as HTMLElement | null;
    const clickable = raw?.closest<HTMLElement>(CLICKABLE_SELECTOR) ?? null;

    if (clickable !== this.hoveredEl) {
      this.clearHover();
      this.hoveredEl = clickable;
      if (this.hoveredEl) {
        this.hoveredEl.classList.add('gp-hover');
      }
    }

    this.cursorEl.classList.toggle('locked', Boolean(this.hoveredEl));

    // Show floating tooltip for hovered icons/slots/buttons that carry a `title`
    const tipSource = raw?.closest<HTMLElement>('[title]') ?? null;
    const tipText = tipSource?.getAttribute('title')?.trim();
    if (tipText) {
      this.tooltipEl.textContent = tipText;
      this.tooltipEl.classList.remove('hidden');
      const flipLeft = this.x > window.innerWidth - 280;
      const flipUp = this.y > window.innerHeight - 90;
      this.tooltipEl.style.left = `${flipLeft ? this.x - 16 : this.x + 20}px`;
      this.tooltipEl.style.top = `${flipUp ? this.y - 38 : this.y + 18}px`;
      this.tooltipEl.style.transform = flipLeft ? 'translateX(-100%)' : 'none';
    } else {
      this.tooltipEl.classList.add('hidden');
    }
  }

  private clearHover(): void {
    if (this.hoveredEl) {
      this.hoveredEl.classList.remove('gp-hover');
      this.hoveredEl = null;
    }
  }

  private updateDomPosition(): void {
    this.cursorEl.style.left = `${this.x}px`;
    this.cursorEl.style.top = `${this.y}px`;
  }
}
