import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CANONICAL_47_BLOB_BITS, bitsToNeighbourMask } from '../src/render3d/art/chr8';
import {
  BG_PALETTES,
  BIOME_OWNERS,
  INK,
  OBJ_PALETTES,
  isRgb555,
  rgbToHsl,
} from '../src/render3d/art/palette';
import { buildSpriteAtlas } from '../src/render3d/art/sprites60';
import { BUILDING_FACE_KEYS, buildTerrainAtlas } from '../src/render3d/art/terrainTiles';
import type {
  BramblesMapData,
  BuildingFaceKey,
  TileSchema,
  UvRect,
  WaterKind,
} from '../src/render3d/types';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const SCHEMA_PATH = path.join(ROOT_DIR, 'data/schemas/tiles.json');
const MAP_PATH = path.join(ROOT_DIR, 'data/generated/the-brambles.map.json');

const tileSchema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')) as TileSchema;
const bramblesMap = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')) as BramblesMapData;

function assertValidUv(uv: UvRect, atlasW: number, atlasH: number): void {
  expect(uv.u0).toBeGreaterThanOrEqual(0);
  expect(uv.u1).toBeGreaterThan(uv.u0);
  expect(uv.u1).toBeLessThanOrEqual(1);
  expect(uv.v0).toBeGreaterThanOrEqual(0);
  expect(uv.v1).toBeGreaterThan(uv.v0);
  expect(uv.v1).toBeLessThanOrEqual(1);
  expect(uv.pxW).toBeGreaterThan(0);
  expect(uv.pxH).toBeGreaterThan(0);
  expect(Math.round((uv.u1 - uv.u0) * atlasW)).toBe(uv.pxW);
  expect(Math.round((uv.v1 - uv.v0) * atlasH)).toBe(uv.pxH);
}

function countOpaquePixels(rgba: Uint8Array, atlasW: number, _atlasH: number, uv: UvRect): number {
  const x0 = Math.round(uv.u0 * atlasW);
  const y0 = Math.round(uv.v0 * (_atlasH || 1));
  let opaque = 0;
  for (let y = y0; y < y0 + uv.pxH; y++) {
    for (let x = x0; x < x0 + uv.pxW; x++) {
      if ((rgba[(y * atlasW + x) * 4 + 3] ?? 0) >= 200) {
        opaque++;
      }
    }
  }
  return opaque;
}

function uvDigest(rgba: Uint8Array, atlasW: number, atlasH: number, uv: UvRect): string {
  const x0 = Math.round(uv.u0 * atlasW);
  const y0 = Math.round(uv.v0 * atlasH);
  let hash = 2166136261;
  for (let y = y0; y < y0 + uv.pxH; y++) {
    for (let x = x0; x < x0 + uv.pxW; x++) {
      const off = (y * atlasW + x) * 4;
      for (let c = 0; c < 4; c++) {
        hash = Math.imul(hash ^ (rgba[off + c] ?? 0), 16777619) >>> 0;
      }
    }
  }
  return `${uv.pxW}x${uv.pxH}:${hash.toString(16)}`;
}

describe('RGB555 regional palettes & 47-state CHR8 blob autotiler', () => {
  it('quantizes colours to hardware RGB555 and defines distinct BiomeOwner tints', () => {
    expect(isRgb555(INK)).toBe(true);
    for (let i = 0; i < BIOME_OWNERS.length; i++) {
      const owner = BIOME_OWNERS[i];
      if (!owner) continue;
      const pals = BG_PALETTES[owner];
      for (const pal of Object.values(pals)) {
        for (let c = 0; c < pal.length; c++) {
          const swatch = pal[c];
          if (swatch) expect(isRgb555(swatch)).toBe(true);
        }
      }
    }
    for (const pal of Object.values(OBJ_PALETTES)) {
      for (let c = 0; c < pal.length; c++) {
        const swatch = pal[c];
        if (swatch) expect(isRgb555(swatch)).toBe(true);
      }
    }
    expect(BG_PALETTES.brambles.floor[1]).not.toEqual(BG_PALETTES.garden.floor[1]);
    expect(BG_PALETTES.quarry.floor[1]).not.toEqual(BG_PALETTES.shore.floor[1]);
    expect(CANONICAL_47_BLOB_BITS).toHaveLength(47);
  });

  it('keeps BiomeOwner grass, foliage, limestone, water, and INK within bright-yet-gentle Wind Waker / OoT-3D HSL bounds', () => {
    const [, inkS, inkL] = rgbToHsl(INK);
    const inkLuma = (0.299 * INK[0] + 0.587 * INK[1] + 0.114 * INK[2]) / 255;
    expect(inkL).toBeGreaterThanOrEqual(0.15);
    expect(inkL).toBeLessThanOrEqual(0.28);
    expect(inkLuma).toBeGreaterThanOrEqual(0.14);
    expect(inkS).toBeLessThanOrEqual(0.35);

    for (const owner of BIOME_OWNERS) {
      const pals = BG_PALETTES[owner];

      // Meadow grass: bright sunlit L >= 0.52, restrained S <= 0.48, hue-shifted ramp
      const [tipH, tipS, tipL] = rgbToHsl(pals.floor[0]);
      const [grassH, grassS, grassL] = rgbToHsl(pals.floor[1]);
      const [, pathS, pathL] = rgbToHsl(pals.floor[2]);
      const [shadeH, shadeS, shadeL] = rgbToHsl(pals.floor[3]);

      expect(grassL).toBeGreaterThanOrEqual(0.52);
      expect(grassL).toBeLessThanOrEqual(0.68);
      expect(grassS).toBeGreaterThanOrEqual(0.28);
      expect(grassS).toBeLessThanOrEqual(0.48);

      expect(tipL).toBeGreaterThan(grassL);
      expect(tipS).toBeLessThanOrEqual(0.5);
      expect(tipH).toBeLessThan(grassH); // sunlit tips shift warmer toward golden-chartreuse
      expect(shadeL).toBeLessThan(grassL);
      expect(shadeL).toBeGreaterThanOrEqual(0.35);
      expect(shadeS).toBeLessThanOrEqual(0.4);
      expect(shadeH).toBeGreaterThan(grassH); // grass shade shifts cooler toward viridian/sage

      // Sun-bleached paths
      expect(pathL).toBeGreaterThanOrEqual(0.66);
      expect(pathS).toBeLessThanOrEqual(0.44);

      // Woodland foliage: restrained canopy chroma & colorful viridian shade (never black)
      const [, crownS, crownL] = rgbToHsl(pals.foliage[1]);
      const [, midLeafS, midLeafL] = rgbToHsl(pals.foliage[2]);
      const [deepLeafH, deepLeafS, deepLeafL] = rgbToHsl(pals.foliage[3]);
      expect(crownL).toBeGreaterThanOrEqual(0.62);
      expect(crownS).toBeLessThanOrEqual(0.48);
      expect(midLeafL).toBeGreaterThanOrEqual(0.43);
      expect(midLeafS).toBeLessThanOrEqual(0.44);
      expect(deepLeafL).toBeGreaterThanOrEqual(0.26);
      expect(deepLeafS).toBeLessThanOrEqual(0.4);
      expect(deepLeafH).toBeGreaterThanOrEqual(140);

      // Limestone walls & cobble mortar: bright stone & soft warm taupe/slate seams (never black)
      const [, wallHiS, wallHiL] = rgbToHsl(pals.wall[0]);
      const [, wallMidS, wallMidL] = rgbToHsl(pals.wall[1]);
      const [, wallSeamS, wallSeamL] = rgbToHsl(pals.wall[3]);
      expect(wallHiL).toBeGreaterThanOrEqual(0.74);
      expect(wallHiS).toBeLessThanOrEqual(0.3);
      expect(wallMidL).toBeGreaterThanOrEqual(0.56);
      expect(wallMidS).toBeLessThanOrEqual(0.28);
      expect(wallSeamL).toBeGreaterThanOrEqual(0.3);
      expect(wallSeamS).toBeLessThanOrEqual(0.24);

      const [, cobbleMortarS, cobbleMortarL] = rgbToHsl(pals.cobble[3]);
      expect(cobbleMortarL).toBeGreaterThanOrEqual(0.38);
      expect(cobbleMortarS).toBeLessThanOrEqual(0.22);

      // Cerulean-aqua water & lagoon shallows
      const [deepWaterH, deepWaterS, deepWaterL] = rgbToHsl(pals.water[2]);
      const [shallowH, shallowS, shallowL] = rgbToHsl(pals.shallow[2]);
      expect(deepWaterH).toBeGreaterThanOrEqual(192);
      expect(deepWaterH).toBeLessThanOrEqual(212);
      expect(deepWaterL).toBeGreaterThanOrEqual(0.5);
      expect(deepWaterS).toBeLessThanOrEqual(0.66);
      expect(shallowH).toBeGreaterThanOrEqual(182);
      expect(shallowH).toBeLessThanOrEqual(200);
      expect(shallowL).toBeGreaterThan(deepWaterL);
      expect(shallowS).toBeLessThanOrEqual(0.6);
    }
  });
});

describe('buildTerrainAtlas()', () => {
  const terrain = buildTerrainAtlas();

  it('produces valid dimensions, padded 2px extruded gutters, and 100% opaque square gouache tiles', () => {
    expect(terrain.width).toBeGreaterThan(0);
    expect(terrain.height).toBeGreaterThan(0);
    expect(terrain.rgba.length).toBe(terrain.width * terrain.height * 4);

    const uvEntries = Object.entries(terrain.uvs);
    expect(uvEntries.length).toBeGreaterThan(700);

    for (let i = 0; i < uvEntries.length; i++) {
      const entry = uvEntries[i];
      if (!entry) continue;
      const [, uv] = entry;
      assertValidUv(uv, terrain.width, terrain.height);
      expect(uv.pxW).toBeGreaterThanOrEqual(16);
      expect(uv.pxH).toBe(uv.pxW);
      expect(countOpaquePixels(terrain.rgba, terrain.width, terrain.height, uv)).toBe(
        uv.pxW * uv.pxH,
      );
    }

    // Check 2px border gutter extrusion on a sample slot
    const sample = terrain.uvs['brambles:grassDaisy'];
    expect(sample).toBeDefined();
    if (sample) {
      const ix = Math.round(sample.u0 * terrain.width);
      const iy = Math.round(sample.v0 * terrain.height);
      for (let g = 1; g <= 2; g++) {
        for (let x = 0; x < sample.pxW; x++) {
          const innerTop = (iy * terrain.width + (ix + x)) * 4;
          const gutterTop = ((iy - g) * terrain.width + (ix + x)) * 4;
          expect(terrain.rgba.slice(gutterTop, gutterTop + 4)).toEqual(
            terrain.rgba.slice(innerTop, innerTop + 4),
          );
        }
      }
    }
  });

  it('resolves top, side, water, and prop-box UVs for 100% of schema & Brambles map tiles', () => {
    const allChars = new Set<string>(tileSchema.tiles.map((t) => t.char));
    for (let r = 0; r < bramblesMap.rows.length; r++) {
      const row = bramblesMap.rows[r] ?? '';
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch) allChars.add(ch);
      }
    }

    const sampleMask = bitsToNeighbourMask(CANONICAL_47_BLOB_BITS[12] ?? 0);
    for (const ch of allChars) {
      for (const owner of BIOME_OWNERS) {
        const topUv = terrain.resolveTopUv(ch, owner, 17, 29, sampleMask, sampleMask);
        assertValidUv(topUv, terrain.width, terrain.height);
        const lowSide = terrain.resolveSideUv(ch, owner, 0.45, 17, 29);
        const highSide = terrain.resolveSideUv(ch, owner, 1.4, 17, 29);
        assertValidUv(lowSide, terrain.width, terrain.height);
        assertValidUv(highSide, terrain.width, terrain.height);
      }
    }

    // Cobble road ('r') is visually distinct from dirt path (':')
    const dirtUv = terrain.resolveTopUv(':', 'brambles', 4, 4);
    const cobbleUv = terrain.resolveTopUv('r', 'brambles', 4, 4);
    expect(uvDigest(terrain.rgba, terrain.width, terrain.height, cobbleUv)).not.toBe(
      uvDigest(terrain.rgba, terrain.width, terrain.height, dirtUv),
    );

    // 47-state ROCK_WALL_BLOB ('#', '%', 'H') bevels exposed rims & varies interior crags
    const isolatedMask = bitsToNeighbourMask(0);
    const fullMask = bitsToNeighbourMask(0xff);
    const rockEdgeUv = terrain.resolveTopUv(
      '#',
      'brambles',
      2,
      3,
      undefined,
      undefined,
      isolatedMask,
    );
    const rockInnerUv = terrain.resolveTopUv('#', 'brambles', 2, 3, undefined, undefined, fullMask);
    expect(uvDigest(terrain.rgba, terrain.width, terrain.height, rockEdgeUv)).not.toBe(
      uvDigest(terrain.rgba, terrain.width, terrain.height, rockInnerUv),
    );
    const innerCragDigests = new Set<string>();
    for (let lx = 0; lx < 12; lx++) {
      for (let ly = 0; ly < 12; ly++) {
        const uv = terrain.resolveTopUv('#', 'brambles', lx, ly, undefined, undefined, fullMask);
        innerCragDigests.add(uvDigest(terrain.rgba, terrain.width, terrain.height, uv));
      }
    }
    expect(innerCragDigests.size).toBe(4);
    const crackedRimUv = terrain.resolveTopUv(
      '%',
      'brambles',
      5,
      6,
      undefined,
      undefined,
      isolatedMask,
    );
    assertValidUv(crackedRimUv, terrain.width, terrain.height);

    // 3-frame animated water across all WaterKind variants
    const waterKinds: WaterKind[] = [
      'deep',
      'shallow',
      'current_n',
      'current_s',
      'current_e',
      'current_w',
      'waterfall',
    ];
    for (const wk of waterKinds) {
      const f0 = terrain.resolveWaterUv(wk, 0);
      const f1 = terrain.resolveWaterUv(wk, 1);
      const f2 = terrain.resolveWaterUv(wk, 2);
      assertValidUv(f0, terrain.width, terrain.height);
      assertValidUv(f1, terrain.width, terrain.height);
      assertValidUv(f2, terrain.width, terrain.height);
      expect(uvDigest(terrain.rgba, terrain.width, terrain.height, f0)).not.toBe(
        uvDigest(terrain.rgba, terrain.width, terrain.height, f1),
      );
    }

    // 3D crate ('W') & push-stone ('P') top and side faces
    const crateTop = terrain.resolvePropBoxUv('W', 'top');
    const crateSide = terrain.resolvePropBoxUv('W', 'side');
    const stoneTop = terrain.resolvePropBoxUv('P', 'top');
    const stoneSide = terrain.resolvePropBoxUv('P', 'side');
    assertValidUv(crateTop, terrain.width, terrain.height);
    assertValidUv(crateSide, terrain.width, terrain.height);
    assertValidUv(stoneTop, terrain.width, terrain.height);
    assertValidUv(stoneSide, terrain.width, terrain.height);
    expect(uvDigest(terrain.rgba, terrain.width, terrain.height, crateTop)).not.toBe(
      uvDigest(terrain.rgba, terrain.width, terrain.height, stoneTop),
    );
  });

  it('authors all 26 architectural RGB555 BuildingFaceKey textures with 2px extruded gutters', () => {
    const expectedKeys: BuildingFaceKey[] = [
      'shrine_wall',
      'shrine_plinth',
      'shrine_lintel',
      'shrine_roof_slope',
      'shrine_roof_top',
      'twin_jade_pillar',
      'twin_gold_pillar',
      'hidden_moss_roof',
      'oak_bark_wall',
      'oak_bark_top',
      'timber_beam',
      'balcony_deck',
      'wood_shingle_slope',
      'dam_masonry',
      'dam_parapet',
      'owl_relief_stone',
      'brass_lens_0',
      'brass_lens_1',
      'iron_portcullis',
      'dark_recess',
      'studded_door',
      'drawbridge_leaf',
      'fence_rail',
      'mirror_frame_brass',
      'mirror_glass',
      'lantern_glow',
    ];
    expect(expectedKeys).toHaveLength(26);
    expect(BUILDING_FACE_KEYS).toEqual(expectedKeys);

    const digests = new Set<string>();
    for (const key of expectedKeys) {
      const uv = terrain.resolveBuildingUv(key);
      assertValidUv(uv, terrain.width, terrain.height);
      const tileW = uv.pxW;
      const tileH = uv.pxH;
      expect(tileW).toBeGreaterThanOrEqual(16);
      expect(tileH).toBe(tileW);
      expect(countOpaquePixels(terrain.rgba, terrain.width, terrain.height, uv)).toBe(
        tileW * tileH,
      );

      const ix = Math.round(uv.u0 * terrain.width);
      const iy = Math.round(uv.v0 * terrain.height);
      const tileColors = new Set<string>();
      for (let y = 0; y < tileH; y++) {
        for (let x = 0; x < tileW; x++) {
          const off = ((iy + y) * terrain.width + (ix + x)) * 4;
          const r = terrain.rgba[off] ?? 0;
          const g = terrain.rgba[off + 1] ?? 0;
          const b = terrain.rgba[off + 2] ?? 0;
          expect(isRgb555([r, g, b])).toBe(true);
          tileColors.add(`${r},${g},${b}`);
        }
      }
      expect(tileColors.size).toBeGreaterThanOrEqual(2);

      // Verify 2px clamped border gutter extrusion on all 4 sides
      for (let g = 1; g <= 2; g++) {
        for (let x = 0; x < tileW; x++) {
          const innerTop = (iy * terrain.width + (ix + x)) * 4;
          const gutterTop = ((iy - g) * terrain.width + (ix + x)) * 4;
          const innerBot = ((iy + tileH - 1) * terrain.width + (ix + x)) * 4;
          const gutterBot = ((iy + tileH - 1 + g) * terrain.width + (ix + x)) * 4;
          expect(terrain.rgba.slice(gutterTop, gutterTop + 4)).toEqual(
            terrain.rgba.slice(innerTop, innerTop + 4),
          );
          expect(terrain.rgba.slice(gutterBot, gutterBot + 4)).toEqual(
            terrain.rgba.slice(innerBot, innerBot + 4),
          );
        }
        for (let y = 0; y < tileH; y++) {
          const innerLeft = ((iy + y) * terrain.width + ix) * 4;
          const gutterLeft = ((iy + y) * terrain.width + (ix - g)) * 4;
          const innerRight = ((iy + y) * terrain.width + (ix + tileW - 1)) * 4;
          const gutterRight = ((iy + y) * terrain.width + (ix + tileW - 1 + g)) * 4;
          expect(terrain.rgba.slice(gutterLeft, gutterLeft + 4)).toEqual(
            terrain.rgba.slice(innerLeft, innerLeft + 4),
          );
          expect(terrain.rgba.slice(gutterRight, gutterRight + 4)).toEqual(
            terrain.rgba.slice(innerRight, innerRight + 4),
          );
        }
      }

      digests.add(uvDigest(terrain.rgba, terrain.width, terrain.height, uv));
    }
    expect(digests.size).toBe(26);
  });
});

describe('buildSpriteAtlas()', () => {
  const atlas = buildSpriteAtlas();

  it('packs valid in-bounds UvRects with non-empty opaque RGB555 pixels and parallel normalRgba gutters', () => {
    expect(atlas.width).toBe(1024);
    expect(atlas.height).toBeGreaterThan(0);
    expect(atlas.rgba.length).toBe(atlas.width * atlas.height * 4);
    expect(atlas.normalRgba.length).toBe(atlas.rgba.length);

    const entries = Object.entries(atlas.sprites);
    expect(entries.length).toBeGreaterThan(60);

    for (let i = 0; i < entries.length; i++) {
      const item = entries[i];
      if (!item) continue;
      const [id, entry] = item;
      expect(entry.worldW).toBeGreaterThan(0);
      expect(entry.worldH).toBeGreaterThan(0);
      for (let f = 0; f < 2; f++) {
        const uv = entry.frames[f];
        if (!uv) continue;
        assertValidUv(uv, atlas.width, atlas.height);
        expect(countOpaquePixels(atlas.rgba, atlas.width, atlas.height, uv)).toBeGreaterThan(20);
        // Every grounded sprite must plant its base within 0..1 px of bottom edge v1
        if (!id.startsWith('crest_') && !id.startsWith('crown_')) {
          const x0 = Math.round(uv.u0 * atlas.width);
          const y0 = Math.round(uv.v0 * atlas.height);
          let maxY = -1;
          for (let y = 0; y < uv.pxH; y++) {
            for (let x = 0; x < uv.pxW; x++) {
              if ((atlas.rgba[((y0 + y) * atlas.width + (x0 + x)) * 4 + 3] ?? 0) >= 200) {
                maxY = y;
              }
            }
          }
          expect(uv.pxH - 1 - maxY, `Floating sprite ${id}`).toBeLessThanOrEqual(1);
        }
      }
    }

    // Verify 2px border gutter extrusion on BOTH rgba and normalRgba for Sneak
    const sneakUv = atlas.getSneakSprite().frames[0];
    const sx = Math.round(sneakUv.u0 * atlas.width);
    const sy = Math.round(sneakUv.v0 * atlas.height);
    for (let g = 1; g <= 2; g++) {
      for (let x = 0; x < sneakUv.pxW; x++) {
        const innerBot = ((sy + sneakUv.pxH - 1) * atlas.width + (sx + x)) * 4;
        const gutterBot = ((sy + sneakUv.pxH - 1 + g) * atlas.width + (sx + x)) * 4;
        expect(atlas.rgba.slice(gutterBot, gutterBot + 4)).toEqual(
          atlas.rgba.slice(innerBot, innerBot + 4),
        );
        expect(atlas.normalRgba.slice(gutterBot, gutterBot + 4)).toEqual(
          atlas.normalRgba.slice(innerBot, innerBot + 4),
        );
      }
    }
  });

  it('encodes unit-length 3D normals on cel-lit pixels, upward (0,1,0) normals on ground flora, and A=0 on INK outlines', () => {
    let litPixelCount = 0;
    let inkPixelCount = 0;

    for (let off = 0; off < atlas.rgba.length; off += 4) {
      const a = atlas.rgba[off + 3] ?? 0;
      if (a < 200) continue;

      const r = atlas.rgba[off] ?? 0;
      const g = atlas.rgba[off + 1] ?? 0;
      const b = atlas.rgba[off + 2] ?? 0;
      expect(isRgb555([r, g, b])).toBe(true);

      const nr = atlas.normalRgba[off] ?? 128;
      const ng = atlas.normalRgba[off + 1] ?? 128;
      const nb = atlas.normalRgba[off + 2] ?? 255;
      const na = atlas.normalRgba[off + 3] ?? 0;

      if (r === INK[0] && g === INK[1] && b === INK[2]) {
        expect(na).toBe(0);
        inkPixelCount++;
      }

      if (na === 255) {
        const nx = (nr / 255) * 2 - 1;
        const ny = (ng / 255) * 2 - 1;
        const nz = (nb / 255) * 2 - 1;
        const len = Math.hypot(nx, ny, nz);
        expect(len).toBeGreaterThanOrEqual(0.85);
        expect(len).toBeLessThanOrEqual(1.15);
        expect(nz).toBeGreaterThanOrEqual(-0.05);
        litPixelCount++;
      }
    }

    expect(litPixelCount).toBeGreaterThan(5000);
    expect(inkPixelCount).toBeGreaterThan(1000);

    // Ground flora ('"', 'f', 'v', ',') must encode pure upward ground normal (0, 1, 0) with A=255
    for (const ch of ['"', 'f', 'v', ',']) {
      const flora = atlas.getTilePropSprite(ch, 5, 9);
      expect(flora).not.toBeNull();
      const uv = flora!.frames[0];
      const x0 = Math.round(uv.u0 * atlas.width);
      const y0 = Math.round(uv.v0 * atlas.height);
      let floraOpaque = 0;
      for (let y = 0; y < uv.pxH; y++) {
        for (let x = 0; x < uv.pxW; x++) {
          const off = ((y0 + y) * atlas.width + (x0 + x)) * 4;
          if ((atlas.rgba[off + 3] ?? 0) < 200) continue;
          floraOpaque++;
          expect(atlas.normalRgba[off + 3]).toBe(255);
          const nx = ((atlas.normalRgba[off] ?? 128) / 255) * 2 - 1;
          const ny = ((atlas.normalRgba[off + 1] ?? 128) / 255) * 2 - 1;
          const nz = ((atlas.normalRgba[off + 2] ?? 128) / 255) * 2 - 1;
          expect(Math.abs(nx)).toBeLessThan(0.05);
          expect(ny).toBeGreaterThan(0.95);
          expect(Math.abs(nz)).toBeLessThan(0.05);
        }
      }
      expect(floraOpaque).toBeGreaterThan(30);
    }

    // Tree canopy lobes must span both negative & positive X/Y normals for bold Wind Waker cel crescents
    const oak = atlas.getTreeSprite(4, 0).frames[0];
    const ox = Math.round(oak.u0 * atlas.width);
    const oy = Math.round(oak.v0 * atlas.height);
    let minNx = 1;
    let maxNx = -1;
    let minNy = 1;
    let maxNy = -1;
    for (let y = 0; y < Math.floor(oak.pxH * 0.5); y++) {
      for (let x = 0; x < oak.pxW; x++) {
        const off = ((oy + y) * atlas.width + (ox + x)) * 4;
        if (atlas.normalRgba[off + 3] !== 255) continue;
        const nx = ((atlas.normalRgba[off] ?? 128) / 255) * 2 - 1;
        const ny = ((atlas.normalRgba[off + 1] ?? 128) / 255) * 2 - 1;
        if (nx < minNx) minNx = nx;
        if (nx > maxNx) maxNx = nx;
        if (ny < minNy) minNy = ny;
        if (ny > maxNy) maxNy = ny;
      }
    }
    expect(minNx).toBeLessThan(-0.4);
    expect(maxNx).toBeGreaterThan(0.4);
    expect(minNy).toBeLessThan(-0.2);
    expect(maxNy).toBeGreaterThan(0.4);
  });

  it('provides Sneak, all tree sizes/variants, thicket crowns, 5 Wardens, and 7 Bomb Crests', () => {
    const sneak = atlas.getSneakSprite();
    expect(sneak.frames[0].pxW).toBeGreaterThanOrEqual(24);
    expect(sneak.frames[0].pxH).toBeGreaterThanOrEqual(24);
    expect(sneak.worldW).toBe(1.25);
    expect(sneak.worldH).toBe(1.25);
    expect(uvDigest(atlas.rgba, atlas.width, atlas.height, sneak.frames[0])).not.toBe(
      uvDigest(atlas.rgba, atlas.width, atlas.height, sneak.frames[1]),
    );

    // Trees: sizes 2, 3, 4 x variants 0..2 + every tuple in the-brambles.map.json
    for (const sz of [2, 3, 4]) {
      for (let v = 0; v < 3; v++) {
        const tree = atlas.getTreeSprite(sz, v);
        expect(tree.castsShadow).toBe(true);
        expect(
          countOpaquePixels(atlas.rgba, atlas.width, atlas.height, tree.frames[0]),
        ).toBeGreaterThan(300);
      }
    }
    for (let i = 0; i < bramblesMap.trees.length; i++) {
      const tuple = bramblesMap.trees[i];
      if (!tuple) continue;
      const [, , sz, variant] = tuple;
      expect(atlas.getTreeSprite(sz, variant)).toBeTruthy();
    }

    // Thicket crowns
    for (let v = 0; v < 3; v++) {
      const crown = atlas.getThicketCrownSprite(v);
      expect(crown.frames[0].pxW).toBeGreaterThanOrEqual(24);
      expect(crown.frames[0].pxH).toBeGreaterThanOrEqual(22);
    }

    // All 5 Brambles Wardens with 2-frame idle animation
    const wardenArchetypes = [
      'watcher_owl',
      'gatekeeper_beetle',
      'charger_boar',
      'dozing_toad',
      'shell_tortoise',
    ];
    const wardenDigests = new Set<string>();
    for (const arch of wardenArchetypes) {
      const spr = atlas.getMarkerSprite({
        id: `test-${arch}`,
        kind: 'warden',
        x: 0,
        y: 0,
        wx: 0,
        wy: 0,
        label: arch,
        meta: { archetype: arch },
      });
      expect(spr).not.toBeNull();
      const d0 = uvDigest(atlas.rgba, atlas.width, atlas.height, spr!.frames[0]);
      const d1 = uvDigest(atlas.rgba, atlas.width, atlas.height, spr!.frames[1]);
      expect(d0).not.toBe(d1);
      wardenDigests.add(d0);
    }
    expect(wardenDigests.size).toBe(5);

    // All 7 Bomb Crests (+ 'squeak' alias)
    const crests = ['bomb', 'fire', 'decoy', 'squeak', 'wind', 'magnet', 'ice', 'rock'];
    for (const b of crests) {
      const crest = atlas.getBombCrestSprite(b);
      expect(crest).not.toBeNull();
      expect(crest!.frames[0].pxW).toBeGreaterThanOrEqual(12);
      expect(crest!.frames[0].pxH).toBe(crest!.frames[0].pxW);
      expect(crest!.castsShadow).toBe(false);
    }
  });

  it('returns null for 3D-block buildings/structures and covers 100% of remaining markers & tile props without double-spawning', () => {
    const buildingMarkerKinds = new Set([
      'lookout',
      'dam',
      'nook',
      'twin_nook',
      'hidden_nook',
      'cave',
      'emitter',
      'mirror',
    ]);
    const billboardMarkerKinds = new Set(['warden', 'curio', 'bead', 'dormouse', 'gag']);

    for (const kind of buildingMarkerKinds) {
      expect(
        atlas.getMarkerSprite({
          id: `b3d-${kind}`,
          kind,
          x: 0,
          y: 0,
          wx: 0,
          wy: 0,
          label: kind,
          meta: { slash: '/' },
        }),
        `Expected null billboard for 3D building marker '${kind}'`,
      ).toBeNull();
    }
    for (const kind of billboardMarkerKinds) {
      expect(
        atlas.getMarkerSprite({
          id: `bb-${kind}`,
          kind,
          x: 0,
          y: 0,
          wx: 0,
          wy: 0,
          label: kind,
          meta: { archetype: 'watcher_owl' },
        }),
        `Expected 60° billboard sprite for '${kind}'`,
      ).not.toBeNull();
    }

    for (let i = 0; i < bramblesMap.markers.length; i++) {
      const m = bramblesMap.markers[i];
      if (!m) continue;
      const spr = atlas.getMarkerSprite(m);
      if (buildingMarkerKinds.has(m.kind)) {
        expect(spr, `Expected null for 3D building marker ${m.id} (${m.kind})`).toBeNull();
      } else {
        expect(spr, `Missing sprite for marker ${m.id} (${m.kind})`).not.toBeNull();
      }
      if (Array.isArray(m.meta.allowed_bombs)) {
        for (const bomb of m.meta.allowed_bombs) {
          expect(atlas.getBombCrestSprite(bomb), `Missing bomb crest ${bomb}`).not.toBeNull();
        }
      }
    }

    const mustBeNull = [
      '.',
      ':',
      'r',
      'p',
      'h',
      'q',
      '~',
      ';',
      '1',
      '2',
      '3',
      '4',
      '|',
      'a',
      '#',
      '%',
      'H',
      'F',
      'k',
      'W',
      'P',
      '^',
      '-',
      '_',
      '[',
      ']',
      '/',
      '\\',
      '{',
      '}',
      '<',
      '>',
      '(',
      ')',
      'n',
      's',
      'e',
      'w',
      'd',
      'x',
      'A',
      'u',
      'G',
      'D',
      'N',
      'I',
      '=',
      'L',
    ];
    for (const ch of mustBeNull) {
      expect(atlas.getTilePropSprite(ch, 10, 20), `Expected null for '${ch}'`).toBeNull();
    }

    for (const ch of ['"', 'f', 'v', ',']) {
      const fl = atlas.getTilePropSprite(ch, 5, 9);
      expect(fl).not.toBeNull();
      expect(fl!.castsShadow).toBe(false);
      expect(fl!.shadowRadius).toBe(0);
    }

    const mustSpawnShadow = [
      '&',
      '@',
      'E',
      '$',
      '?',
      'T',
      'Y',
      'c',
      'l',
      'o',
      'b',
      'B',
      'y',
      '*',
      'g',
      'm',
      't',
      '!',
      'X',
      'C',
      'O',
      'Q',
      'R',
      'U',
      'K',
      'M',
      'J',
      'V',
      'S',
      'i',
      'z',
      'Z',
    ];
    for (const ch of mustSpawnShadow) {
      const prop = atlas.getTilePropSprite(ch, 12, 34);
      expect(prop, `Missing prop sprite for '${ch}'`).not.toBeNull();
      expect(prop!.castsShadow).toBe(true);
    }

    const nullSet = new Set(mustBeNull);
    for (const t of tileSchema.tiles) {
      const res = atlas.getTilePropSprite(t.char, 3, 7);
      if (nullSet.has(t.char)) {
        expect(res).toBeNull();
      } else {
        expect(res, `Unhandled schema tile ${t.id} ('${t.char}')`).not.toBeNull();
      }
    }
  });
});
