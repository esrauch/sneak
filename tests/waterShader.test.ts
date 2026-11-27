import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildTerrainAtlas } from '../src/render3d/art/terrainTiles';
import { solveBramblesHeightfield } from '../src/render3d/terrainHeight';
import {
  applyWaterCelShaderPatch,
  buildBramblesTerrainGroup,
  computeBramblesWaterFields,
} from '../src/render3d/terrainMesh';
import { type BramblesMapData, type TileSchema, worldToLocal } from '../src/render3d/types';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'data/schemas/tiles.json');
const MAP_PATH = path.join(ROOT_DIR, 'data/generated/the-brambles.map.json');

function loadRealFiles(): { schema: TileSchema; map: BramblesMapData } {
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')) as TileSchema;
  const map = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')) as TileSchema & BramblesMapData;
  return { schema, map };
}

function resolveAllShaderChunks(glsl: string): string {
  const step = (src: string): string =>
    src.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_m, name: string) => {
      const chunk = (THREE.ShaderChunk as Record<string, string | undefined>)[name];
      expect(chunk).toBeDefined();
      return chunk ?? '';
    });
  return step(step(glsl));
}

describe('3-Part Wind Waker Water System (Rivers, Near-Shore Surf & Vertical 3D Waterfalls)', () => {
  const { schema, map } = loadRealFiles();
  const heightfield = solveBramblesHeightfield(map, schema);
  const waterFields = computeBramblesWaterFields(map, heightfield);

  it('synthesizes placid impounded canal flow by Owl Dam, brisk chute flow to Toad Hollow, and calm Mirror Pond', () => {
    // 1. Briar Brook (154, 591): impounded pool North of ★1 Owl Dam — gentle southward drift (no brisk white strands)
    const southBrook = waterFields.cellFlowAtWorld(154, 591);
    const southSpeed = Math.hypot(southBrook.fx, southBrook.fz);
    expect(southBrook.fz).toBeGreaterThan(0.2);
    expect(southSpeed).toBeLessThan(0.42);
    expect(Math.abs(southBrook.fx)).toBeLessThan(0.1);

    // 2. Briar Brook (162, 594): flat low-ground canal East of ★1 Owl Dam -> y_sluice — gentle eastward drift
    const eastBrook = waterFields.cellFlowAtWorld(162, 594);
    const eastSpeed = Math.hypot(eastBrook.fx, eastBrook.fz);
    expect(eastBrook.fx).toBeGreaterThan(0.22);
    expect(eastSpeed).toBeLessThan(0.42);
    expect(Math.abs(eastBrook.fz)).toBeLessThan(0.1);

    // 3. Smooth 90-degree bend around ★1 Briar Owl Dam (154, 594): diagonal SE turn, finite placid corners
    const damBendLocal = worldToLocal(map.window, 154, 594);
    const cornerAtBend = waterFields.cornerFlowAt(damBendLocal.lx + 1, damBendLocal.ly + 1);
    expect(Math.hypot(cornerAtBend.fx, cornerAtBend.fz)).toBeGreaterThan(0.15);
    expect(cornerAtBend.fx).toBeGreaterThan(0.05);
    expect(cornerAtBend.fz).toBeGreaterThan(0.05);

    // 4. Free-flowing Toad Hollow chute seg_ysluice_local (173, 600): brisk southward stream (> 2x Owl Dam canal)
    const toadChute = waterFields.cellFlowAtWorld(173, 600);
    const toadSpeed = Math.hypot(toadChute.fx, toadChute.fz);
    expect(toadChute.fz).toBeGreaterThan(0.65);
    expect(Math.abs(toadChute.fx)).toBeLessThan(0.15);
    expect(toadSpeed).toBeGreaterThan(eastSpeed * 2.0);
    expect(toadSpeed).toBeGreaterThan(southSpeed * 2.0);

    // 5. Mirror Pond (151, 485) & (161, 474): calm wide basin (0 flow)
    const mirrorSouth = waterFields.cellFlowAtWorld(151, 485);
    const mirrorEast = waterFields.cellFlowAtWorld(161, 474);
    expect(Math.hypot(mirrorSouth.fx, mirrorSouth.fz)).toBeLessThan(0.05);
    expect(Math.hypot(mirrorEast.fx, mirrorEast.fz)).toBeLessThan(0.05);
  });

  it('propagates 8-pass corner shore-distance (0 at banks, <= 2 in 3-tile canals, > 3.5 in Mirror Pond moat, >= 5 in open lakes)', () => {
    // 1. Dry banks and Mirror Pond's central (151, 482) island have shore distance 0.0
    const brookBank = worldToLocal(map.window, 153, 591);
    const centralIsland = worldToLocal(map.window, 151, 482);
    expect(waterFields.cornerShoreDistAt(brookBank.lx, brookBank.ly)).toBe(0);
    expect(waterFields.cornerShoreDistAt(centralIsland.lx, centralIsland.ly)).toBe(0);

    // 2. Narrow 3-tile Owl Dam canals stay <= 2.0 everywhere (well below 3.5 open-water Voronoi fade)
    for (let wx = 154; wx <= 171; wx++) {
      for (let wy = 593; wy <= 596; wy++) {
        const pt = worldToLocal(map.window, wx, wy);
        expect(waterFields.cornerShoreDistAt(pt.lx, pt.ly)).toBeLessThanOrEqual(2.0);
      }
    }

    // 3. Mirror Pond annular moat around the central island reaches > 4.0 tiles (exceeding 3.5 fade threshold)
    const eastMoat = worldToLocal(map.window, 161, 474);
    const westMoat = worldToLocal(map.window, 143, 476);
    const southMoat = worldToLocal(map.window, 152, 488);
    expect(waterFields.cornerShoreDistAt(eastMoat.lx, eastMoat.ly)).toBeGreaterThan(4.0);
    expect(waterFields.cornerShoreDistAt(westMoat.lx, westMoat.ly)).toBeGreaterThan(4.0);
    expect(waterFields.cornerShoreDistAt(southMoat.lx, southMoat.ly)).toBeGreaterThanOrEqual(4.0);

    // 4. Island-free 20x20 open lake reaches >= 5.0 (up to full 8.0-tile 8-pass chamfer horizon)
    const openRows = Array.from({ length: 20 }, (_, y) =>
      Array.from({ length: 20 }, (_, x) =>
        x === 0 || x === 19 || y === 0 || y === 19 ? '.' : '~',
      ).join(''),
    );
    const openLakeMap: BramblesMapData = {
      ...map,
      window: { wx0: 0, wy0: 0, w: 20, h: 20 },
      rows: openRows,
      default_owner: 'shore',
      owner_rle: Array.from({ length: 20 }, (): ['shore', number][] => [['shore', 20]]),
    };
    const openHf = solveBramblesHeightfield(openLakeMap, schema);
    const openWaterFields = computeBramblesWaterFields(openLakeMap, openHf);
    expect(openWaterFields.cornerShoreDistAt(10, 10)).toBeGreaterThanOrEqual(8.0);
    expect(openWaterFields.cornerShoreDistAt(6, 10)).toBeGreaterThanOrEqual(5.0);
  });

  it('emits tall vertical cascade curtains (aWaterMode=2, height > 0.8) and plunge-pool boils (aWaterMode=3) on all 9 waterfall cells', () => {
    const atlas = buildTerrainAtlas();
    const terrain = buildBramblesTerrainGroup(map, heightfield, atlas);

    const waterfallCells: Array<{ lx: number; ly: number; wx: number; wy: number }> = [];
    for (let ly = 0; ly < heightfield.height; ly++) {
      for (let lx = 0; lx < heightfield.width; lx++) {
        if (heightfield.cellAt(lx, ly).waterKind === 'waterfall') {
          waterfallCells.push({
            lx,
            ly,
            wx: map.window.wx0 + lx,
            wy: map.window.wy0 + ly,
          });
        }
      }
    }
    expect(waterfallCells.length).toBe(9);

    const waterMeshes: THREE.Mesh[] = [];
    terrain.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name.startsWith('BramblesWaterMesh')) {
        waterMeshes.push(obj);
      }
    });
    expect(waterMeshes.length).toBeGreaterThan(0);

    // Every water mesh carries all Wind Waker attributes with finite unit normals
    for (let m = 0; m < waterMeshes.length; m++) {
      const geo = waterMeshes[m]!.geometry;
      const pos = geo.getAttribute('position');
      const norm = geo.getAttribute('normal');
      const flow = geo.getAttribute('aWaterFlow');
      const shore = geo.getAttribute('aShoreDist');
      const mode = geo.getAttribute('aWaterMode');
      const wfUv = geo.getAttribute('aWaterfallUv');

      expect(flow.count).toBe(pos.count);
      expect(shore.count).toBe(pos.count);
      expect(mode.count).toBe(pos.count);
      expect(wfUv.count).toBe(pos.count);

      for (let i = 0; i < pos.count; i++) {
        const nLen = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
        expect(nLen).toBeCloseTo(1.0, 3);
        expect(Number.isFinite(flow.getX(i))).toBe(true);
        expect(Number.isFinite(shore.getX(i))).toBe(true);
      }
    }

    // Check each of the 9 '|' waterfall cells individually
    for (let c = 0; c < waterfallCells.length; c++) {
      const wf = waterfallCells[c]!;
      let minCascadeY = Infinity;
      let maxCascadeY = -Infinity;
      let cascadeVerts = 0;
      let plungeVerts = 0;

      for (let m = 0; m < waterMeshes.length; m++) {
        const geo = waterMeshes[m]!.geometry;
        const pos = geo.getAttribute('position');
        const mode = geo.getAttribute('aWaterMode');

        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          if (x < wf.lx - 0.05 || x > wf.lx + 1.05 || z < wf.ly - 0.75 || z > wf.ly + 1.75) {
            continue;
          }
          const mVal = mode.getX(i);
          if (Math.abs(mVal - 2.0) < 0.01) {
            cascadeVerts++;
            if (y < minCascadeY) minCascadeY = y;
            if (y > maxCascadeY) maxCascadeY = y;
          } else if (Math.abs(mVal - 3.0) < 0.01) {
            plungeVerts++;
          }
        }
      }

      expect(cascadeVerts).toBeGreaterThanOrEqual(24);
      expect(maxCascadeY - minCascadeY).toBeGreaterThan(0.8);
      expect(plungeVerts).toBeGreaterThanOrEqual(12);
    }

    terrain.dispose();
  });

  it('expands all Wind Waker water attributes, varyings, and cel lighting hooks cleanly on Three.js r174', () => {
    const shader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };

    applyWaterCelShaderPatch(shader, {
      uCelEnabled: { value: 1.0 },
      uSunIntensity: { value: 1.62 },
      uWaterTime: { value: 3.4 },
    });

    const resolvedVert = resolveAllShaderChunks(shader.vertexShader);
    const resolvedFrag = resolveAllShaderChunks(shader.fragmentShader);

    expect(resolvedVert).not.toContain('#include');
    expect(resolvedFrag).not.toContain('#include');

    for (const attr of ['aIsShallow', 'aWaterFlow', 'aShoreDist', 'aWaterMode', 'aWaterfallUv']) {
      expect(resolvedVert).toContain(`attribute `);
      expect(resolvedVert).toContain(attr);
    }
    for (const vary of ['vWaterFlow', 'vShoreDist', 'vWaterMode', 'vWaterfallUv']) {
      expect(resolvedVert).toContain(vary);
      expect(resolvedFrag).toContain(vary);
    }
    expect(resolvedFrag).toContain('evaluateWindWakerWaterLinear');
    expect(resolvedFrag).toContain('smoothstep( 3.5, 6.8, vShoreDist )');
    expect(resolvedFrag).toContain('outerLipFoam');
    expect(resolvedFrag).toContain('secondarySurfRing');
    expect(resolvedFrag).not.toContain('vEddyEdge');
    expect(resolvedFrag).not.toContain('edgeB');
    expect(resolvedFrag).not.toContain('9.4');
  });
});
