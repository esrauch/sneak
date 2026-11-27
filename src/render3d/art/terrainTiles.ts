/**
 * Pure Node+Browser `Uint8Array` RGBA flat-gouache `32×32` terrain, water & architectural
 * block texture atlas builder for The Brambles 3D renderer (`THREE.Texture.flipY = false`).
 *
 * Every `32×32` tile is packed into a `36×36` slot with a `2px` extruded border gutter on
 * all 4 sides (and all 4 corners), while `UvRect` addresses the exact inner `32×32` region
 * so `THREE.NearestFilter` never bleeds across 3D block edges or chunk seams.
 *
 * Art direction: pure flat *Wind Waker* cel gouache — zero GBC pixel stippling, zero 1px
 * noise flecks, and zero checkerboard dithering.
 */
import type {
  BiomeOwner,
  BuildingFaceKey,
  NeighbourMask8,
  TerrainAtlasData,
  UvRect,
  WaterKind,
} from '../types';
import {
  type BgTile,
  type BlobKit,
  CANONICAL_47_BLOB_BITS,
  type SubTile,
  bitsToNeighbourMask,
  canonicalBlobBits,
  resolveBlobTile,
} from './chr8';
import { BG_PALETTES, BIOME_OWNERS, type BgPaletteId, INK, type Rgb, hsl555 } from './palette';

const TILE_PX = 32;
const QUAD_PX = 16;
const GUTTER_PX = 2;
const SLOT_PX = TILE_PX + GUTTER_PX * 2; // 36x36 -> 1152px wide at 32 cols
const ATLAS_COLS = 32;

function bg(quads: BgTile['quads'], rows: readonly string[]): BgTile {
  return { quads, rows };
}

function allQuads(p: BgPaletteId): BgTile['quads'] {
  return [p, p, p, p];
}

function cellHash(lx: number, ly: number, salt = 0): number {
  let h = (Math.imul(lx, 374761393) + Math.imul(ly, 668265263) + Math.imul(salt, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

// ============================================================================
// Flat Gouache 2D Canvas Primitives (32x32 & 16x16, Zero Loops Unbounded)
// ============================================================================

class CharGrid {
  readonly w: number;
  readonly h: number;
  private readonly cells: string[];

  constructor(w: number, h: number, fillChar: string) {
    this.w = w;
    this.h = h;
    this.cells = new Array<string>(w * h).fill(fillChar);
  }

  set(x: number, y: number, ch: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix >= 0 && ix < this.w && iy >= 0 && iy < this.h) {
      this.cells[iy * this.w + ix] = ch;
    }
  }

  setWrap(x: number, y: number, ch: string): void {
    const ix = ((Math.round(x) % this.w) + this.w) % this.w;
    const iy = ((Math.round(y) % this.h) + this.h) % this.h;
    this.cells[iy * this.w + ix] = ch;
  }

  get(x: number, y: number): string {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return '';
    return this.cells[y * this.w + x] ?? '';
  }

  rect(x0: number, y0: number, w: number, h: number, ch: string): void {
    const sx = Math.max(0, Math.round(x0));
    const sy = Math.max(0, Math.round(y0));
    const ex = Math.min(this.w, Math.round(x0 + w));
    const ey = Math.min(this.h, Math.round(y0 + h));
    for (let y = sy; y < ey; y++) {
      for (let x = sx; x < ex; x++) {
        this.cells[y * this.w + x] = ch;
      }
    }
  }

  roundRect(x0: number, y0: number, w: number, h: number, r: number, ch: string): void {
    const sx = Math.max(0, Math.floor(x0));
    const sy = Math.max(0, Math.floor(y0));
    const ex = Math.min(this.w - 1, Math.ceil(x0 + w - 1));
    const ey = Math.min(this.h - 1, Math.ceil(y0 + h - 1));
    const x1 = x0 + w - 1;
    const y1 = y0 + h - 1;
    const rad = Math.max(0, r);
    for (let y = sy; y <= ey; y++) {
      for (let x = sx; x <= ex; x++) {
        const cx = Math.max(x0 + rad, Math.min(x1 - rad, x));
        const cy = Math.max(y0 + rad, Math.min(y1 - rad, y));
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= (rad + 0.35) * (rad + 0.35)) {
          this.cells[y * this.w + x] = ch;
        }
      }
    }
  }

  disc(cx: number, cy: number, rx: number, ry: number, ch: string, wrap = false): void {
    const minX = Math.floor(cx - rx - 1);
    const maxX = Math.ceil(cx + rx + 1);
    const minY = Math.floor(cy - ry - 1);
    const maxY = Math.ceil(cy + ry + 1);
    const invRx = 1 / Math.max(0.25, rx);
    const invRy = 1 / Math.max(0.25, ry);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = (x - cx) * invRx;
        const dy = (y - cy) * invRy;
        if (dx * dx + dy * dy <= 1.0) {
          if (wrap) {
            this.setWrap(x, y, ch);
          } else {
            this.set(x, y, ch);
          }
        }
      }
    }
  }

  ring(cx: number, cy: number, rOuter: number, rInner: number, ch: string): void {
    const minX = Math.max(0, Math.floor(cx - rOuter - 1));
    const maxX = Math.min(this.w - 1, Math.ceil(cx + rOuter + 1));
    const minY = Math.max(0, Math.floor(cy - rOuter - 1));
    const maxY = Math.min(this.h - 1, Math.ceil(cy + rOuter + 1));
    const out2 = rOuter * rOuter;
    const in2 = rInner * rInner;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d2 <= out2 && d2 >= in2) {
          this.cells[y * this.w + x] = ch;
        }
      }
    }
  }

  /** Smooth quadratic Bezier brushstroke with variable brush radius (`r0 -> r1`). */
  quadStroke(
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    r0: number,
    r1: number,
    ch: string,
    wrap = false,
  ): void {
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
      const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
      const r = r0 + (r1 - r0) * t;
      this.disc(px, py, r, r, ch, wrap);
    }
  }

  /** Clean flat 3-petal Wind Waker pastel blossom with curved stem. */
  blossom3(
    cx: number,
    cy: number,
    petalR: number,
    petalCh: string,
    heartCh: string,
    stemCh: string,
    phaseDeg = -90,
  ): void {
    this.quadStroke(cx, cy + 1, cx + 1.2, cy + 3.2, cx + 0.5, cy + 5.4, 0.85, 0.75, stemCh);
    for (let p = 0; p < 3; p++) {
      const ang = ((phaseDeg + p * 120) * Math.PI) / 180;
      const px = cx + Math.cos(ang) * (petalR * 0.92);
      const py = cy + Math.sin(ang) * (petalR * 0.92);
      this.disc(px, py, petalR * 0.82, petalR * 0.82, petalCh);
    }
    this.disc(cx, cy, Math.max(1.05, petalR * 0.52), Math.max(1.05, petalR * 0.52), heartCh);
  }

  /** Iconic Wind Waker flat spiral wood-grain curl. */
  woodSpiral(
    cx: number,
    cy: number,
    maxR: number,
    turns: number,
    ch: string,
    startAngle = 0,
  ): void {
    const steps = 80;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = startAngle + t * turns * Math.PI * 2;
      const r = t * maxR;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r * 0.75;
      this.disc(px, py, 0.62, 0.62, ch);
    }
  }

  toRows(): readonly string[] {
    const rows: string[] = [];
    for (let y = 0; y < this.h; y++) {
      rows.push(this.cells.slice(y * this.w, (y + 1) * this.w).join(''));
    }
    return rows;
  }
}

function paint32(fillChar: string, fn: (g: CharGrid) => void): readonly string[] {
  const g = new CharGrid(TILE_PX, TILE_PX, fillChar);
  fn(g);
  return g.toRows();
}

function paint16(fillChar: string, fn: (g: CharGrid) => void): SubTile {
  const g = new CharGrid(QUAD_PX, QUAD_PX, fillChar);
  fn(g);
  return g.toRows();
}

// ============================================================================
// 1. 47-State Seamless 8-Neighbour Blob Kits (16x16 Quadrants -> 32x32 Tiles)
// ============================================================================

/** Smooth cosine-scallop depth (in px) along a 16px quadrant edge, symmetric at t=0 & t=15. */
function scallopDepth(t: number, base = 3.2, amp = 0.9): number {
  return base + amp * Math.cos((Math.PI * (t + 0.5)) / 8);
}

function buildSmoothScallopBlobKit(
  pal: BgPaletteId,
  borderCh: string,
  rimCh: string,
  interiorCh: string,
  rimWidth = 2.0,
  decorateFull?: (g: CharGrid) => void,
): BlobKit {
  const dEnd = scallopDepth(15); // == scallopDepth(0) ~ 4.08
  const rOuter = 15.5 - dEnd;

  const full = paint16(interiorCh, (g) => {
    if (decorateFull) decorateFull(g);
  });

  const edgeH = paint16(interiorCh, (g) => {
    if (decorateFull) decorateFull(g);
    for (let y = 0; y < QUAD_PX; y++) {
      for (let x = 0; x < QUAD_PX; x++) {
        const d = scallopDepth(x);
        if (y < d) {
          g.set(x, y, borderCh);
        } else if (y < d + rimWidth) {
          g.set(x, y, rimCh);
        }
      }
    }
  });

  const edgeV = paint16(interiorCh, (g) => {
    if (decorateFull) decorateFull(g);
    for (let y = 0; y < QUAD_PX; y++) {
      const d = scallopDepth(y);
      for (let x = 0; x < QUAD_PX; x++) {
        if (x < d) {
          g.set(x, y, borderCh);
        } else if (x < d + rimWidth) {
          g.set(x, y, rimCh);
        }
      }
    }
  });

  const outerNW = paint16(interiorCh, (g) => {
    if (decorateFull) decorateFull(g);
    for (let y = 0; y < QUAD_PX; y++) {
      for (let x = 0; x < QUAD_PX; x++) {
        const dist = Math.hypot(15.5 - x, 15.5 - y);
        if (dist > rOuter) {
          g.set(x, y, borderCh);
        } else if (dist > rOuter - rimWidth) {
          g.set(x, y, rimCh);
        }
      }
    }
  });

  const innerNW = paint16(interiorCh, (g) => {
    if (decorateFull) decorateFull(g);
    const r0 = dEnd + 0.35;
    for (let y = 0; y < QUAD_PX; y++) {
      for (let x = 0; x < QUAD_PX; x++) {
        const dist = Math.hypot(x + 0.5, y + 0.5);
        if (dist < r0) {
          g.set(x, y, borderCh);
        } else if (dist < r0 + rimWidth) {
          g.set(x, y, rimCh);
        }
      }
    }
  });

  return { pal, full, edgeH, edgeV, outerNW, innerNW };
}

/**
 * Woodland Dirt Path (`floor` palette: 1=flat meadow grass, 2=flat warm biscuit-sand,
 * 3=subtle 2px earth rim). 100% solid flat biscuit-sand interior (0 pebbles/dots!).
 */
export const PATH_BLOB: BlobKit = buildSmoothScallopBlobKit('floor', '1', '3', '2', 2.0);

/**
 * King's Cobble Road (`cobble` palette: 0=flat sunlit travertine stone A,
 * 1=regional grass border, 2=flat warm limestone stone B, 3=2px soft warm-taupe mortar).
 * Large, bold rounded Windfall-style staggered flagstones (`14x14` stones in running bond,
 * 100% pure flat stone interiors in 2 alternating shades, 2px soft warm-taupe mortar).
 */
function paintCobbleNorthQuad(g: CharGrid): void {
  // Running-bond top course:
  // - Stone A spans x=9..15 (mirrors in TR to x=9..22 -> 14x14 rounded stone in flat shade '0')
  // - Stone B spans x=0..6 (wraps across tile W/E seam -> 14x14 rounded stone in flat shade '2')
  // - Clean 2px mortar channels at y=0, y=15 (pairing to 2px across seams) and x=7..8
  g.roundRect(9, 1, 14, 14, 2.4, '0');
  g.roundRect(-7, 1, 14, 14, 2.4, '2');
}

function paintCobbleSouthQuad(g: CharGrid): void {
  // Running-bond bottom course (offset by half a stone = 8px):
  // Full 14x14 rounded stone at x=1..14 in flat shade '2' (mirrors in BR to x=17..30),
  // pairing with top course's '0' center + '2' seam for clean 2-shade Windfall alternation!
  g.roundRect(1, 1, 14, 14, 2.4, '2');
}

function applyCobbleGrassBorder(
  g: CharGrid,
  mode: 'edgeH' | 'edgeS' | 'edgeV' | 'outerNW' | 'outerSW' | 'innerNW' | 'innerSW',
): void {
  const dEnd = 3.0;
  const rimW = 2.0;
  for (let y = 0; y < QUAD_PX; y++) {
    for (let x = 0; x < QUAD_PX; x++) {
      if (mode === 'edgeH') {
        const d = 2.6 + 0.6 * Math.cos((Math.PI * (x + 0.5)) / 8);
        if (y < d) g.set(x, y, '1');
        else if (y < d + rimW) g.set(x, y, '3');
      } else if (mode === 'edgeS') {
        const fy = QUAD_PX - 1 - y;
        const d = 2.6 + 0.6 * Math.cos((Math.PI * (x + 0.5)) / 8);
        if (fy < d) g.set(x, y, '1');
        else if (fy < d + rimW) g.set(x, y, '3');
      } else if (mode === 'edgeV') {
        const d = 2.6 + 0.6 * Math.cos((Math.PI * (y + 0.5)) / 8);
        if (x < d) g.set(x, y, '1');
        else if (x < d + rimW) g.set(x, y, '3');
      } else if (mode === 'outerNW') {
        const dist = Math.hypot(15.5 - x, 15.5 - y);
        const rOut = 15.5 - dEnd;
        if (dist > rOut) g.set(x, y, '1');
        else if (dist > rOut - rimW) g.set(x, y, '3');
      } else if (mode === 'outerSW') {
        const dist = Math.hypot(15.5 - x, y + 0.5);
        const rOut = 15.5 - dEnd;
        if (dist > rOut) g.set(x, y, '1');
        else if (dist > rOut - rimW) g.set(x, y, '3');
      } else if (mode === 'innerNW') {
        const dist = Math.hypot(x + 0.5, y + 0.5);
        if (dist < dEnd + 0.2) g.set(x, y, '1');
        else if (dist < dEnd + 0.2 + rimW) g.set(x, y, '3');
      } else if (mode === 'innerSW') {
        const dist = Math.hypot(x + 0.5, 15.5 - y);
        if (dist < dEnd + 0.2) g.set(x, y, '1');
        else if (dist < dEnd + 0.2 + rimW) g.set(x, y, '3');
      }
    }
  }
}

export const COBBLE_BLOB: BlobKit = {
  pal: 'cobble',
  full: paint16('3', paintCobbleNorthQuad),
  fullS: paint16('3', paintCobbleSouthQuad),
  edgeH: paint16('3', (g) => {
    paintCobbleNorthQuad(g);
    applyCobbleGrassBorder(g, 'edgeH');
  }),
  edgeS: paint16('3', (g) => {
    paintCobbleSouthQuad(g);
    applyCobbleGrassBorder(g, 'edgeS');
  }),
  edgeV: paint16('3', (g) => {
    paintCobbleNorthQuad(g);
    applyCobbleGrassBorder(g, 'edgeV');
  }),
  edgeVS: paint16('3', (g) => {
    paintCobbleSouthQuad(g);
    applyCobbleGrassBorder(g, 'edgeV');
  }),
  outerNW: paint16('3', (g) => {
    paintCobbleNorthQuad(g);
    applyCobbleGrassBorder(g, 'outerNW');
  }),
  outerSW: paint16('3', (g) => {
    paintCobbleSouthQuad(g);
    applyCobbleGrassBorder(g, 'outerSW');
  }),
  innerNW: paint16('3', (g) => {
    paintCobbleNorthQuad(g);
    applyCobbleGrassBorder(g, 'innerNW');
  }),
  innerSW: paint16('3', (g) => {
    paintCobbleSouthQuad(g);
    applyCobbleGrassBorder(g, 'innerSW');
  }),
};

/**
 * Recessed Deep Pond/Stream Bed (`water` palette: 0=mossy shore rim, 2=cerulean shelf,
 * 3=flat deep cobalt bed). Smooth scalloped banks, pure flat interior.
 */
export const DEEP_BED_BLOB: BlobKit = buildSmoothScallopBlobKit('water', '0', '2', '3', 2.2);

/**
 * Recessed Shallow Ford Bed (`shallow` palette: 0=creamy sand bank, 2=flat lagoon-turquoise bed,
 * 3=clean aqua shelf rim).
 */
export const SHALLOW_BED_BLOB: BlobKit = buildSmoothScallopBlobKit(
  'shallow',
  '0',
  '3',
  '2',
  2.0,
  (g) => {
    // One clean, flat rounded river-stone oval inside the ford bed (zero 1px noise)
    g.disc(9.5, 9.5, 2.6, 1.8, '0');
  },
);

/**
 * 47-State Rock Wall & Bastion Parapet (`wall` palette: 0=flat sunlit limestone brow,
 * 1=flat warm travertine face, 2=flat taupe slab shade, 3=2px chiseled outer bevel & seam).
 */
function buildRockWallBlobKit(): BlobKit {
  const paintInterior = (g: CharGrid, south: boolean): void => {
    // Clean, broad flat beveled parapet stone slabs (zero gravel dots)
    if (!south) {
      g.roundRect(1, 1, 14, 13, 1.8, '1');
      g.rect(2, 1, 12, 2, '0');
    } else {
      g.roundRect(-6, 1, 13, 14, 1.8, '1');
      g.roundRect(9, 1, 14, 14, 1.8, '2');
      g.roundRect(10, 2, 12, 11, 1.4, '1');
    }
  };

  const applyBevel = (
    g: CharGrid,
    mode: 'edgeH' | 'edgeS' | 'edgeV' | 'outerNW' | 'outerSW' | 'innerNW' | 'innerSW',
  ): void => {
    if (mode === 'edgeH') {
      g.rect(0, 0, 16, 2, '3');
      g.rect(0, 2, 16, 4, '0');
      g.rect(0, 6, 16, 2, '2');
    } else if (mode === 'edgeS') {
      g.rect(0, 8, 16, 2, '2');
      g.rect(0, 10, 16, 4, '0');
      g.rect(0, 14, 16, 2, '3');
    } else if (mode === 'edgeV') {
      g.rect(0, 0, 2, 16, '3');
      g.rect(2, 0, 4, 16, '0');
      g.rect(6, 0, 2, 16, '2');
    } else if (mode === 'outerNW') {
      for (let y = 0; y < QUAD_PX; y++) {
        for (let x = 0; x < QUAD_PX; x++) {
          const edgeDist = Math.min(x, y);
          const cornerCut = x + y;
          if (edgeDist < 2 || cornerCut < 4) g.set(x, y, '3');
          else if (edgeDist < 6 || cornerCut < 9) g.set(x, y, '0');
          else if (edgeDist < 8) g.set(x, y, '2');
        }
      }
    } else if (mode === 'outerSW') {
      for (let y = 0; y < QUAD_PX; y++) {
        const fy = QUAD_PX - 1 - y;
        for (let x = 0; x < QUAD_PX; x++) {
          const edgeDist = Math.min(x, fy);
          const cornerCut = x + fy;
          if (edgeDist < 2 || cornerCut < 4) g.set(x, y, '3');
          else if (edgeDist < 6 || cornerCut < 9) g.set(x, y, '0');
          else if (edgeDist < 8) g.set(x, y, '2');
        }
      }
    } else if (mode === 'innerNW') {
      g.rect(0, 0, 3, 3, '3');
      g.rect(3, 0, 4, 7, '0');
      g.rect(0, 3, 7, 4, '0');
      g.rect(7, 0, 2, 8, '2');
      g.rect(0, 7, 8, 2, '2');
    } else if (mode === 'innerSW') {
      g.rect(0, 13, 3, 3, '3');
      g.rect(3, 9, 4, 7, '0');
      g.rect(0, 9, 7, 4, '0');
      g.rect(7, 8, 2, 8, '2');
      g.rect(0, 7, 8, 2, '2');
    }
  };

  return {
    pal: 'wall',
    full: paint16('2', (g) => paintInterior(g, false)),
    fullS: paint16('2', (g) => paintInterior(g, true)),
    edgeH: paint16('2', (g) => {
      paintInterior(g, false);
      applyBevel(g, 'edgeH');
    }),
    edgeS: paint16('2', (g) => {
      paintInterior(g, true);
      applyBevel(g, 'edgeS');
    }),
    edgeV: paint16('2', (g) => {
      paintInterior(g, false);
      applyBevel(g, 'edgeV');
    }),
    edgeVS: paint16('2', (g) => {
      paintInterior(g, true);
      applyBevel(g, 'edgeV');
    }),
    outerNW: paint16('2', (g) => {
      paintInterior(g, false);
      applyBevel(g, 'outerNW');
    }),
    outerSW: paint16('2', (g) => {
      paintInterior(g, true);
      applyBevel(g, 'outerSW');
    }),
    innerNW: paint16('2', (g) => {
      paintInterior(g, false);
      applyBevel(g, 'innerNW');
    }),
    innerSW: paint16('2', (g) => {
      paintInterior(g, true);
      applyBevel(g, 'innerSW');
    }),
  };
}

export const ROCK_WALL_BLOB: BlobKit = buildRockWallBlobKit();

// ============================================================================
// 2. Named 32x32 Flat Gouache Terrain, Side-Wall & Water Tiles
// ============================================================================

function paintGrassLipEdge(g: CharGrid, side: 'n' | 's' | 'w' | 'e'): void {
  for (let i = 0; i < TILE_PX; i++) {
    const wave = 3.8 + 1.1 * Math.cos((Math.PI * (i + 0.5)) / 8);
    const brow = Math.round(wave);
    if (side === 'n') {
      g.rect(i, 0, 1, 2, '3');
      g.rect(i, 2, 1, brow, '0');
    } else if (side === 's') {
      g.rect(i, TILE_PX - 2, 1, 2, '3');
      g.rect(i, TILE_PX - 2 - brow, 1, brow, '0');
    } else if (side === 'w') {
      g.rect(0, i, 2, 1, '3');
      g.rect(2, i, brow, 1, '0');
    } else {
      g.rect(TILE_PX - 2, i, 2, 1, '3');
      g.rect(TILE_PX - 2 - brow, i, brow, 1, '0');
    }
  }
}

function paintTurfEarthSkirt(phasePx: number): BgTile {
  // Top quadrants (y = 0..15): 'floor' palette; Bottom quadrants (y = 16..31): 'wall' palette.
  // Note: keep overhanging grass scallops cleanly inside y = 0..15 ('floor') so palette seam at y=16
  // lands cleanly inside flat warm earth! Wait: in 'floor', index 3 is viridian-sage turf shadow;
  // in 'wall', index 2 is warm taupe earth and index 3 is dark earth crevice.
  // If scallop hangs down to y = 9..13, with y = 13..15 in 'floor'? Wait: in 'floor', '2' is biscuit-sand,
  // whereas in 'wall', '2' is warm taupe earth! To avoid a palette color jump at y = 16, let the
  // overhanging grass lip + its curved shadow lip span y = 0..15 ('floor': 0=sunlit brow, 1=flat meadow,
  // 3=deep turf under-shadow), and y = 16..31 ('wall': 1/2=flat warm earth stratum, 3=clean bottom seam)!
  return bg(
    ['floor', 'floor', 'wall', 'wall'],
    paint32('2', (g) => {
      // Top half (y = 0..15, 'floor' palette): rich overhanging Wind Waker scalloped turf lip!
      for (let x = 0; x < TILE_PX; x++) {
        const s = 11.4 + 2.2 * Math.cos(((x + phasePx) * Math.PI * 2) / 16);
        const lipEnd = Math.min(13, Math.round(s));
        for (let y = 0; y < 16; y++) {
          if (y < 2) {
            g.set(x, y, '0'); // crisp sunlit grass crown
          } else if (y < lipEnd) {
            g.set(x, y, '1'); // pure flat meadow green overhang
          } else {
            g.set(x, y, '3'); // smooth scalloped under-turf shadow band down to y=15
          }
        }
      }
      // Subtle curved sunlit highlight arc on one scallop lobe
      g.quadStroke(
        (((4 - phasePx) % 32) + 32) % 32,
        8,
        (((8 - phasePx) % 32) + 32) % 32,
        10.2,
        (((12 - phasePx) % 32) + 32) % 32,
        8,
        0.9,
        0.9,
        '0',
      );

      // Bottom half (y = 16..31, 'wall' palette): completely flat warm earth face + clean base groove
      g.rect(0, 16, 32, 14, '2');
      // One broad, subtle flat earth stratum band (no speckles!)
      g.roundRect(phasePx === 0 ? 3 : 15, 19, 13, 6, 2.2, '1');
      g.rect(0, 30, 32, 2, '3');
    }),
  );
}

function paintCliffFace(staggerPx: number): BgTile {
  return bg(
    allQuads('wall'),
    paint32('3', (g) => {
      // 2 broad, monumental flat Wind Waker limestone stratum courses with crisp 2px chiseled seams
      // Upper course (y = 2..14)
      const splitTop = (14 + staggerPx) % 32;
      g.roundRect(1 - splitTop, 2, 18, 13, 1.5, '1');
      g.rect(2 - splitTop, 2, 16, 2, '0');
      g.roundRect(21 - splitTop, 2, 12, 13, 1.5, '2');
      g.rect(22 - splitTop, 2, 10, 2, '0');
      g.roundRect(33 - splitTop, 2, 18, 13, 1.5, '1');
      g.rect(34 - splitTop, 2, 16, 2, '0');

      // Lower course (y = 17..29), staggered horizontally
      const splitBot = (4 + staggerPx) % 32;
      g.roundRect(1 - splitBot, 17, 19, 13, 1.5, '2');
      g.rect(2 - splitBot, 17, 17, 2, '1');
      g.roundRect(22 - splitBot, 17, 11, 13, 1.5, '1');
      g.rect(23 - splitBot, 17, 9, 2, '0');
      g.roundRect(33 - splitBot, 17, 19, 13, 1.5, '2');
      g.rect(34 - splitBot, 17, 17, 2, '1');
    }),
  );
}

const OWNER_STATIC_TILES: Record<string, BgTile> = {
  // 100% pure, solid, flat gouache Wind Waker meadow green (pal.floor[1]) — zero noise pixels!
  grassOpen: bg(
    allQuads('floor'),
    paint32('1', () => {}),
  ),

  // Flat meadow green accented ONLY by 2 bold, smooth curved 2px-3px brushstroke grass arcs
  grassTuftA: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      g.quadStroke(8, 12, 6, 7.5, 4.5, 5, 1.3, 0.8, '0');
      g.quadStroke(8.5, 12, 10.5, 8, 12.5, 6, 1.2, 0.75, '0');
      g.disc(8.2, 12.6, 1.8, 0.9, '3');

      g.quadStroke(23, 25, 21, 20.5, 19, 18.5, 1.3, 0.8, '0');
      g.quadStroke(23.5, 25, 25.5, 21, 27.5, 19, 1.2, 0.75, '0');
      g.disc(23.2, 25.6, 1.8, 0.9, '3');
    }),
  ),

  // Flat meadow green accented by 2 clean flat 3-petal Wind Waker blossoms
  grassDaisy: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      g.blossom3(9, 10, 2.7, '0', '2', '3', -90);
      g.blossom3(23, 21, 2.5, '0', '2', '3', -30);
    }),
  ),

  // Flat meadow green accented by 2 clean flat 3-lobe clover trefoils
  grassClover: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      g.blossom3(11, 12, 2.8, '0', '3', '3', -90);
      g.blossom3(22, 22, 2.4, '0', '3', '3', 30);
    }),
  ),

  // Flat meadow base ('0' in foliage = grassBase) with 2 bold smooth curved fern frond strokes
  fernGround: bg(
    allQuads('foliage'),
    paint32('0', (g) => {
      g.quadStroke(14, 15, 9, 10, 5, 8, 2.2, 1.1, '2');
      g.quadStroke(14, 15, 19, 10, 23, 8, 2.2, 1.1, '2');
      g.quadStroke(14, 15, 14, 9, 15, 5, 2.0, 1.0, '1');
      g.disc(14, 15.5, 2.2, 1.3, '3');

      g.quadStroke(22, 27, 18, 23, 15, 22, 1.9, 1.0, '2');
      g.quadStroke(22, 27, 26, 23, 28, 21, 1.9, 1.0, '1');
      g.disc(22, 27.5, 1.9, 1.1, '3');
    }),
  ),

  // Clean flat 3-petal pastel blossoms over pure flat meadow green
  wildflowerGroundA: bg(
    ['floor', 'red', 'blue', 'floor'],
    paint32('1', (g) => {
      // Top-right ('red') & bottom-left ('blue') use '0' as grassBase!
      g.rect(16, 0, 16, 16, '0');
      g.rect(0, 16, 16, 16, '0');
      // TL ('floor' with specialFlower -> '2' = creamy buttercup!)
      g.blossom3(8, 8, 2.8, '2', '0', '3', -90);
      // TR ('red' coral-rose pastel)
      g.blossom3(23, 7, 3.0, '1', '2', '3', -70);
      // BL ('blue' sky-periwinkle pastel)
      g.blossom3(8, 23, 3.0, '1', '2', '3', -110);
      // BR ('floor' brushstroke arc)
      g.quadStroke(23, 26, 21, 22, 19.5, 20, 1.2, 0.8, '0');
      g.quadStroke(23.5, 26, 25.5, 22, 27, 20.5, 1.2, 0.8, '0');
    }),
  ),

  wildflowerGroundB: bg(
    ['red', 'floor', 'floor', 'blue'],
    paint32('1', (g) => {
      g.rect(0, 0, 16, 16, '0');
      g.rect(16, 16, 16, 16, '0');
      // TL ('red' coral-rose pastel)
      g.blossom3(8, 8, 3.0, '1', '2', '3', -50);
      // TR ('floor' buttercup pastel)
      g.blossom3(24, 8, 2.7, '2', '0', '3', -90);
      // BL ('floor' curved grass arc)
      g.quadStroke(8, 26, 6, 22, 4.5, 20, 1.2, 0.8, '0');
      g.quadStroke(8.5, 26, 10.5, 22, 12, 20.5, 1.2, 0.8, '0');
      // BR ('blue' sky-periwinkle pastel)
      g.blossom3(23, 23, 3.0, '1', '2', '3', -80);
    }),
  ),

  // Tall grass ground ('"'): flat meadow lawn accented by 3 bold sweeping Wind Waker grass arcs
  tallGrassGround: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      g.quadStroke(9, 14, 6, 8, 4, 4, 1.6, 0.85, '3');
      g.quadStroke(10, 14, 12, 8, 15, 5, 1.6, 0.85, '0');
      g.quadStroke(23, 20, 20, 14, 18, 10, 1.6, 0.85, '0');
      g.quadStroke(24, 20, 26.5, 14.5, 28.5, 11, 1.5, 0.85, '3');
      g.quadStroke(12, 28, 15, 23, 18, 21, 1.5, 0.85, '0');
    }),
  ),

  // Dry grass (','): smooth flat golden-straw fuse ribbon swirls over flat meadow green ('0')
  dryGrassA: bg(
    allQuads('wood'),
    paint32('0', (g) => {
      g.quadStroke(-2, 8, 8, 2, 16, 8, 3.0, 3.0, '2', true);
      g.quadStroke(16, 8, 24, 14, 34, 8, 3.0, 3.0, '2', true);
      g.quadStroke(-2, 8, 8, 2, 16, 8, 1.9, 1.9, '1', true);
      g.quadStroke(16, 8, 24, 14, 34, 8, 1.9, 1.9, '1', true);

      g.quadStroke(-2, 24, 8, 18, 16, 24, 3.0, 3.0, '2', true);
      g.quadStroke(16, 24, 24, 30, 34, 24, 3.0, 3.0, '2', true);
      g.quadStroke(-2, 24, 8, 18, 16, 24, 1.9, 1.9, '1', true);
      g.quadStroke(16, 24, 24, 30, 34, 24, 1.9, 1.9, '1', true);
    }),
  ),

  dryGrassB: bg(
    allQuads('wood'),
    paint32('0', (g) => {
      g.quadStroke(-2, 10, 8, 16, 16, 10, 3.0, 3.0, '2', true);
      g.quadStroke(16, 10, 24, 4, 34, 10, 3.0, 3.0, '2', true);
      g.quadStroke(-2, 10, 8, 16, 16, 10, 1.9, 1.9, '1', true);
      g.quadStroke(16, 10, 24, 4, 34, 10, 1.9, 1.9, '1', true);

      // Iconic Wind Waker golden-straw curl in lower half
      g.quadStroke(-2, 25, 10, 29, 20, 23, 2.9, 2.5, '2', true);
      g.quadStroke(20, 23, 26, 19, 34, 25, 2.5, 2.9, '2', true);
      g.quadStroke(-2, 25, 10, 29, 20, 23, 1.8, 1.6, '1', true);
      g.quadStroke(20, 23, 26, 19, 34, 25, 1.6, 1.8, '1', true);
    }),
  ),

  // 100% solid flat warm biscuit-sand interior (0 pebbles/dots!)
  dirtCenterVar: bg(
    allQuads('floor'),
    paint32('2', () => {}),
  ),

  // Thicket forest floor ('k'): flat deep viridian canopy moss with 2 smooth flat moss lobes
  forestFloorA: bg(
    allQuads('foliage'),
    paint32('3', (g) => {
      g.disc(9, 10, 6.2, 4.2, '2');
      g.disc(23, 22, 6.8, 4.5, '2');
    }),
  ),

  forestFloorB: bg(
    allQuads('foliage'),
    paint32('3', (g) => {
      g.disc(22, 9, 6.5, 4.0, '2');
      g.disc(10, 23, 6.0, 4.4, '2');
    }),
  ),

  // 4 Distinct Inner Rock Plateau Slabs (flat limestone plates + smooth moss cushions, 0 gravel!)
  cliffPlateauA: bg(
    allQuads('wall'),
    paint32('2', (g) => {
      g.roundRect(1, 1, 18, 14, 2.5, '1');
      g.roundRect(2, 2, 15, 4, 1.5, '0');
      g.roundRect(21, 1, 10, 14, 2.5, '1');
      g.roundRect(1, 17, 11, 14, 2.5, '1');
      g.roundRect(14, 17, 17, 14, 2.5, '1');
      g.roundRect(15, 18, 14, 4, 1.5, '0');
    }),
  ),

  cliffPlateauB: bg(
    allQuads('wall'),
    paint32('2', (g) => {
      g.roundRect(1, 1, 12, 15, 2.5, '1');
      g.roundRect(15, 1, 16, 15, 2.5, '1');
      g.roundRect(16, 2, 13, 4, 1.5, '0');
      g.roundRect(1, 18, 19, 13, 2.5, '1');
      g.roundRect(2, 19, 16, 4, 1.5, '0');
      g.roundRect(22, 18, 9, 13, 2.5, '1');
    }),
  ),

  rockCragMossA: bg(
    ['wall', 'foliage', 'wall', 'wall'],
    paint32('2', (g) => {
      g.roundRect(1, 1, 14, 14, 2.4, '1');
      g.roundRect(2, 2, 11, 3, 1.2, '0');
      g.roundRect(1, 17, 18, 14, 2.4, '1');
      g.roundRect(21, 17, 10, 14, 2.4, '1');
      // NE quadrant ('foliage'): bold flat Wind Waker woodland moss cushion
      g.rect(16, 0, 16, 16, '3');
      g.disc(24, 8, 6.8, 6.2, '2');
      g.disc(23, 6.5, 4.2, 3.4, '1');
    }),
  ),

  rockCragMossB: bg(
    ['wall', 'wall', 'foliage', 'wall'],
    paint32('2', (g) => {
      g.roundRect(1, 1, 17, 14, 2.4, '1');
      g.roundRect(20, 1, 11, 14, 2.4, '1');
      g.roundRect(17, 17, 14, 14, 2.4, '1');
      g.roundRect(18, 18, 11, 3, 1.2, '0');
      // SW quadrant ('foliage'): bold flat Wind Waker woodland moss cushion
      g.rect(0, 16, 16, 16, '3');
      g.disc(8, 24, 6.8, 6.2, '2');
      g.disc(7, 22.5, 4.2, 3.4, '1');
    }),
  ),

  // Cracked rock top ('%'): bold graphic zig-zag fault fissure across flat travertine
  crackedTop: bg(
    allQuads('wall'),
    paint32('1', (g) => {
      g.roundRect(2, 2, 28, 28, 3.0, '1');
      // Outer bevel lip around fissure ('2'), core ('3')
      g.quadStroke(7, 5, 14, 12, 12, 16, 2.4, 2.6, '2');
      g.quadStroke(12, 16, 20, 19, 25, 27, 2.6, 2.2, '2');
      g.quadStroke(23, 8, 17, 14, 15, 17, 2.0, 2.2, '2');
      g.quadStroke(7, 5, 14, 12, 12, 16, 1.2, 1.4, '3');
      g.quadStroke(12, 16, 20, 19, 25, 27, 1.4, 1.1, '3');
      g.quadStroke(23, 8, 17, 14, 15, 17, 1.0, 1.2, '3');
    }),
  ),

  terraceTopA: bg(
    ['foliage', 'wall', 'wall', 'wall'],
    paint32('3', (g) => {
      g.roundRect(17, 2, 13, 12, 2.0, '1');
      g.rect(18, 2, 11, 2, '0');
      g.roundRect(2, 17, 16, 13, 2.0, '1');
      g.rect(3, 17, 14, 2, '0');
      g.roundRect(20, 17, 10, 13, 2.0, '2');
      // NW moss cushion ('foliage')
      g.rect(0, 0, 16, 16, '3');
      g.disc(8, 8, 6.6, 6.0, '2');
      g.disc(7, 6.5, 4.0, 3.2, '1');
    }),
  ),

  terraceTopB: bg(
    allQuads('wall'),
    paint32('3', (g) => {
      g.roundRect(2, 2, 13, 13, 2.0, '1');
      g.rect(3, 2, 11, 2, '0');
      g.roundRect(17, 2, 13, 13, 2.0, '2');
      g.rect(18, 2, 11, 2, '0');
      g.roundRect(2, 17, 18, 13, 2.0, '2');
      g.rect(3, 17, 16, 2, '1');
      g.roundRect(22, 17, 8, 13, 2.0, '1');
      g.rect(23, 17, 6, 2, '0');
    }),
  ),

  lipTopN: bg(
    allQuads('floor'),
    paint32('1', (g) => paintGrassLipEdge(g, 'n')),
  ),
  lipTopS: bg(
    allQuads('floor'),
    paint32('1', (g) => paintGrassLipEdge(g, 's')),
  ),
  lipTopW: bg(
    allQuads('floor'),
    paint32('1', (g) => paintGrassLipEdge(g, 'w')),
  ),
  lipTopE: bg(
    allQuads('floor'),
    paint32('1', (g) => paintGrassLipEdge(g, 'e')),
  ),
  lipTopNW: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      paintGrassLipEdge(g, 'n');
      paintGrassLipEdge(g, 'w');
    }),
  ),
  lipTopNE: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      paintGrassLipEdge(g, 'n');
      paintGrassLipEdge(g, 'e');
    }),
  ),
  lipTopSW: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      paintGrassLipEdge(g, 's');
      paintGrassLipEdge(g, 'w');
    }),
  ),
  lipTopSE: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      paintGrassLipEdge(g, 's');
      paintGrassLipEdge(g, 'e');
    }),
  ),

  // Carved flat stone stair ramps (4 crisp 8px steps)
  rampN: bg(
    allQuads('wall'),
    paint32('1', (g) => {
      for (let s = 0; s < 4; s++) {
        const y0 = s * 8;
        g.rect(3, y0, 26, 2, '0');
        g.rect(3, y0 + 2, 26, 4, '1');
        g.rect(3, y0 + 6, 26, 2, '3');
      }
      g.rect(0, 0, 2, 32, '3');
      g.rect(2, 0, 2, 32, '0');
      g.rect(28, 0, 2, 32, '0');
      g.rect(30, 0, 2, 32, '3');
    }),
  ),
  rampS: bg(
    allQuads('wall'),
    paint32('1', (g) => {
      for (let s = 0; s < 4; s++) {
        const y0 = s * 8;
        g.rect(3, y0, 26, 2, '3');
        g.rect(3, y0 + 2, 26, 4, '1');
        g.rect(3, y0 + 6, 26, 2, '0');
      }
      g.rect(0, 0, 2, 32, '3');
      g.rect(2, 0, 2, 32, '0');
      g.rect(28, 0, 2, 32, '0');
      g.rect(30, 0, 2, 32, '3');
    }),
  ),
  rampE: bg(
    allQuads('wall'),
    paint32('1', (g) => {
      for (let s = 0; s < 4; s++) {
        const x0 = s * 8;
        g.rect(x0, 3, 2, 26, '3');
        g.rect(x0 + 2, 3, 4, 26, '1');
        g.rect(x0 + 6, 3, 2, 26, '0');
      }
      g.rect(0, 0, 32, 2, '3');
      g.rect(0, 2, 32, 2, '0');
      g.rect(0, 28, 32, 2, '0');
      g.rect(0, 30, 32, 2, '3');
    }),
  ),
  rampW: bg(
    allQuads('wall'),
    paint32('1', (g) => {
      for (let s = 0; s < 4; s++) {
        const x0 = s * 8;
        g.rect(x0, 3, 2, 26, '0');
        g.rect(x0 + 2, 3, 4, 26, '1');
        g.rect(x0 + 6, 3, 2, 26, '3');
      }
      g.rect(0, 0, 32, 2, '3');
      g.rect(0, 2, 32, 2, '0');
      g.rect(0, 28, 32, 2, '0');
      g.rect(0, 30, 32, 2, '3');
    }),
  ),

  // Grassy earth-tread turf ramps
  turfRampN: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      for (let s = 0; s < 4; s++) {
        const y0 = 2 + s * 7;
        const inset = 4 + s * 2;
        g.roundRect(inset, y0, 32 - inset * 2, 4, 1.5, '2');
        g.rect(inset + 1, y0 + 4, 30 - inset * 2, 2, '3');
      }
    }),
  ),
  turfRampS: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      for (let s = 0; s < 4; s++) {
        const y0 = 24 - s * 7;
        const inset = 4 + s * 2;
        g.rect(inset + 1, y0 - 2, 30 - inset * 2, 2, '3');
        g.roundRect(inset, y0, 32 - inset * 2, 4, 1.5, '2');
      }
    }),
  ),
  turfRampE: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      for (let s = 0; s < 4; s++) {
        const x0 = 24 - s * 7;
        const inset = 4 + s * 2;
        g.rect(x0 - 2, inset + 1, 2, 30 - inset * 2, '3');
        g.roundRect(x0, inset, 4, 32 - inset * 2, 1.5, '2');
      }
    }),
  ),
  turfRampW: bg(
    allQuads('floor'),
    paint32('1', (g) => {
      for (let s = 0; s < 4; s++) {
        const x0 = 2 + s * 7;
        const inset = 4 + s * 2;
        g.roundRect(x0, inset, 4, 32 - inset * 2, 1.5, '2');
        g.rect(x0 + 4, inset + 1, 2, 30 - inset * 2, '3');
      }
    }),
  ),

  // 3D Side-Skirt Tiles (Regional Biome Tinted)
  turfEarthSideA: paintTurfEarthSkirt(0),
  turfEarthSideB: paintTurfEarthSkirt(8),
  cliffFaceA: paintCliffFace(0),
  cliffFaceB: paintCliffFace(10),
};

// ============================================================================
// Shared Material Static Tiles, 3D Prop Boxes & 3-Frame Animated Water (32x32)
// ============================================================================

function paintWaterDeepFrame(shiftX: number): BgTile {
  return bg(
    allQuads('water'),
    paint32('2', (g) => {
      // Flat cerulean body ('2') with smooth Wind Waker sky-ivory wave-lace crescents ('1')
      g.quadStroke(4 + shiftX, 7, 10 + shiftX, 4, 16 + shiftX, 7, 0.9, 1.4, '1', true);
      g.quadStroke(16 + shiftX, 7, 20 + shiftX, 9, 24 + shiftX, 6, 1.4, 0.8, '1', true);
      g.quadStroke(18 + shiftX, 21, 24 + shiftX, 18, 30 + shiftX, 21, 0.9, 1.4, '1', true);
      g.quadStroke(2 + shiftX, 25, 7 + shiftX, 23, 12 + shiftX, 26, 0.9, 1.1, '1', true);
    }),
  );
}

function paintWaterShallowFrame(shiftX: number): BgTile {
  return bg(
    allQuads('shallow'),
    paint32('2', (g) => {
      g.disc(10, 12, 3.0, 2.0, '0');
      g.disc(24, 24, 2.6, 1.8, '0');
      g.quadStroke(5 + shiftX, 6, 11 + shiftX, 4, 17 + shiftX, 6, 0.85, 1.1, '1', true);
      g.quadStroke(17 + shiftX, 19, 23 + shiftX, 17, 29 + shiftX, 19, 0.85, 1.1, '1', true);
    }),
  );
}

const SHARED_STATIC_TILES: Record<string, BgTile> = {
  // Sanctuary Plazas ('p'): large, bold rounded Windfall-style flat flagstones (2x2 stones,
  // each stone 100% one flat travertine shade, separated by clean 2px soft warm-taupe mortar!)
  plazaA: bg(
    allQuads('plaza'),
    paint32('3', (g) => {
      g.roundRect(1, 1, 17, 14, 2.5, '1');
      g.roundRect(20, 1, 11, 14, 2.5, '2');
      g.roundRect(1, 17, 11, 14, 2.5, '2');
      g.roundRect(14, 17, 17, 14, 2.5, '1');
    }),
  ),
  plazaB: bg(
    allQuads('plaza'),
    paint32('3', (g) => {
      g.roundRect(1, 1, 13, 14, 2.5, '2');
      g.roundRect(16, 1, 15, 14, 2.5, '1');
      g.roundRect(1, 17, 15, 14, 2.5, '0');
      g.roundRect(2, 18, 13, 12, 2.0, '1');
      g.roundRect(18, 17, 13, 14, 2.5, '2');
    }),
  ),

  // Wide flat cedar deck planks with clean spiral/curved wood-grain lines
  woodDeckA: bg(
    allQuads('wood'),
    paint32('3', (g) => {
      for (let p = 0; p < 4; p++) {
        const y0 = p * 8;
        const shade = p % 2 === 0 ? '2' : '1';
        g.rect(1, y0 + 1, 30, 6, shade);
        g.quadStroke(5, y0 + 4, 15, y0 + (p % 2 === 0 ? 2.2 : 5.5), 26, y0 + 4, 0.7, 0.7, '3');
        g.disc(3.5, y0 + 3.8, 0.9, 0.9, '3');
        g.disc(28.5, y0 + 3.8, 0.9, 0.9, '3');
      }
    }),
  ),
  woodDeckB: bg(
    allQuads('wood'),
    paint32('3', (g) => {
      for (let p = 0; p < 4; p++) {
        const y0 = p * 8;
        const shade = p % 2 === 0 ? '1' : '2';
        g.rect(1, y0 + 1, 30, 6, shade);
        g.quadStroke(6, y0 + 3.5, 17, y0 + (p % 2 === 0 ? 5.6 : 2.2), 27, y0 + 3.8, 0.7, 0.7, '3');
        g.disc(3.5, y0 + 3.8, 0.9, 0.9, '3');
        g.disc(28.5, y0 + 3.8, 0.9, 0.9, '3');
      }
    }),
  ),

  drawbridgeDeck: bg(
    ['steel', 'wood', 'wood', 'steel'],
    paint32('3', (g) => {
      // Note: TL & BR are 'steel', TR & BL are 'wood' — wait: left & right rails span both top & bottom!
      // Use ['steel', 'steel', 'steel', 'steel']? Wait: let's keep wood center & steel rails cleanly:
      for (let p = 0; p < 4; p++) {
        const y0 = p * 8;
        g.rect(6, y0 + 1, 20, 6, p % 2 === 0 ? '2' : '1');
      }
      // Left & right steel side channels
      g.rect(1, 0, 4, 32, '2');
      g.rect(2, 0, 1, 32, '1');
      g.rect(27, 0, 4, 32, '2');
      g.rect(29, 0, 1, 32, '1');
    }),
  ),

  canalBedA: bg(
    allQuads('canal'),
    paint32('3', (g) => {
      g.rect(2, 0, 4, 32, '0');
      g.rect(26, 0, 4, 32, '0');
      for (let r = 0; r < 4; r++) {
        g.roundRect(7, r * 8 + 1, 18, 6, 1.2, r % 2 === 0 ? '1' : '2');
      }
    }),
  ),
  canalBedB: bg(
    allQuads('canal'),
    paint32('3', (g) => {
      g.rect(2, 0, 4, 32, '0');
      g.rect(26, 0, 4, 32, '0');
      for (let r = 0; r < 4; r++) {
        g.roundRect(7, r * 8 + 1, 18, 6, 1.2, r % 2 === 0 ? '2' : '1');
      }
    }),
  ),

  pitFloor: bg(
    allQuads('pit'),
    paint32('3', (g) => {
      g.disc(10, 11, 4.2, 2.8, '2');
      g.disc(22, 22, 4.8, 3.0, '2');
    }),
  ),

  magRailFloor: bg(
    allQuads('steel'),
    paint32('0', (g) => {
      // Wooden/stone ties + 2 clean flat steel rails over flat meadow green ('0')
      for (let t = 0; t < 4; t++) {
        g.roundRect(4, t * 8 + 2, 24, 4, 1.2, '3');
      }
      g.rect(7, 0, 4, 32, '2');
      g.rect(8, 0, 2, 32, '1');
      g.rect(21, 0, 4, 32, '2');
      g.rect(22, 0, 2, 32, '1');
    }),
  ),

  cartTrackFloor: bg(
    allQuads('wood'),
    paint32('0', (g) => {
      for (let t = 0; t < 4; t++) {
        g.roundRect(4, t * 8 + 2, 24, 4, 1.2, '2');
      }
      g.rect(7, 0, 3, 32, '3');
      g.rect(8, 0, 1, 32, '1');
      g.rect(22, 0, 3, 32, '3');
      g.rect(23, 0, 1, 32, '1');
    }),
  ),

  wellApron: bg(
    allQuads('plaza'),
    paint32('3', (g) => {
      g.roundRect(1, 1, 14, 14, 2.2, '1');
      g.roundRect(17, 1, 14, 14, 2.2, '2');
      g.roundRect(1, 17, 14, 14, 2.2, '2');
      g.roundRect(17, 17, 14, 14, 2.2, '1');
      g.disc(15.5, 15.5, 11.5, 11.5, '0');
      g.disc(15.5, 15.5, 9.5, 9.5, '2');
      g.disc(15.5, 15.5, 7.2, 7.2, '3');
    }),
  ),

  // Shared Side-Skirt Tiles
  crackedWall: bg(
    allQuads('wood'),
    paint32('2', (g) => {
      g.roundRect(1, 1, 30, 14, 2.0, '2');
      g.roundRect(1, 17, 30, 14, 2.0, '2');
      g.quadStroke(8, 2, 15, 12, 13, 18, 2.2, 2.5, '3');
      g.quadStroke(13, 18, 20, 24, 24, 30, 2.5, 2.0, '3');
      g.quadStroke(23, 5, 18, 13, 15, 17, 1.8, 2.0, '3');
    }),
  ),

  canalWall: bg(
    allQuads('canal'),
    paint32('3', (g) => {
      g.roundRect(1, 2, 14, 12, 1.5, '1');
      g.rect(2, 2, 12, 2, '0');
      g.roundRect(17, 2, 14, 12, 1.5, '1');
      g.rect(18, 2, 12, 2, '0');
      g.roundRect(1, 16, 20, 14, 1.5, '2');
      g.roundRect(23, 16, 8, 14, 1.5, '2');
    }),
  ),

  pitWall: bg(
    allQuads('pit'),
    paint32('3', (g) => {
      g.roundRect(1, 2, 18, 12, 2.0, '1');
      g.rect(2, 2, 16, 2, '0');
      g.roundRect(21, 2, 10, 12, 2.0, '2');
      g.roundRect(1, 16, 12, 13, 2.0, '2');
      g.roundRect(15, 16, 16, 13, 2.0, '2');
    }),
  ),

  bridgeSide: bg(
    allQuads('wood'),
    paint32('3', (g) => {
      g.rect(0, 2, 32, 6, '1');
      g.rect(0, 10, 32, 8, '2');
      g.quadStroke(3, 14, 16, 12, 29, 14, 0.8, 0.8, '3');
      g.rect(0, 20, 32, 9, '2');
    }),
  ),

  drawbridgeSide: bg(
    ['steel', 'steel', 'wood', 'wood'],
    paint32('3', (g) => {
      g.rect(0, 2, 32, 6, '1');
      g.rect(0, 8, 32, 6, '2');
      for (let r = 4; r < 32; r += 8) {
        g.disc(r, 5, 1.3, 1.3, '3');
      }
      g.rect(1, 17, 30, 6, '1');
      g.rect(1, 24, 30, 6, '2');
    }),
  ),

  plazaSide: bg(
    allQuads('plaza'),
    paint32('3', (g) => {
      g.roundRect(1, 2, 14, 12, 1.6, '1');
      g.rect(2, 2, 12, 2, '0');
      g.roundRect(17, 2, 14, 12, 1.6, '2');
      g.rect(18, 2, 12, 2, '0');
      g.roundRect(1, 16, 20, 14, 1.6, '2');
      g.roundRect(23, 16, 8, 14, 1.6, '1');
    }),
  ),

  // 3D Puzzle Box Faces ('W' crate & 'P' push stone, 32x32 flat Wind Waker style)
  crateTop: bg(
    allQuads('wood'),
    paint32('3', (g) => {
      // Outer timber frame + 3 wide inner planks + corner peg rivets
      g.roundRect(1, 1, 30, 30, 1.5, '1');
      g.rect(6, 6, 20, 20, '3');
      g.rect(7, 7, 18, 5, '2');
      g.rect(7, 13, 18, 6, '1');
      g.rect(7, 20, 18, 5, '2');
      g.woodSpiral(16, 16, 2.6, 1.2, '3');
      for (const [cx, cy] of [
        [3.5, 3.5],
        [28.5, 3.5],
        [3.5, 28.5],
        [28.5, 28.5],
      ] as const) {
        g.disc(cx, cy, 1.2, 1.2, '3');
      }
    }),
  ),

  crateSide: bg(
    allQuads('wood'),
    paint32('3', (g) => {
      g.roundRect(1, 1, 30, 30, 1.5, '1');
      g.rect(6, 6, 20, 20, '3');
      g.rect(7, 7, 18, 5, '2');
      g.rect(7, 13, 18, 6, '2');
      g.rect(7, 20, 18, 5, '2');
      // Bold diagonal Wind Waker cross-brace beam
      g.quadStroke(7, 8, 16, 16, 25, 24, 2.6, 2.6, '3');
      g.quadStroke(7, 8, 16, 16, 25, 24, 1.6, 1.6, '1');
      for (const [cx, cy] of [
        [3.5, 3.5],
        [28.5, 3.5],
        [3.5, 28.5],
        [28.5, 28.5],
      ] as const) {
        g.disc(cx, cy, 1.2, 1.2, '3');
      }
    }),
  ),

  pushStoneTop: bg(
    allQuads('steel'),
    paint32('3', (g) => {
      g.roundRect(1, 1, 30, 30, 2.5, '1');
      g.roundRect(3, 3, 26, 26, 2.0, '2');
      g.ring(15.5, 15.5, 9.5, 7.0, '3');
      g.ring(15.5, 15.5, 6.8, 4.5, '1');
      g.disc(15.5, 15.5, 2.5, 2.5, '3');
    }),
  ),

  pushStoneSide: bg(
    allQuads('steel'),
    paint32('3', (g) => {
      g.roundRect(1, 1, 30, 25, 2.2, '1');
      g.roundRect(3, 3, 26, 21, 1.8, '2');
      g.roundRect(7, 6, 18, 14, 2.0, '3');
      g.roundRect(9, 8, 14, 10, 1.5, '2');
      g.ring(15.5, 13, 3.8, 2.0, '1');
      g.roundRect(1, 27, 30, 4, 1.0, '2');
    }),
  ),

  // 3-Frame Animated Water Tiles (32x32)
  waterDeep0: paintWaterDeepFrame(0),
  waterDeep1: paintWaterDeepFrame(10),
  waterDeep2: paintWaterDeepFrame(21),
  waterShallow0: paintWaterShallowFrame(0),
  waterShallow1: paintWaterShallowFrame(10),
  waterShallow2: paintWaterShallowFrame(21),
};

function shiftRowsV(rows: readonly string[], dy: number): string[] {
  const fallback = '2'.repeat(TILE_PX);
  const out: string[] = [];
  for (let y = 0; y < TILE_PX; y++) {
    const srcY = (((y - dy) % TILE_PX) + TILE_PX) % TILE_PX;
    out.push(rows[srcY] ?? rows[0] ?? fallback);
  }
  return out;
}

function shiftRowsH(rows: readonly string[], dx: number): string[] {
  const fallback = '2'.repeat(TILE_PX);
  const out: string[] = [];
  for (let y = 0; y < TILE_PX; y++) {
    const src = rows[y] ?? fallback;
    let line = '';
    for (let x = 0; x < TILE_PX; x++) {
      const srcX = (((x - dx) % TILE_PX) + TILE_PX) % TILE_PX;
      line += src[srcX] ?? '2';
    }
    out.push(line);
  }
  return out;
}

const CURRENT_N_BASE: readonly string[] = paint32('2', (g) => {
  // Bold Wind Waker white-foam chevron wakes pointing North
  g.quadStroke(7, 11, 15.5, 4, 15.5, 4, 1.3, 1.8, '1');
  g.quadStroke(24, 11, 15.5, 4, 15.5, 4, 1.3, 1.8, '1');
  g.quadStroke(9, 26, 15.5, 20, 15.5, 20, 1.2, 1.6, '1');
  g.quadStroke(22, 26, 15.5, 20, 15.5, 20, 1.2, 1.6, '1');
});

const CURRENT_S_BASE: readonly string[] = [...CURRENT_N_BASE].reverse();

const CURRENT_E_BASE: readonly string[] = paint32('2', (g) => {
  g.quadStroke(5, 7, 12, 15.5, 12, 15.5, 1.3, 1.8, '1');
  g.quadStroke(5, 24, 12, 15.5, 12, 15.5, 1.3, 1.8, '1');
  g.quadStroke(20, 9, 27, 15.5, 27, 15.5, 1.2, 1.6, '1');
  g.quadStroke(20, 22, 27, 15.5, 27, 15.5, 1.2, 1.6, '1');
});

const CURRENT_W_BASE: readonly string[] = CURRENT_E_BASE.map((r) => [...r].reverse().join(''));

const WATERFALL_BASE: readonly string[] = paint32('2', (g) => {
  // Crisp vertical Wind Waker cascade foam ribbons
  for (const x of [4, 12, 20, 28]) {
    g.rect(x - 1, 0, 3, 32, '1');
  }
  g.disc(8, 9, 2.2, 4.5, '3');
  g.disc(24, 23, 2.2, 4.5, '3');
});

const WATER_ANIM_TILES: Record<string, BgTile> = {
  deep_0: paintWaterDeepFrame(0),
  deep_1: paintWaterDeepFrame(10),
  deep_2: paintWaterDeepFrame(21),
  shallow_0: paintWaterShallowFrame(0),
  shallow_1: paintWaterShallowFrame(10),
  shallow_2: paintWaterShallowFrame(21),
  current_n_0: bg(allQuads('water'), shiftRowsV(CURRENT_N_BASE, 0)),
  current_n_1: bg(allQuads('water'), shiftRowsV(CURRENT_N_BASE, -10)),
  current_n_2: bg(allQuads('water'), shiftRowsV(CURRENT_N_BASE, -21)),
  current_s_0: bg(allQuads('water'), shiftRowsV(CURRENT_S_BASE, 0)),
  current_s_1: bg(allQuads('water'), shiftRowsV(CURRENT_S_BASE, 10)),
  current_s_2: bg(allQuads('water'), shiftRowsV(CURRENT_S_BASE, 21)),
  current_e_0: bg(allQuads('water'), shiftRowsH(CURRENT_E_BASE, 0)),
  current_e_1: bg(allQuads('water'), shiftRowsH(CURRENT_E_BASE, 10)),
  current_e_2: bg(allQuads('water'), shiftRowsH(CURRENT_E_BASE, 21)),
  current_w_0: bg(allQuads('water'), shiftRowsH(CURRENT_W_BASE, 0)),
  current_w_1: bg(allQuads('water'), shiftRowsH(CURRENT_W_BASE, -10)),
  current_w_2: bg(allQuads('water'), shiftRowsH(CURRENT_W_BASE, -21)),
  waterfall_0: bg(allQuads('water'), shiftRowsV(WATERFALL_BASE, 0)),
  waterfall_1: bg(allQuads('water'), shiftRowsV(WATERFALL_BASE, 10)),
  waterfall_2: bg(allQuads('water'), shiftRowsV(WATERFALL_BASE, 21)),
};

// Creamy buttercup pastel accent on wildflower ground
const FLOWER_PETAL_PAL: Rgb = hsl555(46, 58, 84);

// ============================================================================
// 3. Flat Gouache 32x32 RGB555 Architectural 3D Block Face Textures (26 Keys)
// ============================================================================

const ARCH_SWATCH: Record<string, Rgb> = {
  '#': INK,
  p: hsl555(26, 20, 24), // deep archway shadow stone
  v: hsl555(32, 16, 37), // recessed mortar / throat groove
  d: hsl555(36, 16, 47), // soft warm-taupe mortar channel
  m: hsl555(39, 18, 59), // warm dressed travertine shade
  t: hsl555(41, 20, 70), // flat dressed travertine stone A
  T: hsl555(43, 23, 80), // flat sunlit travertine stone B
  w: hsl555(45, 28, 88), // sunlit ivory stone crown
  W: hsl555(46, 34, 95), // incandescent / specular gleam
  c: hsl555(198, 18, 54), // Windfall cool blue-slate roof/weir stone
  q: hsl555(204, 20, 38), // slate roof overlap shadow
  n: hsl555(16, 48, 58), // Windfall warm terracotta-cedar roof accent
  N: hsl555(20, 52, 68), // sunlit terracotta shingle highlight
  K: hsl555(24, 30, 27), // deep walnut wood-grain spiral ink
  B: hsl555(27, 34, 39), // rich walnut bark / plank shade
  b: hsl555(30, 38, 52), // flat warm cinnamon-cedar wood
  u: hsl555(35, 42, 66), // flat honeyed-oak wood highlight
  H: hsl555(40, 42, 81), // sunlit bleached heartwood bevel
  h: hsl555(37, 36, 72), // warm heartwood ring
  i: hsl555(216, 19, 31), // dark wrought-iron bar
  s: hsl555(214, 17, 49), // flat weathered slate-iron
  S: hsl555(210, 19, 68), // brushed steel bevel
  M: hsl555(206, 22, 85), // crisp round iron rivet gleam
  z: hsl555(33, 46, 38), // antique bronze bezel
  Z: hsl555(36, 52, 52), // warm bronze midtone
  y: hsl555(42, 64, 66), // flat polished sunlit brass/gold
  Y: hsl555(46, 68, 81), // bright golden-amber glow
  o: hsl555(28, 66, 60), // warm lantern tangerine-amber
  J: hsl555(162, 54, 80), // luminous pastel sea-jade
  j: hsl555(166, 48, 56), // flat rich sea-jade
  e: hsl555(172, 38, 35), // deep jade recess
  L: hsl555(84, 45, 73), // sunlit moss lobe highlight
  G: hsl555(98, 41, 60), // flat meadow-moss cushion
  g: hsl555(122, 36, 47), // woodland clover moss
  k: hsl555(150, 31, 32), // deep viridian moss shadow
  R: hsl555(10, 58, 76), // coral blossom / berry highlight
  r: hsl555(6, 60, 56), // warm berry crimson
  C: hsl555(188, 48, 90), // mirror sky-ivory reflection band
  x: hsl555(196, 56, 69), // flat Wind Waker sky-aqua mirror glass
  a: hsl555(204, 50, 52), // cerulean mirror corner tint
};

export const BUILDING_FACE_KEYS: readonly BuildingFaceKey[] = [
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

function paintPillarMedallion(
  frameCh: string,
  midCh: string,
  hiCh: string,
  gleamCh: string,
): readonly string[] {
  return paint32('d', (g) => {
    // Left & right flat travertine pilaster jambs
    g.roundRect(1, 2, 7, 28, 1.5, 'T');
    g.roundRect(24, 2, 7, 28, 1.5, 't');
    g.rect(0, 0, 32, 2, 'v');
    g.rect(0, 30, 32, 2, 'v');
    // Central recessed medallion channel
    g.rect(9, 2, 14, 28, 'v');
    // Bold Wind Waker flat crest diamonds + central ring
    g.disc(15.5, 9, 5.2, 5.2, frameCh);
    g.disc(15.5, 9, 3.8, 3.8, midCh);
    g.disc(15.5, 9, 2.2, 2.2, hiCh);
    g.disc(15.5, 9, 1.0, 1.0, gleamCh);

    g.disc(15.5, 23, 5.2, 5.2, frameCh);
    g.disc(15.5, 23, 3.8, 3.8, midCh);
    g.disc(15.5, 23, 2.2, 2.2, hiCh);
    g.disc(15.5, 23, 1.0, 1.0, gleamCh);

    g.rect(13, 13, 6, 6, frameCh);
    g.rect(14, 14, 4, 4, hiCh);
  });
}

function paintScallopRoofTiles(
  baseCh: string,
  tileACh: string,
  tileBCh: string,
  hiCh: string,
  shadowCh: string,
): readonly string[] {
  return paint32(shadowCh, (g) => {
    // 3 overlapping courses of wide, flat-filled Wind Waker scalloped roof tiles
    const courses = [
      { yTop: 0, yBot: 10, offset: 0 },
      { yTop: 10, yBot: 21, offset: 5 },
      { yTop: 21, yBot: 31, offset: 0 },
    ] as const;
    for (let c = 0; c < courses.length; c++) {
      const course = courses[c];
      if (!course) continue;
      const h = course.yBot - course.yTop;
      for (let idx = -1; idx < 4; idx++) {
        const x0 = idx * 10 + course.offset;
        const fill = (idx + c) % 2 === 0 ? tileACh : tileBCh;
        // Flat tile body + curved lower scallop lobe
        g.rect(x0 + 1, course.yTop, 8, h - 3, fill);
        g.disc(x0 + 4.5, course.yBot - 3.2, 4.2, 3.4, shadowCh);
        g.disc(x0 + 4.5, course.yBot - 4.2, 4.0, 3.2, fill);
        g.rect(x0 + 2, course.yTop + 1, 6, 2, hiCh);
      }
    }
    g.rect(0, 31, 32, 1, baseCh);
  });
}

const BUILDING_FACE_GRIDS: Record<BuildingFaceKey, readonly string[]> = {
  // 1. Large, clean flat-shaded travertine ashlar blocks with crisp 2px mortar grooves
  shrine_wall: paint32('d', (g) => {
    g.roundRect(1, 1, 18, 9, 1.5, 'T');
    g.roundRect(21, 1, 10, 9, 1.5, 't');
    g.roundRect(-5, 12, 16, 8, 1.5, 't');
    g.roundRect(13, 12, 18, 8, 1.5, 'T');
    g.roundRect(1, 22, 13, 9, 1.5, 'm');
    g.roundRect(2, 22, 11, 7, 1.2, 't');
    g.roundRect(16, 22, 15, 9, 1.5, 'T');
  }),

  // 2. Stepped molded sanctuary plinth
  shrine_plinth: paint32('v', (g) => {
    g.rect(0, 0, 32, 2, 'd');
    g.roundRect(1, 2, 14, 5, 1.2, 'w');
    g.roundRect(17, 2, 14, 5, 1.2, 'T');
    g.rect(0, 7, 32, 2, 'v');
    g.roundRect(1, 9, 19, 12, 1.6, 't');
    g.rect(2, 9, 17, 2, 'T');
    g.roundRect(22, 9, 9, 12, 1.6, 'm');
    g.rect(23, 9, 7, 2, 't');
    g.rect(0, 21, 32, 2, 'v');
    g.roundRect(1, 23, 14, 7, 1.2, 'm');
    g.roundRect(17, 23, 14, 7, 1.2, 't');
  }),

  // 3. Projecting carved stone cornice lintel with golden sun keystone
  shrine_lintel: paint32('d', (g) => {
    g.rect(0, 0, 32, 2, 'v');
    g.rect(1, 2, 30, 3, 'w');
    g.rect(1, 5, 30, 3, 'T');
    g.rect(0, 8, 32, 2, 'd');
    // Carved flat frieze panels + golden center tablet
    g.roundRect(2, 10, 8, 11, 1.5, 't');
    g.roundRect(12, 10, 8, 11, 1.5, 'T');
    g.disc(15.5, 15.5, 2.4, 2.4, 'y');
    g.roundRect(22, 10, 8, 11, 1.5, 't');
    g.rect(0, 21, 32, 2, 'd');
    g.rect(1, 23, 30, 4, 'm');
    g.rect(0, 27, 32, 3, 'v');
    g.rect(0, 30, 32, 2, 'p');
  }),

  // 4. Overlapping curved-scallop Windfall blue-slate & travertine shrine roof tiles
  shrine_roof_slope: paintScallopRoofTiles('v', 'c', 't', 'T', 'q'),

  // 5. Shrine stone ridge-cap saddle blocks
  shrine_roof_top: paint32('d', (g) => {
    g.rect(0, 0, 32, 3, 'v');
    for (let b = 0; b < 3; b++) {
      const x0 = 1 + b * 10;
      g.roundRect(x0, 4, 9, 24, 1.6, 't');
      g.rect(x0 + 1, 8, 7, 16, 'T');
      g.rect(x0 + 1, 13, 7, 6, 'w');
    }
    g.rect(0, 29, 32, 3, 'v');
  }),

  // 6 & 7. Twin Shrine Jade & Gold Crest Pillars
  twin_jade_pillar: paintPillarMedallion('e', 'j', 'J', 'W'),
  twin_gold_pillar: paintPillarMedallion('z', 'y', 'Y', 'W'),

  // 8. Hidden Nook thick flat-gouache woodland moss roof blanket + coral berry trefoils
  hidden_moss_roof: paint32('g', (g) => {
    // Exposed stone eaves along bottom with smooth scalloped moss overhang
    g.rect(0, 22, 32, 10, 'd');
    g.roundRect(1, 23, 14, 7, 1.5, 't');
    g.roundRect(17, 23, 14, 7, 1.5, 'm');
    for (const cx of [5, 15, 26]) {
      g.disc(cx, 20, 6.5, 5.2, 'k');
      g.disc(cx, 18.5, 6.2, 5.0, 'g');
    }
    g.disc(9, 8, 7.5, 5.5, 'G');
    g.disc(23, 11, 7.0, 5.0, 'G');
    g.disc(8, 6.5, 4.0, 2.8, 'L');
    g.disc(22, 9.5, 3.8, 2.6, 'L');
    // Two tiny clean flat Wind Waker berry clusters
    g.disc(13, 13, 1.8, 1.8, 'r');
    g.disc(12.5, 12.5, 0.9, 0.9, 'R');
    g.disc(26, 6, 1.6, 1.6, 'r');
  }),

  // 9. Ancient Oak Watchtower bark wall — flat warm bark + Wind Waker spiral/wavy grain!
  oak_bark_wall: paint32('b', (g) => {
    // Broad flat bark plates ('b' & 'B') accented with bold curved & spiral walnut grooves ('K')
    g.rect(0, 0, 10, 32, 'B');
    g.rect(2, 0, 6, 32, 'b');
    g.rect(11, 0, 11, 32, 'b');
    g.rect(13, 0, 5, 32, 'u');
    g.rect(23, 0, 9, 32, 'B');
    g.rect(25, 0, 5, 32, 'b');
    // Smooth wavy bark channels
    g.quadStroke(10, 0, 8, 16, 11, 31, 1.1, 1.1, 'K');
    g.quadStroke(22, 0, 24, 16, 21, 31, 1.1, 1.1, 'K');
    // Iconic Wind Waker bark spiral knot
    g.disc(16, 17, 4.2, 5.0, 'b');
    g.woodSpiral(16, 17, 3.6, 1.4, 'K', 0.4);
  }),

  // 10. Oak trunk cross-section — clean flat concentric heartwood rings & central spiral
  oak_bark_top: paint32('K', (g) => {
    g.disc(15.5, 15.5, 15.0, 15.0, 'B');
    g.disc(15.5, 15.5, 12.5, 12.5, 'H');
    g.ring(15.5, 15.5, 9.8, 8.2, 'h');
    g.ring(15.5, 15.5, 6.2, 4.7, 'b');
    g.woodSpiral(15.5, 15.5, 3.5, 1.3, 'B');
  }),

  // 11. Structural timber post/beam with flat slate-iron brackets, round rivets & wood spiral
  timber_beam: paint32('b', (g) => {
    g.rect(0, 0, 3, 32, 'K');
    g.rect(29, 0, 3, 32, 'K');
    g.rect(3, 0, 5, 32, 'u');
    g.rect(24, 0, 5, 32, 'B');
    g.woodSpiral(15.5, 15.5, 4.5, 1.35, 'B', 0.2);
    // Top & bottom iron collar bands + 2x2 round rivets
    g.rect(2, 1, 28, 6, 'i');
    g.rect(3, 2, 26, 4, 's');
    g.rect(2, 25, 28, 6, 'i');
    g.rect(3, 26, 26, 4, 's');
    for (const rx of [6, 15.5, 25]) {
      g.disc(rx, 4, 1.3, 1.3, 'M');
      g.disc(rx, 28, 1.3, 1.3, 'M');
    }
  }),

  // 12. Overhanging lookout balcony deck — 4 wide flat planks with spiral grain & pegs
  balcony_deck: paint32('K', (g) => {
    for (let p = 0; p < 4; p++) {
      const y0 = p * 8;
      const fill = p % 2 === 0 ? 'u' : 'b';
      const grain = p % 2 === 0 ? 'b' : 'B';
      g.rect(0, y0 + 1, 32, 6, fill);
      g.rect(0, y0 + 1, 32, 1, 'H');
      const jx = ((8 + p * 11) % 28) + 2;
      g.rect(jx, y0 + 1, 2, 6, 'K');
      g.quadStroke(2, y0 + 4, 16, y0 + 2.5, 30, y0 + 4.5, 0.65, 0.65, grain);
    }
  }),

  // 13. Warm cedar & sunlit terracotta-wood curved scalloped roof shingles
  wood_shingle_slope: paintScallopRoofTiles('K', 'b', 'n', 'N', 'B'),

  // 14. Briar Owl Dam cyclopean water-weir masonry (massive flat slate & travertine blocks)
  dam_masonry: paint32('q', (g) => {
    g.roundRect(1, 1, 19, 9, 1.5, 'T');
    g.roundRect(2, 3, 17, 7, 1.2, 'm');
    g.roundRect(22, 1, 9, 9, 1.5, 'c');

    g.roundRect(-4, 12, 15, 8, 1.5, 'c');
    g.roundRect(13, 12, 18, 8, 1.5, 'T');
    g.roundRect(14, 14, 16, 6, 1.2, 'm');

    g.roundRect(1, 22, 15, 9, 1.5, 'c');
    g.roundRect(18, 22, 13, 9, 1.5, 'd');
    g.roundRect(19, 22, 11, 6, 1.2, 'c');
  }),

  // 15. Dam overhanging parapet coping slab
  dam_parapet: paint32('d', (g) => {
    g.rect(0, 0, 32, 2, 'v');
    g.roundRect(1, 2, 14, 17, 1.6, 't');
    g.rect(2, 2, 12, 4, 'w');
    g.rect(2, 6, 12, 4, 'T');
    g.roundRect(17, 2, 14, 17, 1.6, 't');
    g.rect(18, 2, 12, 4, 'w');
    g.rect(18, 6, 12, 4, 'T');
    g.rect(0, 20, 32, 3, 'v');
    g.roundRect(1, 23, 14, 6, 1.2, 'm');
    g.roundRect(17, 23, 14, 6, 1.2, 'm');
    g.rect(0, 29, 32, 3, 'q');
  }),

  // 16. Sculpted Wind Waker Owl-Crest Pediment Stone (bold flat graphic relief!)
  owl_relief_stone: paint32('t', (g) => {
    g.rect(0, 0, 32, 2, 'v');
    g.rect(0, 30, 32, 2, 'v');
    g.roundRect(2, 2, 28, 28, 3.0, 'd');
    g.roundRect(3, 3, 26, 26, 2.5, 't');
    // Sweeping horned owl brow wings ('w' & 'T')
    g.quadStroke(4, 5, 10, 10, 15.5, 11, 2.2, 2.0, 'w');
    g.quadStroke(27, 5, 21, 10, 15.5, 11, 2.2, 2.0, 'w');
    // Bold golden-amber owl eyes with crisp dark pupils
    g.disc(10.5, 15.5, 4.4, 4.4, 'v');
    g.disc(20.5, 15.5, 4.4, 4.4, 'v');
    g.disc(10.5, 15.5, 3.5, 3.5, 'Y');
    g.disc(20.5, 15.5, 3.5, 3.5, 'Y');
    g.disc(10.5, 15.8, 1.7, 1.9, '#');
    g.disc(20.5, 15.8, 1.7, 1.9, '#');
    g.disc(9.7, 14.7, 0.8, 0.8, 'W');
    g.disc(19.7, 14.7, 0.8, 0.8, 'W');
    // Bronze diamond beak & carved breast shield
    g.disc(15.5, 20.5, 2.4, 3.2, 'z');
    g.disc(15.5, 20.0, 1.5, 2.2, 'y');
    g.quadStroke(7, 23, 15.5, 27.5, 24, 23, 1.5, 1.5, 'T');
  }),

  // 17 & 18. Animated Sunbeam Brass Lens (frames 0 & 1)
  brass_lens_0: paint32('#', (g) => {
    g.disc(15.5, 15.5, 14.8, 14.8, 'z');
    g.disc(15.5, 15.5, 13.0, 13.0, 'Z');
    g.ring(15.5, 15.5, 12.5, 10.2, 'y');
    for (const [rx, ry] of [
      [5, 5],
      [26, 5],
      [5, 26],
      [26, 26],
    ] as const) {
      g.disc(rx, ry, 1.5, 1.5, 'M');
    }
    g.disc(15.5, 15.5, 9.8, 9.8, 'o');
    g.disc(15.5, 15.5, 7.6, 7.6, 'Y');
    g.disc(13.5, 13.5, 3.8, 3.8, 'W');
  }),

  brass_lens_1: paint32('#', (g) => {
    g.disc(15.5, 15.5, 14.8, 14.8, 'z');
    g.disc(15.5, 15.5, 13.0, 13.0, 'y');
    for (const [rx, ry] of [
      [5, 5],
      [26, 5],
      [5, 26],
      [26, 26],
    ] as const) {
      g.disc(rx, ry, 1.5, 1.5, 'W');
    }
    g.disc(15.5, 15.5, 10.4, 10.4, 'Y');
    g.disc(15.5, 15.5, 7.8, 7.8, 'W');
  }),

  // 19. Wrought-Iron Sluice & Corral Portcullis
  iron_portcullis: paint32('#', (g) => {
    // 4 vertical flat slate-iron bars
    for (const bx of [3, 11, 19, 27]) {
      g.rect(bx, 0, 3, 30, 'i');
      g.rect(bx, 0, 2, 29, 's');
      g.rect(bx, 0, 1, 28, 'S');
      g.set(bx + 1, 30, 'S');
    }
    // 2 heavy horizontal riveted crossbars
    for (const by of [6, 20]) {
      g.rect(0, by, 32, 4, 'i');
      g.rect(0, by + 1, 32, 2, 's');
      for (const bx of [4, 12, 20, 28]) {
        g.disc(bx, by + 1.5, 1.2, 1.2, 'M');
      }
    }
  }),

  // 20. Recessed doorway & stairwell shadow void (clean stepped arch soffit -> espresso INK)
  dark_recess: paint32('#', (g) => {
    g.rect(0, 0, 32, 2, 'd');
    g.rect(0, 2, 32, 2, 'v');
    g.rect(0, 4, 32, 3, 'p');
    g.rect(0, 0, 3, 12, 'v');
    g.rect(29, 0, 3, 12, 'v');
    g.disc(15.5, 18, 13.5, 14.0, '#');
  }),

  // 21. Heavy Iron-Studded Dungeon / Sanctuary Door with wood spiral & brass lockplate
  studded_door: paint32('K', (g) => {
    // Outer arched/beveled iron frame
    g.roundRect(1, 1, 30, 30, 2.0, 'i');
    g.roundRect(2, 2, 28, 28, 1.6, 's');
    // 3 vertical flat honey-oak planks inside
    g.rect(5, 5, 7, 23, 'u');
    g.rect(13, 5, 6, 23, 'b');
    g.rect(20, 5, 7, 23, 'b');
    g.woodSpiral(8.5, 15.5, 2.6, 1.2, 'B');
    // 2 horizontal studded iron strap hinges
    for (const sy of [8, 22]) {
      g.rect(4, sy, 24, 3, 'i');
      g.rect(4, sy + 1, 24, 1, 's');
      for (const rx of [7, 15.5, 24]) {
        g.disc(rx, sy + 1, 1.2, 1.2, 'M');
      }
    }
    // Bold flat brass keyhole escutcheon on right leaf
    g.roundRect(20, 13, 6, 7, 1.5, 'z');
    g.roundRect(21, 14, 4, 5, 1.0, 'Y');
    g.disc(23, 15.8, 1.0, 1.0, '#');
    g.rect(22.5, 16.5, 1, 2, '#');
  }),

  // 22. Heavy Iron-Bound Timber Drawbridge Leaf
  drawbridge_leaf: paint32('i', (g) => {
    // Heavy flat oak timbers in center
    for (let p = 0; p < 4; p++) {
      const y0 = p * 8;
      g.rect(6, y0 + 1, 20, 6, p % 2 === 0 ? 'b' : 'u');
      g.quadStroke(8, y0 + 4, 16, y0 + 2.5, 24, y0 + 4, 0.65, 0.65, 'B');
    }
    // Thick riveted iron side channels & central strap
    g.rect(1, 0, 4, 32, 's');
    g.rect(2, 0, 1, 32, 'S');
    g.rect(27, 0, 4, 32, 's');
    g.rect(28, 0, 1, 32, 'S');
    g.rect(1, 14, 30, 4, 's');
    for (const ry of [4, 16, 28]) {
      g.disc(3, ry, 1.2, 1.2, 'M');
      g.disc(29, ry, 1.2, 1.2, 'M');
    }
    g.disc(11, 16, 1.2, 1.2, 'M');
    g.disc(21, 16, 1.2, 1.2, 'M');
  }),

  // 23. Split-Rail Corral & Balcony Fence Rail (flat cedar + Wind Waker spiral wood-grain!)
  fence_rail: paint32('K', (g) => {
    for (const y0 of [2, 17]) {
      g.rect(0, y0, 32, 2, 'H');
      g.rect(0, y0 + 2, 32, 7, 'u');
      g.rect(0, y0 + 6, 32, 4, 'b');
      g.rect(0, y0 + 10, 32, 2, 'B');
      g.quadStroke(1, y0 + 5, 11, y0 + 3, 21, y0 + 6, 0.75, 0.75, 'B');
      g.woodSpiral(25, y0 + 6, 2.8, 1.15, 'B');
    }
  }),

  // 24. Polished Sunbeam Mirror & Emitter Brass Housing
  mirror_frame_brass: paint32('z', (g) => {
    g.roundRect(1, 1, 30, 30, 2.5, 'Y');
    g.roundRect(3, 3, 26, 26, 2.0, 'y');
    g.roundRect(6, 6, 20, 20, 2.0, 'z');
    g.roundRect(8, 8, 16, 16, 1.5, 'Z');
    // Diagonal sunlit brass sheen across back plate + 4 corner rivets
    g.quadStroke(9, 21, 15.5, 15.5, 22, 10, 2.2, 2.2, 'y');
    for (const [rx, ry] of [
      [4, 4],
      [27, 4],
      [4, 27],
      [27, 27],
    ] as const) {
      g.disc(rx, ry, 1.3, 1.3, 'W');
    }
  }),

  // 25. Reflective Wind Waker Sky-Aqua Mirror Glass with crisp 45-deg specular bands
  mirror_glass: paint32('z', (g) => {
    g.roundRect(1, 1, 30, 30, 2.0, 'y');
    g.roundRect(3, 3, 26, 26, 1.5, 'x');
    // Subtle lower-right cerulean depth corner + 2 razor-clean 45° white-ivory reflection ribbons
    g.disc(25, 25, 8.0, 8.0, 'a');
    g.quadStroke(5, 23, 14, 14, 23, 5, 2.8, 2.8, 'C');
    g.quadStroke(5, 23, 14, 14, 23, 5, 1.3, 1.3, 'W');
    g.quadStroke(12, 27, 19.5, 19.5, 27, 12, 1.4, 1.4, 'C');
    // Re-clamp outer brass bezel cleanly
    g.rect(0, 0, 32, 2, 'z');
    g.rect(0, 30, 32, 2, 'z');
    g.rect(0, 0, 2, 32, 'z');
    g.rect(30, 0, 2, 32, 'z');
  }),

  // 26. Hanging Watchtower Lantern Glow (iron cap/base + flat-stepped warm incandescent core)
  lantern_glow: paint32('i', (g) => {
    g.roundRect(4, 4, 24, 24, 3.0, 'z');
    g.roundRect(5, 5, 22, 22, 2.5, 'o');
    g.roundRect(7, 7, 18, 18, 2.5, 'y');
    g.roundRect(9, 9, 14, 14, 2.5, 'Y');
    g.disc(15.5, 15.5, 5.2, 5.8, 'W');
    // Crisp iron corner mullions & top/bottom caps
    g.rect(2, 0, 28, 4, 'i');
    g.rect(2, 28, 28, 4, 'i');
    g.rect(14, 28, 4, 3, 's');
  }),
};

// ============================================================================
// 4. Atlas Rasterizer & UV Resolver
// ============================================================================

function rasterizeArchGrid(rows: readonly string[]): Rgb[] {
  const fallbackRow = '#'.repeat(TILE_PX);
  const pixels: Rgb[] = new Array<Rgb>(TILE_PX * TILE_PX);
  for (let y = 0; y < TILE_PX; y++) {
    const row = rows[y] ?? fallbackRow;
    for (let x = 0; x < TILE_PX; x++) {
      const ch = row[x] ?? '#';
      pixels[y * TILE_PX + x] = ARCH_SWATCH[ch] ?? INK;
    }
  }
  return pixels;
}

function rasterizeBgTile(tile: BgTile, owner: BiomeOwner, specialFlower = false): Rgb[] {
  const pals = BG_PALETTES[owner];
  const fallbackRow = '1'.repeat(TILE_PX);
  const pixels: Rgb[] = new Array<Rgb>(TILE_PX * TILE_PX);
  for (let y = 0; y < TILE_PX; y++) {
    const row = tile.rows[y] ?? fallbackRow;
    for (let x = 0; x < TILE_PX; x++) {
      const qIdx = (y < QUAD_PX ? 0 : 2) + (x < QUAD_PX ? 0 : 1);
      const palId = tile.quads[qIdx] ?? 'floor';
      const pal = pals[palId];
      const ch = row.charCodeAt(x) - 48;
      const cIdx = ch >= 0 && ch <= 3 ? ch : 1;
      let rgb = pal[cIdx] ?? INK;
      if (specialFlower && palId === 'floor' && cIdx === 2) {
        rgb = FLOWER_PETAL_PAL;
      }
      pixels[y * TILE_PX + x] = rgb;
    }
  }
  return pixels;
}

export function buildTerrainAtlas(): TerrainAtlasData {
  interface PendingSlot {
    key: string;
    pixels: Rgb[];
  }

  const slots: PendingSlot[] = [];

  // 1. Regional owner static tiles
  for (let o = 0; o < BIOME_OWNERS.length; o++) {
    const owner = BIOME_OWNERS[o] ?? 'brambles';
    const entries = Object.entries(OWNER_STATIC_TILES);
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry) continue;
      const [name, tile] = entry;
      const isFlower = name.startsWith('wildflowerGround');
      slots.push({
        key: `${owner}:${name}`,
        pixels: rasterizeBgTile(tile, owner, isFlower),
      });
    }

    // 2. Regional 47-state blobs: dirt path, cobble road, deep riverbed, shallow ford bed, rock wall
    for (let b = 0; b < CANONICAL_47_BLOB_BITS.length; b++) {
      const bits = CANONICAL_47_BLOB_BITS[b] ?? 0xff;
      const mask = bitsToNeighbourMask(bits);
      slots.push({
        key: `${owner}:path:${bits}`,
        pixels: rasterizeBgTile(resolveBlobTile(PATH_BLOB, mask), owner),
      });
      slots.push({
        key: `${owner}:cobble:${bits}`,
        pixels: rasterizeBgTile(resolveBlobTile(COBBLE_BLOB, mask), owner),
      });
      slots.push({
        key: `${owner}:deepBed:${bits}`,
        pixels: rasterizeBgTile(resolveBlobTile(DEEP_BED_BLOB, mask), owner),
      });
      slots.push({
        key: `${owner}:shallowBed:${bits}`,
        pixels: rasterizeBgTile(resolveBlobTile(SHALLOW_BED_BLOB, mask), owner),
      });
      const rockBlobTile = resolveBlobTile(ROCK_WALL_BLOB, mask);
      const rockPixels = rasterizeBgTile(rockBlobTile, owner);
      slots.push({
        key: `${owner}:rock:${bits}`,
        pixels: rockPixels,
      });
      // Cracked rock wall ('%'): preserves the exact 47-state outer bevel while stamping a bold fault fissure!
      const crackedPixels = [...rockPixels];
      const wallPal = BG_PALETTES[owner].wall;
      const fissureRows = OWNER_STATIC_TILES.crackedTop?.rows ?? [];
      for (let fy = 6; fy <= 25; fy++) {
        const fRow = fissureRows[fy] ?? '';
        for (let fx = 6; fx <= 25; fx++) {
          const fc = fRow.charCodeAt(fx) - 48;
          if (fc === 3) {
            crackedPixels[fy * TILE_PX + fx] = INK;
          } else if (fc === 2) {
            crackedPixels[fy * TILE_PX + fx] = wallPal[2];
          }
        }
      }
      slots.push({
        key: `${owner}:cracked:${bits}`,
        pixels: crackedPixels,
      });
    }
  }

  // 3. Shared material static tiles & prop box faces
  const sharedEntries = Object.entries(SHARED_STATIC_TILES);
  for (let i = 0; i < sharedEntries.length; i++) {
    const entry = sharedEntries[i];
    if (!entry) continue;
    const [name, tile] = entry;
    slots.push({
      key: `shared:${name}`,
      pixels: rasterizeBgTile(tile, 'brambles'),
    });
  }

  // 4. Animated water tiles (3 frames each)
  const waterEntries = Object.entries(WATER_ANIM_TILES);
  for (let i = 0; i < waterEntries.length; i++) {
    const entry = waterEntries[i];
    if (!entry) continue;
    const [name, tile] = entry;
    slots.push({
      key: `water:${name}`,
      pixels: rasterizeBgTile(tile, 'brambles'),
    });
  }

  // 5. Architectural 32x32 3D building & structure block faces
  for (let i = 0; i < BUILDING_FACE_KEYS.length; i++) {
    const faceKey = BUILDING_FACE_KEYS[i];
    if (!faceKey) continue;
    slots.push({
      key: `building:${faceKey}`,
      pixels: rasterizeArchGrid(BUILDING_FACE_GRIDS[faceKey]),
    });
  }

  const totalRows = Math.ceil(slots.length / ATLAS_COLS);
  const width = ATLAS_COLS * SLOT_PX;
  const height = totalRows * SLOT_PX;
  const rgba = new Uint8Array(width * height * 4);
  const uvs: Record<string, UvRect> = {};

  for (let idx = 0; idx < slots.length; idx++) {
    const slot = slots[idx];
    if (!slot) continue;
    const col = idx % ATLAS_COLS;
    const row = Math.floor(idx / ATLAS_COLS);
    const slotX = col * SLOT_PX;
    const slotY = row * SLOT_PX;
    const innerX = slotX + GUTTER_PX;
    const innerY = slotY + GUTTER_PX;

    // Write full 36x36 slot with 2px clamped border extrusion on all 4 sides & corners
    for (let sy = 0; sy < SLOT_PX; sy++) {
      const srcY = Math.max(0, Math.min(TILE_PX - 1, sy - GUTTER_PX));
      const dstY = slotY + sy;
      for (let sx = 0; sx < SLOT_PX; sx++) {
        const srcX = Math.max(0, Math.min(TILE_PX - 1, sx - GUTTER_PX));
        const dstX = slotX + sx;
        const rgb = slot.pixels[srcY * TILE_PX + srcX] ?? INK;
        const off = (dstY * width + dstX) * 4;
        rgba[off] = rgb[0];
        rgba[off + 1] = rgb[1];
        rgba[off + 2] = rgb[2];
        rgba[off + 3] = 255;
      }
    }

    uvs[slot.key] = {
      u0: innerX / width,
      v0: innerY / height,
      u1: (innerX + TILE_PX) / width,
      v1: (innerY + TILE_PX) / height,
      pxW: TILE_PX,
      pxH: TILE_PX,
    };
  }

  const fallbackUv: UvRect = uvs['brambles:grassOpen'] ?? {
    u0: 0,
    v0: 0,
    u1: 1,
    v1: 1,
    pxW: TILE_PX,
    pxH: TILE_PX,
  };

  const getUv = (key: string): UvRect => uvs[key] ?? fallbackUv;

  // 75% (18/24) pure flat gouache grassOpen; 25% sparse brushstroke/blossom variants!
  const resolveGrassVariant = (owner: BiomeOwner, lx: number, ly: number): UvRect => {
    const h = cellHash(lx, ly, 11) % 24;
    if (h < 18) return getUv(`${owner}:grassOpen`);
    if (h < 21) return getUv(`${owner}:grassTuftA`);
    if (h < 23) return getUv(`${owner}:grassClover`);
    return getUv(`${owner}:grassDaisy`);
  };

  const resolveTopUv = (
    char: string,
    owner: BiomeOwner,
    lx: number,
    ly: number,
    roadMask?: NeighbourMask8,
    waterMask?: NeighbourMask8,
    solidMask?: NeighbourMask8,
  ): UvRect => {
    const h = cellHash(lx, ly, 37);
    switch (char) {
      case '.':
        return resolveGrassVariant(owner, lx, ly);
      case 'f':
        return getUv(`${owner}:fernGround`);
      case 'v':
        return getUv(`${owner}:${(h & 1) === 0 ? 'wildflowerGroundA' : 'wildflowerGroundB'}`);
      case '"':
        return getUv(`${owner}:tallGrassGround`);
      case ',':
        return getUv(`${owner}:${(h & 1) === 0 ? 'dryGrassA' : 'dryGrassB'}`);
      case ':': {
        const bits = canonicalBlobBits(roadMask);
        if (bits === 0xff && h % 4 === 0) {
          return getUv(`${owner}:dirtCenterVar`);
        }
        return getUv(`${owner}:path:${bits}`);
      }
      case 'r': {
        const bits = canonicalBlobBits(roadMask);
        return getUv(`${owner}:cobble:${bits}`);
      }
      case 'p':
      case 'd':
      case 'x':
      case 'A':
        return getUv(`shared:${(h & 1) === 0 ? 'plazaA' : 'plazaB'}`);
      case 'u':
        return getUv('shared:wellApron');
      case 'h':
      case 'q':
        return getUv(`shared:${(h & 1) === 0 ? 'woodDeckA' : 'woodDeckB'}`);
      case 'N':
        return getUv('shared:drawbridgeDeck');
      case 'a':
      case 'S':
        return getUv(`shared:${(h & 1) === 0 ? 'canalBedA' : 'canalBedB'}`);
      case '^':
        return getUv('shared:pitFloor');
      case 'k':
        return getUv(`${owner}:${(h & 1) === 0 ? 'forestFloorA' : 'forestFloorB'}`);
      case '#':
      case 'H': {
        const bits = canonicalBlobBits(solidMask);
        if (bits === 0xff) {
          const cragVariants = [
            'cliffPlateauA',
            'cliffPlateauB',
            'rockCragMossA',
            'rockCragMossB',
          ] as const;
          const vKey = cragVariants[h % 4] ?? 'cliffPlateauA';
          return getUv(`${owner}:${vKey}`);
        }
        return getUv(`${owner}:rock:${bits}`);
      }
      case '%': {
        if (!solidMask) return getUv(`${owner}:crackedTop`);
        const bits = canonicalBlobBits(solidMask);
        return getUv(`${owner}:cracked:${bits}`);
      }
      case 'F':
        return getUv(`${owner}:${(h & 1) === 0 ? 'terraceTopA' : 'terraceTopB'}`);
      case '-':
        return getUv(`${owner}:lipTopN`);
      case '_':
        return getUv(`${owner}:lipTopS`);
      case '[':
        return getUv(`${owner}:lipTopW`);
      case ']':
        return getUv(`${owner}:lipTopE`);
      case '/':
        return getUv(`${owner}:lipTopNW`);
      case '\\':
        return getUv(`${owner}:lipTopNE`);
      case '{':
        return getUv(`${owner}:lipTopSW`);
      case '}':
        return getUv(`${owner}:lipTopSE`);
      case 'n':
        return getUv(`${owner}:rampN`);
      case 's':
        return getUv(`${owner}:rampS`);
      case 'e':
        return getUv(`${owner}:rampE`);
      case 'w':
        return getUv(`${owner}:rampW`);
      case '<':
        return getUv(`${owner}:turfRampE`);
      case '>':
        return getUv(`${owner}:turfRampW`);
      case '(':
        return getUv(`${owner}:turfRampS`);
      case ')':
        return getUv(`${owner}:turfRampN`);
      case ';': {
        const bits = canonicalBlobBits(waterMask);
        return getUv(`${owner}:shallowBed:${bits}`);
      }
      case '~':
      case '1':
      case '2':
      case '3':
      case '4':
      case '|': {
        const bits = canonicalBlobBits(waterMask);
        return getUv(`${owner}:deepBed:${bits}`);
      }
      case 'M':
        return getUv('shared:magRailFloor');
      case 't':
        return getUv('shared:cartTrackFloor');
      default:
        return resolveGrassVariant(owner, lx, ly);
    }
  };

  const resolveSideUv = (
    char: string,
    owner: BiomeOwner,
    heightDelta: number,
    lx: number,
    ly: number,
  ): UvRect => {
    const parity = ((lx + ly) & 1) === 0 ? 'A' : 'B';
    if (char === '%') return getUv('shared:crackedWall');
    if (char === 'a' || char === 'S') return getUv('shared:canalWall');
    if (char === '^') return getUv('shared:pitWall');
    if (char === 'h' || char === 'q') return getUv('shared:bridgeSide');
    if (char === 'N') return getUv('shared:drawbridgeSide');
    if (char === 'p' || char === 'd' || char === 'x' || char === 'A' || char === 'u') {
      return heightDelta <= 0.4 ? getUv('shared:plazaSide') : getUv(`${owner}:cliffFace${parity}`);
    }
    if (char === '#' || char === 'H' || char === 'F') {
      return getUv(`${owner}:cliffFace${parity}`);
    }
    if (heightDelta <= 0.65) {
      return getUv(`${owner}:turfEarthSide${parity}`);
    }
    return getUv(`${owner}:cliffFace${parity}`);
  };

  const resolveWaterUv = (waterKind: WaterKind, frame: number): UvRect => {
    const f = ((Math.floor(frame) % 3) + 3) % 3;
    switch (waterKind) {
      case 'shallow':
        return getUv(`water:shallow_${f}`);
      case 'current_n':
        return getUv(`water:current_n_${f}`);
      case 'current_s':
        return getUv(`water:current_s_${f}`);
      case 'current_e':
        return getUv(`water:current_e_${f}`);
      case 'current_w':
        return getUv(`water:current_w_${f}`);
      case 'waterfall':
        return getUv(`water:waterfall_${f}`);
      case 'deep':
      case 'none':
      default:
        return getUv(`water:deep_${f}`);
    }
  };

  const resolvePropBoxUv = (char: 'W' | 'P', face: 'top' | 'side'): UvRect => {
    if (char === 'W') {
      return getUv(face === 'top' ? 'shared:crateTop' : 'shared:crateSide');
    }
    return getUv(face === 'top' ? 'shared:pushStoneTop' : 'shared:pushStoneSide');
  };

  const resolveBuildingUv = (key: BuildingFaceKey): UvRect => getUv(`building:${key}`);

  return {
    width,
    height,
    rgba,
    uvs,
    resolveTopUv,
    resolveSideUv,
    resolveWaterUv,
    resolvePropBoxUv,
    resolveBuildingUv,
  };
}
