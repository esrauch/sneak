import * as THREE from 'three';
import { type BramblesHeightfield, type BramblesMapData, worldToLocal } from './types';

export type ZoomPreset = '1x' | '0.5x' | '0.25x' | 'map';
export type ProjectionMode = 'persp' | 'ortho';

export const ZOOM_PRESET_SPANS: Record<ZoomPreset, number> = {
  '1x': 26,
  '0.5x': 52,
  '0.25x': 104,
  map: 290,
};

const FOV_DEG = 28;
const MIN_SPAN = 14;
const MAX_SPAN = 320;
const MIN_PITCH_DEG = 35;
const MAX_PITCH_DEG = 75;
const DEFAULT_PITCH_DEG = 60;
const MAX_YAW_RAD = THREE.MathUtils.degToRad(30);
const FLY_DURATION_SEC = 0.35;

export interface Camera60State {
  targetLx: number;
  targetLz: number;
  targetY: number;
  targetWx: number;
  targetWy: number;
  pitchDeg: number;
  yawRad: number;
  span: number;
  zoomPreset: ZoomPreset | null;
  projection: ProjectionMode;
}

export interface Camera60Callbacks {
  onAnglesChange?: (pitchDeg: number, yawRad: number) => void;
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
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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
  public readonly perspCamera: THREE.PerspectiveCamera;
  public readonly orthoCamera: THREE.OrthographicCamera;

  private readonly map: BramblesMapData;
  private readonly heightfield: BramblesHeightfield;
  private readonly domElement: HTMLElement;
  private readonly callbacks: Camera60Callbacks;

  private projectionMode: ProjectionMode = 'persp';
  private aspect = 16 / 9;

  private targetLx: number;
  private targetLz: number;
  private targetY = 0;

  private pitchDeg = DEFAULT_PITCH_DEG;
  private yawRad = 0;
  private desiredYawRad = 0;

  private span = ZOOM_PRESET_SPANS['1x'];
  private desiredSpan = ZOOM_PRESET_SPANS['1x'];
  private activePreset: ZoomPreset | null = '1x';

  private fly: FlyTransition | null = null;

  private readonly keysDown = new Set<string>();
  private dragging = false;
  private activePointerId = -1;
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

    this.perspCamera = new THREE.PerspectiveCamera(FOV_DEG, this.aspect, 1, 1800);
    this.orthoCamera = new THREE.OrthographicCamera(-20, 20, 12, -12, 0.5, 1800);

    const initLocal = worldToLocal(map.window, 90, 562);
    this.targetLx = this.clampLx(initLocal.lx + 0.5);
    this.targetLz = this.clampLz(initLocal.ly + 0.5);
    this.targetY = this.sampleTargetY(this.targetLx, this.targetLz);

    this.onKeyDownBound = (ev) => this.handleKeyDown(ev);
    this.onKeyUpBound = (ev) => this.handleKeyUp(ev);
    this.onBlurBound = () => this.keysDown.clear();
    this.onWheelBound = (ev) => this.handleWheel(ev);
    this.onPointerDownBound = (ev) => this.handlePointerDown(ev);
    this.onPointerMoveBound = (ev) => this.handlePointerMove(ev);
    this.onPointerUpBound = (ev) => this.handlePointerUp(ev);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    domElement.addEventListener('wheel', this.onWheelBound, { passive: false });
    domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);

    this.syncCameraTransforms();
  }

  public get activeCamera(): THREE.Camera {
    return this.projectionMode === 'persp' ? this.perspCamera : this.orthoCamera;
  }

  public getState(): Camera60State {
    return {
      targetLx: this.targetLx,
      targetLz: this.targetLz,
      targetY: this.targetY,
      targetWx: this.map.window.wx0 + this.targetLx,
      targetWy: this.map.window.wy0 + this.targetLz,
      pitchDeg: this.pitchDeg,
      yawRad: this.yawRad,
      span: this.span,
      zoomPreset: this.activePreset,
      projection: this.projectionMode,
    };
  }

  public setViewportSize(width: number, height: number): void {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    this.aspect = safeW / safeH;
    this.syncCameraTransforms();
  }

  public setProjection(mode: ProjectionMode): void {
    if (this.projectionMode === mode) return;
    this.projectionMode = mode;
    this.syncCameraTransforms();
    this.notifyState();
  }

  public setPitch(deg: number, snapNear60 = false): void {
    let clamped = THREE.MathUtils.clamp(deg, MIN_PITCH_DEG, MAX_PITCH_DEG);
    if (snapNear60 && Math.abs(clamped - DEFAULT_PITCH_DEG) <= 1.2) {
      clamped = DEFAULT_PITCH_DEG;
    }
    if (Math.abs(clamped - this.pitchDeg) < 1e-5) return;
    this.pitchDeg = clamped;
    this.syncCameraTransforms();
    this.callbacks.onAnglesChange?.(this.pitchDeg, this.yawRad);
    this.notifyState();
  }

  public resetNorth(): void {
    this.desiredYawRad = 0;
    this.yawRad = 0;
    this.syncCameraTransforms();
    this.callbacks.onAnglesChange?.(this.pitchDeg, this.yawRad);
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
      this.targetY = this.sampleTargetY(toLx, toLz);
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
    };
    this.notifyState();
  }

  public update(dtSec: number): void {
    const dt = Math.min(0.1, Math.max(0, dtSec));
    let moved = false;
    let anglesChanged = false;

    // 1. Eased 350ms fly-to animation
    if (this.fly !== null) {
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

    // 2. WASD / Arrow panning in camera-yaw ground basis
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
      anglesChanged = true;
    }

    // Smooth ground height tracking so panning across cliffs doesn't pop vertically
    const desiredY = this.sampleTargetY(this.targetLx, this.targetLz);
    const yDiff = desiredY - this.targetY;
    if (Math.abs(yDiff) > 1e-3) {
      const blend = 1 - Math.exp(-12 * dt);
      this.targetY += yDiff * blend;
      moved = true;
    }

    if (moved) {
      this.syncCameraTransforms();
      if (anglesChanged) {
        this.callbacks.onAnglesChange?.(this.pitchDeg, this.yawRad);
      }
      this.notifyState();
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.domElement.removeEventListener('wheel', this.onWheelBound);
    this.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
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
    const pitchRad = THREE.MathUtils.degToRad(this.pitchDeg);
    const sinPitch = Math.sin(pitchRad);
    const cosPitch = Math.cos(pitchRad);

    // View-plane vertical height so `span` ground tiles fit North-to-South at current pitch
    const viewHeight = this.span * sinPitch;
    const halfFovRad = THREE.MathUtils.degToRad(FOV_DEG * 0.5);
    const distance = (viewHeight * 0.5) / Math.tan(halfFovRad);

    const horizDist = distance * cosPitch;
    const camX = this.targetLx + Math.sin(this.yawRad) * horizDist;
    const camY = this.targetY + distance * sinPitch;
    const camZ = this.targetLz + Math.cos(this.yawRad) * horizDist;

    const near = Math.max(0.5, distance * 0.08);
    const far = distance + 480;

    this.perspCamera.fov = FOV_DEG;
    this.perspCamera.aspect = this.aspect;
    this.perspCamera.near = near;
    this.perspCamera.far = far;
    this.perspCamera.position.set(camX, camY, camZ);
    this.perspCamera.up.set(0, 1, 0);
    this.perspCamera.lookAt(this.targetLx, this.targetY, this.targetLz);
    this.perspCamera.updateProjectionMatrix();
    this.perspCamera.updateMatrixWorld();

    const halfH = viewHeight * 0.5;
    const halfW = halfH * this.aspect;
    this.orthoCamera.left = -halfW;
    this.orthoCamera.right = halfW;
    this.orthoCamera.top = halfH;
    this.orthoCamera.bottom = -halfH;
    this.orthoCamera.near = 0.5;
    this.orthoCamera.far = distance + 550;
    this.orthoCamera.position.set(camX, camY, camZ);
    this.orthoCamera.up.set(0, 1, 0);
    this.orthoCamera.lookAt(this.targetLx, this.targetY, this.targetLz);
    this.orthoCamera.updateProjectionMatrix();
    this.orthoCamera.updateMatrixWorld();
  }

  private notifyState(): void {
    this.callbacks.onStateChange?.(this.getState());
  }

  private handleKeyDown(ev: KeyboardEvent): void {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const target = ev.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) {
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
    this.dragging = true;
    this.activePointerId = ev.pointerId;
    this.lastPointerX = ev.clientX;
    this.lastPointerY = ev.clientY;
    this.fly = null;
    this.domElement.style.cursor = 'grabbing';
    try {
      this.domElement.setPointerCapture(ev.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointer capture support
    }
  }

  private handlePointerMove(ev: PointerEvent): void {
    if (!this.dragging || ev.pointerId !== this.activePointerId) return;

    const dxPx = ev.clientX - this.lastPointerX;
    const dyPx = ev.clientY - this.lastPointerY;
    this.lastPointerX = ev.clientX;
    this.lastPointerY = ev.clientY;
    if (dxPx === 0 && dyPx === 0) return;

    const viewH = Math.max(1, this.domElement.clientHeight || window.innerHeight);
    const pitchRad = THREE.MathUtils.degToRad(this.pitchDeg);
    const viewHeightUnits = this.span * Math.sin(pitchRad);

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
    if (!this.dragging || ev.pointerId !== this.activePointerId) return;
    this.dragging = false;
    this.activePointerId = -1;
    this.domElement.style.cursor = 'grab';
    try {
      if (this.domElement.hasPointerCapture(ev.pointerId)) {
        this.domElement.releasePointerCapture(ev.pointerId);
      }
    } catch {
      // Ignore synthetic pointer events
    }
  }
}
