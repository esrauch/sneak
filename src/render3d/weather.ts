import * as THREE from 'three';
import type { DayNightSample, RgbVec3 } from './dayNight';
import type { BramblesHeightfield } from './types';

export type WeatherMode = 'clear' | 'storm';

export interface WeatherLightingState {
  mode: WeatherMode;
  /** Smooth 0..1 transition blend into storm overcast/rain (~0.8s ease). */
  stormBlend: number;
  /** 0..1 double-pulse lightning flash intensity during a strike. */
  lightningFlash: number;
  /** Unit vector pointing toward the active lightning strike when flashing. */
  lightningDir: { x: number; y: number; z: number };
  /** Wind sway amplitude for billboards (0.018 calm breeze -> 0.14 storm gusts). */
  windStrength: number;
  /** Water animation speed multiplier (1.0 clear -> 1.65 storm). */
  waterSpeedScale: number;
  /** Weather-modulated DayNightSample (storm overcast + stark electric lightning flash!). */
  effectiveDayNight: DayNightSample;
}

export interface WeatherSystemHandle {
  group: THREE.Group;
  setMode(mode: WeatherMode, instant?: boolean): void;
  getMode(): WeatherMode;
  triggerLightning(): void;
  evaluate(
    dtSec: number,
    elapsedSec: number,
    baseDayNight: DayNightSample,
    targetX: number,
    targetZ: number,
    spanTiles: number,
  ): WeatherLightingState;
  dispose(): void;
}

const RAIN_INSTANCE_COUNT = 960;
const SPLASH_INSTANCE_COUNT = 280;
const STORM_TRANSITION_SECONDS = 0.75;
const CALM_WIND_STRENGTH = 0.018;
const STORM_WIND_STRENGTH = 0.14;
const CLEAR_WATER_SPEED_SCALE = 1.0;
const STORM_WATER_SPEED_SCALE = 1.65;
const LIGHTNING_ENVELOPE_DURATION_SEC = 0.28;

const DAY_STORM_SUN_TINT: RgbVec3 = { r: 0.54, g: 0.64, b: 0.78 };
const DAY_STORM_SHADOW_TINT: RgbVec3 = { r: 0.31, g: 0.39, b: 0.54 };
const DAY_STORM_RIM_TINT: RgbVec3 = { r: 0.14, g: 0.21, b: 0.3 };
const DAY_STORM_SKY_SRGB: RgbVec3 = { r: 0.11, g: 0.16, b: 0.24 };
const DAY_STORM_WATER_TINT: RgbVec3 = { r: 0.62, g: 0.74, b: 0.88 };

const NIGHT_STORM_SUN_TINT: RgbVec3 = { r: 0.2, g: 0.29, b: 0.48 };
const NIGHT_STORM_SHADOW_TINT: RgbVec3 = { r: 0.11, g: 0.17, b: 0.32 };
const NIGHT_STORM_RIM_TINT: RgbVec3 = { r: 0.07, g: 0.14, b: 0.26 };
const NIGHT_STORM_SKY_SRGB: RgbVec3 = { r: 0.025, g: 0.045, b: 0.12 };
const NIGHT_STORM_WATER_TINT: RgbVec3 = { r: 0.2, g: 0.31, b: 0.54 };

const LIGHTNING_SUN_TINT: RgbVec3 = { r: 1.5, g: 1.64, b: 1.92 };
const LIGHTNING_RIM_TINT: RgbVec3 = { r: 0.42, g: 0.68, b: 0.98 };
const LIGHTNING_SKY_SRGB: RgbVec3 = { r: 0.42, g: 0.54, b: 0.72 };
const LIGHTNING_WATER_TINT: RgbVec3 = { r: 1.18, g: 1.32, b: 1.55 };

const RAIN_VERTEX_SHADER = /* glsl */ `
attribute vec4 aRainSeed;

uniform float uTime;
uniform float uStormBlend;
uniform vec2 uFocusXZ;
uniform float uBaseY;
uniform float uSpanTiles;

varying vec2 vUv;
varying float vOverviewFade;

void main() {
  vUv = uv;
  float span = max(14.0, uSpanTiles);
  float boxXZ = clamp(span * 1.25, 32.0, 120.0);
  const float boxY = 22.0;

  vec3 fallDir = normalize(vec3(-0.24, -1.0, 0.06));
  float speed = mix(26.0, 34.0, aRainSeed.w);

  // World-anchored modular wrapping so raindrops fall in world space without sliding on camera pan
  vec3 boxSize = vec3(boxXZ, boxY, boxXZ);
  vec3 anchor = vec3(uFocusXZ.x - 0.5 * boxXZ, uBaseY - 2.0, uFocusXZ.y - 0.5 * boxXZ);
  vec3 rawWorld = vec3(aRainSeed.x * 128.0, aRainSeed.y * boxY, aRainSeed.z * 128.0) + fallDir * (uTime * speed);
  vec3 dropCenter = anchor + mod(rawWorld - anchor, boxSize);

  // Camera outward (+Z view) vector in world space works identically for Persp and Ortho cameras
  vec3 camOutWorld = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) + vec3(0.0, 0.0, 0.0001));
  vec3 upAxis = -fallDir;
  vec3 sideAxis = normalize(cross(camOutWorld, upAxis) + vec3(0.0001, 0.0, 0.0));

  float widthScale = clamp(span / 28.0, 0.85, 2.6);
  float lengthScale = clamp(span / 28.0, 0.85, 2.2);
  float dropWidth = 0.036 * widthScale;
  float dropLength = (0.98 + 0.34 * aRainSeed.w) * 1.15 * lengthScale;

  vOverviewFade = 1.0 - 0.88 * smoothstep(160.0, 235.0, span);

  vec3 worldPos = dropCenter + sideAxis * (position.x * dropWidth) + upAxis * (position.y * dropLength);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const RAIN_FRAGMENT_SHADER = /* glsl */ `
uniform float uStormBlend;
uniform float uLightningFlash;

varying vec2 vUv;
varying float vOverviewFade;

void main() {
  float across = abs(vUv.x * 2.0 - 1.0);
  float edgeMask = 1.0 - smoothstep(0.52, 1.0, across);
  float headTaper = smoothstep(0.0, 0.16, vUv.y);
  float tailTaper = 1.0 - smoothstep(0.32, 1.0, vUv.y);

  float alpha = edgeMask * headTaper * tailTaper * (0.52 + 0.18 * uLightningFlash) * uStormBlend * vOverviewFade;
  if (alpha < 0.01) {
    discard;
  }

  vec3 streakColor = mix(vec3(0.78, 0.90, 0.98), vec3(0.96, 0.99, 1.0), clamp(uLightningFlash, 0.0, 1.0));
  gl_FragColor = vec4(streakColor, alpha);
}
`;

const SPLASH_VERTEX_SHADER = /* glsl */ `
attribute vec4 aSplashSeed;

uniform float uTime;
uniform vec2 uFocusXZ;
uniform float uSpanTiles;
uniform vec2 uGridSize;
uniform sampler2D uSurfaceHeightTex;

varying vec2 vUv;
varying float vLife;
varying float vValidMask;

vec2 hashSplash2(vec2 p) {
  vec2 q = vec2(
    dot(p, vec2(127.1, 311.7)),
    dot(p, vec2(269.5, 183.3))
  );
  return fract(sin(q) * 43758.5453123);
}

void main() {
  vUv = uv;
  float t = uTime * aSplashSeed.z + aSplashSeed.w;
  float cycle = floor(t);
  float life = fract(t);
  vLife = life;

  float span = max(14.0, uSpanTiles);
  float rawBox = clamp(span * 1.25, 32.0, 112.0);
  float snappedBox = max(16.0, floor(rawBox / 4.0) * 4.0);
  vec2 snappedFocus = floor(uFocusXZ / 4.0) * 4.0;
  vec2 anchorXZ = snappedFocus - 0.5 * snappedBox;

  // Deterministic world-tile spot per (instance, cycle) so each splash stays 100% planted during its ~0.42s life
  vec2 hTile = hashSplash2(vec2(cycle * 1.73 + aSplashSeed.x * 53.0, cycle * 2.41 + aSplashSeed.y * 79.0));
  vec2 hSub = hashSplash2(vec2(aSplashSeed.x * 91.7 + cycle * 3.19, aSplashSeed.y * 47.3 + cycle * 1.37));
  vec2 rawWorldTile = floor(hTile * 256.0);
  vec2 tileOrigin = anchorXZ + mod(rawWorldTile - anchorXZ, snappedBox);
  vec2 splashXZ = floor(tileOrigin) + vec2(0.18) + hSub * 0.64;

  vec2 inBounds = step(vec2(0.0), splashXZ) * step(splashXZ, uGridSize - vec2(0.001));
  vec2 texUv = clamp((floor(splashXZ) + 0.5) / uGridSize, vec2(0.5) / uGridSize, (uGridSize - 0.5) / uGridSize);
  vec4 encoded = texture2D(uSurfaceHeightTex, texUv);

  float normH = (encoded.r * 255.0 * 256.0 + encoded.g * 255.0) / 65535.0;
  float surfaceY = normH * 6.0 - 2.0;

  float overviewFade = 1.0 - smoothstep(135.0, 195.0, span);
  vValidMask = inBounds.x * inBounds.y * encoded.b * overviewFade;

  float zoomBoost = clamp(span / 28.0, 0.92, 1.75);
  float radius = mix(0.06, 0.38, 1.0 - (1.0 - life) * (1.0 - life)) * zoomBoost;
  float diameter = radius * 2.0;

  vec3 worldPos = vec3(
    splashXZ.x + position.x * diameter,
    surfaceY + 0.025,
    splashXZ.y + position.z * diameter
  );
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const SPLASH_FRAGMENT_SHADER = /* glsl */ `
uniform float uStormBlend;
uniform float uLightningFlash;

varying vec2 vUv;
varying float vLife;
varying float vValidMask;

void main() {
  if (vValidMask < 0.01) {
    discard;
  }

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) {
    discard;
  }

  // Crisp Wind Waker expanding hollow white-aqua cel droplet ring (abs(r - 0.78) < 0.16)
  float ringBand = 1.0 - smoothstep(0.10, 0.16, abs(r - 0.78));
  float fade = 1.0 - smoothstep(0.55, 1.0, vLife);
  float alpha = ringBand * fade * 0.72 * uStormBlend * vValidMask;
  if (alpha < 0.01) {
    discard;
  }

  vec3 ringColor = mix(vec3(0.80, 0.94, 1.0), vec3(0.98, 1.0, 1.0), clamp(uLightningFlash, 0.0, 1.0));
  gl_FragColor = vec4(ringColor, alpha);
}
`;

const BOLT_VERTEX_SHADER = /* glsl */ `
attribute float aBoltTipFade;

varying vec2 vUv;
varying float vTipFade;

void main() {
  vUv = uv;
  vTipFade = aBoltTipFade;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BOLT_FRAGMENT_SHADER = /* glsl */ `
uniform float uLightningFlash;

varying vec2 vUv;
varying float vTipFade;

void main() {
  float d = abs(vUv.x * 2.0 - 1.0);
  // Bright cyan-white jagged cel core + outer additive electric-blue halo in 1 draw call
  float core = 1.0 - smoothstep(0.18, 0.28, d);
  float halo = (1.0 - smoothstep(0.16, 1.0, d)) * 0.68;
  float intensity = clamp(core + halo, 0.0, 1.0) * vTipFade * clamp(uLightningFlash * 1.15, 0.0, 1.0);
  if (intensity < 0.01) {
    discard;
  }

  vec3 boltColor = mix(vec3(0.24, 0.62, 1.0), vec3(0.95, 0.99, 1.0), core);
  gl_FragColor = vec4(boltColor * intensity, intensity);
}
`;

function clamp(val: number, lo: number, hi: number): number {
  if (val < lo) return lo;
  if (val > hi) return hi;
  return val;
}

function clamp01(val: number): number {
  return clamp(val, 0, 1);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: RgbVec3, b: RgbVec3, t: number): RgbVec3 {
  return {
    r: lerp(a.r, b.r, t),
    g: lerp(a.g, b.g, t),
    b: lerp(a.b, b.b, t),
  };
}

function scaleRgb(c: RgbVec3, s: number): RgbVec3 {
  return {
    r: c.r * s,
    g: c.g * s,
    b: c.b * s,
  };
}

function maxRgbDiff(a: RgbVec3, b: RgbVec3): number {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
}

function hash01(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function nextStrikeIntervalSec(strikeCount: number): number {
  return 5.5 + 3.0 * hash01(strikeCount * 19.37 + 7.13);
}

/**
 * Evaluates the crisp 280ms 2-pulse Wind Waker thunderclap flash envelope:
 * - 0..55ms:   ramps 0 -> 1.0
 * - 55..105ms: dips 1.0 -> 0.22
 * - 105..165ms: secondary re-strike 0.22 -> 0.90
 * - 165..280ms: crisp decay 0.90 -> 0.0
 */
export function evaluateLightningFlashEnvelope(strikeElapsedSec: number): number {
  if (strikeElapsedSec < 0 || strikeElapsedSec >= LIGHTNING_ENVELOPE_DURATION_SEC) {
    return 0;
  }
  if (strikeElapsedSec < 0.055) {
    return clamp01(strikeElapsedSec / 0.055);
  }
  if (strikeElapsedSec < 0.105) {
    return lerp(1.0, 0.22, (strikeElapsedSec - 0.055) / 0.05);
  }
  if (strikeElapsedSec < 0.165) {
    return lerp(0.22, 0.9, (strikeElapsedSec - 0.105) / 0.06);
  }
  const decayT = smoothstep(0.165, LIGHTNING_ENVELOPE_DURATION_SEC, strikeElapsedSec);
  return 0.9 * (1.0 - decayT);
}

/**
 * Encodes `(max(groundY, waterY) + 2.0) / 6.0` into a 16-bit RG UnsignedByte DataTexture
 * (`R` = high byte, `G` = fractional low byte -> < 0.1 mm precision, `B` = non-chasm mask).
 */
export function buildSurfaceHeightTexture(heightfield: BramblesHeightfield): THREE.DataTexture {
  const { width, height, cells } = heightfield;
  const total = width * height;
  const data = new Uint8Array(total * 4);

  for (let i = 0; i < total; i++) {
    const cell = cells[i];
    let surfaceY = 0;
    let validByte = 255;

    if (cell) {
      const groundY = cell.rampDir !== 'none' ? 0.5 * (cell.yTop + cell.yRampLow) : cell.yTop;
      surfaceY = cell.waterKind !== 'none' ? Math.max(groundY, cell.waterY) : groundY;
      if (cell.char === '^') {
        validByte = 0;
      }
    }

    const norm01 = clamp01((surfaceY + 2.0) / 6.0);
    const quant16 = Math.round(norm01 * 65535);
    const base = i * 4;
    data[base] = (quant16 >> 8) & 0xff;
    data[base + 1] = quant16 & 0xff;
    data[base + 2] = validByte;
    data[base + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

interface BoltPolylineNode {
  x: number;
  y: number;
  halfWidth: number;
  tipFade: number;
}

function appendBoltRibbonChain(
  nodes: readonly BoltPolylineNode[],
  positions: number[],
  uvs: number[],
  tipFades: number[],
  indices: number[],
): void {
  if (nodes.length < 2) {
    return;
  }

  const baseVertex = positions.length / 3;
  for (let i = 0; i < nodes.length; i++) {
    const curr = nodes[i];
    if (!curr) {
      continue;
    }
    const prev = nodes[Math.max(0, i - 1)] ?? curr;
    const next = nodes[Math.min(nodes.length - 1, i + 1)] ?? curr;
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    tx /= tLen;
    ty /= tLen;

    // 2D perpendicular in bolt-local XY plane
    const nx = -ty;
    const ny = tx;

    positions.push(
      curr.x - nx * curr.halfWidth,
      curr.y - ny * curr.halfWidth,
      0,
      curr.x + nx * curr.halfWidth,
      curr.y + ny * curr.halfWidth,
      0,
    );
    uvs.push(0, i / (nodes.length - 1), 1, i / (nodes.length - 1));
    tipFades.push(curr.tipFade, curr.tipFade);
  }

  const segCount = nodes.length - 1;
  for (let s = 0; s < segCount; s++) {
    const v0 = baseVertex + s * 2;
    indices.push(v0, v0 + 2, v0 + 3, v0, v0 + 3, v0 + 1);
  }
}

/**
 * Pre-builds a 48-triangle jagged forked 3D Wind Waker lightning bolt geometry
 * (14-segment trunk = 28 tris + two 5-segment side forks = 20 tris -> 48 tris total)
 * spanning y = 24 down to y = 0.
 */
function buildForkedLightningBoltGeometry(): THREE.BufferGeometry {
  const trunkNodes: readonly BoltPolylineNode[] = [
    { x: 0.25, y: 24.0, halfWidth: 0.95, tipFade: 0.85 },
    { x: -0.42, y: 22.1, halfWidth: 0.92, tipFade: 1.0 },
    { x: 0.55, y: 20.3, halfWidth: 0.9, tipFade: 1.0 },
    { x: -0.35, y: 18.5, halfWidth: 0.88, tipFade: 1.0 },
    { x: -0.95, y: 16.8, halfWidth: 0.85, tipFade: 1.0 },
    { x: 0.38, y: 15.0, halfWidth: 0.82, tipFade: 1.0 },
    { x: -0.28, y: 13.3, halfWidth: 0.78, tipFade: 1.0 },
    { x: 0.76, y: 11.5, halfWidth: 0.75, tipFade: 1.0 },
    { x: -0.18, y: 9.8, halfWidth: 0.72, tipFade: 1.0 },
    { x: -0.78, y: 8.1, halfWidth: 0.68, tipFade: 1.0 },
    { x: 0.34, y: 6.4, halfWidth: 0.64, tipFade: 1.0 },
    { x: -0.44, y: 4.7, halfWidth: 0.6, tipFade: 1.0 },
    { x: 0.28, y: 3.0, halfWidth: 0.56, tipFade: 1.0 },
    { x: -0.18, y: 1.4, halfWidth: 0.5, tipFade: 0.95 },
    { x: 0.0, y: 0.0, halfWidth: 0.42, tipFade: 0.9 },
  ];

  const upperLeftBranch: readonly BoltPolylineNode[] = [
    { x: -0.95, y: 16.8, halfWidth: 0.54, tipFade: 0.95 },
    { x: -1.85, y: 15.2, halfWidth: 0.46, tipFade: 0.9 },
    { x: -1.42, y: 13.8, halfWidth: 0.38, tipFade: 0.8 },
    { x: -2.45, y: 12.1, halfWidth: 0.3, tipFade: 0.65 },
    { x: -2.15, y: 10.6, halfWidth: 0.22, tipFade: 0.42 },
    { x: -2.95, y: 9.1, halfWidth: 0.14, tipFade: 0.12 },
  ];

  const lowerRightBranch: readonly BoltPolylineNode[] = [
    { x: 0.76, y: 11.5, halfWidth: 0.5, tipFade: 0.95 },
    { x: 1.68, y: 10.1, halfWidth: 0.42, tipFade: 0.88 },
    { x: 1.32, y: 8.7, halfWidth: 0.34, tipFade: 0.76 },
    { x: 2.28, y: 7.3, halfWidth: 0.26, tipFade: 0.58 },
    { x: 1.98, y: 5.9, halfWidth: 0.18, tipFade: 0.36 },
    { x: 2.65, y: 4.6, halfWidth: 0.12, tipFade: 0.1 },
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const tipFades: number[] = [];
  const indices: number[] = [];

  appendBoltRibbonChain(trunkNodes, positions, uvs, tipFades, indices);
  appendBoltRibbonChain(upperLeftBranch, positions, uvs, tipFades, indices);
  appendBoltRibbonChain(lowerRightBranch, positions, uvs, tipFades, indices);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aBoltTipFade', new THREE.Float32BufferAttribute(tipFades, 1));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function cloneDayNightSample(base: DayNightSample): DayNightSample {
  return {
    timeHours: base.timeHours,
    phaseLabel: base.phaseLabel,
    activeBody: base.activeBody,
    azimuthDeg: base.azimuthDeg,
    elevationDeg: base.elevationDeg,
    lightDir: { ...base.lightDir },
    celSunTint: { ...base.celSunTint },
    celShadowTint: { ...base.celShadowTint },
    celRimTint: { ...base.celRimTint },
    skyBgSrgb: { ...base.skyBgSrgb },
    waterTint: { ...base.waterTint },
    pointGlowScale: base.pointGlowScale,
    sunbeamIntensity: base.sunbeamIntensity,
    contactShadowOpacity: base.contactShadowOpacity,
    pbrSunColorSrgb: { ...base.pbrSunColorSrgb },
    pbrSunIntensity: base.pbrSunIntensity,
    pbrHemiSkySrgb: { ...base.pbrHemiSkySrgb },
    pbrHemiGroundSrgb: { ...base.pbrHemiGroundSrgb },
    pbrHemiIntensity: base.pbrHemiIntensity,
    pbrAmbientSrgb: { ...base.pbrAmbientSrgb },
    pbrAmbientIntensity: base.pbrAmbientIntensity,
  };
}

function modulateDayNightForWeather(
  base: DayNightSample,
  stormBlend: number,
  lightningFlash: number,
  lightningDir: { x: number; y: number; z: number },
): DayNightSample {
  if (stormBlend <= 0 && lightningFlash <= 0.005) {
    return cloneDayNightSample(base);
  }

  const s = smoothstep(0, 1, stormBlend);
  const baseSunLuma =
    0.299 * base.celSunTint.r + 0.587 * base.celSunTint.g + 0.114 * base.celSunTint.b;
  const dayFactor = smoothstep(0.36, 0.9, baseSunLuma);

  const rawStormSun = lerpRgb(NIGHT_STORM_SUN_TINT, DAY_STORM_SUN_TINT, dayFactor);
  const rawStormShadow = lerpRgb(NIGHT_STORM_SHADOW_TINT, DAY_STORM_SHADOW_TINT, dayFactor);
  const stormRimTarget = lerpRgb(NIGHT_STORM_RIM_TINT, DAY_STORM_RIM_TINT, dayFactor);
  const stormSkyTarget = lerpRgb(NIGHT_STORM_SKY_SRGB, DAY_STORM_SKY_SRGB, dayFactor);
  const stormWaterTarget = lerpRgb(NIGHT_STORM_WATER_TINT, DAY_STORM_WATER_TINT, dayFactor);

  // Preserve 06:00 & 18:00 horizon convergence so sun<->moon flips never pop even mid-storm
  const baseBandSep = maxRgbDiff(base.celSunTint, base.celShadowTint);
  const horizonContrast = smoothstep(0.0, 0.12, baseBandSep);
  const unifiedStormMid = lerpRgb(rawStormShadow, rawStormSun, 0.5);
  const stormSunTarget = lerpRgb(unifiedStormMid, rawStormSun, horizonContrast);
  const stormShadowTarget = lerpRgb(unifiedStormMid, rawStormShadow, horizonContrast);

  let celSunTint = lerpRgb(base.celSunTint, stormSunTarget, s * 0.88);
  let celShadowTint = lerpRgb(base.celShadowTint, stormShadowTarget, s * 0.88);
  let celRimTint = lerpRgb(base.celRimTint, scaleRgb(stormRimTarget, horizonContrast), s * 0.85);
  let skyBgSrgb = lerpRgb(base.skyBgSrgb, stormSkyTarget, s * 0.88);
  let waterTint = lerpRgb(base.waterTint, stormWaterTarget, s * 0.84);

  const pointGlowScale = base.pointGlowScale * lerp(1.0, 1.38, s);
  let sunbeamIntensity = base.sunbeamIntensity * lerp(1.0, 0.3, s);
  let contactShadowOpacity = base.contactShadowOpacity * lerp(1.0, 0.74, s);

  let pbrSunColorSrgb = lerpRgb(base.pbrSunColorSrgb, { r: 0.66, g: 0.76, b: 0.92 }, s * 0.82);
  let pbrSunIntensity = base.pbrSunIntensity * lerp(1.0, 0.58, s);
  const pbrHemiSkySrgb = lerpRgb(base.pbrHemiSkySrgb, { r: 0.36, g: 0.46, b: 0.66 }, s * 0.8);
  const pbrHemiGroundSrgb = lerpRgb(base.pbrHemiGroundSrgb, { r: 0.2, g: 0.26, b: 0.38 }, s * 0.8);
  const pbrHemiIntensity = base.pbrHemiIntensity * lerp(1.0, 0.78, s);
  const pbrAmbientSrgb = lerpRgb(base.pbrAmbientSrgb, { r: 0.42, g: 0.52, b: 0.74 }, s * 0.8);
  const pbrAmbientIntensity = base.pbrAmbientIntensity * lerp(1.0, 0.76, s);

  let lightDir = { ...base.lightDir };
  let azimuthDeg = base.azimuthDeg;
  let elevationDeg = base.elevationDeg;

  if (lightningFlash > 0.005) {
    const flash = clamp01(lightningFlash);
    const dirWeight = smoothstep(0.05, 0.35, flash);

    const lx = lerp(base.lightDir.x, lightningDir.x, dirWeight);
    const ly = lerp(base.lightDir.y, lightningDir.y, dirWeight);
    const lz = lerp(base.lightDir.z, lightningDir.z, dirWeight);
    const lLen = Math.hypot(lx, ly, lz) || 1.0;
    lightDir = { x: lx / lLen, y: ly / lLen, z: lz / lLen };

    const radToDeg = 180 / Math.PI;
    elevationDeg = Math.asin(clamp(lightDir.y, -1, 1)) * radToDeg;
    azimuthDeg = Math.atan2(lightDir.x, lightDir.z) * radToDeg;

    celSunTint = lerpRgb(celSunTint, LIGHTNING_SUN_TINT, flash);
    celShadowTint = scaleRgb(celShadowTint, lerp(1.0, 0.75, flash));
    celRimTint = lerpRgb(celRimTint, LIGHTNING_RIM_TINT, flash * 0.85);
    skyBgSrgb = lerpRgb(skyBgSrgb, LIGHTNING_SKY_SRGB, flash);
    waterTint = lerpRgb(waterTint, LIGHTNING_WATER_TINT, flash * 0.75);
    contactShadowOpacity = lerp(contactShadowOpacity, 0.24, flash);
    sunbeamIntensity = lerp(sunbeamIntensity, Math.max(sunbeamIntensity, 0.55), flash * 0.5);

    pbrSunColorSrgb = lerpRgb(pbrSunColorSrgb, { r: 0.84, g: 0.92, b: 1.0 }, flash);
    pbrSunIntensity = lerp(pbrSunIntensity, 2.85, flash);
  }

  return {
    timeHours: base.timeHours,
    phaseLabel: base.phaseLabel,
    activeBody: base.activeBody,
    azimuthDeg,
    elevationDeg,
    lightDir,
    celSunTint,
    celShadowTint,
    celRimTint,
    skyBgSrgb,
    waterTint,
    pointGlowScale,
    sunbeamIntensity,
    contactShadowOpacity,
    pbrSunColorSrgb,
    pbrSunIntensity,
    pbrHemiSkySrgb,
    pbrHemiGroundSrgb,
    pbrHemiIntensity,
    pbrAmbientSrgb,
    pbrAmbientIntensity,
  };
}

export function createBramblesWeatherSystem(heightfield: BramblesHeightfield): WeatherSystemHandle {
  const group = new THREE.Group();
  group.name = 'BramblesWeatherGroup';

  const identityMatrix = new THREE.Matrix4();

  // 1. 1-Draw-Call GPU Wind-Slanted Cel Rain (960 x 2-tri ribbons = 1,920 tris)
  const rainGeo = new THREE.PlaneGeometry(1, 1);
  const rainSeeds = new Float32Array(RAIN_INSTANCE_COUNT * 4);
  for (let i = 0; i < RAIN_INSTANCE_COUNT; i++) {
    const base = i * 4;
    // Stratified Halton-like low-discrepancy seeds so raindrops fill the camera volume evenly
    rainSeeds[base] = (i * 0.61803398875 + hash01(i * 3.1 + 0.7) * 0.08) % 1;
    rainSeeds[base + 1] = (i * 0.32471795724 + hash01(i * 5.3 + 1.9) * 0.08) % 1;
    rainSeeds[base + 2] = (i * 0.75487766625 + hash01(i * 7.7 + 2.3) * 0.08) % 1;
    rainSeeds[base + 3] = hash01(i * 11.13 + 4.17);
  }
  rainGeo.setAttribute('aRainSeed', new THREE.InstancedBufferAttribute(rainSeeds, 4));

  const rainUniforms = {
    uTime: { value: 0 },
    uStormBlend: { value: 0 },
    uLightningFlash: { value: 0 },
    uFocusXZ: { value: new THREE.Vector2(heightfield.width * 0.5, heightfield.height * 0.5) },
    uBaseY: { value: 0 },
    uSpanTiles: { value: 26 },
  };

  const rainMat = new THREE.ShaderMaterial({
    uniforms: rainUniforms,
    vertexShader: RAIN_VERTEX_SHADER,
    fragmentShader: RAIN_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
  });

  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_INSTANCE_COUNT);
  rainMesh.name = 'BramblesRainInstancedMesh';
  for (let i = 0; i < RAIN_INSTANCE_COUNT; i++) {
    rainMesh.setMatrixAt(i, identityMatrix);
  }
  rainMesh.instanceMatrix.needsUpdate = true;
  rainMesh.frustumCulled = false;
  rainMesh.castShadow = false;
  rainMesh.receiveShadow = false;
  rainMesh.renderOrder = 4;
  rainMesh.visible = false;
  group.add(rainMesh);

  // 2. 1-Draw-Call GPU Ground & Water Cel Splash Rings (280 x 2-tri flat quads = 560 tris)
  const surfaceHeightTex = buildSurfaceHeightTexture(heightfield);
  const splashGeo = new THREE.PlaneGeometry(1, 1);
  splashGeo.rotateX(-Math.PI / 2);

  const splashSeeds = new Float32Array(SPLASH_INSTANCE_COUNT * 4);
  for (let i = 0; i < SPLASH_INSTANCE_COUNT; i++) {
    const base = i * 4;
    splashSeeds[base] = (i * 0.61803398875 + 0.13) % 1;
    splashSeeds[base + 1] = (i * 0.75487766625 + 0.29) % 1;
    // ~0.42s average splash lifetime (rate ~ 2.15..2.65 cycles/sec)
    splashSeeds[base + 2] = 2.15 + 0.5 * hash01(i * 13.7 + 3.1);
    splashSeeds[base + 3] = (i / SPLASH_INSTANCE_COUNT + hash01(i * 17.9 + 5.7) * 0.15) % 1;
  }
  splashGeo.setAttribute('aSplashSeed', new THREE.InstancedBufferAttribute(splashSeeds, 4));

  const splashUniforms = {
    uTime: { value: 0 },
    uStormBlend: { value: 0 },
    uLightningFlash: { value: 0 },
    uFocusXZ: { value: new THREE.Vector2(heightfield.width * 0.5, heightfield.height * 0.5) },
    uSpanTiles: { value: 26 },
    uGridSize: { value: new THREE.Vector2(heightfield.width, heightfield.height) },
    uSurfaceHeightTex: { value: surfaceHeightTex },
  };

  const splashMat = new THREE.ShaderMaterial({
    uniforms: splashUniforms,
    vertexShader: SPLASH_VERTEX_SHADER,
    fragmentShader: SPLASH_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
  });

  const splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, SPLASH_INSTANCE_COUNT);
  splashMesh.name = 'BramblesRainSplashesMesh';
  for (let i = 0; i < SPLASH_INSTANCE_COUNT; i++) {
    splashMesh.setMatrixAt(i, identityMatrix);
  }
  splashMesh.instanceMatrix.needsUpdate = true;
  splashMesh.frustumCulled = false;
  splashMesh.castShadow = false;
  splashMesh.receiveShadow = false;
  splashMesh.renderOrder = 3;
  splashMesh.visible = false;
  group.add(splashMesh);

  // 3. 48-Tri Jagged Forked 3D Cel Lightning Bolt (Core + Additive Electric-Blue Halo in 1 Mesh)
  const boltGeo = buildForkedLightningBoltGeometry();
  const boltUniforms = {
    uLightningFlash: { value: 0 },
  };
  const boltMat = new THREE.ShaderMaterial({
    uniforms: boltUniforms,
    vertexShader: BOLT_VERTEX_SHADER,
    fragmentShader: BOLT_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
  });

  const boltMesh = new THREE.Mesh(boltGeo, boltMat);
  boltMesh.name = 'BramblesLightningBoltMesh';
  boltMesh.frustumCulled = false;
  boltMesh.castShadow = false;
  boltMesh.receiveShadow = false;
  boltMesh.renderOrder = 5;
  boltMesh.visible = false;
  group.add(boltMesh);

  let mode: WeatherMode = 'clear';
  let stormBlend = 0;
  let strikeCount = 0;
  let nextBoltInSec = nextStrikeIntervalSec(0);
  let activeStrikeElapsedSec = -1;
  let pendingManualStrike = false;

  const defaultDirLen = Math.hypot(-0.18, 0.68, -0.71);
  let lightningDir = {
    x: -0.18 / defaultDirLen,
    y: 0.68 / defaultDirLen,
    z: -0.71 / defaultDirLen,
  };

  const spawnLightningBolt = (targetX: number, targetZ: number, spanTiles: number): void => {
    const strikeHash = hash01(strikeCount * 31.7 + 11.3);
    const zOffset = clamp(spanTiles * 0.42, 12, 48);
    const xSpread = clamp(spanTiles * 0.85, 18, 70);

    const boltX = targetX + (strikeHash - 0.5) * xSpread;
    const boltZ = targetZ - zOffset;
    const clampedLx = clamp(boltX, 0, Math.max(0, heightfield.width - 1));
    const clampedLz = clamp(boltZ, 0, Math.max(0, heightfield.height - 1));
    const boltGroundY = Math.max(-0.22, heightfield.groundYAt(clampedLx, clampedLz));

    boltMesh.position.set(boltX, boltGroundY, boltZ);
    boltMesh.rotation.y = Math.atan2(targetX - boltX, targetZ - boltZ);
    const boltScale = clamp(spanTiles / 28.0, 0.9, 2.1);
    boltMesh.scale.set(boltScale, 1.0, boltScale);

    const dx = boltX - targetX;
    const dy = 18.0;
    const dz = boltZ - targetZ;
    const dLen = Math.hypot(dx, dy, dz) || 1.0;
    lightningDir = {
      x: dx / dLen,
      y: dy / dLen,
      z: dz / dLen,
    };

    strikeCount += 1;
    nextBoltInSec = nextStrikeIntervalSec(strikeCount);
  };

  return {
    group,
    setMode(nextMode: WeatherMode, instant = false): void {
      mode = nextMode;
      if (instant) {
        stormBlend = mode === 'storm' ? 1 : 0;
        if (mode === 'clear') {
          activeStrikeElapsedSec = -1;
          pendingManualStrike = false;
          rainMesh.visible = false;
          splashMesh.visible = false;
          boltMesh.visible = false;
        } else {
          rainMesh.visible = true;
          splashMesh.visible = true;
        }
      } else if (mode === 'clear') {
        pendingManualStrike = false;
      }
    },
    getMode(): WeatherMode {
      return mode;
    },
    triggerLightning(): void {
      pendingManualStrike = true;
      nextBoltInSec = 0;
    },
    evaluate(
      dtSec: number,
      elapsedSec: number,
      baseDayNight: DayNightSample,
      targetX: number,
      targetZ: number,
      spanTiles: number,
    ): WeatherLightingState {
      const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
      const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;
      const safeSpan = Number.isFinite(spanTiles) && spanTiles > 0 ? spanTiles : 26;

      // 1. Smooth ~0.75s transition into/out of storm
      const targetBlend = mode === 'storm' ? 1 : 0;
      if (safeDt > 0 && stormBlend !== targetBlend) {
        const step = safeDt / STORM_TRANSITION_SECONDS;
        if (stormBlend < targetBlend) {
          stormBlend = Math.min(targetBlend, stormBlend + step);
        } else {
          stormBlend = Math.max(targetBlend, stormBlend - step);
        }
      }

      // 2. Countdown storm lightning timer or fire immediate manual bolt
      if (pendingManualStrike) {
        pendingManualStrike = false;
        spawnLightningBolt(targetX, targetZ, safeSpan);
        activeStrikeElapsedSec = safeDt;
      } else if (activeStrikeElapsedSec >= 0) {
        activeStrikeElapsedSec += safeDt;
        if (activeStrikeElapsedSec >= LIGHTNING_ENVELOPE_DURATION_SEC) {
          activeStrikeElapsedSec = -1;
        }
      } else if (mode === 'storm' && stormBlend > 0.35 && safeDt > 0) {
        nextBoltInSec -= safeDt;
        if (nextBoltInSec <= 0) {
          spawnLightningBolt(targetX, targetZ, safeSpan);
          activeStrikeElapsedSec = Math.min(safeDt, 0.02);
        }
      }

      const lightningFlash =
        activeStrikeElapsedSec >= 0 ? evaluateLightningFlashEnvelope(activeStrikeElapsedSec) : 0;

      // 3. Update GPU uniforms & mesh visibility (zero per-particle CPU loops!)
      const clampedLx = clamp(targetX, 0, Math.max(0, heightfield.width - 1));
      const clampedLz = clamp(targetZ, 0, Math.max(0, heightfield.height - 1));
      const focusGroundY = Math.max(-0.22, heightfield.groundYAt(clampedLx, clampedLz));

      rainUniforms.uTime.value = safeElapsed;
      rainUniforms.uStormBlend.value = stormBlend;
      rainUniforms.uLightningFlash.value = lightningFlash;
      rainUniforms.uFocusXZ.value.set(targetX, targetZ);
      rainUniforms.uBaseY.value = focusGroundY;
      rainUniforms.uSpanTiles.value = safeSpan;

      splashUniforms.uTime.value = safeElapsed;
      splashUniforms.uStormBlend.value = stormBlend;
      splashUniforms.uLightningFlash.value = lightningFlash;
      splashUniforms.uFocusXZ.value.set(targetX, targetZ);
      splashUniforms.uSpanTiles.value = safeSpan;

      boltUniforms.uLightningFlash.value = lightningFlash;

      const rainActive = stormBlend > 0.01;
      rainMesh.visible = rainActive;
      splashMesh.visible = rainActive;
      boltMesh.visible = lightningFlash > 0.02;

      const stormEase = smoothstep(0, 1, stormBlend);
      const windStrength = lerp(CALM_WIND_STRENGTH, STORM_WIND_STRENGTH, stormEase);
      const waterSpeedScale = lerp(CLEAR_WATER_SPEED_SCALE, STORM_WATER_SPEED_SCALE, stormEase);

      const effectiveDayNight = modulateDayNightForWeather(
        baseDayNight,
        stormBlend,
        lightningFlash,
        lightningDir,
      );

      return {
        mode,
        stormBlend,
        lightningFlash,
        lightningDir: { ...lightningDir },
        windStrength,
        waterSpeedScale,
        effectiveDayNight,
      };
    },
    dispose(): void {
      rainGeo.dispose();
      rainMat.dispose();
      splashGeo.dispose();
      splashMat.dispose();
      surfaceHeightTex.dispose();
      boltGeo.dispose();
      boltMat.dispose();
    },
  };
}
