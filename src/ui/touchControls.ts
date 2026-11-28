/**
 * Virtual 360° left thumbstick + right-thumb Roll button for coarse-pointer / touch play:
 * - Outer `118 × 118` px carved compass ring (`50 × 50` px brass thumb cap, `41` px max reach)
 * - Three concentric radial zones (`DEAD = 0.22`, `TURN = 0.44`, `FULL = 0.78`) + `±10°` 8-way snap cones
 * - Right-thumb `64 × 64` px warm brass-and-leaf `Roll` button
 * - Auto-reveals on coarse-pointer / touch devices and hides in Free-Cam or when HUD is hidden
 */

export const TOUCH_STICK_SIZE = 118;
export const TOUCH_KNOB_SIZE = 50;
export const TOUCH_STICK_REACH = 41;
export const TOUCH_ROLL_BTN_SIZE = 64;

export const DEAD = 0.22;
export const TURN = 0.44;
export const FULL = 0.78;
export const TURN_MAG = 0.3;
export const WALK_MIN_INPUT = 0.42;
export const SNAP_CONE_RAD = (10 * Math.PI) / 180;

export interface TouchControlInput {
  right: number;
  forward: number;
  consumeRollPress(): boolean;
}

const TOUCH_STYLES = `
.brambles-touch-root {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 24;
  user-select: none;
  -webkit-user-select: none;
}
.brambles-touch-root.is-hidden {
  display: none;
}
.brambles-touch-stick {
  position: absolute;
  left: calc(18px + env(safe-area-inset-left, 0px));
  bottom: calc(68px + env(safe-area-inset-bottom, 0px));
  width: ${TOUCH_STICK_SIZE}px;
  height: ${TOUCH_STICK_SIZE}px;
  border-radius: 50%;
  pointer-events: auto;
  touch-action: none;
  background:
    radial-gradient(circle at 50% 50%, rgba(16, 23, 18, 0.86) 0%, rgba(16, 23, 18, 0.88) 58%, rgba(44, 58, 46, 0.92) 60%, rgba(108, 120, 96, 0.88) 82%, rgba(26, 22, 16, 0.96) 100%);
  border: 2px solid rgba(224, 198, 136, 0.56);
  box-shadow:
    0 8px 22px rgba(0, 0, 0, 0.46),
    inset 0 2px 6px rgba(0, 0, 0, 0.65),
    inset 0 1px 0 rgba(255, 244, 210, 0.18);
}
.brambles-touch-stick::before,
.brambles-touch-stick::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  background: rgba(216, 192, 134, 0.16);
  border-radius: 2px;
}
.brambles-touch-stick::before {
  width: 64px;
  height: 6px;
}
.brambles-touch-stick::after {
  width: 6px;
  height: 64px;
}
.brambles-touch-tick {
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(245, 216, 128, 0.72);
  box-shadow: 0 0 3px rgba(0, 0, 0, 0.7);
  pointer-events: none;
}
.brambles-touch-tick-n {
  top: 5px;
  left: 50%;
  transform: translateX(-50%);
}
.brambles-touch-tick-s {
  bottom: 5px;
  left: 50%;
  transform: translateX(-50%);
}
.brambles-touch-tick-w {
  left: 5px;
  top: 50%;
  transform: translateY(-50%);
}
.brambles-touch-tick-e {
  right: 5px;
  top: 50%;
  transform: translateY(-50%);
}
.brambles-touch-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: ${TOUCH_KNOB_SIZE}px;
  height: ${TOUCH_KNOB_SIZE}px;
  margin: ${-TOUCH_KNOB_SIZE / 2}px 0 0 ${-TOUCH_KNOB_SIZE / 2}px;
  border-radius: 50%;
  pointer-events: none;
  background:
    radial-gradient(circle at 34% 30%, #fff6d6 0%, #f0c869 24%, #c99238 66%, #7d501f 100%);
  border: 2px solid #231911;
  box-shadow:
    0 4px 10px rgba(0, 0, 0, 0.52),
    inset 0 1px 2px rgba(255, 250, 230, 0.65);
}
.brambles-touch-knob::before,
.brambles-touch-knob::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  background: rgba(58, 35, 14, 0.55);
  border-radius: 1px;
}
.brambles-touch-knob::before {
  width: 16px;
  height: 3px;
}
.brambles-touch-knob::after {
  width: 3px;
  height: 16px;
}
.brambles-touch-roll {
  position: absolute;
  right: calc(22px + env(safe-area-inset-right, 0px));
  bottom: calc(82px + env(safe-area-inset-bottom, 0px));
  width: ${TOUCH_ROLL_BTN_SIZE}px;
  height: ${TOUCH_ROLL_BTN_SIZE}px;
  border-radius: 50%;
  pointer-events: auto;
  touch-action: none;
  appearance: none;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  background:
    radial-gradient(circle at 35% 28%, #dff0b8 0%, #7ea858 34%, #466c35 72%, #294220 100%);
  border: 3px solid #d9b05c;
  box-shadow:
    0 6px 18px rgba(0, 0, 0, 0.48),
    0 0 0 1.5px #211a11,
    inset 0 1px 2px rgba(255, 248, 220, 0.55);
  color: #fdf6df;
  font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-shadow: 0 1px 2px rgba(15, 22, 12, 0.85);
  transition: transform 70ms ease, filter 70ms ease;
}
.brambles-touch-roll.is-pressed {
  transform: scale(0.93) translateY(1px);
  filter: brightness(1.12);
}
.brambles-touch-roll-sub {
  font-size: 9px;
  font-weight: 700;
  color: #f4dca0;
  opacity: 0.92;
  line-height: 1;
}
`;

/**
 * Snap an angle (in radians) to the nearest of the 8 compass directions (`k * π/4`) when it
 * falls within `±SNAP_CONE_RAD`, and blend linearly across the remaining gap between cones.
 */
export function snapEightWayAngle(angle: number): { angle: number; lockedIndex: number | null } {
  const sector = Math.PI / 4;
  const halfSector = Math.PI / 8;
  const nearestIdx = Math.round(angle / sector);
  const nearestAngle = nearestIdx * sector;
  const diff = angle - nearestAngle;
  const absDiff = Math.abs(diff);
  const normIdx = ((nearestIdx % 8) + 8) % 8;
  if (absDiff <= SNAP_CONE_RAD) {
    return { angle: nearestAngle, lockedIndex: normIdx };
  }
  const t = (absDiff - SNAP_CONE_RAD) / (halfSector - SNAP_CONE_RAD);
  return {
    angle: nearestAngle + Math.sign(diff) * t * halfSector,
    lockedIndex: null,
  };
}

/**
 * Map normalized screen-space stick deflection `(normDx, normDy)` (`normDy < 0` = up-screen = `forward > 0`)
 * across three concentric zones (`DEAD = 0.22`, `TURN = 0.44`, `FULL = 0.78`) with `±10°` 8-way snap cones.
 */
export function mapThumbstickDeflection(
  normDx: number,
  normDy: number,
): { right: number; forward: number } {
  const rawRight = normDx;
  const rawForward = -normDy;
  const m = Math.hypot(rawRight, rawForward);
  if (m < DEAD) {
    return { right: 0, forward: 0 };
  }

  const { angle } = snapEightWayAngle(Math.atan2(rawForward, rawRight));
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const rightDir = Math.abs(ux) < 1e-12 ? 0 : ux;
  const forwardDir = Math.abs(uy) < 1e-12 ? 0 : uy;

  if (m < TURN) {
    return {
      right: rightDir * TURN_MAG,
      forward: forwardDir * TURN_MAG,
    };
  }

  const u = Math.min(1, (m - TURN) / (FULL - TURN));
  const mag = WALK_MIN_INPUT + u * (1 - WALK_MIN_INPUT);
  return {
    right: rightDir * mag,
    forward: forwardDir * mag,
  };
}

export class TouchControls {
  private readonly root: HTMLDivElement | null = null;
  private readonly styleEl: HTMLStyleElement | null = null;
  private readonly stickEl: HTMLDivElement | null = null;
  private readonly knobEl: HTMLDivElement | null = null;
  private readonly rollBtn: HTMLButtonElement | null = null;

  private touchDetected = false;
  private allowedVisible = true;

  private stickPointerId: number | null = null;
  private stickOffsetX = 0;
  private stickOffsetY = 0;

  private rollPointerId: number | null = null;
  private rollLatched = false;

  private readonly onGlobalPointerDownBound: (ev: PointerEvent) => void;
  private readonly onWindowBlurBound: () => void;

  public constructor(container: HTMLElement) {
    this.touchDetected = Boolean(
      typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches,
    );

    this.onGlobalPointerDownBound = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch' && !this.touchDetected) {
        this.touchDetected = true;
        this.syncRootVisibility();
      }
    };
    this.onWindowBlurBound = () => {
      this.resetActiveTouches();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this.onGlobalPointerDownBound, {
        capture: true,
        passive: true,
      });
      window.addEventListener('blur', this.onWindowBlurBound);
    }

    if (typeof document === 'undefined' || typeof container.appendChild !== 'function') {
      return;
    }

    const styleEl = document.createElement('style');
    styleEl.textContent = TOUCH_STYLES;
    document.head.appendChild(styleEl);
    this.styleEl = styleEl;

    const root = document.createElement('div');
    root.className = 'brambles-touch-root';
    this.root = root;

    // Virtual 360° left thumbstick
    const stick = document.createElement('div');
    stick.className = 'brambles-touch-stick';
    stick.setAttribute('aria-label', 'Move Sneak');
    for (const dir of ['n', 's', 'w', 'e']) {
      const tick = document.createElement('span');
      tick.className = `brambles-touch-tick brambles-touch-tick-${dir}`;
      stick.appendChild(tick);
    }
    const knob = document.createElement('div');
    knob.className = 'brambles-touch-knob';
    stick.appendChild(knob);
    this.stickEl = stick;
    this.knobEl = knob;

    // Right-thumb warm brass-and-leaf Roll button
    const rollBtn = document.createElement('button');
    rollBtn.type = 'button';
    rollBtn.className = 'brambles-touch-roll';
    rollBtn.setAttribute('aria-label', 'Roll');
    const rollLabel = document.createElement('span');
    rollLabel.textContent = 'Roll';
    const rollSub = document.createElement('span');
    rollSub.className = 'brambles-touch-roll-sub';
    rollSub.textContent = 'DODGE';
    rollBtn.append(rollLabel, rollSub);
    this.rollBtn = rollBtn;

    this.bindStickEvents(stick);
    this.bindRollEvents(rollBtn);

    root.append(stick, rollBtn);
    container.appendChild(root);
    this.syncRootVisibility();
  }

  public setVisibility(visible: boolean): void {
    if (this.allowedVisible === visible) {
      return;
    }
    this.allowedVisible = visible;
    if (!visible) {
      this.resetActiveTouches();
    }
    this.syncRootVisibility();
  }

  public isVisible(): boolean {
    return this.touchDetected && this.allowedVisible;
  }

  public consumeRollPress(): boolean {
    const pressed = this.rollLatched;
    this.rollLatched = false;
    return pressed;
  }

  public getInput(): TouchControlInput {
    if (!this.isVisible()) {
      return {
        right: 0,
        forward: 0,
        consumeRollPress: () => this.consumeRollPress(),
      };
    }
    const mapped = mapThumbstickDeflection(
      this.stickOffsetX / TOUCH_STICK_REACH,
      this.stickOffsetY / TOUCH_STICK_REACH,
    );
    return {
      right: mapped.right,
      forward: mapped.forward,
      consumeRollPress: () => this.consumeRollPress(),
    };
  }

  public consumeInput(): { right: number; forward: number; rollPressed: boolean } {
    const input = this.getInput();
    return {
      right: input.right,
      forward: input.forward,
      rollPressed: input.consumeRollPress(),
    };
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.onGlobalPointerDownBound, true);
      window.removeEventListener('blur', this.onWindowBlurBound);
    }
    this.resetActiveTouches();
    this.root?.remove();
    this.styleEl?.remove();
  }

  private syncRootVisibility(): void {
    if (!this.root) return;
    this.root.classList.toggle('is-hidden', !this.isVisible());
  }

  private resetActiveTouches(): void {
    this.stickPointerId = null;
    this.stickOffsetX = 0;
    this.stickOffsetY = 0;
    if (this.knobEl) {
      this.knobEl.style.transform = '';
    }
    this.rollPointerId = null;
    this.rollLatched = false;
    this.rollBtn?.classList.remove('is-pressed');
  }

  private updateStickFromPointer(ev: PointerEvent, stick: HTMLDivElement): void {
    const rect = stick.getBoundingClientRect();
    let dx = ev.clientX - (rect.left + rect.width * 0.5);
    let dy = ev.clientY - (rect.top + rect.height * 0.5);
    const dist = Math.hypot(dx, dy);
    if (dist > TOUCH_STICK_REACH) {
      dx = (dx / dist) * TOUCH_STICK_REACH;
      dy = (dy / dist) * TOUCH_STICK_REACH;
    }
    this.stickOffsetX = dx;
    this.stickOffsetY = dy;
    if (this.knobEl) {
      this.knobEl.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
    }
  }

  private bindStickEvents(stick: HTMLDivElement): void {
    const releaseStick = (ev: PointerEvent): void => {
      ev.stopPropagation();
      if (ev.pointerId !== this.stickPointerId) return;
      this.stickPointerId = null;
      this.stickOffsetX = 0;
      this.stickOffsetY = 0;
      if (this.knobEl) {
        this.knobEl.style.transform = '';
      }
      try {
        if (stick.hasPointerCapture(ev.pointerId)) {
          stick.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // Synthetic pointer events may omit capture support.
      }
    };

    stick.addEventListener('pointerdown', (ev: PointerEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (this.stickPointerId !== null) return;
      this.stickPointerId = ev.pointerId;
      try {
        stick.setPointerCapture(ev.pointerId);
      } catch {
        // Synthetic pointer events may omit capture support.
      }
      this.updateStickFromPointer(ev, stick);
    });

    stick.addEventListener('pointermove', (ev: PointerEvent) => {
      ev.stopPropagation();
      if (ev.pointerId === this.stickPointerId) {
        this.updateStickFromPointer(ev, stick);
      }
    });

    stick.addEventListener('pointerup', releaseStick);
    stick.addEventListener('pointercancel', releaseStick);
    stick.addEventListener('click', (ev) => ev.stopPropagation());
    stick.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
  }

  private bindRollEvents(rollBtn: HTMLButtonElement): void {
    const releaseRoll = (ev: PointerEvent): void => {
      ev.stopPropagation();
      if (ev.pointerId !== this.rollPointerId) return;
      this.rollPointerId = null;
      rollBtn.classList.remove('is-pressed');
      try {
        if (rollBtn.hasPointerCapture(ev.pointerId)) {
          rollBtn.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // Synthetic pointer events may omit capture support.
      }
    };

    rollBtn.addEventListener('pointerdown', (ev: PointerEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.rollLatched = true;
      this.rollPointerId = ev.pointerId;
      rollBtn.classList.add('is-pressed');
      try {
        rollBtn.setPointerCapture(ev.pointerId);
      } catch {
        // Synthetic pointer events may omit capture support.
      }
    });

    rollBtn.addEventListener('pointermove', (ev: PointerEvent) => {
      ev.stopPropagation();
    });
    rollBtn.addEventListener('pointerup', releaseRoll);
    rollBtn.addEventListener('pointercancel', releaseRoll);
    rollBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      rollBtn.blur();
    });
    rollBtn.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
  }
}
