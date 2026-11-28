import * as THREE from 'three';
import { type BramblesHeightfield, type BramblesMapData, worldToLocal } from './types';

export type ZoomPreset = '1x' | '0.5x' | '0.25x' | 'map';
export type CameraControlMode = 'follow' | 'freecam';

export const CAMERA_PITCH_DEG = 60;

export const ZOOM_PRESET_SPANS: Record<ZoomPreset, number> = {
  '1x': 26,
  '0.5x': 52,
  '0.25x': 104,
  map: 290,
};

const PITCH_RAD = THREE.MathUtils.degToRad(CAMERA_PITCH_DEG);
const SIN_PITCH = Math.sin(PITCH_RAD);
const COS_PITCH = Math.cos(PITCH_RAD);

const MIN_SPAN = 14;
const MAX_SPAN = 320;
const MAX_YAW_RAD = THREE.MathUtils.degToRad(30);
const FLY_DURATION_SEC = 0.35;

const FOLLOW_LAMBDA = 14;
const FOLLOW_SNAP_MIN_DIST = 0.002;
const FOLLOW_SNAP_MAX_DIST = 60;
const FOLLOW_REATTACH_DURATION_SEC = 0.3;
const FOLLOW_REATTACH_MIN_DIST = 1.5;
const TAP_SLOP_PX = 6;

/** Half-width / half-height of the follow deadzone box as a fraction of visible ground span. */
export const FOLLOW_DEADZONE_FRAC_X = 0.11;
export const FOLLOW_DEADZONE_FRAC_Y = 0.11;

export interface Camera60State {
  mode: CameraControlMode;
  targetLx: number;
  targetLz: number;
  targetY: number;
  targetWx: number;
  targetWy: number;
  pitchDeg: number;
  yawRad: number;
  span: number;
  zoomPreset: ZoomPreset | null;
}

export interface Camera60Callbacks {
  onYawChange?: (yawRad: number) => void;
  onStateChange?: (state: Camera60State) => void;
  onToggleHud?: () => void;
  onBookmarkShortcut?: (index: number) => void;
}

interface FlyTransition {
  elapsed: number;
  duration: number;
  fromLx: number;
  fromLz: number;
  toLx: number;
  toLz: number;
  fromSpan: number;
  toSpan: number;
  trackFollowTarget: boolean;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function isFormFieldTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object' || !('tagName' in target)) {
    return false;
  }
  const tag = String((target as { tagName?: unknown }).tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function closestZoomPreset(span: number): ZoomPreset | null {
  const presets: ZoomPreset[] = ['1x', '0.5x', '0.25x', 'map'];
  for (let i = 0; i < presets.length; i++) {
    const p = presets[i];
    const ref = ZOOM_PRESET_SPANS[p];
    if (Math.abs(span - ref) / ref < 0.06) {
      return p;
    }
  }
  return null;
}

export class Camera60Controller {
  public readonly camera: THREE.OrthographicCamera;

  private readonly map: BramblesMapData;
  private readonly heightfield: BramblesHeightfield;
  private readonly domElement: HTMLElement;
  private readonly callbacks: Camera60Callbacks;

  private aspect = 16 / 9;
  private mode: CameraControlMode = 'follow';

  private targetLx: number;
  private targetLz: number;
  private targetY = 0;

  private followLx: number;
  private followLz: number;
  private followGroundY = 0;

  private yawRad = 0;
  private desiredYawRad = 0;

  private span = ZOOM_PRESET_SPANS['1x'];
  private desiredSpan = ZOOM_PRESET_SPANS['1x'];
  private activePreset: ZoomPreset | null = '1x';

  private fly: FlyTransition | null = null;

  private readonly keysDown = new Set<string>();
  private pointerDown = false;
  private dragging = false;
  private activePointerId = -1;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private readonly onKeyDownBound: (ev: KeyboardEvent) => void;
  private readonly onKeyUpBound: (ev: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;
  private readonly onWheelBound: (ev: WheelEvent) => void;
  private readonly onPointerDownBound: (ev: PointerEvent) => void;
  private readonly onPointerMoveBound: (ev: PointerEvent) => void;
  private readonly onPointerUpBound: (ev: PointerEvent) => void;

  public constructor(
    map: BramblesMapData,
    heightfield: BramblesHeightfield,
    domElement: HTMLElement,
    callbacks: Camera60Callbacks = {},
  ) {
    this.map = map;
    this.heightfield = heightfield;
    this.domElement = domElement;
    this.callbacks = callbacks;

    this.camera = new THREE.OrthographicCamera(-20, 20, 12, -12, 0.5, 1800);

    const initLocal = worldToLocal(map.window, 90, 562);
    this.targetLx = this.clampLx(initLocal.lx + 0.5);
    this.targetLz = this.clampLz(initLocal.ly + 0.5);
    this.targetY = this.sampleTargetY(this.targetLx, this.targetLz);

    this.followLx = this.targetLx;
    this.followLz = this.targetLz;
    this.followGroundY = this.targetY;
    this.setCursor('default');

    this.onKeyDownBound = (ev) => this.handleKeyDown(ev);
    this.onKeyUpBound = (ev) => this.handleKeyUp(ev);
    this.onBlurBound = () => this.keysDown.clear();
    this.onWheelBound = (ev) => this.handleWheel(ev);
    this.onPointerDownBound = (ev) => this.handlePointerDown(ev);
    this.onPointerMoveBound = (ev) => this.handlePointerMove(ev);
    this.onPointerUpBound = (ev) => this.handlePointerUp(ev);

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKeyDownBound);
      window.addEventListener('keyup', this.onKeyUpBound);
      window.addEventListener('blur', this.onBlurBound);
      window.addEventListener('pointermove', this.onPointerMoveBound);
      window.addEventListener('pointerup', this.onPointerUpBound);
      window.addEventListener('pointercancel', this.onPointerUpBound);
    }
    if (typeof domElement.addEventListener === 'function') {
      domElement.addEventListener('wheel', this.onWheelBound, { passive: false });
      domElement.addEventListener('pointerdown', this.onPointerDownBound);
    }

    this.syncCameraTransforms();
  }

  public getMode(): CameraControlMode {
    return this.mode;
  }

  public setMode(mode: CameraControlMode): void {
    if (mode === 'freecam') {
      const changed = this.mode !== 'freecam';
      this.mode = 'freecam';
      this.fly = null;
      this.setCursor(this.dragging ? 'grabbing' : 'grab');
      if (changed) {
        this.notifyState();
      }
      return;
    }

    const changed = this.mode !== 'follow';
    this.mode = 'follow';
    this.pointerDown = false;
    this.dragging = false;
    this.activePointerId = -1;
    this.setCursor('default');

    const dist = Math.hypot(this.followLx - this.targetLx, this.followLz - this.targetLz);
    if (dist > FOLLOW_REATTACH_MIN_DIST) {
      this.fly = {
        elapsed: 0,
        duration: FOLLOW_REATTACH_DURATION_SEC,
        fromLx: this.targetLx,
        fromLz: this.targetLz,
        toLx: this.followLx,
        toLz: this.followLz,
        fromSpan: this.span,
        toSpan: this.desiredSpan,
        trackFollowTarget: true,
      };
    } else {
      this.fly = null;
    }

    if (changed || this.fly !== null) {
      this.notifyState();
    }
  }

  public setFollowTarget(lx: number, lz: number, groundY: number, snap = false): void {
    this.followLx = this.clampLx(lx);
    this.followLz = this.clampLz(lz);
    this.followGroundY = Math.max(-0.2, groundY);

    if (snap && this.mode === 'follow') {
      this.fly = null;
      this.targetLx = this.followLx;
      this.targetLz = this.followLz;
      this.targetY = this.followGroundY;
      this.syncCameraTransforms();
      this.notifyState();
    }
  }

  public getFollowDeadzoneHalfExtents(): { halfW: number; halfH: number } {
    const visibleGroundW = this.span * SIN_PITCH * this.aspect;
    const halfW = Math.min(this.span * 0.18, visibleGroundW * FOLLOW_DEADZONE_FRAC_X);
    const halfH = this.span * FOLLOW_DEADZONE_FRAC_Y;
    return { halfW, halfH };
  }

  public getState(): Camera60State {
    return {
      mode: this.mode,
      targetLx: this.targetLx,
      targetLz: this.targetLz,
      targetY: this.targetY,
      targetWx: this.map.window.wx0 + this.targetLx,
      targetWy: this.map.window.wy0 + this.targetLz,
      pitchDeg: CAMERA_PITCH_DEG,
      yawRad: this.yawRad,
      span: this.span,
      zoomPreset: this.activePreset,
    };
  }

  public setViewportSize(width: number, height: number): void {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    this.aspect = safeW / safeH;
    this.syncCameraTransforms();
  }

  public resetNorth(): void {
    this.desiredYawRad = 0;
    this.yawRad = 0;
    this.syncCameraTransforms();
    this.callbacks.onYawChange?.(this.yawRad);
    this.notifyState();
  }

  public setZoomPreset(preset: ZoomPreset, instant = false): void {
    const targetSpan = ZOOM_PRESET_SPANS[preset];
    this.activePreset = preset;
    this.desiredSpan = targetSpan;
    if (instant) {
      this.fly = null;
      this.span = targetSpan;
      this.syncCameraTransforms();
    }
    this.notifyState();
  }

  public setZoomSpan(span: number, instant = false): void {
    const clamped = THREE.MathUtils.clamp(span, MIN_SPAN, MAX_SPAN);
    this.desiredSpan = clamped;
    this.activePreset = closestZoomPreset(clamped);
    if (instant) {
      this.fly = null;
      this.span = clamped;
      this.syncCameraTransforms();
    }
    this.notifyState();
  }

  public flyToWorld(wx: number, wy: number, zoomPreset?: ZoomPreset, instant = false): void {
    const local = worldToLocal(this.map.window, wx, wy);
    const isIntX = Math.abs(local.lx - Math.round(local.lx)) < 1e-4;
    const isIntY = Math.abs(local.ly - Math.round(local.ly)) < 1e-4;
    const toLx = this.clampLx(isIntX ? Math.round(local.lx) + 0.5 : local.lx);
    const toLz = this.clampLz(isIntY ? Math.round(local.ly) + 0.5 : local.ly);
    const toSpan = zoomPreset !== undefined ? ZOOM_PRESET_SPANS[zoomPreset] : this.desiredSpan;

    if (zoomPreset !== undefined) {
      this.activePreset = zoomPreset;
      this.desiredSpan = toSpan;
    }

    if (instant) {
      this.fly = null;
      this.targetLx = toLx;
      this.targetLz = toLz;
      this.span = toSpan;
      this.desiredSpan = toSpan;
      this.targetY =
        this.mode === 'follow' &&
        Math.hypot(toLx - this.followLx, toLz - this.followLz) < FOLLOW_SNAP_MIN_DIST
          ? this.followGroundY
          : this.sampleTargetY(toLx, toLz);
      this.syncCameraTransforms();
      this.notifyState();
      return;
    }

    this.fly = {
      elapsed: 0,
      duration: FLY_DURATION_SEC,
      fromLx: this.targetLx,
      fromLz: this.targetLz,
      toLx,
      toLz,
      fromSpan: this.span,
      toSpan,
      trackFollowTarget: false,
    };
    this.notifyState();
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.1, Math.max(0, dtSec));
    let moved = false;
    let yawChanged = false;

    // 1. Eased fly-to animation (350ms bookmark fly or 300ms follow reattach)
    if (this.fly !== null) {
      if (this.fly.trackFollowTarget && this.mode === 'follow') {
        this.fly.toLx = this.followLx;
        this.fly.toLz = this.followLz;
      }
      this.fly.elapsed += dt;
      const rawT = Math.min(1, this.fly.elapsed / this.fly.duration);
      const e = easeInOutCubic(rawT);
      this.targetLx = THREE.MathUtils.lerp(this.fly.fromLx, this.fly.toLx, e);
      this.targetLz = THREE.MathUtils.lerp(this.fly.fromLz, this.fly.toLz, e);
      this.span = THREE.MathUtils.lerp(this.fly.fromSpan, this.fly.toSpan, e);
      this.desiredSpan = this.span;
      if (rawT >= 1) {
        this.fly = null;
        this.activePreset = closestZoomPreset(this.span);
      }
      moved = true;
    } else {
      // Smooth wheel/preset zoom damping
      const spanDiff = this.desiredSpan - this.span;
      if (Math.abs(spanDiff) > 1e-3) {
        const blend = 1 - Math.exp(-14 * dt);
        this.span += spanDiff * blend;
        if (Math.abs(this.desiredSpan - this.span) < 0.02) {
          this.span = this.desiredSpan;
        }
        moved = true;
      }
    }

    // 2. Follow deadzone box tracking vs Free-Cam WASD / Arrow panning
    if (this.mode === 'follow') {
      if (this.fly === null) {
        const dx = this.followLx - this.targetLx;
        const dz = this.followLz - this.targetLz;
        const dist = Math.hypot(dx, dz);
        if (dist > FOLLOW_SNAP_MAX_DIST) {
          this.targetLx = this.followLx;
          this.targetLz = this.followLz;
          this.targetY = this.followGroundY;
          moved = true;
        } else if (dist > 0) {
          const sinY = Math.sin(this.yawRad);
          const cosY = Math.cos(this.yawRad);
          // Camera screen-space axes on ground plane:
          // Right = (cosY, -sinY), Forward = (-sinY, -cosY)
          const offRight = dx * cosY - dz * sinY;
          const offForward = -dx * sinY - dz * cosY;
          const { halfW, halfH } = this.getFollowDeadzoneHalfExtents();

          let excessRight = 0;
          if (offRight > halfW) {
            excessRight = offRight - halfW;
          } else if (offRight < -halfW) {
            excessRight = offRight + halfW;
          }

          let excessForward = 0;
          if (offForward > halfH) {
            excessForward = offForward - halfH;
          } else if (offForward < -halfH) {
            excessForward = offForward + halfH;
          }

          const excessDist = Math.hypot(excessRight, excessForward);
          if (excessDist > 0) {
            const pushDx = excessRight * cosY - excessForward * sinY;
            const pushDz = -excessRight * sinY - excessForward * cosY;
            if (excessDist < FOLLOW_SNAP_MIN_DIST) {
              this.targetLx = this.clampLx(this.targetLx + pushDx);
              this.targetLz = this.clampLz(this.targetLz + pushDz);
            } else {
              const blend = 1 - Math.exp(-FOLLOW_LAMBDA * dt);
              this.targetLx = this.clampLx(this.targetLx + pushDx * blend);
              this.targetLz = this.clampLz(this.targetLz + pushDz * blend);
            }
            moved = true;
          }
        }
      }
    } else {
      let moveRight = 0;
      let moveForward = 0;
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveForward += 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveForward -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveRight += 1;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveRight -= 1;

      if (moveRight !== 0 || moveForward !== 0) {
        this.fly = null;
        const len = Math.hypot(moveRight, moveForward);
        const nr = moveRight / len;
        const nf = moveForward / len;
        const speed = Math.max(14, this.span * 0.9) * dt;

        const sinY = Math.sin(this.yawRad);
        const cosY = Math.cos(this.yawRad);
        // Forward (North when yaw=0) is (-sinY, -cosY); Right (East when yaw=0) is (cosY, -sinY)
        const dx = (nr * cosY - nf * sinY) * speed;
        const dz = (-nr * sinY - nf * cosY) * speed;

        this.targetLx = this.clampLx(this.targetLx + dx);
        this.targetLz = this.clampLz(this.targetLz + dz);
        moved = true;
      }
    }

    // 3. Q / E yaw peek (±30°) + smooth yaw damping
    let yawInput = 0;
    if (this.keysDown.has('KeyQ')) yawInput -= 1;
    if (this.keysDown.has('KeyE')) yawInput += 1;
    if (yawInput !== 0) {
      const yawRate = THREE.MathUtils.degToRad(75);
      this.desiredYawRad = THREE.MathUtils.clamp(
        this.desiredYawRad + yawInput * yawRate * dt,
        -MAX_YAW_RAD,
        MAX_YAW_RAD,
      );
    }

    const yawDiff = this.desiredYawRad - this.yawRad;
    if (Math.abs(yawDiff) > 1e-4) {
      const blend = 1 - Math.exp(-14 * dt);
      this.yawRad += yawDiff * blend;
      if (Math.abs(this.desiredYawRad - this.yawRad) < 1e-4) {
        this.yawRad = this.desiredYawRad;
      }
      moved = true;
      yawChanged = true;
    }

    // 4. Smooth ground height tracking
    const desiredY =
      this.mode === 'follow' && this.fly === null
        ? this.followGroundY
        : this.sampleTargetY(this.targetLx, this.targetLz);
    const yDiff = desiredY - this.targetY;
    if (Math.abs(yDiff) > 1e-3) {
      const yLambda = this.mode === 'follow' ? FOLLOW_LAMBDA : 12;
      const blend = 1 - Math.exp(-yLambda * dt);
      this.targetY += yDiff * blend;
      if (Math.abs(desiredY - this.targetY) < 1e-3) {
        this.targetY = desiredY;
      }
      moved = true;
    }

    if (moved) {
      this.syncCameraTransforms();
      if (yawChanged) {
        this.callbacks.onYawChange?.(this.yawRad);
      }
      this.notifyState();
    }
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDownBound);
      window.removeEventListener('keyup', this.onKeyUpBound);
      window.removeEventListener('blur', this.onBlurBound);
      window.removeEventListener('pointermove', this.onPointerMoveBound);
      window.removeEventListener('pointerup', this.onPointerUpBound);
      window.removeEventListener('pointercancel', this.onPointerUpBound);
    }
    if (typeof this.domElement.removeEventListener === 'function') {
      this.domElement.removeEventListener('wheel', this.onWheelBound);
      this.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    }
  }

  private setCursor(cursor: string): void {
    if (this.domElement.style) {
      this.domElement.style.cursor = cursor;
    }
  }

  private clampLx(lx: number): number {
    return THREE.MathUtils.clamp(lx, 0.5, this.heightfield.width - 0.5);
  }

  private clampLz(lz: number): number {
    return THREE.MathUtils.clamp(lz, 0.5, this.heightfield.height - 0.5);
  }

  private sampleTargetY(lx: number, lz: number): number {
    const ix = Math.max(0, Math.min(this.heightfield.width - 1, Math.floor(lx)));
    const iz = Math.max(0, Math.min(this.heightfield.height - 1, Math.floor(lz)));
    return Math.max(-0.2, this.heightfield.groundYAt(ix, iz));
  }

  private syncCameraTransforms(): void {
    // View-plane vertical height so `span` ground tiles fit North-to-South at fixed 60° pitch
    const viewHeight = this.span * SIN_PITCH;
    const halfH = viewHeight * 0.5;
    const halfW = halfH * this.aspect;

    const distance = Math.max(120, this.span * 2.2);
    const horizDist = distance * COS_PITCH;
    const camX = this.targetLx + Math.sin(this.yawRad) * horizDist;
    const camY = this.targetY + distance * SIN_PITCH;
    const camZ = this.targetLz + Math.cos(this.yawRad) * horizDist;

    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.near = 0.5;
    this.camera.far = distance + 550;
    this.camera.position.set(camX, camY, camZ);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.targetLx, this.targetY, this.targetLz);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private notifyState(): void {
    this.callbacks.onStateChange?.(this.getState());
  }

  private handleKeyDown(ev: KeyboardEvent): void {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (isFormFieldTarget(ev.target)) {
      if (ev.code === 'KeyH') {
        this.callbacks.onToggleHud?.();
      }
      return;
    }

    if (ev.code === 'KeyH') {
      ev.preventDefault();
      this.callbacks.onToggleHud?.();
      return;
    }

    if (ev.code === 'KeyR') {
      ev.preventDefault();
      this.resetNorth();
      return;
    }

    if (ev.code.startsWith('Digit') && !ev.repeat) {
      const digit = Number(ev.code.slice(5));
      if (!Number.isNaN(digit)) {
        const bmIndex = digit === 0 ? 9 : digit - 1;
        this.callbacks.onBookmarkShortcut?.(bmIndex);
        return;
      }
    }

    if (ev.code === 'KeyQ' && !ev.repeat) {
      this.desiredYawRad = THREE.MathUtils.clamp(
        this.desiredYawRad - THREE.MathUtils.degToRad(6),
        -MAX_YAW_RAD,
        MAX_YAW_RAD,
      );
    } else if (ev.code === 'KeyE' && !ev.repeat) {
      this.desiredYawRad = THREE.MathUtils.clamp(
        this.desiredYawRad + THREE.MathUtils.degToRad(6),
        -MAX_YAW_RAD,
        MAX_YAW_RAD,
      );
    }

    this.keysDown.add(ev.code);
  }

  private handleKeyUp(ev: KeyboardEvent): void {
    this.keysDown.delete(ev.code);
  }

  private handleWheel(ev: WheelEvent): void {
    ev.preventDefault();
    this.fly = null;
    const zoomFactor = Math.exp(ev.deltaY * 0.0012);
    this.desiredSpan = THREE.MathUtils.clamp(this.desiredSpan * zoomFactor, MIN_SPAN, MAX_SPAN);
    this.activePreset = closestZoomPreset(this.desiredSpan);
    this.notifyState();
  }

  private handlePointerDown(ev: PointerEvent): void {
    if (ev.button !== 0 && ev.button !== 1 && ev.button !== 2) return;
    this.pointerDown = true;
    this.activePointerId = ev.pointerId;
    this.pointerDownX = ev.clientX;
    this.pointerDownY = ev.clientY;
    this.lastPointerX = ev.clientX;
    this.lastPointerY = ev.clientY;

    if (this.mode === 'freecam') {
      this.dragging = true;
      this.fly = null;
      this.setCursor('grabbing');
    } else {
      this.dragging = false;
      this.setCursor('default');
    }

    try {
      this.domElement.setPointerCapture(ev.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointer capture support
    }
  }

  private handlePointerMove(ev: PointerEvent): void {
    if (!this.pointerDown || ev.pointerId !== this.activePointerId) return;

    let modeDetached = false;
    if (!this.dragging) {
      const totalDx = ev.clientX - this.pointerDownX;
      const totalDy = ev.clientY - this.pointerDownY;
      const dragDist = Math.hypot(totalDx, totalDy);
      if (dragDist < TAP_SLOP_PX) {
        return;
      }
      this.mode = 'freecam';
      this.dragging = true;
      this.fly = null;
      this.setCursor('grabbing');
      this.lastPointerX = this.pointerDownX + (totalDx / dragDist) * TAP_SLOP_PX;
      this.lastPointerY = this.pointerDownY + (totalDy / dragDist) * TAP_SLOP_PX;
      modeDetached = true;
    }

    const dxPx = ev.clientX - this.lastPointerX;
    const dyPx = ev.clientY - this.lastPointerY;
    this.lastPointerX = ev.clientX;
    this.lastPointerY = ev.clientY;
    if (dxPx === 0 && dyPx === 0) {
      if (modeDetached) {
        this.notifyState();
      }
      return;
    }

    const fallbackH = typeof window !== 'undefined' ? window.innerHeight : 800;
    const viewH = Math.max(1, this.domElement.clientHeight || fallbackH);
    const viewHeightUnits = this.span * SIN_PITCH;

    // Dragging cursor right moves ground right -> camera target shifts left (-dx)
    // Dragging cursor down moves ground down -> camera target shifts North (-dy / sinPitch)
    const groundRightDelta = -(dxPx / viewH) * viewHeightUnits;
    const groundForwardDelta = (dyPx / viewH) * this.span;

    const sinY = Math.sin(this.yawRad);
    const cosY = Math.cos(this.yawRad);

    const dLx = groundRightDelta * cosY - groundForwardDelta * sinY;
    const dLz = -groundRightDelta * sinY - groundForwardDelta * cosY;

    this.targetLx = this.clampLx(this.targetLx + dLx);
    this.targetLz = this.clampLz(this.targetLz + dLz);
    this.targetY = this.sampleTargetY(this.targetLx, this.targetLz);
    this.syncCameraTransforms();
    this.notifyState();
  }

  private handlePointerUp(ev: PointerEvent): void {
    if (!this.pointerDown || ev.pointerId !== this.activePointerId) return;
    this.pointerDown = false;
    this.dragging = false;
    this.activePointerId = -1;
    this.setCursor(this.mode === 'freecam' ? 'grab' : 'default');
    try {
      if (this.domElement.hasPointerCapture(ev.pointerId)) {
        this.domElement.releasePointerCapture(ev.pointerId);
      }
    } catch {
      // Ignore synthetic pointer events
    }
  }
}
