import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { evaluateDayNightCycle, type RgbVec3 } from '../src/render3d/dayNight';
import { solveBramblesHeightfield } from '../src/render3d/terrainHeight';
import type { BramblesMapData, TileSchema } from '../src/render3d/types';
import {
  buildSurfaceHeightTexture,
  createBramblesWeatherSystem,
  deriveSnowParticleTint,
  evaluateLightningFlashEnvelope,
} from '../src/render3d/weather';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'data/schemas/tiles.json');
const MAP_PATH = path.join(ROOT_DIR, 'data/generated/the-brambles.map.json');

function loadRealFiles(): { schema: TileSchema; map: BramblesMapData } {
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')) as TileSchema;
  const map = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')) as BramblesMapData;
  return { schema, map };
}

function geometryTriangleCount(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index !== null) {
    return index.count / 3;
  }
  const pos = geo.getAttribute('position');
  return pos ? pos.count / 3 : 0;
}

function countWeatherGroupStats(root: THREE.Object3D): {
  meshCount: number;
  totalTriangles: number;
  visibleMeshCount: number;
  visibleTriangles: number;
} {
  let meshCount = 0;
  let totalTriangles = 0;
  let visibleMeshCount = 0;
  let visibleTriangles = 0;

  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      const tris = geometryTriangleCount(obj.geometry as THREE.BufferGeometry) * obj.count;
      meshCount += 1;
      totalTriangles += tris;
      if (obj.visible) {
        visibleMeshCount += 1;
        visibleTriangles += tris;
      }
    } else if (obj instanceof THREE.Mesh) {
      const tris = geometryTriangleCount(obj.geometry as THREE.BufferGeometry);
      meshCount += 1;
      totalTriangles += tris;
      if (obj.visible) {
        visibleMeshCount += 1;
        visibleTriangles += tris;
      }
    }
  });

  return { meshCount, totalTriangles, visibleMeshCount, visibleTriangles };
}

function luma(c: RgbVec3): number {
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
}

function maxRgbDiff(a: RgbVec3, b: RgbVec3): number {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
}

describe('weather (Wind Waker GPU Rain, Splash Rings, Lightning Bolt, Blizzard Snow & Swirls)', () => {
  const { schema, map } = loadRealFiles();
  const heightfield = solveBramblesHeightfield(map, schema);

  it('starts in clear mode with meshCount === 5, 0 visible meshes, stormBlend === 0, snowBlend === 0, snowCover === 0, and unchanged baseDayNight', () => {
    const weather = createBramblesWeatherSystem(heightfield);
    expect(weather.getMode()).toBe('clear');

    const baseMidday = evaluateDayNightCycle(12.0);
    const state = weather.evaluate(0.016, 1.5, baseMidday, 90.5, 112.5, 26);

    expect(state.mode).toBe('clear');
    expect(state.stormBlend).toBe(0);
    expect(state.snowBlend).toBe(0);
    expect(state.snowCover).toBe(0);
    expect(state.lightningFlash).toBe(0);
    expect(state.windStrength).toBeCloseTo(0.018, 5);
    expect(state.waterSpeedScale).toBeCloseTo(1.0, 5);
    expect(state.effectiveDayNight).toEqual(baseMidday);

    const dirLen = Math.hypot(state.lightningDir.x, state.lightningDir.y, state.lightningDir.z);
    expect(dirLen).toBeCloseTo(1.0, 6);

    const stats = countWeatherGroupStats(weather.group);
    expect(stats.meshCount).toBe(5);
    expect(stats.visibleMeshCount).toBe(0);
    expect(stats.visibleTriangles).toBe(0);
    expect(stats.totalTriangles).toBe(1_920 + 560 + 48 + 1_840 + 480);

    weather.dispose();
  });

  it('switches to storm overcast cleanly: 2 visible meshes (2,480 tris), boosts wind/water/lantern glow, and preserves binary cel step', () => {
    const weather = createBramblesWeatherSystem(heightfield);
    const baseMidday = evaluateDayNightCycle(12.0);
    const baseNight = evaluateDayNightCycle(0.0);

    // Smooth transition (0.75s linear ramp) when instant is false
    weather.setMode('storm', false);
    expect(weather.getMode()).toBe('storm');
    const midTransition = weather.evaluate(0.375, 2.0, baseMidday, 90.5, 112.5, 26);
    expect(midTransition.stormBlend).toBeCloseTo(0.5, 3);
    expect(midTransition.snowBlend).toBe(0);
    expect(midTransition.snowCover).toBe(0);
    expect(midTransition.windStrength).toBeGreaterThan(0.05);
    expect(midTransition.windStrength).toBeLessThan(0.14);

    // Steady instant storm mode: 2 visible meshes = 2,480 tris
    weather.setMode('storm', true);
    const stormDay = weather.evaluate(0.0, 2.5, baseMidday, 90.5, 112.5, 26);
    expect(stormDay.mode).toBe('storm');
    expect(stormDay.stormBlend).toBe(1);
    expect(stormDay.snowBlend).toBe(0);
    expect(stormDay.snowCover).toBe(0);
    expect(stormDay.lightningFlash).toBe(0);
    expect(stormDay.windStrength).toBeCloseTo(0.14, 5);
    expect(stormDay.waterSpeedScale).toBeCloseTo(1.65, 5);

    const steadyStormStats = countWeatherGroupStats(weather.group);
    expect(steadyStormStats.meshCount).toBe(5);
    expect(steadyStormStats.visibleMeshCount).toBe(2);
    expect(steadyStormStats.visibleTriangles).toBe(2_480);

    const rainMesh = weather.group.getObjectByName('BramblesRainInstancedMesh') as
      THREE.InstancedMesh | undefined;
    const splashMesh = weather.group.getObjectByName('BramblesRainSplashesMesh') as
      THREE.InstancedMesh | undefined;
    const boltMesh = weather.group.getObjectByName('BramblesLightningBoltMesh') as
      THREE.Mesh | undefined;
    const snowMesh = weather.group.getObjectByName('BramblesSnowInstancedMesh') as
      THREE.InstancedMesh | undefined;
    const swirlMesh = weather.group.getObjectByName('BramblesSnowSwirlMesh') as
      THREE.InstancedMesh | undefined;

    expect(rainMesh?.visible).toBe(true);
    expect(splashMesh?.visible).toBe(true);
    expect(boltMesh?.visible).toBe(false);
    expect(snowMesh?.visible).toBe(false);
    expect(swirlMesh?.visible).toBe(false);
    expect(rainMesh?.frustumCulled).toBe(false);
    expect(splashMesh?.frustumCulled).toBe(false);
    expect(boltMesh?.frustumCulled).toBe(false);

    const rainMat = rainMesh?.material as THREE.ShaderMaterial;
    const splashMat = splashMesh?.material as THREE.ShaderMaterial;
    const boltMat = boltMesh?.material as THREE.ShaderMaterial;
    expect(rainMat.vertexShader).toContain('attribute vec4 aRainSeed;');
    expect(rainMat.fragmentShader).toContain('gl_FragColor');
    expect(splashMat.vertexShader).toContain('sampler2D uSurfaceHeightTex;');
    expect(splashMat.fragmentShader).toContain('abs(r - 0.78)');
    expect(boltMat.blending).toBe(THREE.AdditiveBlending);

    // Overcast cools & darkens cel tints while preserving >= 28% binary cel contrast
    const eff = stormDay.effectiveDayNight;
    expect(eff.celSunTint.r).toBeLessThan(baseMidday.celSunTint.r * 0.65);
    expect(eff.celSunTint.b).toBeGreaterThan(eff.celSunTint.r);
    expect(eff.celShadowTint.b).toBeGreaterThan(eff.celShadowTint.r);
    const celStepRatio = (eff.celSunTint.b - eff.celShadowTint.b) / eff.celSunTint.b;
    expect(celStepRatio).toBeGreaterThan(0.28);

    // Sky darkened, solar sunbeams dimmed behind clouds, warm brazier/lantern glow boosted x1.38
    expect(eff.skyBgSrgb.g).toBeLessThan(baseMidday.skyBgSrgb.g * 0.65);
    expect(eff.pointGlowScale).toBeCloseTo(baseMidday.pointGlowScale * 1.38, 4);
    expect(eff.sunbeamIntensity).toBeCloseTo(baseMidday.sunbeamIntensity * 0.3, 4);

    // Night thunderstorm preserves crisp moonlit-indigo cel contrast & boosts night lanterns further
    const stormNight = weather.evaluate(0.0, 3.0, baseNight, 90.5, 112.5, 26);
    expect(stormNight.effectiveDayNight.pointGlowScale).toBeCloseTo(
      baseNight.pointGlowScale * 1.38,
      4,
    );
    expect(stormNight.effectiveDayNight.celSunTint.b).toBeGreaterThan(
      stormNight.effectiveDayNight.celShadowTint.b * 1.35,
    );

    weather.dispose();
  });

  it('switches to snow blizzard cleanly: 2 visible meshes (2,320 tris), 0.85s snowBlend, 1.8s snowCover build & 1.4s melt + instant snap', () => {
    const weather = createBramblesWeatherSystem(heightfield);
    const baseMidday = evaluateDayNightCycle(12.0);

    weather.setMode('snow', false);
    expect(weather.getMode()).toBe('snow');

    // Halfway through 0.85s snowBlend ramp (0.425s)
    const midSnow = weather.evaluate(0.425, 1.0, baseMidday, 90.5, 112.5, 26);
    expect(midSnow.snowBlend).toBeCloseTo(0.5, 4);
    expect(midSnow.snowCover).toBeCloseTo(0.425 / 1.8, 4);
    expect(midSnow.stormBlend).toBe(0);

    // Complete 0.85s snowBlend while snowCover is still building toward 1.8s
    const fullSnowBlend = weather.evaluate(0.425, 1.425, baseMidday, 90.5, 112.5, 26);
    expect(fullSnowBlend.snowBlend).toBeCloseTo(1.0, 5);
    expect(fullSnowBlend.snowCover).toBeCloseTo(0.85 / 1.8, 4);

    // Finish remaining 0.95s -> snowCover reaches 1.0 at 1.80s
    const fullAccumulated = weather.evaluate(0.95, 2.375, baseMidday, 90.5, 112.5, 26);
    expect(fullAccumulated.snowBlend).toBe(1);
    expect(fullAccumulated.snowCover).toBeCloseTo(1.0, 5);

    const steadySnowStats = countWeatherGroupStats(weather.group);
    expect(steadySnowStats.meshCount).toBe(5);
    expect(steadySnowStats.visibleMeshCount).toBe(2);
    expect(steadySnowStats.visibleTriangles).toBe(2_320);

    const snowMesh = weather.group.getObjectByName('BramblesSnowInstancedMesh') as
      THREE.InstancedMesh | undefined;
    const swirlMesh = weather.group.getObjectByName('BramblesSnowSwirlMesh') as
      THREE.InstancedMesh | undefined;
    expect(snowMesh?.visible).toBe(true);
    expect(swirlMesh?.visible).toBe(true);
    expect(snowMesh?.count).toBe(920);
    expect(swirlMesh?.count).toBe(240);
    expect(snowMesh?.frustumCulled).toBe(false);
    expect(swirlMesh?.frustumCulled).toBe(false);
    expect(snowMesh?.castShadow).toBe(false);
    expect(snowMesh?.receiveShadow).toBe(false);
    expect(swirlMesh?.castShadow).toBe(false);
    expect(swirlMesh?.receiveShadow).toBe(false);

    const snowMat = snowMesh?.material as THREE.ShaderMaterial;
    const swirlMat = swirlMesh?.material as THREE.ShaderMaterial;
    expect(snowMat.depthWrite).toBe(false);
    expect(swirlMat.depthWrite).toBe(false);
    expect(snowMat.vertexShader).toContain('normalize(vec3(-0.46, -1.0, 0.14))');
    expect(snowMat.fragmentShader).toContain('1.0 - smoothstep(0.48, 0.96, r)');
    expect(snowMat.fragmentShader).toContain('r + 0.22 * cos(6.0 * atan(p.y, p.x))');
    expect(swirlMat.vertexShader).toContain('normalize(vec2(-0.95, 0.30))');
    expect(swirlMat.fragmentShader).toContain(
      'abs(p.y - 0.32 * sin(vUv.x * 6.28318 - vLife * 4.0))',
    );

    // Switch back to clear (instant = false): snowCover melts over 1.4s
    weather.setMode('clear', false);
    const halfMelted = weather.evaluate(0.7, 3.075, baseMidday, 90.5, 112.5, 26);
    expect(halfMelted.snowCover).toBeCloseTo(0.5, 4);
    expect(halfMelted.snowBlend).toBeCloseTo(1 - 0.7 / 0.85, 4);

    const fullyMelted = weather.evaluate(0.7, 3.775, baseMidday, 90.5, 112.5, 26);
    expect(fullyMelted.snowBlend).toBe(0);
    expect(fullyMelted.snowCover).toBe(0);
    expect(countWeatherGroupStats(weather.group).visibleMeshCount).toBe(0);

    // Instant snap for both 'snow' and 'clear'
    weather.setMode('snow', true);
    const snapSnow = weather.evaluate(0.0, 4.0, baseMidday, 90.5, 112.5, 26);
    expect(snapSnow.snowBlend).toBe(1);
    expect(snapSnow.snowCover).toBe(1);
    expect(countWeatherGroupStats(weather.group).visibleTriangles).toBe(2_320);

    weather.setMode('clear', true);
    const snapClear = weather.evaluate(0.0, 4.0, baseMidday, 90.5, 112.5, 26);
    expect(snapClear.snowBlend).toBe(0);
    expect(snapClear.snowCover).toBe(0);
    expect(countWeatherGroupStats(weather.group).visibleMeshCount).toBe(0);

    weather.dispose();
  });

  it('crossfades storm <-> snow smoothly and cancels periodic lightning timers when leaving storm', () => {
    const weather = createBramblesWeatherSystem(heightfield);
    const baseMidday = evaluateDayNightCycle(12.0);

    weather.setMode('storm', true);
    const startStorm = weather.evaluate(0.0, 1.0, baseMidday, 100.5, 120.5, 26);
    expect(startStorm.stormBlend).toBe(1);
    expect(startStorm.snowBlend).toBe(0);

    // Crossfade storm -> snow
    weather.setMode('snow', false);
    const midCrossfade = weather.evaluate(0.375, 1.375, baseMidday, 100.5, 120.5, 26);
    expect(midCrossfade.stormBlend).toBeCloseTo(0.5, 4);
    expect(midCrossfade.snowBlend).toBeCloseTo(0.375 / 0.85, 4);

    // During crossfade both rain & snow meshes overlap smoothly, wind/water/lantern stay continuous
    const crossfadeStats = countWeatherGroupStats(weather.group);
    expect(crossfadeStats.visibleMeshCount).toBe(4);
    expect(midCrossfade.windStrength).toBeGreaterThan(0.115);
    expect(midCrossfade.windStrength).toBeLessThan(0.14);
    expect(midCrossfade.waterSpeedScale).toBeGreaterThan(0.58);
    expect(midCrossfade.waterSpeedScale).toBeLessThan(1.65);
    expect(midCrossfade.effectiveDayNight.pointGlowScale).toBeGreaterThan(
      baseMidday.pointGlowScale * 1.38,
    );
    expect(midCrossfade.effectiveDayNight.pointGlowScale).toBeLessThan(
      baseMidday.pointGlowScale * 1.45,
    );

    // Finish crossfade -> rain out, snow in (2 visible meshes = 2,320 tris)
    const settledSnow = weather.evaluate(0.5, 1.875, baseMidday, 100.5, 120.5, 26);
    expect(settledSnow.stormBlend).toBe(0);
    expect(settledSnow.snowBlend).toBe(1);
    const settledStats = countWeatherGroupStats(weather.group);
    expect(settledStats.visibleMeshCount).toBe(2);
    expect(settledStats.visibleTriangles).toBe(2_320);

    // Periodic lightning timer is suppressed across 12s of steady snow
    for (let step = 0; step < 120; step++) {
      const s = weather.evaluate(0.1, 2.0 + step * 0.1, baseMidday, 100.5, 120.5, 26);
      expect(s.lightningFlash).toBe(0);
    }

    weather.dispose();
  });

  it('modulates winter Day/Sunset/Night cel palette, snow particle tint, lantern boost, and preserves 06:00/18:00 horizon continuity', () => {
    const weather = createBramblesWeatherSystem(heightfield);
    weather.setMode('snow', true);

    const baseDay = evaluateDayNightCycle(12.0);
    const baseSunset = evaluateDayNightCycle(17.1);
    const baseNight = evaluateDayNightCycle(0.0);

    // 1. Day Snow palette & binary cel contrast (>= 28%)
    const snowDay = weather.evaluate(0.0, 5.0, baseDay, 90.5, 112.5, 26);
    const effDay = snowDay.effectiveDayNight;
    expect(snowDay.windStrength).toBeCloseTo(0.115, 5);
    expect(snowDay.waterSpeedScale).toBeCloseTo(0.58, 5);
    expect(effDay.skyBgSrgb).toEqual({ r: 0.32, g: 0.41, b: 0.54 });
    expect(effDay.celSunTint).toEqual({ r: 0.86, g: 0.92, b: 1.02 });
    expect(effDay.celShadowTint).toEqual({ r: 0.44, g: 0.55, b: 0.74 });
    expect(effDay.celRimTint).toEqual({ r: 0.22, g: 0.32, b: 0.44 });
    expect(effDay.waterTint).toEqual({ r: 0.72, g: 0.85, b: 0.98 });
    expect(effDay.pointGlowScale).toBeCloseTo(baseDay.pointGlowScale * 1.45, 5);
    expect(effDay.sunbeamIntensity).toBeCloseTo(baseDay.sunbeamIntensity * 0.22, 5);
    expect(effDay.contactShadowOpacity).toBeCloseTo(baseDay.contactShadowOpacity * 0.68, 5);

    const dayContrast =
      (luma(effDay.celSunTint) - luma(effDay.celShadowTint)) / luma(effDay.celSunTint);
    expect(dayContrast).toBeGreaterThan(0.28);

    const dayFlakeTint = deriveSnowParticleTint(effDay);
    expect(dayFlakeTint.r).toBeGreaterThan(0.92);
    expect(dayFlakeTint.g).toBeGreaterThan(0.94);
    expect(dayFlakeTint.b).toBeGreaterThan(0.98);

    // 2. Sunset Snow warm rose-amber flake tint
    const snowSunset = weather.evaluate(0.0, 6.0, baseSunset, 90.5, 112.5, 26);
    const sunsetFlakeTint = deriveSnowParticleTint(snowSunset.effectiveDayNight);
    expect(sunsetFlakeTint.r).toBeGreaterThan(sunsetFlakeTint.g);
    expect(sunsetFlakeTint.g).toBeGreaterThan(sunsetFlakeTint.b);

    // 3. Night Snow luminous cobalt-indigo cel contrast & ice-blue flake tint
    const snowNight = weather.evaluate(0.0, 7.0, baseNight, 90.5, 112.5, 26);
    const effNight = snowNight.effectiveDayNight;
    expect(effNight.celSunTint).toEqual({ r: 0.32, g: 0.45, b: 0.72 });
    expect(effNight.celShadowTint).toEqual({ r: 0.16, g: 0.25, b: 0.48 });
    expect(effNight.celRimTint).toEqual({ r: 0.1, g: 0.18, b: 0.32 });
    expect(effNight.skyBgSrgb).toEqual({ r: 0.045, g: 0.075, b: 0.17 });
    expect(effNight.waterTint).toEqual({ r: 0.26, g: 0.39, b: 0.64 });
    expect(effNight.pointGlowScale).toBeCloseTo(baseNight.pointGlowScale * 1.45, 5);

    const nightContrast =
      (luma(effNight.celSunTint) - luma(effNight.celShadowTint)) / luma(effNight.celSunTint);
    expect(nightContrast).toBeGreaterThan(0.28);

    const nightFlakeTint = deriveSnowParticleTint(effNight);
    expect(nightFlakeTint.b).toBeGreaterThan(nightFlakeTint.g);
    expect(nightFlakeTint.g).toBeGreaterThan(nightFlakeTint.r);

    // 4. Zero-pop horizon convergence at 06:00 Dawn and 18:00 Dusk + full 24h C0 continuity
    for (const handoffHour of [6.0, 18.0]) {
      const exact = weather.evaluate(
        0.0,
        8.0,
        evaluateDayNightCycle(handoffHour),
        90.5,
        112.5,
        26,
      ).effectiveDayNight;
      const justBefore = weather.evaluate(
        0.0,
        8.0,
        evaluateDayNightCycle(handoffHour - 0.01),
        90.5,
        112.5,
        26,
      ).effectiveDayNight;
      const justAfter = weather.evaluate(
        0.0,
        8.0,
        evaluateDayNightCycle(handoffHour + 0.01),
        90.5,
        112.5,
        26,
      ).effectiveDayNight;

      expect(maxRgbDiff(exact.celSunTint, exact.celShadowTint)).toBeLessThan(1e-6);
      expect(maxRgbDiff(justBefore.celSunTint, justBefore.celShadowTint)).toBeLessThan(0.02);
      expect(maxRgbDiff(justAfter.celSunTint, justAfter.celShadowTint)).toBeLessThan(0.02);
      expect(maxRgbDiff(justBefore.celSunTint, justAfter.celSunTint)).toBeLessThan(0.01);
      expect(maxRgbDiff(justBefore.celShadowTint, justAfter.celShadowTint)).toBeLessThan(0.01);
      expect(exact.celRimTint).toEqual({ r: 0, g: 0, b: 0 });
    }

    let prev = weather.evaluate(
      0.0,
      10.0,
      evaluateDayNightCycle(0),
      90.5,
      112.5,
      26,
    ).effectiveDayNight;
    for (let i = 1; i <= 2400; i++) {
      const curr = weather.evaluate(
        0.0,
        10.0 + i * 0.01,
        evaluateDayNightCycle(i * 0.01),
        90.5,
        112.5,
        26,
      ).effectiveDayNight;
      expect(maxRgbDiff(prev.celSunTint, curr.celSunTint)).toBeLessThan(0.025);
      expect(maxRgbDiff(prev.celShadowTint, curr.celShadowTint)).toBeLessThan(0.025);
      expect(maxRgbDiff(prev.skyBgSrgb, curr.skyBgSrgb)).toBeLessThan(0.02);
      prev = curr;
    }

    weather.dispose();
  });

  it('fires the 2-pulse Wind Waker lightning flash envelope on triggerLightning() and auto-strikes on storm timer', () => {
    expect(evaluateLightningFlashEnvelope(0.054)).toBeGreaterThan(0.95);
    expect(evaluateLightningFlashEnvelope(0.105)).toBeCloseTo(0.22, 3);
    expect(evaluateLightningFlashEnvelope(0.164)).toBeGreaterThan(0.88);
    expect(evaluateLightningFlashEnvelope(0.285)).toBe(0);

    const weather = createBramblesWeatherSystem(heightfield);
    const baseMidday = evaluateDayNightCycle(12.0);
    weather.setMode('storm', true);

    const boltMesh = weather.group.getObjectByName('BramblesLightningBoltMesh') as
      THREE.Mesh | undefined;
    expect(boltMesh).toBeDefined();

    weather.triggerLightning();

    // Pulse 1 peak (~50ms)
    const pulse1 = weather.evaluate(0.05, 4.05, baseMidday, 100.5, 120.5, 26);
    expect(pulse1.lightningFlash).toBeGreaterThan(0.85);
    expect(boltMesh!.visible).toBe(true);
    expect(pulse1.effectiveDayNight.celSunTint.b).toBeGreaterThan(1.4);
    expect(pulse1.effectiveDayNight.celSunTint.r).toBeGreaterThan(1.3);
    expect(pulse1.effectiveDayNight.skyBgSrgb.b).toBeGreaterThan(0.6);

    const boltLen = Math.hypot(pulse1.lightningDir.x, pulse1.lightningDir.y, pulse1.lightningDir.z);
    expect(boltLen).toBeCloseTo(1.0, 6);
    expect(pulse1.lightningDir.z).toBeLessThan(0);

    // Inter-pulse dip (~105ms total)
    const valley = weather.evaluate(0.055, 4.105, baseMidday, 100.5, 120.5, 26);
    expect(valley.lightningFlash).toBeLessThan(0.3);
    expect(valley.lightningFlash).toBeGreaterThan(0.18);

    // Secondary re-strike (~163ms total)
    const pulse2 = weather.evaluate(0.058, 4.163, baseMidday, 100.5, 120.5, 26);
    expect(pulse2.lightningFlash).toBeGreaterThan(0.85);
    expect(pulse2.effectiveDayNight.celSunTint.b).toBeGreaterThan(1.4);

    // Cleanly returns to 0 by 0.35s total
    const settled = weather.evaluate(0.19, 4.353, baseMidday, 100.5, 120.5, 26);
    expect(settled.lightningFlash).toBe(0);
    expect(boltMesh!.visible).toBe(false);

    // Deterministic periodic storm timer fires automatically within 5.5..8.5s
    let sawAutoStrike = false;
    for (let step = 0; step < 95; step++) {
      const s = weather.evaluate(0.1, 5.0 + step * 0.1, baseMidday, 100.5, 120.5, 26);
      if (s.lightningFlash > 0.2) {
        sawAutoStrike = true;
        break;
      }
    }
    expect(sawAutoStrike).toBe(true);

    weather.dispose();
  });

  it('encodes ground & water surface heights into RG16 DataTexture with < 0.3 mm precision', () => {
    const tex = buildSurfaceHeightTexture(heightfield);
    const data = tex.image.data as Uint8Array;
    expect(tex.image.width).toBe(heightfield.width);
    expect(tex.image.height).toBe(heightfield.height);
    expect(tex.flipY).toBe(false);

    let maxErr = 0;
    let checkedWaterCount = 0;
    for (let i = 0; i < heightfield.cells.length; i++) {
      const cell = heightfield.cells[i]!;
      const groundY = cell.rampDir !== 'none' ? 0.5 * (cell.yTop + cell.yRampLow) : cell.yTop;
      const expectedY = cell.waterKind !== 'none' ? Math.max(groundY, cell.waterY) : groundY;

      const hi = data[i * 4]!;
      const lo = data[i * 4 + 1]!;
      const decodedNorm = (hi * 256 + lo) / 65535;
      const decodedY = decodedNorm * 6.0 - 2.0;

      const err = Math.abs(decodedY - expectedY);
      if (err > maxErr) {
        maxErr = err;
      }
      if (cell.waterKind !== 'none' && !cell.isDeckSpan) {
        checkedWaterCount += 1;
        expect(decodedY).toBeCloseTo(cell.waterY, 3);
      }
    }

    expect(checkedWaterCount).toBeGreaterThan(100);
    expect(maxErr).toBeLessThan(0.0003);
    tex.dispose();
  });
});
