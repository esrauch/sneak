import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { evaluateDayNightCycle } from '../src/render3d/dayNight';
import { solveBramblesHeightfield } from '../src/render3d/terrainHeight';
import type { BramblesMapData, TileSchema } from '../src/render3d/types';
import {
  buildSurfaceHeightTexture,
  createBramblesWeatherSystem,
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
} {
  let meshCount = 0;
  let totalTriangles = 0;
  let visibleMeshCount = 0;

  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      meshCount += 1;
      totalTriangles += geometryTriangleCount(obj.geometry as THREE.BufferGeometry) * obj.count;
      if (obj.visible) {
        visibleMeshCount += 1;
      }
    } else if (obj instanceof THREE.Mesh) {
      meshCount += 1;
      totalTriangles += geometryTriangleCount(obj.geometry as THREE.BufferGeometry);
      if (obj.visible) {
        visibleMeshCount += 1;
      }
    }
  });

  return { meshCount, totalTriangles, visibleMeshCount };
}

describe('weather (Wind Waker GPU Rain, Splash Rings, Forked Bolt & Storm Cel Overcast)', () => {
  const { schema, map } = loadRealFiles();
  const heightfield = solveBramblesHeightfield(map, schema);

  it('starts in clear mode with stormBlend === 0, hidden meshes, unchanged baseDayNight, and <= 3 meshes / < 3,000 tris', () => {
    const weather = createBramblesWeatherSystem(heightfield);
    expect(weather.getMode()).toBe('clear');

    const baseMidday = evaluateDayNightCycle(12.0);
    const state = weather.evaluate(0.016, 1.5, baseMidday, 90.5, 112.5, 26);

    expect(state.mode).toBe('clear');
    expect(state.stormBlend).toBe(0);
    expect(state.lightningFlash).toBe(0);
    expect(state.windStrength).toBeCloseTo(0.018, 5);
    expect(state.waterSpeedScale).toBeCloseTo(1.0, 5);
    expect(state.effectiveDayNight).toEqual(baseMidday);

    const dirLen = Math.hypot(state.lightningDir.x, state.lightningDir.y, state.lightningDir.z);
    expect(dirLen).toBeCloseTo(1.0, 6);

    const stats = countWeatherGroupStats(weather.group);
    expect(stats.meshCount).toBe(3);
    expect(stats.visibleMeshCount).toBe(0);
    expect(stats.totalTriangles).toBe(1_920 + 560 + 48);
    expect(stats.totalTriangles).toBeLessThan(3_000);

    weather.dispose();
  });

  it('switches to storm overcast cleanly: enables rain & splashes, boosts wind/water/lantern glow, and preserves binary cel step', () => {
    const weather = createBramblesWeatherSystem(heightfield);
    const baseMidday = evaluateDayNightCycle(12.0);
    const baseNight = evaluateDayNightCycle(0.0);

    // Smooth transition (~0.75s ease) when instant is false
    weather.setMode('storm', false);
    expect(weather.getMode()).toBe('storm');
    const midTransition = weather.evaluate(0.375, 2.0, baseMidday, 90.5, 112.5, 26);
    expect(midTransition.stormBlend).toBeCloseTo(0.5, 3);
    expect(midTransition.windStrength).toBeGreaterThan(0.05);
    expect(midTransition.windStrength).toBeLessThan(0.14);

    // Instant storm mode
    weather.setMode('storm', true);
    const stormDay = weather.evaluate(0.0, 2.5, baseMidday, 90.5, 112.5, 26);
    expect(stormDay.mode).toBe('storm');
    expect(stormDay.stormBlend).toBe(1);
    expect(stormDay.lightningFlash).toBe(0);
    expect(stormDay.windStrength).toBeCloseTo(0.14, 5);
    expect(stormDay.waterSpeedScale).toBeCloseTo(1.65, 5);

    const rainMesh = weather.group.getObjectByName('BramblesRainInstancedMesh') as
      THREE.InstancedMesh | undefined;
    const splashMesh = weather.group.getObjectByName('BramblesRainSplashesMesh') as
      THREE.InstancedMesh | undefined;
    const boltMesh = weather.group.getObjectByName('BramblesLightningBoltMesh') as
      THREE.Mesh | undefined;

    expect(rainMesh?.visible).toBe(true);
    expect(splashMesh?.visible).toBe(true);
    expect(boltMesh?.visible).toBe(false);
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
    expect(pulse1.lightningDir.z).toBeLessThan(0); // Bolt strikes along upper/northern horizon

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
