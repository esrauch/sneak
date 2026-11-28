import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildSpriteAtlas } from '../src/render3d/art/sprites60';
import { buildTerrainAtlas } from '../src/render3d/art/terrainTiles';
import { buildBramblesBillboards } from '../src/render3d/billboards';
import { buildBramblesBuildings } from '../src/render3d/buildings3d';
import { solveBramblesHeightfield } from '../src/render3d/terrainHeight';
import type { BramblesMapData, TileSchema } from '../src/render3d/types';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'data/schemas/tiles.json');
const MAP_PATH = path.join(ROOT_DIR, 'data/generated/the-brambles.map.json');

function loadRealFiles(): { schema: TileSchema; map: BramblesMapData } {
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')) as TileSchema;
  const map = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')) as BramblesMapData;
  return { schema, map };
}

describe('buildBramblesBuildings (3D blocky architectural structures)', () => {
  const { schema, map } = loadRealFiles();
  const heightfield = solveBramblesHeightfield(map, schema);
  const terrainAtlas = buildTerrainAtlas();

  it('builds > 4,000 crisp 3D triangles with 0 NaNs, unit normals, valid UVs, and 10 nookLintels', () => {
    const buildings = buildBramblesBuildings(map, heightfield, terrainAtlas);

    expect(buildings.nookLintels).toHaveLength(10);
    const seenIds = new Set<string>();
    for (let i = 0; i < buildings.nookLintels.length; i++) {
      const anchor = buildings.nookLintels[i];
      seenIds.add(anchor.id);
      expect(Number.isFinite(anchor.centerX)).toBe(true);
      expect(Number.isFinite(anchor.lintelY)).toBe(true);
      expect(Number.isFinite(anchor.frontZ)).toBe(true);
      // Lintel projects South (+Z) past tile center
      const ly = anchor.wy - map.window.wy0;
      expect(anchor.frontZ).toBeGreaterThan(ly + 1.5);
    }
    expect(seenIds.has('T01')).toBe(true);
    expect(seenIds.has('T05')).toBe(true);
    expect(seenIds.has('T08')).toBe(true);
    expect(seenIds.has('T09')).toBe(true);
    expect(seenIds.has('T15')).toBe(true);

    let totalTriangles = 0;
    let meshCount = 0;

    buildings.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      meshCount++;
      const geo = obj.geometry as THREE.BufferGeometry;
      const pos = geo.getAttribute('position');
      const norm = geo.getAttribute('normal');
      const uv = geo.getAttribute('uv');

      expect(pos).toBeDefined();
      expect(norm).toBeDefined();
      expect(uv).toBeDefined();
      expect(pos.count % 3).toBe(0);
      totalTriangles += pos.count / 3;

      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        const pz = pos.getZ(i);
        expect(Number.isFinite(px)).toBe(true);
        expect(Number.isFinite(py)).toBe(true);
        expect(Number.isFinite(pz)).toBe(true);

        const nx = norm.getX(i);
        const ny = norm.getY(i);
        const nz = norm.getZ(i);
        expect(Number.isFinite(nx)).toBe(true);
        expect(Number.isFinite(ny)).toBe(true);
        expect(Number.isFinite(nz)).toBe(true);
        const nLen = Math.hypot(nx, ny, nz);
        expect(nLen).toBeCloseTo(1.0, 3);

        const u = uv.getX(i);
        const v = uv.getY(i);
        expect(Number.isFinite(u)).toBe(true);
        expect(Number.isFinite(v)).toBe(true);
        expect(u).toBeGreaterThanOrEqual(0);
        expect(u).toBeLessThanOrEqual(1);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    });

    expect(meshCount).toBeGreaterThanOrEqual(2);
    expect(meshCount).toBeLessThanOrEqual(27);
    expect(totalTriangles).toBeGreaterThan(4000);

    // Clean animation tick & disposal
    buildings.update(0);
    buildings.update(0.45);
    buildings.update(1.1);
    buildings.dispose();
  }, 15_000);

  it('mounts Nook Bomb Crest plaques flush on the 3D lintel face without rotating on camera yaw', () => {
    const buildings = buildBramblesBuildings(map, heightfield, terrainAtlas);
    const spriteAtlas = buildSpriteAtlas();
    const billboards = buildBramblesBillboards(
      map,
      heightfield,
      spriteAtlas,
      buildings.nookLintels,
    );

    const plaqueMesh = billboards.group.getObjectByName('nookLintelPlaques') as
      THREE.InstancedMesh | undefined;
    expect(plaqueMesh).toBeDefined();
    expect(plaqueMesh!.count).toBeGreaterThanOrEqual(20);

    const beforeYaw = new Float32Array(plaqueMesh!.instanceMatrix.array);
    billboards.setCameraYaw(THREE.MathUtils.degToRad(22));
    const afterYaw = plaqueMesh!.instanceMatrix.array;

    for (let i = 0; i < beforeYaw.length; i++) {
      expect(afterYaw[i]).toBeCloseTo(beforeYaw[i], 6);
    }

    billboards.update(0.5);
    billboards.dispose();
    buildings.dispose();
  });
});
