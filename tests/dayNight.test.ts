import { describe, expect, it } from 'vitest';
import { type RgbVec3, evaluateDayNightCycle, formatTimeOfDay } from '../src/render3d/dayNight';

function maxRgbDiff(a: RgbVec3, b: RgbVec3): number {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
}

describe('dayNight (Wind Waker Day / Sunset / Moonlit Night 24h cycle)', () => {
  it('sweeps Day [6.0..17.99] sun azimuth monotonically from -60° to +60° with peaking elevation', () => {
    const start = evaluateDayNightCycle(6.0);
    const noon = evaluateDayNightCycle(12.0);
    const end = evaluateDayNightCycle(17.99);

    expect(start.activeBody).toBe('sun');
    expect(start.azimuthDeg).toBeCloseTo(-60, 4);
    expect(start.elevationDeg).toBeCloseTo(20, 4);

    expect(noon.activeBody).toBe('sun');
    expect(noon.phaseLabel).toBe('Day');
    expect(noon.azimuthDeg).toBeCloseTo(0, 4);
    expect(noon.elevationDeg).toBeCloseTo(48, 4);

    expect(end.activeBody).toBe('sun');
    expect(end.azimuthDeg).toBeGreaterThan(59.8);
    expect(end.azimuthDeg).toBeLessThan(60.0);

    let prevAz = -Infinity;
    for (let step = 0; step <= 119; step++) {
      const h = 6.0 + step * 0.1;
      const sample = evaluateDayNightCycle(h);
      expect(sample.activeBody).toBe('sun');
      expect(sample.azimuthDeg).toBeGreaterThan(prevAz);
      prevAz = sample.azimuthDeg;

      const len = Math.hypot(sample.lightDir.x, sample.lightDir.y, sample.lightDir.z);
      expect(len).toBeCloseTo(1.0, 6);
      expect(sample.lightDir.y).toBeGreaterThan(0.3);
      expect(sample.lightDir.z).toBeGreaterThan(0.3);
    }
  });

  it('sweeps Night [18.0..24.0, 0.0..5.99] moon azimuth monotonically from -60° to +60°', () => {
    const duskStart = evaluateDayNightCycle(18.0);
    const midnightWrap = evaluateDayNightCycle(24.0);
    const midnightZero = evaluateDayNightCycle(0.0);
    const preDawnEnd = evaluateDayNightCycle(5.99);

    expect(duskStart.activeBody).toBe('moon');
    expect(duskStart.phaseLabel).toBe('Night');
    expect(duskStart.azimuthDeg).toBeCloseTo(-60, 4);
    expect(duskStart.elevationDeg).toBeCloseTo(22, 4);

    expect(midnightWrap.activeBody).toBe('moon');
    expect(midnightWrap.timeHours).toBe(0);
    expect(midnightWrap.azimuthDeg).toBeCloseTo(0, 4);
    expect(midnightZero.azimuthDeg).toBeCloseTo(0, 4);
    expect(midnightZero.elevationDeg).toBeCloseTo(46, 4);

    expect(preDawnEnd.activeBody).toBe('moon');
    expect(preDawnEnd.azimuthDeg).toBeGreaterThan(59.8);
    expect(preDawnEnd.azimuthDeg).toBeLessThan(60.0);

    const nightHours: number[] = [];
    for (let step = 0; step < 60; step++) {
      nightHours.push(18.0 + step * 0.1);
    }
    nightHours.push(24.0);
    for (let step = 1; step < 60; step++) {
      nightHours.push(step * 0.1);
    }
    nightHours.push(5.99);

    let prevAz = -Infinity;
    for (let i = 0; i < nightHours.length; i++) {
      const sample = evaluateDayNightCycle(nightHours[i]!);
      expect(sample.activeBody).toBe('moon');
      expect(sample.phaseLabel).toBe('Night');
      expect(sample.azimuthDeg).toBeGreaterThan(prevAz);
      prevAz = sample.azimuthDeg;

      const len = Math.hypot(sample.lightDir.x, sample.lightDir.y, sample.lightDir.z);
      expect(len).toBeCloseTo(1.0, 6);
      expect(sample.lightDir.y).toBeGreaterThan(0.35);
      expect(sample.lightDir.z).toBeGreaterThan(0.35);
    }
  });

  it('produces signature Dawn, Bright Midday, Golden Sunset, and readable blue-tinted Moonlit Night palettes', () => {
    // 1. Dawn (06:50)
    const dawn = evaluateDayNightCycle(6 + 50 / 60);
    expect(dawn.phaseLabel).toBe('Dawn');
    expect(dawn.celSunTint.r).toBeGreaterThan(dawn.celSunTint.g);
    expect(dawn.celSunTint.g).toBeGreaterThan(dawn.celSunTint.b);
    expect(dawn.celSunTint.r).toBeGreaterThan(1.02);
    expect(dawn.celShadowTint.b).toBeGreaterThan(dawn.celShadowTint.r);

    // 2. Bright Midday (12:00)
    const midday = evaluateDayNightCycle(12.0);
    expect(midday.phaseLabel).toBe('Day');
    expect(midday.celSunTint.r).toBeCloseTo(1.07, 2);
    expect(midday.celSunTint.g).toBeCloseTo(1.04, 2);
    expect(midday.celSunTint.b).toBeCloseTo(0.96, 2);
    expect(midday.celShadowTint.r).toBeCloseTo(0.43, 2);
    expect(midday.celShadowTint.g).toBeCloseTo(0.54, 2);
    expect(midday.celShadowTint.b).toBeCloseTo(0.72, 2);
    expect(midday.waterTint).toEqual({ r: 1, g: 1, b: 1 });
    expect(midday.pointGlowScale).toBeCloseTo(1.0, 3);
    expect(midday.sunbeamIntensity).toBeCloseTo(1.0, 3);
    expect(midday.contactShadowOpacity).toBeCloseTo(0.18, 3);

    // 3. Golden Sunset (17.2)
    const sunset = evaluateDayNightCycle(17.2);
    expect(sunset.phaseLabel).toBe('Sunset');
    expect(sunset.celSunTint.r).toBeGreaterThan(1.1);
    expect(sunset.celSunTint.r).toBeGreaterThan(sunset.celSunTint.g);
    expect(sunset.celSunTint.g).toBeGreaterThan(sunset.celSunTint.b);
    expect(sunset.waterTint.r).toBeGreaterThan(1.08);
    expect(sunset.waterTint.r).toBeGreaterThan(sunset.waterTint.b);
    expect(sunset.pointGlowScale).toBeGreaterThan(1.35);

    // 4. Moonlit Night (0.0) — 20%-darker deep cobalt/ultramarine ambient + crisp moonbeam band
    const night = evaluateDayNightCycle(0.0);
    expect(night.phaseLabel).toBe('Night');
    expect(night.activeBody).toBe('moon');
    expect(night.celShadowTint.r).toBeCloseTo(0.13, 2);
    expect(night.celShadowTint.g).toBeCloseTo(0.21, 2);
    expect(night.celShadowTint.b).toBeCloseTo(0.43, 2);
    expect(night.celShadowTint.b).toBeGreaterThan(night.celShadowTint.r * 3.0);
    expect(night.celShadowTint.g).toBeLessThan(midday.celShadowTint.g * 0.45);
    expect(night.celSunTint.r).toBeCloseTo(0.27, 2);
    expect(night.celSunTint.g).toBeCloseTo(0.39, 2);
    expect(night.celSunTint.b).toBeCloseTo(0.66, 2);
    expect(night.celSunTint.b).toBeGreaterThan(night.celSunTint.r * 2.3);
    expect(night.celSunTint.b).toBeGreaterThan(night.celShadowTint.b + 0.2);
    expect(night.celRimTint).toEqual({ r: 0.09, g: 0.18, b: 0.34 });
    expect(night.skyBgSrgb).toEqual({ r: 0.035, g: 0.065, b: 0.17 });
    expect(night.waterTint).toEqual({ r: 0.25, g: 0.38, b: 0.65 });
    expect(night.waterTint.b).toBeGreaterThan(night.waterTint.r * 2.4);
    expect(night.pointGlowScale).toBeCloseTo(2.25, 2);
    expect(night.sunbeamIntensity).toBeCloseTo(0.22, 2);
    expect(night.contactShadowOpacity).toBeCloseTo(0.14, 2);
    expect(night.pbrHemiIntensity).toBeCloseTo(0.52, 2);
    expect(night.pbrAmbientIntensity).toBeCloseTo(0.3, 2);
    expect(night.pbrSunIntensity).toBeCloseTo(0.38, 2);
  });

  it('converges celSunTint and celShadowTint at 06:00 and 18:00 horizon handoffs for zero-pop flips', () => {
    for (const handoffHour of [6.0, 18.0]) {
      const exact = evaluateDayNightCycle(handoffHour);
      const justBefore = evaluateDayNightCycle(handoffHour - 0.01);
      const justAfter = evaluateDayNightCycle(handoffHour + 0.01);

      expect(maxRgbDiff(exact.celSunTint, exact.celShadowTint)).toBeLessThan(0.02);
      expect(maxRgbDiff(justBefore.celSunTint, justBefore.celShadowTint)).toBeLessThan(0.02);
      expect(maxRgbDiff(justAfter.celSunTint, justAfter.celShadowTint)).toBeLessThan(0.02);

      expect(maxRgbDiff(justBefore.celSunTint, justAfter.celSunTint)).toBeLessThan(0.01);
      expect(maxRgbDiff(justBefore.celShadowTint, justAfter.celShadowTint)).toBeLessThan(0.01);

      expect(exact.celRimTint.r).toBeCloseTo(0, 4);
      expect(exact.celRimTint.g).toBeCloseTo(0, 4);
      expect(exact.celRimTint.b).toBeCloseTo(0, 4);
      expect(exact.contactShadowOpacity).toBeCloseTo(0.07, 3);
    }

    // Verify smooth C0 continuity of tint curves around the entire 24-hour clock
    let prev = evaluateDayNightCycle(0);
    for (let i = 1; i <= 2400; i++) {
      const curr = evaluateDayNightCycle(i * 0.01);
      expect(maxRgbDiff(curr.celSunTint, prev.celSunTint)).toBeLessThan(0.025);
      expect(maxRgbDiff(curr.celShadowTint, prev.celShadowTint)).toBeLessThan(0.025);
      expect(maxRgbDiff(curr.skyBgSrgb, prev.skyBgSrgb)).toBeLessThan(0.02);
      expect(curr.pbrSunIntensity).toBeGreaterThanOrEqual(0.3);
      prev = curr;
    }
  });

  it('formats wrapped 24h HH:MM clock labels cleanly across midnight boundaries', () => {
    expect(formatTimeOfDay(0)).toBe('00:00');
    expect(formatTimeOfDay(6)).toBe('06:00');
    expect(formatTimeOfDay(6 + 50 / 60)).toBe('06:50');
    expect(formatTimeOfDay(12)).toBe('12:00');
    expect(formatTimeOfDay(17.25)).toBe('17:15');
    expect(formatTimeOfDay(23.5)).toBe('23:30');
    expect(formatTimeOfDay(24)).toBe('00:00');
    expect(formatTimeOfDay(23.999)).toBe('00:00');
    expect(formatTimeOfDay(-0.5)).toBe('23:30');
  });
});
