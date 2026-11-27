import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { solveBramblesHeightfield } from '../src/render3d/terrainHeight';
import {
  tileCenterX,
  tileCenterZ,
  worldToLocal,
  type BramblesMapData,
  type TileSchema,
} from '../src/render3d/types';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'data/schemas/tiles.json');
const MAP_PATH = path.join(ROOT_DIR, 'data/generated/the-brambles.map.json');

function loadRealFiles(): { schema: TileSchema; map: BramblesMapData } {
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')) as TileSchema;
  const map = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')) as BramblesMapData;
  return { schema, map };
}

describe('solveBramblesHeightfield (real Brambles map)', () => {
  const { schema, map } = loadRealFiles();
  const hf = solveBramblesHeightfield(map, schema);

  it('produces 275x283 finite cells with decoded regional owners and schema tileIds', () => {
    expect(hf.width).toBe(275);
    expect(hf.height).toBe(283);
    expect(hf.wx0).toBe(0);
    expect(hf.wy0).toBe(446);
    expect(hf.cells.length).toBe(275 * 283);

    const seenOwners = new Set<string>();
    for (let i = 0; i < hf.cells.length; i++) {
      const c = hf.cells[i];
      expect(Number.isFinite(c.yTop)).toBe(true);
      expect(Number.isFinite(c.yRampLow)).toBe(true);
      expect(Number.isFinite(c.yDeckBottom)).toBe(true);
      expect(Number.isFinite(c.yUnderFloor)).toBe(true);
      expect(Number.isFinite(c.waterY)).toBe(true);
      expect(c.tileId).not.toBe('unknown');
      seenOwners.add(c.owner);
    }

    expect(seenOwners.has('brambles')).toBe(true);
    expect(seenOwners.has('garden')).toBe(true);
    expect(seenOwners.has('quarry')).toBe(true);
    expect(seenOwners.has('shore')).toBe(true);
  });

  it('recesses deep/shallow water, waterfalls, dry aqueducts, and pits cleanly below ground', () => {
    let deepCount = 0;
    let shallowCount = 0;
    let waterfallCount = 0;
    let dryCount = 0;
    let pitCount = 0;

    for (let i = 0; i < hf.cells.length; i++) {
      const c = hf.cells[i];
      if (c.char === '~') {
        deepCount++;
        expect(c.yTop).toBeCloseTo(-0.48, 5);
        expect(c.waterKind).toBe('deep');
        expect(c.waterY).toBeCloseTo(-0.22, 5);
      } else if (c.char === ';') {
        shallowCount++;
        expect(c.yTop).toBeCloseTo(-0.28, 5);
        expect(c.waterKind).toBe('shallow');
        expect(c.waterY).toBeCloseTo(-0.14, 5);
      } else if (c.char === '|') {
        waterfallCount++;
        expect(c.yTop).toBeCloseTo(-0.36, 5);
        expect(c.waterKind).toBe('waterfall');
        expect(c.waterY).toBeCloseTo(-0.2, 5);
      } else if (c.char === 'a' || c.char === 'S') {
        dryCount++;
        expect(c.yTop).toBeCloseTo(-0.35, 5);
      } else if (c.char === '^') {
        pitCount++;
        expect(c.yTop).toBeCloseTo(-1.2, 5);
      }
    }

    expect(deepCount).toBeGreaterThan(500);
    expect(shallowCount).toBeGreaterThan(100);
    expect(waterfallCount).toBeGreaterThan(0);
    expect(dryCount).toBeGreaterThan(300);
    expect(pitCount).toBeGreaterThan(20);
  });

  it('creates 3D deck spans on h, q, and N with recessed water/canal/pit underfloors', () => {
    let bridgeCount = 0;
    let drawbridgeWaterCount = 0;
    let drawbridgePitCount = 0;

    for (let i = 0; i < hf.cells.length; i++) {
      const c = hf.cells[i];
      if (c.char === 'h' || c.char === 'q' || c.char === 'N') {
        expect(c.isDeckSpan).toBe(true);
        expect(c.yTop).toBeCloseTo(0.08, 5);
        expect(c.yDeckBottom).toBeCloseTo(-0.04, 5);
        expect(c.yUnderFloor).toBeLessThan(c.yDeckBottom);
      }
      if (c.char === 'h') {
        bridgeCount++;
      }
      if (c.char === 'N') {
        if (c.waterKind === 'deep') {
          drawbridgeWaterCount++;
          expect(c.yUnderFloor).toBeCloseTo(-0.48, 5);
          expect(c.waterY).toBeCloseTo(-0.22, 5);
        } else {
          drawbridgePitCount++;
          expect(c.yUnderFloor).toBeCloseTo(-1.2, 5);
        }
      }
    }

    expect(bridgeCount).toBe(25);
    expect(drawbridgeWaterCount).toBeGreaterThan(0);
    expect(drawbridgePitCount).toBeGreaterThan(0);
  });

  it('steps border H/F ridges (2.10 -> 1.55 -> 1.05 -> 0.52) and interior 0.95 cliff faces cleanly', () => {
    // Row 0 West border begins with "FFHFF"
    expect(hf.cellAt(0, 0).char).toBe('F');
    expect(hf.cellAt(1, 0).char).toBe('F');
    expect(hf.cellAt(2, 0).char).toBe('H');
    expect(hf.cellAt(3, 0).char).toBe('F');
    expect(hf.cellAt(4, 0).char).toBe('F');

    expect(hf.cellAt(2, 0).yTop).toBeCloseTo(2.1, 5);
    expect(hf.cellAt(1, 0).yTop).toBeCloseTo(1.05, 5);
    expect(hf.cellAt(3, 0).yTop).toBeCloseTo(1.05, 5);
    expect(hf.cellAt(0, 0).yTop).toBeCloseTo(0.52, 5);
    expect(hf.cellAt(4, 0).yTop).toBeCloseTo(0.52, 5);

    // East quarry/garden border spine "FF[H]FF" at row 0 around lx = 167..173
    const hEast = map.rows[0].indexOf('[H]');
    expect(hEast).toBeGreaterThan(100);
    expect(hf.cellAt(hEast - 2, 0).yTop).toBeCloseTo(0.52, 5);
    expect(hf.cellAt(hEast - 1, 0).yTop).toBeCloseTo(1.05, 5);
    expect(hf.cellAt(hEast, 0).yTop).toBeCloseTo(1.55, 5);
    expect(hf.cellAt(hEast + 1, 0).yTop).toBeCloseTo(2.1, 5);
    expect(hf.cellAt(hEast + 2, 0).yTop).toBeCloseTo(1.55, 5);
    expect(hf.cellAt(hEast + 3, 0).yTop).toBeCloseTo(1.05, 5);
    expect(hf.cellAt(hEast + 4, 0).yTop).toBeCloseTo(0.52, 5);

    // Interior Escher terrace below ESC-MABE-WELL (0.95 -> 0.48 -> 0.22)
    expect(hf.cellAt(112, 106).char).toBe('_');
    expect(hf.cellAt(112, 106).yTop).toBeCloseTo(0.95, 5);
    expect(hf.cellAt(112, 107).char).toBe('F');
    expect(hf.cellAt(112, 107).yTop).toBeCloseTo(0.48, 5);
    expect(hf.cellAt(112, 108).char).toBe('F');
    expect(hf.cellAt(112, 108).yTop).toBeCloseTo(0.22, 5);
  });

  it('assigns non-none 3D wedge ramps to all Escher end-caps (<, >, () and back-shoulders', () => {
    let capCount = 0;
    for (let i = 0; i < hf.cells.length; i++) {
      const c = hf.cells[i];
      if (c.char === '<' || c.char === '>' || c.char === '(' || c.char === ')') {
        capCount++;
        expect(c.rampDir).not.toBe('none');
        expect(c.yTop).toBeCloseTo(0.95, 5);
        expect(c.yRampLow).toBeCloseTo(0.0, 5);
      }
    }
    expect(capCount).toBe(10);

    // Back-shoulder north of ESC-MABE-WELL west lip '_' at (109, 104) -> (109, 103) is 'f'
    const backShoulder = hf.cellAt(109, 103);
    expect(backShoulder.rampDir).toBe('s');
    expect(backShoulder.yTop).toBeCloseTo(0.95, 5);
    expect(backShoulder.yRampLow).toBeCloseTo(0.0, 5);
    expect(hf.groundYAt(109, 103)).toBeCloseTo(0.475, 5);
  });

  it('supports coordinate helpers, explicit n/s/e/w ramps, and water currents on synthetic slices', () => {
    expect(tileCenterX(10)).toBe(10.5);
    expect(tileCenterZ(20)).toBe(20.5);
    expect(worldToLocal(map.window, 90, 562)).toEqual({ lx: 90, ly: 116 });
    expect(hf.groundYAtWorld(90, 562)).toBe(hf.groundYAt(90, 116));

    const miniMap: BramblesMapData = {
      format: 'sneak-biome-map-v1',
      tile_schema_version: 1,
      biome_id: 'test',
      title: 'Test',
      dominant_bomb: 'fire',
      window: { wx0: 10, wy0: 20, w: 5, h: 3 },
      default_owner: 'brambles',
      rows: ['#e.12', 'n.)34', '.w#..'],
      owner_rle: [[['brambles', 5]], [['garden', 5]], [['quarry', 5]]],
      trees: [],
      markers: [],
      rays: [],
      cliffs: [],
    };
    const miniHf = solveBramblesHeightfield(miniMap, schema);
    expect(miniHf.cellAt(1, 0).rampDir).toBe('w');
    expect(miniHf.cellAt(1, 0).yTop).toBeCloseTo(1.25, 5);
    expect(miniHf.cellAt(1, 0).yRampLow).toBeCloseTo(0.0, 5);
    expect(miniHf.cellAt(0, 1).rampDir).toBe('n');
    expect(miniHf.cellAt(1, 2).rampDir).toBe('e');
    expect(miniHf.cellAt(2, 1).rampDir).toBe('n');
    expect(miniHf.cellAt(3, 0).waterKind).toBe('current_n');
    expect(miniHf.cellAt(4, 0).waterKind).toBe('current_s');
    expect(miniHf.cellAt(3, 1).waterKind).toBe('current_e');
    expect(miniHf.cellAt(4, 1).waterKind).toBe('current_w');
  });
});
