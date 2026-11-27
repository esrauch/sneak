export interface RgbVec3 {
  r: number;
  g: number;
  b: number;
}

export interface DayNightSample {
  /** Wrapped [0, 24) clock hour (6.0 = sunrise, 12.0 = noon, 18.0 = sunset, 0.0 = midnight). */
  timeHours: number;
  phaseLabel: 'Dawn' | 'Day' | 'Sunset' | 'Night';
  activeBody: 'sun' | 'moon';
  /** Sweeps -60° -> +60° across Day [06:00..18:00) AND sweeps -60° -> +60° across Night [18:00..06:00)! */
  azimuthDeg: number;
  /** Sky arc elevation in degrees (~20° near ±60° horizon -> ~48° midday peak / ~44° midnight peak). */
  elevationDeg: number;
  /** Unit world vector pointing TOWARD the active sun or moon: (cosEl*sinAz, sinEl, cosEl*cosAz). */
  lightDir: { x: number; y: number; z: number };
  /** Diffuse albedo multiplier in the lit cel band. */
  celSunTint: RgbVec3;
  /** Diffuse albedo multiplier in the shadow cel band. */
  celShadowTint: RgbVec3;
  /** Grazing shadow-state backlight rim tint. */
  celRimTint: RgbVec3;
  /** Scene horizon/sky background color in sRGB [0..1]. */
  skyBgSrgb: RgbVec3;
  /** Water surface/cascade tint multiplier (1,1,1 midday; warm golden-coral sunset; cool cerulean-indigo night). */
  waterTint: RgbVec3;
  /** Multiplier on brazier/lantern point-light cel glow rings (1.0 day -> 2.25 night). */
  pointGlowScale: number;
  /** Multiplier on solar Sunbeam laser halo/core visibility (1.0 day -> 0.85 sunset -> 0.22 pale moonbeam night). */
  sunbeamIntensity: number;
  /** Grounded contact shadow disc opacity (0.18 day -> 0.07 horizon handoff -> 0.14 moonlit night). */
  contactShadowOpacity: number;
  /** Fallback PBR light colors/intensities when Cel (C) is toggled OFF. */
  pbrSunColorSrgb: RgbVec3;
  pbrSunIntensity: number;
  pbrHemiSkySrgb: RgbVec3;
  pbrHemiGroundSrgb: RgbVec3;
  pbrHemiIntensity: number;
  pbrAmbientSrgb: RgbVec3;
  pbrAmbientIntensity: number;
}

interface DayNightKeyframe {
  hour: number;
  celSunTint: RgbVec3;
  celShadowTint: RgbVec3;
  celRimTint: RgbVec3;
  skyBgSrgb: RgbVec3;
  waterTint: RgbVec3;
  pointGlowScale: number;
  sunbeamIntensity: number;
  contactShadowOpacity: number;
  pbrSunColorSrgb: RgbVec3;
  pbrSunIntensity: number;
  pbrHemiSkySrgb: RgbVec3;
  pbrHemiGroundSrgb: RgbVec3;
  pbrHemiIntensity: number;
  pbrAmbientSrgb: RgbVec3;
  pbrAmbientIntensity: number;
}

const HORIZON_CROSSFADE_HALF_HOURS = 0.4;

/** Unified lavender-rose pre-dawn ambient tint at 06:00 sunrise handoff (zero shadow-flip pop). */
const DAWN_TWILIGHT_UNIFIED: RgbVec3 = { r: 0.36, g: 0.36, b: 0.54 };

/** Unified dusky violet-mauve ambient tint at 18:00 dusk handoff (zero shadow-flip pop). */
const DUSK_TWILIGHT_UNIFIED: RgbVec3 = { r: 0.31, g: 0.29, b: 0.51 };

const NIGHT_MOOD: Omit<DayNightKeyframe, 'hour'> = {
  celSunTint: { r: 0.27, g: 0.39, b: 0.66 },
  celShadowTint: { r: 0.13, g: 0.21, b: 0.43 },
  celRimTint: { r: 0.09, g: 0.18, b: 0.34 },
  skyBgSrgb: { r: 0.035, g: 0.065, b: 0.17 },
  waterTint: { r: 0.25, g: 0.38, b: 0.65 },
  pointGlowScale: 2.25,
  sunbeamIntensity: 0.22,
  contactShadowOpacity: 0.14,
  pbrSunColorSrgb: { r: 0.52, g: 0.7, b: 1.0 },
  pbrSunIntensity: 0.38,
  pbrHemiSkySrgb: { r: 0.22, g: 0.38, b: 0.86 },
  pbrHemiGroundSrgb: { r: 0.12, g: 0.2, b: 0.46 },
  pbrHemiIntensity: 0.52,
  pbrAmbientSrgb: { r: 0.2, g: 0.34, b: 0.8 },
  pbrAmbientIntensity: 0.3,
};

const DAWN_MOOD: Omit<DayNightKeyframe, 'hour'> = {
  celSunTint: { r: 1.06, g: 0.92, b: 0.8 },
  celShadowTint: { r: 0.48, g: 0.54, b: 0.75 },
  celRimTint: { r: 0.26, g: 0.24, b: 0.28 },
  skyBgSrgb: { r: 0.44, g: 0.43, b: 0.5 },
  waterTint: { r: 1.03, g: 0.95, b: 0.92 },
  pointGlowScale: 1.22,
  sunbeamIntensity: 0.78,
  contactShadowOpacity: 0.15,
  pbrSunColorSrgb: { r: 1.0, g: 0.88, b: 0.76 },
  pbrSunIntensity: 1.28,
  pbrHemiSkySrgb: { r: 0.82, g: 0.88, b: 1.0 },
  pbrHemiGroundSrgb: { r: 0.76, g: 0.72, b: 0.68 },
  pbrHemiIntensity: 1.45,
  pbrAmbientSrgb: { r: 0.96, g: 0.9, b: 0.88 },
  pbrAmbientIntensity: 0.72,
};

const MIDDAY_MOOD: Omit<DayNightKeyframe, 'hour'> = {
  celSunTint: { r: 1.07, g: 1.04, b: 0.96 },
  celShadowTint: { r: 0.43, g: 0.54, b: 0.72 },
  celRimTint: { r: 0.22, g: 0.28, b: 0.34 },
  skyBgSrgb: { r: 0.231, g: 0.329, b: 0.278 },
  waterTint: { r: 1.0, g: 1.0, b: 1.0 },
  pointGlowScale: 1.0,
  sunbeamIntensity: 1.0,
  contactShadowOpacity: 0.18,
  pbrSunColorSrgb: { r: 1.0, g: 0.973, b: 0.91 },
  pbrSunIntensity: 1.62,
  pbrHemiSkySrgb: { r: 0.902, g: 0.957, b: 1.0 },
  pbrHemiGroundSrgb: { r: 0.863, g: 0.824, b: 0.745 },
  pbrHemiIntensity: 1.65,
  pbrAmbientSrgb: { r: 1.0, g: 0.98, b: 0.941 },
  pbrAmbientIntensity: 0.78,
};

const SUNSET_PEAK_MOOD: Omit<DayNightKeyframe, 'hour'> = {
  celSunTint: { r: 1.18, g: 0.78, b: 0.5 },
  celShadowTint: { r: 0.48, g: 0.41, b: 0.66 },
  celRimTint: { r: 0.32, g: 0.18, b: 0.12 },
  skyBgSrgb: { r: 0.42, g: 0.27, b: 0.36 },
  waterTint: { r: 1.12, g: 0.84, b: 0.68 },
  pointGlowScale: 1.48,
  sunbeamIntensity: 0.85,
  contactShadowOpacity: 0.16,
  pbrSunColorSrgb: { r: 1.0, g: 0.68, b: 0.38 },
  pbrSunIntensity: 1.38,
  pbrHemiSkySrgb: { r: 0.92, g: 0.66, b: 0.62 },
  pbrHemiGroundSrgb: { r: 0.52, g: 0.38, b: 0.48 },
  pbrHemiIntensity: 1.32,
  pbrAmbientSrgb: { r: 0.82, g: 0.62, b: 0.72 },
  pbrAmbientIntensity: 0.68,
};

/**
 * Sorted 24-hour periodic Wind Waker lighting keyframes.
 * Adjacent keyframes blend via C1 smoothstep, and ±0.40h bells around 06:00 & 18:00
 * unify lit/shadow cel bands right at horizon handoff so the +60° -> -60° flip never pops.
 */
const CYCLE_KEYFRAMES: readonly DayNightKeyframe[] = [
  { hour: 0.0, ...NIGHT_MOOD },
  { hour: 4.4, ...NIGHT_MOOD },
  {
    hour: 5.6,
    celSunTint: { r: 0.33, g: 0.38, b: 0.6 },
    celShadowTint: { r: 0.25, g: 0.29, b: 0.49 },
    celRimTint: { r: 0.06, g: 0.12, b: 0.24 },
    skyBgSrgb: { r: 0.15, g: 0.17, b: 0.3 },
    waterTint: { r: 0.48, g: 0.56, b: 0.74 },
    pointGlowScale: 1.86,
    sunbeamIntensity: 0.3,
    contactShadowOpacity: 0.11,
    pbrSunColorSrgb: { r: 0.66, g: 0.74, b: 0.94 },
    pbrSunIntensity: 0.36,
    pbrHemiSkySrgb: { r: 0.4, g: 0.5, b: 0.86 },
    pbrHemiGroundSrgb: { r: 0.26, g: 0.31, b: 0.51 },
    pbrHemiIntensity: 0.82,
    pbrAmbientSrgb: { r: 0.42, g: 0.48, b: 0.8 },
    pbrAmbientIntensity: 0.45,
  },
  {
    hour: 6.0,
    celSunTint: DAWN_TWILIGHT_UNIFIED,
    celShadowTint: DAWN_TWILIGHT_UNIFIED,
    celRimTint: { r: 0.0, g: 0.0, b: 0.0 },
    skyBgSrgb: { r: 0.3, g: 0.3, b: 0.43 },
    waterTint: { r: 0.74, g: 0.76, b: 0.85 },
    pointGlowScale: 1.54,
    sunbeamIntensity: 0.44,
    contactShadowOpacity: 0.07,
    pbrSunColorSrgb: { r: 0.84, g: 0.78, b: 0.86 },
    pbrSunIntensity: 0.34,
    pbrHemiSkySrgb: { r: 0.62, g: 0.66, b: 0.9 },
    pbrHemiGroundSrgb: { r: 0.48, g: 0.46, b: 0.58 },
    pbrHemiIntensity: 1.1,
    pbrAmbientSrgb: { r: 0.68, g: 0.66, b: 0.82 },
    pbrAmbientIntensity: 0.58,
  },
  { hour: 6.75, ...DAWN_MOOD },
  { hour: 7.55, ...DAWN_MOOD },
  { hour: 8.8, ...MIDDAY_MOOD },
  { hour: 12.0, ...MIDDAY_MOOD },
  { hour: 15.2, ...MIDDAY_MOOD },
  {
    hour: 16.35,
    celSunTint: { r: 1.14, g: 0.89, b: 0.68 },
    celShadowTint: { r: 0.46, g: 0.47, b: 0.69 },
    celRimTint: { r: 0.28, g: 0.22, b: 0.18 },
    skyBgSrgb: { r: 0.36, g: 0.3, b: 0.34 },
    waterTint: { r: 1.08, g: 0.91, b: 0.8 },
    pointGlowScale: 1.26,
    sunbeamIntensity: 0.92,
    contactShadowOpacity: 0.17,
    pbrSunColorSrgb: { r: 1.0, g: 0.82, b: 0.58 },
    pbrSunIntensity: 1.5,
    pbrHemiSkySrgb: { r: 0.92, g: 0.8, b: 0.76 },
    pbrHemiGroundSrgb: { r: 0.68, g: 0.58, b: 0.58 },
    pbrHemiIntensity: 1.48,
    pbrAmbientSrgb: { r: 0.92, g: 0.78, b: 0.8 },
    pbrAmbientIntensity: 0.73,
  },
  { hour: 17.05, ...SUNSET_PEAK_MOOD },
  { hour: 17.2, ...SUNSET_PEAK_MOOD },
  {
    hour: 18.0,
    celSunTint: DUSK_TWILIGHT_UNIFIED,
    celShadowTint: DUSK_TWILIGHT_UNIFIED,
    celRimTint: { r: 0.0, g: 0.0, b: 0.0 },
    skyBgSrgb: { r: 0.16, g: 0.15, b: 0.29 },
    waterTint: { r: 0.56, g: 0.6, b: 0.78 },
    pointGlowScale: 1.9,
    sunbeamIntensity: 0.38,
    contactShadowOpacity: 0.07,
    pbrSunColorSrgb: { r: 0.72, g: 0.68, b: 0.9 },
    pbrSunIntensity: 0.34,
    pbrHemiSkySrgb: { r: 0.46, g: 0.46, b: 0.82 },
    pbrHemiGroundSrgb: { r: 0.28, g: 0.26, b: 0.48 },
    pbrHemiIntensity: 0.84,
    pbrAmbientSrgb: { r: 0.46, g: 0.44, b: 0.78 },
    pbrAmbientIntensity: 0.46,
  },
  { hour: 19.3, ...NIGHT_MOOD },
];

function wrapHours24(timeHours: number): number {
  const safe = Number.isFinite(timeHours) ? timeHours : 12.0;
  const wrapped = ((safe % 24) + 24) % 24;
  return wrapped >= 24 ? 0 : wrapped;
}

function clamp01(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x;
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

function cyclicHourDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 24;
  return diff > 12 ? 24 - diff : diff;
}

function classifyPhaseLabel(h: number): 'Dawn' | 'Day' | 'Sunset' | 'Night' {
  if (h >= 6.0 && h < 8.25) {
    return 'Dawn';
  }
  if (h >= 8.25 && h < 15.75) {
    return 'Day';
  }
  if (h >= 15.75 && h < 18.0) {
    return 'Sunset';
  }
  return 'Night';
}

function findBracketingKeyframes(h: number): {
  k0: DayNightKeyframe;
  k1: DayNightKeyframe;
  t: number;
} {
  const count = CYCLE_KEYFRAMES.length;
  for (let i = 0; i < count - 1; i++) {
    const k0 = CYCLE_KEYFRAMES[i];
    const k1 = CYCLE_KEYFRAMES[i + 1];
    if (k0 && k1 && h >= k0.hour && h < k1.hour) {
      const span = Math.max(1e-6, k1.hour - k0.hour);
      return { k0, k1, t: smoothstep(0, 1, (h - k0.hour) / span) };
    }
  }
  const kFirst = CYCLE_KEYFRAMES[0];
  const kLast = CYCLE_KEYFRAMES[count - 1];
  if (!kFirst || !kLast) {
    throw new Error('CYCLE_KEYFRAMES must not be empty');
  }
  const wrapSpan = Math.max(1e-6, 24 - kLast.hour + kFirst.hour);
  const elapsed = h >= kLast.hour ? h - kLast.hour : 24 - kLast.hour + h;
  return { k0: kLast, k1: kFirst, t: smoothstep(0, 1, elapsed / wrapSpan) };
}

/**
 * Formats any clock hour into zero-padded 24-hour `'HH:MM'` (wrapping cleanly into `[00:00..23:59]`).
 */
export function formatTimeOfDay(timeHours: number): string {
  const h = wrapHours24(timeHours);
  const totalMinutes = Math.round(h * 60) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Evaluates the Wind Waker 24-hour Day / Sunset / Moonlit Night cycle:
 * - Day [06:00..18:00): sun sweeps azimuth -60° -> +60°, elevation 20° -> 48° -> 20°.
 * - Night [18:00..06:00): moon sweeps azimuth -60° -> +60°, elevation 22° -> 46° -> 22°.
 * - ±0.40h horizon crossfades around 06:00 & 18:00 converge lit/shadow cel bands so the
 *   +60° -> -60° shadow-direction handoff has zero visible pop.
 */
export function evaluateDayNightCycle(timeHours: number): DayNightSample {
  const h = wrapHours24(timeHours);
  const phaseLabel = classifyPhaseLabel(h);

  let activeBody: 'sun' | 'moon';
  let azimuthDeg: number;
  let elevationDeg: number;

  if (h >= 6.0 && h < 18.0) {
    activeBody = 'sun';
    const u = (h - 6.0) / 12.0;
    azimuthDeg = -60.0 + 120.0 * u;
    elevationDeg = 20.0 + 28.0 * Math.sin(Math.PI * u);
  } else {
    activeBody = 'moon';
    const u = ((h - 18.0 + 24.0) % 24.0) / 12.0;
    azimuthDeg = -60.0 + 120.0 * u;
    elevationDeg = 22.0 + 24.0 * Math.sin(Math.PI * u);
  }

  const degToRad = Math.PI / 180.0;
  const elRad = elevationDeg * degToRad;
  const azRad = azimuthDeg * degToRad;
  const cosEl = Math.cos(elRad);
  const rawLx = cosEl * Math.sin(azRad);
  const rawLy = Math.sin(elRad);
  const rawLz = cosEl * Math.cos(azRad);
  const lightLen = Math.hypot(rawLx, rawLy, rawLz) || 1.0;
  const lightDir = {
    x: rawLx / lightLen,
    y: rawLy / lightLen,
    z: rawLz / lightLen,
  };

  const { k0, k1, t } = findBracketingKeyframes(h);

  let celSunTint = lerpRgb(k0.celSunTint, k1.celSunTint, t);
  let celShadowTint = lerpRgb(k0.celShadowTint, k1.celShadowTint, t);
  let celRimTint = lerpRgb(k0.celRimTint, k1.celRimTint, t);
  const skyBgSrgb = lerpRgb(k0.skyBgSrgb, k1.skyBgSrgb, t);
  const waterTint = lerpRgb(k0.waterTint, k1.waterTint, t);
  const pointGlowScale = lerp(k0.pointGlowScale, k1.pointGlowScale, t);
  const sunbeamIntensity = lerp(k0.sunbeamIntensity, k1.sunbeamIntensity, t);
  let contactShadowOpacity = lerp(k0.contactShadowOpacity, k1.contactShadowOpacity, t);

  const pbrSunColorSrgb = lerpRgb(k0.pbrSunColorSrgb, k1.pbrSunColorSrgb, t);
  const pbrSunIntensity = lerp(k0.pbrSunIntensity, k1.pbrSunIntensity, t);
  const pbrHemiSkySrgb = lerpRgb(k0.pbrHemiSkySrgb, k1.pbrHemiSkySrgb, t);
  const pbrHemiGroundSrgb = lerpRgb(k0.pbrHemiGroundSrgb, k1.pbrHemiGroundSrgb, t);
  const pbrHemiIntensity = lerp(k0.pbrHemiIntensity, k1.pbrHemiIntensity, t);
  const pbrAmbientSrgb = lerpRgb(k0.pbrAmbientSrgb, k1.pbrAmbientSrgb, t);
  const pbrAmbientIntensity = lerp(k0.pbrAmbientIntensity, k1.pbrAmbientIntensity, t);

  // Zero-pop horizon crossfade within ±0.40h (24 min) of 06:00 Dawn or 18:00 Dusk
  const dawnDist = cyclicHourDistance(h, 6.0);
  if (dawnDist < HORIZON_CROSSFADE_HALF_HOURS) {
    const twilightFlat = 1.0 - smoothstep(0.0, HORIZON_CROSSFADE_HALF_HOURS, dawnDist);
    celSunTint = lerpRgb(celSunTint, DAWN_TWILIGHT_UNIFIED, twilightFlat);
    celShadowTint = lerpRgb(celShadowTint, DAWN_TWILIGHT_UNIFIED, twilightFlat);
    celRimTint = scaleRgb(celRimTint, 1.0 - twilightFlat);
    contactShadowOpacity = lerp(contactShadowOpacity, 0.07, twilightFlat);
  }

  const duskDist = cyclicHourDistance(h, 18.0);
  if (duskDist < HORIZON_CROSSFADE_HALF_HOURS) {
    const twilightFlat = 1.0 - smoothstep(0.0, HORIZON_CROSSFADE_HALF_HOURS, duskDist);
    celSunTint = lerpRgb(celSunTint, DUSK_TWILIGHT_UNIFIED, twilightFlat);
    celShadowTint = lerpRgb(celShadowTint, DUSK_TWILIGHT_UNIFIED, twilightFlat);
    celRimTint = scaleRgb(celRimTint, 1.0 - twilightFlat);
    contactShadowOpacity = lerp(contactShadowOpacity, 0.07, twilightFlat);
  }

  return {
    timeHours: h,
    phaseLabel,
    activeBody,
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
