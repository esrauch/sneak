import * as THREE from 'three';
import type { DayNightSample, RgbVec3 } from './dayNight';
import type { BramblesHeightfield } from './types';

export type WeatherMode = 'clear' | 'storm' | 'snow';

export interface WeatherLightingState {
  mode: WeatherMode;
  /** Smooth 0..1 transition blend into storm overcast/rain (~0.75s linear ramp). */
  stormBlend: number;
  /** Smooth 0..1 transition blend into winter blizzard snowfall (~0.85s linear ramp). */
  snowBlend: number;
  /** 0..1 winter snowcap accumulation (builds over 1.8s in snow, melts over 1.4s otherwise). */
  snowCover: number;
  /** 0..1 double-pulse lightning flash intensity during a strike. */
  lightningFlash: number;
  /** Unit vector pointing toward the active lightning strike when flashing. */
  lightningDir: { x: number; y: number; z: number };
  /** Wind sway amplitude for billboards (0.018 calm -> 0.115 snow -> 0.14 storm). */
  windStrength: number;
  /** Water animation speed multiplier (0.58 snow -> 1.0 clear -> 1.65 storm). */
  waterSpeedScale: number;
  /** Weather-modulated DayNightSample (storm overcast / winter snow + lightning flash). */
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
const SNOW_INSTANCE_COUNT = 920;
const SNOW_SWIRL_INSTANCE_COUNT = 240;

const STORM_TRANSITION_SECONDS = 0.75;
const SNOW_TRANSITION_SECONDS = 0.85;
const SNOW_COVER_BUILD_SECONDS = 1.8;
const SNOW_COVER_MELT_SECONDS = 1.4;

const CALM_WIND_STRENGTH = 0.018;
const STORM_WIND_STRENGTH = 0.14;
const SNOW_WIND_STRENGTH = 0.115;

const CLEAR_WATER_SPEED_SCALE = 1.0;
const STORM_WATER_SPEED_SCALE = 1.65;
const SNOW_WATER_SPEED_SCALE = 0.58;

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

const DAY_SNOW_SUN_TINT: RgbVec3 = { r: 0.86, g: 0.92, b: 1.02 };
const DAY_SNOW_SHADOW_TINT: RgbVec3 = { r: 0.44, g: 0.55, b: 0.74 };
const DAY_SNOW_RIM_TINT: RgbVec3 = { r: 0.22, g: 0.32, b: 0.44 };
const DAY_SNOW_SKY_SRGB: RgbVec3 = { r: 0.32, g: 0.41, b: 0.54 };
const DAY_SNOW_WATER_TINT: RgbVec3 = { r: 0.72, g: 0.85, b: 0.98 };

const SUNSET_SNOW_SUN_TINT: RgbVec3 = { r: 1.02, g: 0.82, b: 0.76 };
const SUNSET_SNOW_SHADOW_TINT: RgbVec3 = { r: 0.46, g: 0.47, b: 0.7 };
const SUNSET_SNOW_RIM_TINT: RgbVec3 = { r: 0.28, g: 0.22, b: 0.26 };
const SUNSET_SNOW_SKY_SRGB: RgbVec3 = { r: 0.39, g: 0.32, b: 0.46 };
const SUNSET_SNOW_WATER_TINT: RgbVec3 = { r: 0.92, g: 0.82, b: 0.84 };

const NIGHT_SNOW_SUN_TINT: RgbVec3 = { r: 0.32, g: 0.45, b: 0.72 };
const NIGHT_SNOW_SHADOW_TINT: RgbVec3 = { r: 0.16, g: 0.25, b: 0.48 };
const NIGHT_SNOW_RIM_TINT: RgbVec3 = { r: 0.1, g: 0.18, b: 0.32 };
const NIGHT_SNOW_SKY_SRGB: RgbVec3 = { r: 0.045, g: 0.075, b: 0.17 };
const NIGHT_SNOW_WATER_TINT: RgbVec3 = { r: 0.26, g: 0.39, b: 0.64 };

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

const SNOW_VERTEX_SHADER = /* glsl */ `
attribute vec4 aSnowSeed;

uniform float uTime;
uniform vec2 uFocusXZ;
uniform float uBaseY;
uniform float uSpanTiles;

varying vec2 vUv;
varying float vOverviewFade;
varying float vFlakeKind;

void main() {
  vUv = uv;
  vFlakeKind = aSnowSeed.w;

  float span = max(14.0, uSpanTiles);
  float boxXZ = clamp(span * 1.25, 32.0, 120.0);
  const float boxY = 22.0;

  vec3 fallDir = normalize(vec3(-0.46, -1.0, 0.14));
  float speed = mix(4.2, 8.2, aSnowSeed.w);

  // Multi-frequency 3D turbulent blizzard swirl & flutter
  float phaseA = aSnowSeed.x * 6.2831853 + aSnowSeed.z * 11.3;
  float phaseB = aSnowSeed.y * 6.2831853 + aSnowSeed.w * 17.7;
  float flutterFreq = mix(1.35, 2.65, aSnowSeed.z);
  vec3 gustSwirl = vec3(
    sin(uTime * flutterFreq + phaseA) * 0.62 + cos(uTime * 0.78 + phaseB) * 0.44,
    sin(uTime * (flutterFreq * 0.85) + phaseB) * 0.22,
    cos(uTime * (flutterFreq * 1.12) + phaseA) * 0.54 + sin(uTime * 0.68 + phaseB) * 0.34
  );

  // World-anchored modular 3D box so flakes drift in world space without sliding on camera pan
  vec3 boxSize = vec3(boxXZ, boxY, boxXZ);
  vec3 anchor = vec3(uFocusXZ.x - 0.5 * boxXZ, uBaseY - 2.0, uFocusXZ.y - 0.5 * boxXZ);
  vec3 rawWorld = vec3(aSnowSeed.x * 128.0, aSnowSeed.y * boxY, aSnowSeed.z * 128.0)
    + fallDir * (uTime * speed)
    + gustSwirl;
  vec3 flakeCenter = anchor + mod(rawWorld - anchor, boxSize);

  // Camera-facing billboard basis extracted from viewMatrix (works identically in Persp and Ortho)
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

  float radius = mix(0.065, 0.145, aSnowSeed.w) * clamp(span / 28.0, 0.85, 2.3);
  float spinRate = mix(-1.4, 1.4, aSnowSeed.x);
  float angle = aSnowSeed.y * 6.2831853 + uTime * spinRate;
  float ca = cos(angle);
  float sa = sin(angle);
  vec2 localOff = position.xy * (radius * 2.0);
  vec2 rotOff = vec2(localOff.x * ca - localOff.y * sa, localOff.x * sa + localOff.y * ca);

  vOverviewFade = 1.0 - 0.88 * smoothstep(160.0, 235.0, span);

  vec3 worldPos = flakeCenter + camRight * rotOff.x + camUp * rotOff.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const SNOW_FRAGMENT_SHADER = /* glsl */ `
uniform float uSnowBlend;
uniform float uLightningFlash;
uniform vec3 uSnowTint;

varying vec2 vUv;
varying float vOverviewFade;
varying float vFlakeKind;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) {
    discard;
  }

  // 70% crisp round Wind Waker cel puffs, 30% 6-lobed star crystals (vFlakeKind > 0.7)
  float puffMask = 1.0 - smoothstep(0.48, 0.96, r);
  float starRadius = r > 0.0001 ? (r + 0.22 * cos(6.0 * atan(p.y, p.x))) : 0.0;
  float starMask = 1.0 - smoothstep(0.46, 0.92, starRadius);
  float shapeMask = vFlakeKind > 0.7 ? starMask : puffMask;

  float coreBoost = 1.0 - smoothstep(0.0, 0.52, r);
  float alpha = shapeMask * (0.82 + 0.14 * coreBoost) * uSnowBlend * vOverviewFade;
  if (alpha < 0.01) {
    discard;
  }

  vec3 tint = mix(uSnowTint, vec3(0.98, 0.99, 1.0), clamp(uLightningFlash, 0.0, 1.0));
  vec3 flakeColor = tint * (0.94 + 0.10 * coreBoost);
  gl_FragColor = vec4(flakeColor, clamp(alpha, 0.0, 1.0));
}
`;

const SNOW_SWIRL_VERTEX_SHADER = /* glsl */ `
attribute vec4 aSwirlSeed;

uniform float uTime;
uniform vec2 uFocusXZ;
uniform float uSpanTiles;
uniform vec2 uGridSize;
uniform sampler2D uSurfaceHeightTex;

varying vec2 vUv;
varying float vLife;
varying float vOverviewFade;
varying float vValidMask;

vec2 hashSwirl2(vec2 p) {
  vec2 q = vec2(
    dot(p, vec2(127.1, 311.7)),
    dot(p, vec2(269.5, 183.3))
  );
  return fract(sin(q) * 43758.5453123);
}

void main() {
  vUv = uv;
  float t = uTime * aSwirlSeed.z + aSwirlSeed.w;
  float cycle = floor(t);
  float life = fract(t);
  vLife = life;

  float span = max(14.0, uSpanTiles);
  float rawBox = clamp(span * 1.25, 32.0, 112.0);
  float snappedBox = max(16.0, floor(rawBox / 4.0) * 4.0);
  vec2 snappedFocus = floor(uFocusXZ / 4.0) * 4.0;
  vec2 anchorXZ = snappedFocus - 0.5 * snappedBox;

  vec2 hTile = hashSwirl2(vec2(cycle * 1.91 + aSwirlSeed.x * 61.0, cycle * 2.63 + aSwirlSeed.y * 83.0));
  vec2 hSub = hashSwirl2(vec2(aSwirlSeed.x * 73.1 + cycle * 2.77, aSwirlSeed.y * 59.3 + cycle * 1.49));
  vec2 rawWorldTile = floor(hTile * 256.0);
  vec2 startXZ = anchorXZ + mod(rawWorldTile - anchorXZ, snappedBox) + hSub;

  vec2 windDir2D = normalize(vec2(-0.95, 0.30));
  float travelDist = mix(3.4, 5.2, hSub.x);
  vec2 swirlXZ = startXZ + windDir2D * ((life - 0.5) * travelDist);

  vec2 inBounds = step(vec2(0.0), swirlXZ) * step(swirlXZ, uGridSize - vec2(0.001));
  vec2 texUv = clamp((floor(swirlXZ) + 0.5) / uGridSize, vec2(0.5) / uGridSize, (uGridSize - 0.5) / uGridSize);
  vec4 encoded = texture2D(uSurfaceHeightTex, texUv);

  float normH = (encoded.r * 255.0 * 256.0 + encoded.g * 255.0) / 65535.0;
  float surfaceY = normH * 6.0 - 2.0;

  // Skim 0.28..1.15 units above terrain/water surface, masked out over '^' chasms via encoded.b
  float hoverHeight = clamp(mix(0.28, 1.15, hSub.y) + 0.08 * sin(life * 3.14159265), 0.28, 1.15);
  vOverviewFade = 1.0 - smoothstep(135.0, 195.0, span);
  vValidMask = inBounds.x * inBounds.y * encoded.b;

  vec3 camOutWorld = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) + vec3(0.0, 0.0, 0.0001));
  vec3 alongAxis = normalize(vec3(windDir2D.x, 0.06, windDir2D.y));
  vec3 acrossAxis = normalize(cross(camOutWorld, alongAxis) + vec3(0.0, 0.0001, 0.0));

  float zoomScale = clamp(span / 28.0, 0.9, 1.85);
  float wispLength = mix(2.2, 3.6, hSub.x) * zoomScale;
  float wispWidth = mix(0.28, 0.44, hSub.y) * zoomScale;

  vec3 centerPos = vec3(swirlXZ.x, surfaceY + hoverHeight, swirlXZ.y);
  vec3 worldPos = centerPos + alongAxis * (position.x * wispLength) + acrossAxis * (position.y * wispWidth);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const SNOW_SWIRL_FRAGMENT_SHADER = /* glsl */ `
uniform float uSnowBlend;
uniform float uLightningFlash;
uniform vec3 uSnowTint;

varying vec2 vUv;
varying float vLife;
varying float vOverviewFade;
varying float vValidMask;

void main() {
  if (vValidMask < 0.01 || vOverviewFade < 0.01) {
    discard;
  }

  vec2 p = vUv * 2.0 - 1.0;
  float distToCurve = abs(p.y - 0.32 * sin(vUv.x * 6.28318 - vLife * 4.0));
  float endTaper = smoothstep(0.0, 0.24, vUv.x) * (1.0 - smoothstep(0.76, 1.0, vUv.x));
  float halfThickness = mix(0.08, 0.34, endTaper);
  float ribbonMask = 1.0 - smoothstep(halfThickness * 0.55, halfThickness, distToCurve);
  float lifeEnvelope = smoothstep(0.0, 0.20, vLife) * (1.0 - smoothstep(0.68, 1.0, vLife));

  float alpha = ribbonMask * endTaper * lifeEnvelope * 0.54 * uSnowBlend * vOverviewFade * vValidMask;
  if (alpha < 0.01) {
    discard;
  }

  vec3 wispColor = mix(uSnowTint, vec3(0.98, 0.99, 1.0), clamp(uLightningFlash, 0.0, 1.0));
  gl_FragColor = vec4(wispColor, clamp(alpha, 0.0, 1.0));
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
  if (t <= 0) return a;
  if (t >= 1) return b;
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
 * Derives the GPU snow/swirl tint from `effectiveDayNight`:
 * - Day: crisp porcelain-white
 * - Sunset/Dawn: warm rose-amber
 * - Night: luminous ice-blue
 */
export function deriveSnowParticleTint(effective: DayNightSample): RgbVec3 {
  const luma =
    0.299 * effective.celSunTint.r +
    0.587 * effective.celSunTint.g +
    0.114 * effective.celSunTint.b;
  const dayness = smoothstep(0.46, 0.82, luma);
  const baseTint = lerpRgb({ r: 0.58, g: 0.75, b: 0.98 }, { r: 0.95, g: 0.97, b: 1.0 }, dayness);
  const warmth = smoothstep(0.02, 0.22, effective.celSunTint.r - effective.celSunTint.b);
  return lerpRgb(baseTint, { r: 1.0, g: 0.84, b: 0.75 }, warmth * 0.85);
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
  snowBlend: number,
  lightningFlash: number,
  lightningDir: { x: number; y: number; z: number },
): DayNightSample {
  if (stormBlend <= 0 && snowBlend <= 0 && lightningFlash <= 0.005) {
    return cloneDayNightSample(base);
  }

  const s = smoothstep(0, 1, stormBlend);
  const w = smoothstep(0, 1, snowBlend);
  const weatherWeight = smoothstep(0, 1, clamp01(stormBlend + snowBlend));
  const snowShare = s + w > 1e-6 ? w / (s + w) : 0;

  const baseSunLuma =
    0.299 * base.celSunTint.r + 0.587 * base.celSunTint.g + 0.114 * base.celSunTint.b;
  const stormDayFactor = smoothstep(0.36, 0.9, baseSunLuma);
  const snowDayLinear = clamp01((baseSunLuma - 0.385) / (0.91 - 0.385));
  const snowDayFactor = lerp(snowDayLinear, smoothstep(0, 1, snowDayLinear), 0.35);
  const sunsetWarmth = smoothstep(0.14, 0.64, base.celSunTint.r - base.celSunTint.b);

  // Preserve 06:00 & 18:00 horizon convergence so sun<->moon flips never pop in storm or snow
  const baseBandSep = maxRgbDiff(base.celSunTint, base.celShadowTint);
  const horizonContrast = smoothstep(0.0, 0.12, baseBandSep);
  const snowHorizonContrast = smoothstep(0.0, 0.22, baseBandSep);

  // Storm overcast targets (full s=1 state preserves exact 0.88/0.85/0.84 overcast blend)
  const rawStormSun = lerpRgb(NIGHT_STORM_SUN_TINT, DAY_STORM_SUN_TINT, stormDayFactor);
  const rawStormShadow = lerpRgb(NIGHT_STORM_SHADOW_TINT, DAY_STORM_SHADOW_TINT, stormDayFactor);
  const stormRimTarget = lerpRgb(NIGHT_STORM_RIM_TINT, DAY_STORM_RIM_TINT, stormDayFactor);
  const stormSkyTarget = lerpRgb(NIGHT_STORM_SKY_SRGB, DAY_STORM_SKY_SRGB, stormDayFactor);
  const stormWaterTarget = lerpRgb(NIGHT_STORM_WATER_TINT, DAY_STORM_WATER_TINT, stormDayFactor);

  const unifiedStormMid = lerpRgb(rawStormShadow, rawStormSun, 0.5);
  const guardedStormSun = lerpRgb(unifiedStormMid, rawStormSun, horizonContrast);
  const guardedStormShadow = lerpRgb(unifiedStormMid, rawStormShadow, horizonContrast);

  const fullStormSun = lerpRgb(base.celSunTint, guardedStormSun, 0.88);
  const fullStormShadow = lerpRgb(base.celShadowTint, guardedStormShadow, 0.88);
  const fullStormRim = lerpRgb(base.celRimTint, scaleRgb(stormRimTarget, horizonContrast), 0.85);
  const fullStormSky = lerpRgb(base.skyBgSrgb, stormSkyTarget, 0.88);
  const fullStormWater = lerpRgb(base.waterTint, stormWaterTarget, 0.84);

  // Winter blizzard snow targets (day slate-periwinkle, sunset rose-amber, night snowy cobalt-indigo)
  const dayOrSunsetSnowSun = lerpRgb(DAY_SNOW_SUN_TINT, SUNSET_SNOW_SUN_TINT, sunsetWarmth);
  const dayOrSunsetSnowShadow = lerpRgb(
    DAY_SNOW_SHADOW_TINT,
    SUNSET_SNOW_SHADOW_TINT,
    sunsetWarmth,
  );
  const dayOrSunsetSnowRim = lerpRgb(DAY_SNOW_RIM_TINT, SUNSET_SNOW_RIM_TINT, sunsetWarmth);
  const dayOrSunsetSnowSky = lerpRgb(DAY_SNOW_SKY_SRGB, SUNSET_SNOW_SKY_SRGB, sunsetWarmth);
  const dayOrSunsetSnowWater = lerpRgb(DAY_SNOW_WATER_TINT, SUNSET_SNOW_WATER_TINT, sunsetWarmth);

  const rawSnowSun = lerpRgb(NIGHT_SNOW_SUN_TINT, dayOrSunsetSnowSun, snowDayFactor);
  const rawSnowShadow = lerpRgb(NIGHT_SNOW_SHADOW_TINT, dayOrSunsetSnowShadow, snowDayFactor);
  const snowRimTarget = lerpRgb(NIGHT_SNOW_RIM_TINT, dayOrSunsetSnowRim, snowDayFactor);
  const snowSkyTarget = lerpRgb(NIGHT_SNOW_SKY_SRGB, dayOrSunsetSnowSky, snowDayFactor);
  const snowWaterTarget = lerpRgb(NIGHT_SNOW_WATER_TINT, dayOrSunsetSnowWater, snowDayFactor);

  const unifiedSnowMid = lerpRgb(rawSnowShadow, rawSnowSun, 0.5);
  const fullSnowSun = lerpRgb(unifiedSnowMid, rawSnowSun, snowHorizonContrast);
  const fullSnowShadow = lerpRgb(unifiedSnowMid, rawSnowShadow, snowHorizonContrast);
  const fullSnowRim = scaleRgb(snowRimTarget, snowHorizonContrast);
  const fullSnowSky = snowSkyTarget;
  const fullSnowWater = snowWaterTarget;

  let celSunTint = lerpRgb(
    base.celSunTint,
    lerpRgb(fullStormSun, fullSnowSun, snowShare),
    weatherWeight,
  );
  let celShadowTint = lerpRgb(
    base.celShadowTint,
    lerpRgb(fullStormShadow, fullSnowShadow, snowShare),
    weatherWeight,
  );
  let celRimTint = lerpRgb(
    base.celRimTint,
    lerpRgb(fullStormRim, fullSnowRim, snowShare),
    weatherWeight,
  );
  let skyBgSrgb = lerpRgb(
    base.skyBgSrgb,
    lerpRgb(fullStormSky, fullSnowSky, snowShare),
    weatherWeight,
  );
  let waterTint = lerpRgb(
    base.waterTint,
    lerpRgb(fullStormWater, fullSnowWater, snowShare),
    weatherWeight,
  );

  const pointGlowScale =
    base.pointGlowScale * lerp(1.0, lerp(1.38, 1.45, snowShare), weatherWeight);
  let sunbeamIntensity =
    base.sunbeamIntensity * lerp(1.0, lerp(0.3, 0.22, snowShare), weatherWeight);
  let contactShadowOpacity =
    base.contactShadowOpacity * lerp(1.0, lerp(0.74, 0.68, snowShare), weatherWeight);

  const weatherPbrSunColor = lerpRgb(
    { r: 0.66, g: 0.76, b: 0.92 },
    { r: 0.86, g: 0.93, b: 1.0 },
    snowShare,
  );
  let pbrSunColorSrgb = lerpRgb(base.pbrSunColorSrgb, weatherPbrSunColor, weatherWeight * 0.82);
  let pbrSunIntensity =
    base.pbrSunIntensity * lerp(1.0, lerp(0.58, 0.78, snowShare), weatherWeight);

  const weatherPbrHemiSky = lerpRgb(
    { r: 0.36, g: 0.46, b: 0.66 },
    { r: 0.62, g: 0.74, b: 0.92 },
    snowShare,
  );
  const weatherPbrHemiGround = lerpRgb(
    { r: 0.2, g: 0.26, b: 0.38 },
    { r: 0.52, g: 0.6, b: 0.74 },
    snowShare,
  );
  const pbrHemiSkySrgb = lerpRgb(base.pbrHemiSkySrgb, weatherPbrHemiSky, weatherWeight * 0.8);
  const pbrHemiGroundSrgb = lerpRgb(
    base.pbrHemiGroundSrgb,
    weatherPbrHemiGround,
    weatherWeight * 0.8,
  );
  const pbrHemiIntensity =
    base.pbrHemiIntensity * lerp(1.0, lerp(0.78, 0.92, snowShare), weatherWeight);

  const weatherPbrAmbient = lerpRgb(
    { r: 0.42, g: 0.52, b: 0.74 },
    { r: 0.66, g: 0.76, b: 0.94 },
    snowShare,
  );
  const pbrAmbientSrgb = lerpRgb(base.pbrAmbientSrgb, weatherPbrAmbient, weatherWeight * 0.8);
  const pbrAmbientIntensity =
    base.pbrAmbientIntensity * lerp(1.0, lerp(0.76, 0.9, snowShare), weatherWeight);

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
  rainMesh.matrixAutoUpdate = false;
  rainMesh.updateMatrix();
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
  splashMesh.matrixAutoUpdate = false;
  splashMesh.updateMatrix();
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

  // 4. 1-Draw-Call GPU Wind Waker Cel Snowflakes (920 x 2-tri billboards = 1,840 tris)
  const snowGeo = new THREE.PlaneGeometry(1, 1);
  const snowSeeds = new Float32Array(SNOW_INSTANCE_COUNT * 4);
  for (let i = 0; i < SNOW_INSTANCE_COUNT; i++) {
    const base = i * 4;
    snowSeeds[base] = (i * 0.61803398875 + hash01(i * 4.3 + 0.9) * 0.08) % 1;
    snowSeeds[base + 1] = (i * 0.32471795724 + hash01(i * 6.7 + 1.3) * 0.08) % 1;
    snowSeeds[base + 2] = (i * 0.75487766625 + hash01(i * 8.9 + 2.7) * 0.08) % 1;
    // Stratified 0..1 seed guarantees uniform 70% round cel puffs (<= 0.7) & 30% 6-lobed crystals (> 0.7)
    snowSeeds[base + 3] = (i * 0.45386127 + 0.17) % 1;
  }
  snowGeo.setAttribute('aSnowSeed', new THREE.InstancedBufferAttribute(snowSeeds, 4));

  const snowUniforms = {
    uTime: { value: 0 },
    uSnowBlend: { value: 0 },
    uLightningFlash: { value: 0 },
    uSnowTint: { value: new THREE.Vector3(0.95, 0.97, 1.0) },
    uFocusXZ: { value: new THREE.Vector2(heightfield.width * 0.5, heightfield.height * 0.5) },
    uBaseY: { value: 0 },
    uSpanTiles: { value: 26 },
  };

  const snowMat = new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    vertexShader: SNOW_VERTEX_SHADER,
    fragmentShader: SNOW_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
  });

  const snowMesh = new THREE.InstancedMesh(snowGeo, snowMat, SNOW_INSTANCE_COUNT);
  snowMesh.name = 'BramblesSnowInstancedMesh';
  for (let i = 0; i < SNOW_INSTANCE_COUNT; i++) {
    snowMesh.setMatrixAt(i, identityMatrix);
  }
  snowMesh.instanceMatrix.needsUpdate = true;
  snowMesh.frustumCulled = false;
  snowMesh.castShadow = false;
  snowMesh.receiveShadow = false;
  snowMesh.renderOrder = 4;
  snowMesh.visible = false;
  snowMesh.matrixAutoUpdate = false;
  snowMesh.updateMatrix();
  group.add(snowMesh);

  // 5. 1-Draw-Call GPU Ground-Skimming Blizzard Wind Curl Ribbons (240 x 2-tri wisps = 480 tris)
  const snowSwirlGeo = new THREE.PlaneGeometry(1, 1);
  const snowSwirlSeeds = new Float32Array(SNOW_SWIRL_INSTANCE_COUNT * 4);
  for (let i = 0; i < SNOW_SWIRL_INSTANCE_COUNT; i++) {
    const base = i * 4;
    snowSwirlSeeds[base] = (i * 0.61803398875 + 0.19) % 1;
    snowSwirlSeeds[base + 1] = (i * 0.75487766625 + 0.37) % 1;
    // ~1.35s average curl ribbon cycle lifetime (rate ~ 0.66..0.83 cycles/sec)
    snowSwirlSeeds[base + 2] = 0.66 + 0.17 * hash01(i * 15.1 + 2.9);
    snowSwirlSeeds[base + 3] = (i / SNOW_SWIRL_INSTANCE_COUNT + hash01(i * 23.3 + 6.1) * 0.12) % 1;
  }
  snowSwirlGeo.setAttribute('aSwirlSeed', new THREE.InstancedBufferAttribute(snowSwirlSeeds, 4));

  const snowSwirlUniforms = {
    uTime: { value: 0 },
    uSnowBlend: { value: 0 },
    uLightningFlash: { value: 0 },
    uSnowTint: { value: new THREE.Vector3(0.95, 0.97, 1.0) },
    uFocusXZ: { value: new THREE.Vector2(heightfield.width * 0.5, heightfield.height * 0.5) },
    uSpanTiles: { value: 26 },
    uGridSize: { value: new THREE.Vector2(heightfield.width, heightfield.height) },
    uSurfaceHeightTex: { value: surfaceHeightTex },
  };

  const snowSwirlMat = new THREE.ShaderMaterial({
    uniforms: snowSwirlUniforms,
    vertexShader: SNOW_SWIRL_VERTEX_SHADER,
    fragmentShader: SNOW_SWIRL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
  });

  const snowSwirlMesh = new THREE.InstancedMesh(
    snowSwirlGeo,
    snowSwirlMat,
    SNOW_SWIRL_INSTANCE_COUNT,
  );
  snowSwirlMesh.name = 'BramblesSnowSwirlMesh';
  for (let i = 0; i < SNOW_SWIRL_INSTANCE_COUNT; i++) {
    snowSwirlMesh.setMatrixAt(i, identityMatrix);
  }
  snowSwirlMesh.instanceMatrix.needsUpdate = true;
  snowSwirlMesh.frustumCulled = false;
  snowSwirlMesh.castShadow = false;
  snowSwirlMesh.receiveShadow = false;
  snowSwirlMesh.renderOrder = 3;
  snowSwirlMesh.visible = false;
  snowSwirlMesh.matrixAutoUpdate = false;
  snowSwirlMesh.updateMatrix();
  group.add(snowSwirlMesh);

  let mode: WeatherMode = 'clear';
  let stormBlend = 0;
  let snowBlend = 0;
  let snowCover = 0;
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
      if (mode !== 'storm') {
        pendingManualStrike = false;
        nextBoltInSec = nextStrikeIntervalSec(strikeCount);
      }
      if (instant) {
        stormBlend = mode === 'storm' ? 1 : 0;
        snowBlend = mode === 'snow' ? 1 : 0;
        snowCover = mode === 'snow' ? 1 : 0;

        rainMesh.visible = stormBlend > 0.01;
        splashMesh.visible = stormBlend > 0.01;
        snowMesh.visible = snowBlend > 0.005;
        snowSwirlMesh.visible = snowBlend > 0.005;

        if (mode !== 'storm') {
          activeStrikeElapsedSec = -1;
          boltMesh.visible = false;
        }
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

      // 1a. Smooth 0.75s linear transition into/out of rain storm
      const targetStorm = mode === 'storm' ? 1 : 0;
      if (safeDt > 0 && stormBlend !== targetStorm) {
        const step = safeDt / STORM_TRANSITION_SECONDS;
        if (stormBlend < targetStorm) {
          stormBlend = Math.min(targetStorm, stormBlend + step);
        } else {
          stormBlend = Math.max(targetStorm, stormBlend - step);
        }
      }

      // 1b. Smooth 0.85s linear transition into/out of blizzard snow
      const targetSnow = mode === 'snow' ? 1 : 0;
      if (safeDt > 0 && snowBlend !== targetSnow) {
        const step = safeDt / SNOW_TRANSITION_SECONDS;
        if (snowBlend < targetSnow) {
          snowBlend = Math.min(targetSnow, snowBlend + step);
        } else {
          snowBlend = Math.max(targetSnow, snowBlend - step);
        }
      }

      // 1c. Winter snowcap accumulation (builds over 1.8s in snow, melts over 1.4s otherwise)
      const targetCover = mode === 'snow' ? 1 : 0;
      if (safeDt > 0 && snowCover !== targetCover) {
        if (snowCover < targetCover) {
          snowCover = Math.min(targetCover, snowCover + safeDt / SNOW_COVER_BUILD_SECONDS);
        } else {
          snowCover = Math.max(targetCover, snowCover - safeDt / SNOW_COVER_MELT_SECONDS);
        }
      }

      // 2. Countdown storm lightning timer (only while mode === 'storm') or fire manual bolt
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

      // 3. Evaluate weather-modulated Day/Sunset/Night cel palette & derive snow tint
      const effectiveDayNight = modulateDayNightForWeather(
        baseDayNight,
        stormBlend,
        snowBlend,
        lightningFlash,
        lightningDir,
      );
      const snowTint = deriveSnowParticleTint(effectiveDayNight);

      // 4. Update GPU uniforms & mesh visibility (zero per-particle CPU loops!)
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

      snowUniforms.uTime.value = safeElapsed;
      snowUniforms.uSnowBlend.value = snowBlend;
      snowUniforms.uLightningFlash.value = lightningFlash;
      snowUniforms.uSnowTint.value.set(snowTint.r, snowTint.g, snowTint.b);
      snowUniforms.uFocusXZ.value.set(targetX, targetZ);
      snowUniforms.uBaseY.value = focusGroundY;
      snowUniforms.uSpanTiles.value = safeSpan;

      snowSwirlUniforms.uTime.value = safeElapsed;
      snowSwirlUniforms.uSnowBlend.value = snowBlend;
      snowSwirlUniforms.uLightningFlash.value = lightningFlash;
      snowSwirlUniforms.uSnowTint.value.set(snowTint.r, snowTint.g, snowTint.b);
      snowSwirlUniforms.uFocusXZ.value.set(targetX, targetZ);
      snowSwirlUniforms.uSpanTiles.value = safeSpan;

      boltUniforms.uLightningFlash.value = lightningFlash;

      const rainActive = stormBlend > 0.01;
      const snowActive = snowBlend > 0.005;
      rainMesh.visible = rainActive;
      splashMesh.visible = rainActive;
      snowMesh.visible = snowActive;
      snowSwirlMesh.visible = snowActive;
      boltMesh.visible = lightningFlash > 0.02;

      const stormEase = smoothstep(0, 1, stormBlend);
      const snowEase = smoothstep(0, 1, snowBlend);
      const weatherEase = smoothstep(0, 1, clamp01(stormBlend + snowBlend));
      const snowShare = stormEase + snowEase > 1e-6 ? snowEase / (stormEase + snowEase) : 0;

      const windStrength = lerp(
        CALM_WIND_STRENGTH,
        lerp(STORM_WIND_STRENGTH, SNOW_WIND_STRENGTH, snowShare),
        weatherEase,
      );
      const waterSpeedScale = lerp(
        CLEAR_WATER_SPEED_SCALE,
        lerp(STORM_WATER_SPEED_SCALE, SNOW_WATER_SPEED_SCALE, snowShare),
        weatherEase,
      );

      return {
        mode,
        stormBlend,
        snowBlend,
        snowCover,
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
      snowGeo.dispose();
      snowMat.dispose();
      snowSwirlGeo.dispose();
      snowSwirlMat.dispose();
      surfaceHeightTex.dispose();
      boltGeo.dispose();
      boltMat.dispose();
    },
  };
}
