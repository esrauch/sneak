/**
 * Pure Node+Browser `Uint8Array` RGBA `60°` billboard sprite atlas builder
 * for The Brambles 3D renderer (`THREE.Texture.flipY = false`).
 *
 * Conventions:
 * - `v0 = py / height` is top row `0` (crown/head); `v1 = (py + h) / height` is bottom row `h`
 *   (feet / trunk roots / plinth base planted directly on `groundY`).
 * - Every frame slot is padded with a `2px` clamped border gutter on all 4 sides so
 *   `THREE.NearestFilter` never bleeds across neighbouring sprites.
 * - All colours are quantized to RGB555 (`hsl555`) with warm DS-Zelda sepia-umber
 *   `1px` `INK` (`hsl555(26, 22, 20)`) outlines on characters/props and soft colored
 *   foliage/stem outlines on ground flora.
 */
import type { MapMarker, SpriteAtlasData, SpriteEntry, UvRect } from '../types';
import { INK, OBJ_PALETTES, type ObjPaletteId, type Rgb, hsl555 } from './palette';

const GUTTER_PX = 2;
const ATLAS_WIDTH = 512;

interface PixelBuf {
  w: number;
  h: number;
  rgba: Uint8Array;
}

function hash2(a: number, b: number, seed = 0): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

// Shared RGB555 woodland material swatches tuned to Wind Waker / Spirit Tracks / OoT-3D HSL ramps
const C = {
  // Outlines & Neutrals
  ink: INK,
  white: hsl555(44, 30, 95),
  cream: hsl555(42, 32, 87),
  silver: hsl555(208, 20, 82),
  steel: hsl555(212, 16, 62),
  iron: hsl555(216, 16, 44),
  darkIron: hsl555(220, 18, 30),
  // Mouse & Warm Fur
  fawnHi: hsl555(35, 44, 80),
  fawn: hsl555(32, 38, 67),
  fawnShade: hsl555(28, 32, 49),
  pink: hsl555(354, 52, 78),
  pinkShade: hsl555(350, 40, 58),
  // Sparks, Fire, Brass & Toybox Focal Points (warm, controlled chroma S=58%..70%)
  sparkWhite: hsl555(48, 50, 95),
  goldHi: hsl555(46, 70, 80),
  gold: hsl555(41, 66, 63),
  bronze: hsl555(33, 48, 44),
  orange: hsl555(25, 70, 60),
  redHi: hsl555(10, 62, 76),
  ruby: hsl555(6, 64, 55),
  garnet: hsl555(356, 46, 36),
  // Woodland Foliage & Canopy (restrained gouache saturation + cool viridian shade)
  limeHi: hsl555(88, 43, 72),
  leafHi: hsl555(96, 40, 67),
  leafMid: hsl555(120, 36, 50),
  leafDark: hsl555(152, 32, 33),
  pineHi: hsl555(132, 36, 63),
  pineMid: hsl555(150, 34, 44),
  pineDark: hsl555(166, 32, 29),
  // Honeyed Cedar, Walnut Bark & Sun-Bleached Hemp
  hempHi: hsl555(40, 42, 80),
  hemp: hsl555(37, 36, 66),
  woodHi: hsl555(33, 40, 63),
  woodMid: hsl555(29, 36, 48),
  woodDark: hsl555(26, 30, 36),
  barkDark: hsl555(24, 26, 27),
  // Sun-Washed Travertine Stone, Cerulean Gems & Pastel Petals
  stoneHi: hsl555(43, 23, 80),
  stoneMid: hsl555(40, 18, 65),
  stoneDark: hsl555(35, 15, 46),
  cyanHi: hsl555(186, 52, 86),
  cyan: hsl555(194, 58, 66),
  azure: hsl555(206, 52, 48),
  jadeHi: hsl555(160, 50, 78),
  jade: hsl555(166, 44, 50),
  violetHi: hsl555(216, 48, 84),
  violet: hsl555(222, 44, 74),
  butterHi: hsl555(48, 56, 86),
  butter: hsl555(44, 54, 78),
  coralHi: hsl555(12, 52, 84),
  coral: hsl555(8, 48, 76),
} as const;

const MULTI_CHAR_MAP: Record<string, Rgb> = {
  '#': C.ink,
  W: C.white,
  w: C.cream,
  S: C.silver,
  s: C.steel,
  i: C.iron,
  d: C.darkIron,
  F: C.fawnHi,
  f: C.fawn,
  n: C.fawnShade,
  p: C.pink,
  P: C.pinkShade,
  Y: C.goldHi,
  y: C.gold,
  z: C.bronze,
  o: C.orange,
  R: C.redHi,
  r: C.ruby,
  m: C.garnet,
  L: C.limeHi,
  G: C.leafHi,
  g: C.leafMid,
  k: C.leafDark,
  E: C.pineHi,
  e: C.pineMid,
  q: C.pineDark,
  H: C.hempHi,
  h: C.hemp,
  u: C.woodHi,
  b: C.woodMid,
  B: C.woodDark,
  K: C.barkDark,
  T: C.stoneHi,
  t: C.stoneMid,
  v: C.stoneDark,
  C: C.cyanHi,
  c: C.cyan,
  a: C.azure,
  J: C.jadeHi,
  j: C.jade,
  V: C.violetHi,
  x: C.violet,
};

function fromColorGrid(
  rows: readonly string[],
  cmap: Record<string, Rgb> = MULTI_CHAR_MAP,
): PixelBuf {
  const h = rows.length;
  const w = rows[0]?.length ?? 16;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < w; x++) {
      const ch = row[x] ?? '.';
      if (ch === '.' || ch === ' ') continue;
      const rgb = cmap[ch] ?? C.ink;
      const off = (y * w + x) * 4;
      rgba[off] = rgb[0];
      rgba[off + 1] = rgb[1];
      rgba[off + 2] = rgb[2];
      rgba[off + 3] = 255;
    }
  }
  return { w, h, rgba };
}

export function fromObjPaletteGrid(palId: ObjPaletteId, rows: readonly string[]): PixelBuf {
  const pal = OBJ_PALETTES[palId];
  const cmap: Record<string, Rgb> = {
    '1': pal[0],
    '2': pal[1],
    '3': pal[2],
    '4': pal[3],
    '5': pal[4],
    '6': pal[5],
  };
  return fromColorGrid(rows, cmap);
}

class PixelPainter {
  readonly w: number;
  readonly h: number;
  readonly rgba: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.rgba = new Uint8Array(w * h * 4);
  }

  pset(x: number, y: number, rgb: Rgb): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const off = (iy * this.w + ix) * 4;
    this.rgba[off] = rgb[0];
    this.rgba[off + 1] = rgb[1];
    this.rgba[off + 2] = rgb[2];
    this.rgba[off + 3] = 255;
  }

  clearPx(x: number, y: number): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const off = (iy * this.w + ix) * 4;
    this.rgba[off] = 0;
    this.rgba[off + 1] = 0;
    this.rgba[off + 2] = 0;
    this.rgba[off + 3] = 0;
  }

  isOpaque(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return (this.rgba[(y * this.w + x) * 4 + 3] ?? 0) > 0;
  }

  rect(x0: number, y0: number, rw: number, rh: number, rgb: Rgb): void {
    for (let y = y0; y < y0 + rh; y++) {
      for (let x = x0; x < x0 + rw; x++) {
        this.pset(x, y, rgb);
      }
    }
  }

  framedBox(
    x0: number,
    y0: number,
    rw: number,
    rh: number,
    hi: Rgb,
    mid: Rgb,
    dark: Rgb,
    border: Rgb = C.ink,
  ): void {
    for (let y = y0; y < y0 + rh; y++) {
      for (let x = x0; x < x0 + rw; x++) {
        const isEdge = x === x0 || x === x0 + rw - 1 || y === y0 || y === y0 + rh - 1;
        if (isEdge) {
          this.pset(x, y, border);
        } else if (y === y0 + 1 || x === x0 + 1) {
          this.pset(x, y, hi);
        } else if (y === y0 + rh - 2 || x === x0 + rw - 2) {
          this.pset(x, y, dark);
        } else {
          this.pset(x, y, mid);
        }
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, rgb: Rgb): void {
    const xMin = Math.max(0, Math.floor(cx - rx - 1));
    const xMax = Math.min(this.w - 1, Math.ceil(cx + rx + 1));
    const yMin = Math.max(0, Math.floor(cy - ry - 1));
    const yMax = Math.min(this.h - 1, Math.ceil(cy + ry + 1));
    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.0) {
          this.pset(x, y, rgb);
        }
      }
    }
  }

  foliageLobe(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    hi: Rgb,
    mid: Rgb,
    dark: Rgb,
    seed: number,
  ): void {
    const xMin = Math.max(1, Math.floor(cx - rx - 2));
    const xMax = Math.min(this.w - 2, Math.ceil(cx + rx + 2));
    const yMin = Math.max(1, Math.floor(cy - ry - 2));
    const yMax = Math.min(this.h - 2, Math.ceil(cy + ry + 2));
    const phase = seed * 1.7;
    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        const ang = Math.atan2(ny, nx);
        const wobble = 1 + 0.11 * Math.sin(ang * 5 + phase);
        const r2 = (nx * nx + ny * ny) * wobble;
        if (r2 > 1.0) continue;
        const light = -(nx * 0.42 + ny * 0.88);
        const h = hash2(x, y, seed) % 9;
        let col = mid;
        if (r2 > 0.82 && ny > 0.15) {
          col = dark;
        } else if (light > 0.48) {
          col = h < 7 ? hi : mid;
        } else if (light > 0.18) {
          col = (x + y) % 2 === 0 ? hi : mid;
        } else if (light < -0.35) {
          col = h < 6 ? dark : mid;
        } else if (h === 0) {
          col = hi;
        } else if (h === 1) {
          col = dark;
        }
        this.pset(x, y, col);
      }
    }
  }

  stoneMasonry(x0: number, y0: number, rw: number, rh: number, hi: Rgb, mid: Rgb, dark: Rgb): void {
    for (let y = y0; y < y0 + rh; y++) {
      const course = Math.floor((y - y0) / 4);
      const inRow = (y - y0) % 4;
      const stagger = (course & 1) * 3;
      for (let x = x0; x < x0 + rw; x++) {
        const inBrick = (x - x0 + stagger) % 6;
        if (inRow === 3 || inBrick === 5) {
          this.pset(x, y, dark);
        } else if (inRow === 0 && inBrick < 4) {
          this.pset(x, y, hi);
        } else {
          this.pset(x, y, mid);
        }
      }
    }
  }

  outlineInk(): void {
    const copy = new Uint8Array(this.rgba);
    const hasAlpha = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
      return (copy[(y * this.w + x) * 4 + 3] ?? 0) > 0;
    };
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (hasAlpha(x, y)) continue;
        if (hasAlpha(x - 1, y) || hasAlpha(x + 1, y) || hasAlpha(x, y - 1) || hasAlpha(x, y + 1)) {
          this.pset(x, y, C.ink);
        }
      }
    }
  }

  clone(): PixelPainter {
    const p = new PixelPainter(this.w, this.h);
    p.rgba.set(this.rgba);
    return p;
  }

  toBuf(): PixelBuf {
    return { w: this.w, h: this.h, rgba: this.rgba };
  }
}

// ============================================================================
// 1. Hero Sprite: Sneak (24x24, 60° view, leaf-hood cloak, satchel & 2-frame spark)
// ============================================================================

function buildSneakFrames(): [PixelBuf, PixelBuf] {
  const frameA = [
    '........................',
    '.....####......####.....',
    '....#FFpp#....#ppFF#....',
    '....#Fppp######pppF#....',
    '....##pp#GGGGGG#pp##....',
    '.....###GLLLLLLG###.....',
    '......#GLGGGGLLGG#...Y..',
    '.....#GG#FFFFFF#GG#.yWY.',
    '.....#gk#FFFFFF#kg#..y..',
    '.....#gk#F#FF#F#kg#..b..',
    '......#k#FFppFF#k#...b..',
    '.....##gg#wwww#gg##.b...',
    '....#GGggbuwwubggGG#b...',
    '....#Ggkkbwwwwbkkgg#b...',
    '....#kk#fbwYybwf#kkb....',
    '.....##fpbwwwwbpf##.....',
    '......#ffbbwwbbff#......',
    '......#fffbbbbfff#......',
    '......#nffffffffn#......',
    '.......#nnffffnn#.......',
    '.......##nnnnnn##.......',
    '......#pp##..##pp#......',
    '.....#ppp#....#ppp#.....',
    '.....#####....#####.....',
  ];
  const frameB = [
    '........................',
    '.....####......####.....',
    '....#FFpp#....#ppFF#....',
    '....#Fppp######pppF#....',
    '....##pp#GGGGGG#pp##....',
    '.....###GLLLLLLG###..W..',
    '......#GLGGGGLLGG#..YWY.',
    '.....#GG#FFFFFF#GG#..o..',
    '.....#gk#FFFFFF#kg#..b..',
    '.....#gk#F#FF#F#kg#..b..',
    '......#k#FFppFF#k#...b..',
    '.....##gg#wwww#gg##.b...',
    '....#GGggbuwwubggGG#b...',
    '....#Ggkkbwwwwbkkgg#b...',
    '....#kk#fbwYybwf#kkb....',
    '.....##fpbwwwwbpf##.....',
    '......#ffbbwwbbff#......',
    '......#fffbbbbfff#......',
    '......#nffffffffn#......',
    '.......#nnffffnn#.......',
    '.......##nnnnnn##.......',
    '......#pp##..##pp#......',
    '.....#ppp#....#ppp#.....',
    '.....#####....#####.....',
  ];
  return [fromColorGrid(frameA), fromColorGrid(frameB)];
}

// ============================================================================
// 2. Woodland Trees (size 4: 48x56, size 3: 36x44, size 2: 28x34, variants 0..2)
//    & Thicket Crowns (24x22, variants 0..2)
// ============================================================================

function buildTreeSpriteBuf(size: number, variant: number): PixelBuf {
  const w = size >= 4 ? 48 : size === 3 ? 36 : 28;
  const h = size >= 4 ? 56 : size === 3 ? 44 : 34;
  const p = new PixelPainter(w, h);

  const pal =
    variant === 2
      ? { hi: C.pineHi, mid: C.pineMid, dark: C.pineDark, barkHi: C.woodMid, barkMid: C.woodDark }
      : variant === 1
        ? { hi: C.leafHi, mid: C.leafMid, dark: C.leafDark, barkHi: C.woodHi, barkMid: C.woodMid }
        : { hi: C.limeHi, mid: C.leafMid, dark: C.leafDark, barkHi: C.woodHi, barkMid: C.woodMid };

  const cx = Math.floor(w / 2);
  const trunkTop = Math.floor(h * 0.52);
  const trunkHalfW = size >= 4 ? 5 : size === 3 ? 4 : 3;

  // Gnarly trunk & flared roots down to y = h - 2 (ink outline lands on h - 1!)
  for (let y = trunkTop; y < h - 1; y++) {
    const t = (y - trunkTop) / Math.max(1, h - 2 - trunkTop);
    const flare = Math.round(t * t * (size >= 4 ? 6 : size === 3 ? 4 : 3));
    const x0 = cx - trunkHalfW - flare;
    const x1 = cx + trunkHalfW + flare;
    for (let x = x0; x <= x1; x++) {
      // Split root notches at very bottom for organic gnarled roots
      if (t > 0.82 && Math.abs(x - cx) === 2) continue;
      const nx = (x - cx) / Math.max(1, trunkHalfW + flare);
      const grain = hash2(x, y, size * 13 + variant) % 5;
      let col: Rgb = pal.barkMid;
      if (nx < -0.25) col = grain === 0 ? pal.barkMid : pal.barkHi;
      else if (nx > 0.35 || grain === 1) col = C.barkDark;
      p.pset(x, y, col);
    }
  }

  // Ancient hollow & mossy root patches on size 4 oak
  if (size >= 4) {
    p.ellipse(cx + 1, h - 10, 2.2, 3.2, C.ink);
    p.pset(cx - 4, h - 4, C.leafMid);
    p.pset(cx - 3, h - 3, C.leafHi);
    p.pset(cx + 5, h - 3, C.leafDark);
  }

  // Multi-lobed 60° canopy crown
  if (variant === 2) {
    // Tiered pine-briar boughs
    const tiers = size >= 4 ? 4 : 3;
    for (let i = tiers - 1; i >= 0; i--) {
      const ty = Math.round(h * (0.18 + i * 0.13));
      const rx = Math.round(w * (0.22 + i * 0.075));
      const ry = Math.round(h * (0.12 + i * 0.02));
      p.foliageLobe(cx, ty, rx, ry, pal.hi, pal.mid, pal.dark, 100 + i * 17 + size);
    }
  } else {
    const seed = size * 31 + variant * 7;
    p.foliageLobe(cx - w * 0.18, h * 0.38, w * 0.25, h * 0.18, pal.hi, pal.mid, pal.dark, seed + 1);
    p.foliageLobe(cx + w * 0.18, h * 0.39, w * 0.25, h * 0.18, pal.hi, pal.mid, pal.dark, seed + 2);
    p.foliageLobe(cx, h * 0.43, w * 0.3, h * 0.16, pal.hi, pal.mid, pal.dark, seed + 3);
    p.foliageLobe(cx - w * 0.1, h * 0.24, w * 0.27, h * 0.19, pal.hi, pal.mid, pal.dark, seed + 4);
    p.foliageLobe(cx + w * 0.11, h * 0.26, w * 0.25, h * 0.18, pal.hi, pal.mid, pal.dark, seed + 5);
    p.foliageLobe(cx - 1, h * 0.17, w * 0.23, h * 0.15, pal.hi, pal.mid, pal.dark, seed + 6);
  }

  // Variant 1: sun-dappled woodland blossoms & golden acorns
  if (variant === 1) {
    const count = size >= 4 ? 9 : size === 3 ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const bx = cx + Math.round(Math.sin(i * 2.3 + size) * (w * 0.26));
      const by = Math.round(h * 0.16 + ((i * 7) % Math.max(4, Math.floor(h * 0.32))));
      if (p.isOpaque(bx, by)) {
        p.pset(bx, by, i % 2 === 0 ? C.goldHi : C.pink);
        p.pset(bx, by + 1, i % 2 === 0 ? C.bronze : C.cream);
      }
    }
  }

  p.outlineInk();
  return p.toBuf();
}

function buildThicketCrownBuf(variant: number): PixelBuf {
  const w = 24;
  const h = 22;
  const p = new PixelPainter(w, h);
  const hi = variant === 2 ? C.pineHi : variant === 1 ? C.leafHi : C.limeHi;
  const mid = variant === 2 ? C.pineMid : C.leafMid;
  const dark = variant === 2 ? C.pineDark : C.leafDark;
  p.foliageLobe(11.5, 10.5, 10.2, 9.2, hi, mid, dark, 50 + variant * 19);
  p.outlineInk();
  return p.toBuf();
}

// ============================================================================
// 3. The 5 Brambles Wardens (2-frame idle animations, 60° proportions)
//    (Architectural landmarks — Old Oak, Briar Owl Dam, Nooks, Caves — are
//     built as true 3D blocky structures in buildings3d.ts!)
// ============================================================================

function buildWatcherOwl(): [PixelBuf, PixelBuf] {
  const w = 28;
  const h = 32;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 14;
    // Timber perch post at bottom (y = 21..30)
    p.framedBox(cx - 4, 22, 8, 9, C.woodHi, C.woodMid, C.barkDark);
    p.rect(cx - 6, 20, 12, 3, C.hempHi);
    p.pset(cx - 5, 29, C.leafMid);
    p.pset(cx + 4, 29, C.leafHi);

    // Plump briar owl body (y = 8..21)
    const bodyY = alt ? 14 : 15;
    p.ellipse(cx, bodyY, 8, 7, C.woodMid);
    p.ellipse(cx - 6, bodyY + 1, 2.5, 5, C.woodDark);
    p.ellipse(cx + 6, bodyY + 1, 2.5, 5, C.woodDark);
    // Speckled cream breast
    p.ellipse(cx, bodyY + 2, 4.5, 4, C.cream);
    p.pset(cx - 2, bodyY + 2, C.woodMid);
    p.pset(cx + 2, bodyY + 2, C.woodMid);
    p.pset(cx, bodyY + 4, C.woodMid);

    // Owl head & horned ear plumes
    const headY = alt ? 8 : 9;
    p.ellipse(cx, headY, 7.5, 5.5, C.fawnShade);
    const earLift = alt ? 0 : 1;
    for (let i = 0; i < 4; i++) {
      p.rect(cx - 8 + i, 2 + i + earLift, 2, 3, C.barkDark);
      p.rect(cx + 6 - i, 2 + i + earLift, 2, 3, C.barkDark);
    }

    // Amber spectacles & hooked beak
    p.ellipse(cx - 3.5, headY, 3.0, 2.8, C.gold);
    p.ellipse(cx + 3.5, headY, 3.0, 2.8, C.gold);
    p.rect(cx - 1, headY, 2, 1, C.goldHi);
    p.ellipse(cx - 3.5, headY, 1.5, 1.5, C.goldHi);
    p.ellipse(cx + 3.5, headY, 1.5, 1.5, C.goldHi);
    p.pset(cx - 3, headY, C.ink);
    p.pset(cx + 3, headY, C.ink);
    p.pset(alt ? cx - 4 : cx - 5, headY - 1, C.sparkWhite);
    p.pset(alt ? cx + 3 : cx + 2, headY - 1, C.sparkWhite);
    p.rect(cx - 1, headY + 2, 2, 3, C.orange);

    // Talons gripping perch
    p.rect(cx - 4, 20, 2, 2, C.gold);
    p.rect(cx + 2, 20, 2, 2, C.gold);

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildGatekeeperBeetle(): [PixelBuf, PixelBuf] {
  const w = 30;
  const h = 28;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 15;
    // 6 jointed iron-bronze legs down to y = 26
    const legShift = alt ? 1 : 0;
    for (let i = 0; i < 3; i++) {
      const ly = 16 + i * 4;
      p.rect(3 + (i % 2) * legShift, ly, 5, 2, C.darkIron);
      p.rect(2, ly + 1, 2, 3, C.bronze);
      p.rect(22 - (i % 2) * legShift, ly, 5, 2, C.darkIron);
      p.rect(26, ly + 1, 2, 3, C.bronze);
    }

    // Domed brass & antique-bronze carapace (y = 5..24)
    p.ellipse(cx, 14, 10, 8.5, C.bronze);
    p.ellipse(cx - 2, 12, 7.5, 6, C.gold);
    p.ellipse(cx - 4, 9, 3.5, 2.5, C.goldHi);
    p.pset(cx - 5, 8, C.sparkWhite);
    // Wing-case seam & rivets
    p.rect(cx, 7, 1, 14, C.ink);
    p.pset(cx - 3, 10, C.sparkWhite);
    p.pset(cx + 3, 10, C.goldHi);
    p.pset(cx - 3, 16, C.goldHi);
    p.pset(cx + 3, 16, C.bronze);

    // Armored head & pincer mandibles at front-bottom (y = 18..26)
    p.ellipse(cx, 21, 6.5, 3.5, C.darkIron);
    p.pset(cx - 4, 21, C.ruby);
    p.pset(cx + 4, 21, C.ruby);
    const pinch = alt ? 1 : 0;
    p.rect(cx - 6 + pinch, 23, 3, 4, C.goldHi);
    p.rect(cx + 4 - pinch, 23, 3, 4, C.goldHi);
    // Central rhino horn
    p.rect(cx - 1, 2, 3, 5, C.goldHi);

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildChargerBoar(): [PixelBuf, PixelBuf] {
  const w = 32;
  const h = 30;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 16;
    const heave = alt ? -1 : 0;

    // Cloven hooves at y = 25..28
    p.rect(8, 24, 3, 5, C.barkDark);
    p.rect(13, 25, 3, 4, C.barkDark);
    p.rect(18, 25, 3, 4, C.barkDark);
    p.rect(22, 24, 3, 5, C.barkDark);

    // Muscular russet briar body
    p.ellipse(cx + 1, 16 + heave, 11, 8.5, C.woodMid);
    p.ellipse(cx, 13 + heave, 9, 5.5, C.woodHi);
    // Spiky dark dorsal briar mane
    for (let x = 8; x <= 24; x += 3) {
      p.rect(x, 5 + heave + (x % 2), 2, 4, C.barkDark);
      p.pset(x, 4 + heave + (x % 2), C.gold);
    }

    // Lowered charging head facing front-left
    p.ellipse(11, 18, 6.5, 5.5, C.woodDark);
    // Pink snout
    p.ellipse(7, 20, 3.2, 2.6, C.pink);
    p.pset(6, 20, C.ink);
    p.pset(8, 20, C.ink);
    // Fierce glowing amber eyes
    p.rect(9, 16, 2, 2, C.goldHi);
    p.rect(14, 16, 2, 2, C.goldHi);
    // Curved white ivory tusks!
    p.rect(3, 18, 2, 4, C.white);
    p.pset(3, 17, C.cream);
    p.rect(12, 20, 2, 4, C.white);
    p.pset(13, 19, C.cream);

    if (alt) {
      // Snort puff
      p.pset(2, 22, C.white);
      p.pset(3, 23, C.cream);
    }

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildDozingToad(): [PixelBuf, PixelBuf] {
  const w = 30;
  const h = 30;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 14;

    // Wide squat mossy toad body planted on y = 28
    p.ellipse(cx, 20, 11.5, 8.2, C.leafMid);
    p.ellipse(cx - 1, 17, 9.5, 5.5, C.leafHi);
    // Webbed front feet at bottom
    p.ellipse(7, 27, 3.5, 1.8, C.leafDark);
    p.ellipse(21, 27, 3.5, 1.8, C.leafDark);

    // Cream vocal throat sac (puffs slightly in alt frame!)
    p.ellipse(cx, 22, alt ? 7.5 : 6.5, alt ? 4.5 : 3.8, C.cream);

    // Bulging closed sleeping eye domes
    p.ellipse(cx - 5, 13, 3.2, 2.8, C.limeHi);
    p.ellipse(cx + 5, 13, 3.2, 2.8, C.limeHi);
    p.rect(cx - 7, 13, 4, 1, C.ink);
    p.rect(cx + 3, 13, 4, 1, C.ink);

    // Warty moss bumps on back
    p.ellipse(cx - 6, 19, 1.8, 1.5, C.leafDark);
    p.ellipse(cx + 6, 18, 2.0, 1.5, C.limeHi);
    p.ellipse(cx, 15, 2.0, 1.4, C.limeHi);

    // Rising sleep bubble on upper right!
    const bx = alt ? 23 : 21;
    const by = alt ? 5 : 8;
    const br = alt ? 3.8 : 2.8;
    p.ellipse(bx, by, br, br, C.cyan);
    p.ellipse(bx, by, br - 1, br - 1, C.cyanHi);
    p.pset(bx - 1, by - 1, C.white);

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildShellTortoise(): [PixelBuf, PixelBuf] {
  const w = 32;
  const h = 28;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 17;

    // Sturdy mossy flipper-legs at bottom y = 23..26
    p.ellipse(9, 25, 3.2, 2.2, C.leafDark);
    p.ellipse(24, 25, 3.2, 2.2, C.leafDark);
    p.ellipse(14, 26, 2.8, 1.8, C.leafMid);
    p.ellipse(20, 26, 2.8, 1.8, C.leafMid);

    // Wide rounded iron-slate lower shell rim
    p.ellipse(cx, 17, 12.2, 7.5, C.darkIron);
    p.ellipse(cx, 16, 11.5, 6.5, C.iron);
    // Brass rivets along shell rim
    for (let x = 8; x <= 26; x += 4) {
      p.pset(x, 20, C.goldHi);
    }

    // Flat-topped hexagonal stone ferry deck (y = 8..16)
    p.ellipse(cx, 12, 10.2, 5.0, C.stoneHi);
    p.stoneMasonry(cx - 8, 9, 16, 6, C.stoneHi, C.stoneMid, C.stoneDark);

    // Gentle tortoise head peeking out on left
    const hy = alt ? 17 : 18;
    p.ellipse(4, hy, 3.2, 2.8, C.leafHi);
    p.pset(3, hy - 1, C.ink);
    p.pset(2, hy, C.limeHi);

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

// ============================================================================
// 4. Curios, Lost Beads, Clockwork Dormouse & Gag Props
//    (Sunbeam Emitters & Mirrors are built in 3D blocks by buildings3d.ts!)
// ============================================================================

function buildCurioSprite(): [PixelBuf, PixelBuf] {
  const w = 20;
  const h = 22;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    // Stone base & crimson velvet cushion
    p.framedBox(3, 17, 14, 4, C.stoneHi, C.stoneMid, C.stoneDark);
    p.ellipse(10, 15, 6.5, 2.8, C.ruby);
    p.ellipse(9, 14, 4.5, 1.6, C.redHi);
    // Gleaming silver/brass pocketwatch-thimble heirloom
    p.ellipse(10, 9, 4.5, 4.5, C.gold);
    p.ellipse(10, 9, 3.0, 3.0, C.silver);
    p.pset(10, 4, C.goldHi);
    p.pset(alt ? 8 : 11, alt ? 7 : 8, C.sparkWhite);
    if (alt) {
      p.pset(15, 4, C.sparkWhite);
      p.pset(14, 5, C.goldHi);
      p.pset(16, 5, C.goldHi);
    }
    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildLostBeadSprite(): [PixelBuf, PixelBuf] {
  const w = 18;
  const h = 22;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    // Tiny mossy stone socket on ground
    p.ellipse(9, 19, 5.5, 2.0, C.stoneMid);
    p.ellipse(9, 18, 3.5, 1.2, C.stoneDark);
    // Hovering faceted cyan-gold crystal bead
    const cy = alt ? 8 : 9;
    for (let dy = -5; dy <= 5; dy++) {
      const hw = 5 - Math.abs(dy);
      for (let dx = -hw; dx <= hw; dx++) {
        const col = dx + dy < -1 ? C.white : dx < 1 ? C.cyanHi : C.cyan;
        p.pset(9 + dx, cy + dy, col);
      }
    }
    p.pset(9, cy, C.goldHi);
    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildClockworkDormouse(): [PixelBuf, PixelBuf] {
  const f0 = [
    '....................',
    '.......####.........',
    '......#YYYY#........',
    '......#Y##Y#........',
    '.......#yy#..###....',
    '........#y#.#YYY#...',
    '....#####y##YYYYY#..',
    '...#YYYYyyyyYYpYY#..',
    '..#YYWWWWyyyy###YY#.',
    '..#YWyyyyyyyyy#yyY#.',
    '..#YyyyyyyyyyyyyyyW#',
    '..#yyyyyzzzzzyyyypp#',
    '...#zzzzzzzzzzz####.',
    '....##yy####yy##....',
    '....#yy#....#yy#....',
    '....####....####....',
  ];
  const f1 = [
    '....................',
    '........##..........',
    '.......#YY#.........',
    '.......#YY#.........',
    '........#y#..###....',
    '........#y#.#YYY#...',
    '....#####y##YYYYY#..',
    '...#YYYYyyyyYYpYY#..',
    '..#YYWWWWyyyy###YY#.',
    '..#YWyyyyyyyyy#yyY#.',
    '..#YyyyyyyyyyyyyyyW#',
    '..#yyyyyzzzzzyyyypp#',
    '...#zzzzzzzzzzz####.',
    '...##yy######yy##...',
    '...#yy#......#yy#...',
    '...####......####...',
  ];
  const pad = (rows: string[]): string[] => [
    '....................',
    '....................',
    '....................',
    '....................',
    '....................',
    '....................',
    ...rows,
  ];
  return [fromColorGrid(pad(f0)), fromColorGrid(pad(f1))];
}

function buildTrainingDummyGag(): PixelBuf {
  const w = 22;
  const h = 26;
  const p = new PixelPainter(w, h);
  // Wooden stake post & straw base
  p.rect(9, 17, 4, 8, C.woodMid);
  p.ellipse(11, 24, 5, 1.5, C.woodDark);
  // Crossbar arms
  p.rect(2, 11, 18, 3, C.hemp);
  // Burlap dummy torso with singed target bullseye
  p.framedBox(6, 9, 10, 10, C.hempHi, C.hemp, C.woodMid);
  p.ellipse(11, 14, 3.0, 3.0, C.ruby);
  p.ellipse(11, 14, 1.5, 1.5, C.white);
  p.pset(7, 16, C.ink); // soot scorch
  p.pset(8, 17, C.barkDark);
  // Crooked iron pot helmet & straw head
  p.ellipse(11, 6, 3.5, 3.2, C.hempHi);
  p.framedBox(7, 2, 9, 4, C.silver, C.steel, C.iron);
  p.outlineInk();
  return p.toBuf();
}

// ============================================================================
// 6. Crisp 12x12 Doorway Bomb Crests (castsShadow: false)
// ============================================================================

const BOMB_CREST_GRIDS: Record<string, readonly string[]> = {
  bomb: [
    '......##.##.',
    '.....#Yo#YW#',
    '....##s###..',
    '...#siiddd#.',
    '..#sWWidddd#',
    '..#sWiidddd#',
    '..#iidddddd#',
    '..#dddddddd#',
    '...#dddddd#.',
    '....######..',
    '............',
    '............',
  ],
  fire: [
    '.....##.....',
    '....#oo#....',
    '...#oYYo#.#.',
    '..#orYYro#o#',
    '.#orYYYYroo#',
    '.#rrYWYYrrr#',
    '.#rrWWWWrrr#',
    '.#rrrYYrrrr#',
    '..#mmrrrrm#.',
    '...#######..',
    '............',
    '............',
  ],
  decoy: [
    '.###....###.',
    '#pYY####YYp#',
    '#pYYYYYYYYp#',
    '.##YYYYYY##.',
    '..#Y#YY#Y#..',
    '..#YYppYY#..',
    '..#yYYYYy#..',
    '...#yyyy#...',
    '..##zzzz##..',
    '..########..',
    '............',
    '............',
  ],
  wind: [
    '...######...',
    '..#CCCCCC#..',
    '.#CC####cC#.',
    '.#C#...#cc#.',
    '..##..#cCC#.',
    '.####.#CC#..',
    '#CCCCccc#...',
    '#c######....',
    '.#ccccCC##..',
    '..########..',
    '............',
    '............',
  ],
  magnet: [
    '.####..####.',
    '#WWWW##WWWW#',
    '#ssss##ssss#',
    '#rrrr##rrrr#',
    '#rrrr##rrrr#',
    '#rrrr##rrrr#',
    '#rrrrrrrrrr#',
    '.#rrrrrrrr#.',
    '..#mmmmmm#..',
    '...######...',
    '............',
    '............',
  ],
  ice: [
    '.....##.....',
    '..#.#WC#.#..',
    '.#C##WC##C#.',
    '..#CCWWCC#..',
    '.##WWWWWW##.',
    '#WCWWWWWWCW#',
    '.##WWWWWW##.',
    '..#CCWWCC#..',
    '.#c##cc##c#.',
    '..#.#cc#.#..',
    '.....##.....',
    '............',
  ],
  rock: [
    '...######...',
    '..#TTTTTT#..',
    '.#TTTttttt#.',
    '#TTttttvvvt#',
    '#TTtttvvvvt#',
    '#ttttvvvvvv#',
    '#ttvvvvvvvv#',
    '.#vvvvvvvv#.',
    '..########..',
    '............',
    '............',
    '............',
  ],
};

// ============================================================================
// 7. Flora Tufts & All 38 Interactive / Filter Tile Props (60° Camera)
// ============================================================================

function buildFloraSprites(): Record<string, PixelBuf> {
  // Soft colored foliage/stem outlines (`k` viridian-sage, `B` warm walnut) instead of dark INK blobs!
  const floraMap: Record<string, Rgb> = {
    ...MULTI_CHAR_MAP,
    U: C.butterHi,
    D: C.butter,
    Q: C.coralHi,
    M: C.coral,
  };

  const tallGrassA = [
    '................',
    '....g....g......',
    '...gLg..gLg..g..',
    '...gGg..gGg.gLg.',
    '..gLGg.gLGg.gGg.',
    '..gGgk.gGgkgLGg.',
    '.g.ggkggggkggGg.',
    'gLggggkgggkgggg.',
    'gGggggggggggggk.',
    '.kggggkgggggkkk.',
    '.kggkkggggkkkgg.',
    '..kkkkkkkkkkkk..',
    '...kkkkkkkkkk...',
    '................',
  ];
  const tallGrassB = tallGrassA.map((r) => [...r].reverse().join(''));

  const fernA = [
    '................',
    '......gggg......',
    '....ggLLLLgg....',
    '..ggLLGGGGLLgg..',
    '.gLLGggggggGLLg.',
    '.kGggkggggkggGk.',
    '..kkgkggggkgkk..',
    '..gGGkggggkGGg..',
    '.gLggkkkkkkggLg.',
    '..kkkkkkkkkkkk..',
    '....kkkkkkkk....',
    '................',
  ];
  const fernB = [
    '................',
    '................',
    '.....gggggg.....',
    '...ggGGLLGGgg...',
    '..gGLggggggLGg..',
    '.gLGggkkkkggGLg.',
    '.kggkkGGGGkkggk.',
    '..kkGggggggGkk..',
    '..gLggkkkkggLg..',
    '...kkkkkkkkkk...',
    '....kkkkkkkk....',
    '................',
  ];

  const makeFlower = (petalHi: string, petalMid: string, center: string): PixelBuf =>
    fromColorGrid(
      [
        '................',
        '....BBB..BBB....',
        '...BABABBABAB...',
        '...BBCBBBBCBB...',
        '..gBBABggBABBg..',
        '.BAABAGGGGBAABA.',
        '.BBCBBggggBBCBB.',
        '..gkggggggggkg..',
        '...kggkkkkggk...',
        '....kkkkkkkk....',
      ].map((r) => r.replace(/A/g, petalHi).replace(/B/g, petalMid).replace(/C/g, center)),
      floraMap,
    );

  const dryStraw = [
    '................',
    '...u....u...u...',
    '..uHu..uHu.uHu..',
    '..uhu..uhu.uhu..',
    '.uHhb.uHhbuHhb..',
    '.bhbbbbhbbbbhb..',
    '..bhbbbbbbbbhb..',
    '..BbbbbBBBBbbB..',
    '...BBBBBBBBBB...',
    '................',
  ];

  return {
    tallGrassA: fromColorGrid(tallGrassA, floraMap),
    tallGrassB: fromColorGrid(tallGrassB, floraMap),
    fernA: fromColorGrid(fernA, floraMap),
    fernB: fromColorGrid(fernB, floraMap),
    flowerGold: makeFlower('U', 'D', 'y'),
    flowerRose: makeFlower('Q', 'M', 'U'),
    flowerViolet: makeFlower('V', 'x', 'U'),
    dryStraw: fromColorGrid(dryStraw, floraMap),
  };
}

function buildInteractiveProps(): Record<string, [PixelBuf, PixelBuf]> {
  const staticProp = (fn: (p: PixelPainter) => void, w = 20, h = 22): [PixelBuf, PixelBuf] => {
    const p = new PixelPainter(w, h);
    fn(p);
    p.outlineInk();
    const b = p.toBuf();
    return [b, b];
  };

  // Animated Brazier (2-frame crackling fire bowl)
  const brazier: [PixelBuf, PixelBuf] = (() => {
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(20, 26);
      p.framedBox(5, 21, 10, 4, C.steel, C.iron, C.darkIron);
      p.rect(7, 16, 6, 6, C.darkIron);
      p.ellipse(10, 14, 7, 3.5, C.iron);
      p.ellipse(10, 13, 5.5, 2.2, C.garnet);
      // Crackling fire plume
      p.ellipse(10, alt ? 8 : 9, 4.5, 4.5, C.ruby);
      p.ellipse(10, alt ? 8 : 9, 3.2, 3.5, C.orange);
      p.ellipse(10, 10, 2.2, 2.2, C.goldHi);
      p.pset(10, 10, C.sparkWhite);
      p.rect(alt ? 9 : 10, 3, 2, 3, C.orange);
      p.pset(alt ? 12 : 7, 4, C.goldHi);
      p.outlineInk();
      return p.toBuf();
    };
    return [make(false), make(true)];
  })();

  // Animated Wind Vane (2-frame brass weathervane)
  const windVane: [PixelBuf, PixelBuf] = (() => {
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(20, 28);
      p.framedBox(6, 23, 8, 4, C.stoneHi, C.stoneMid, C.stoneDark);
      p.rect(9, 6, 2, 18, C.iron);
      p.ellipse(10, 14, 4, 1.5, C.steel);
      // Spinning brass arrow / tailfin at top
      if (!alt) {
        p.rect(3, 6, 14, 2, C.gold);
        p.rect(14, 4, 3, 6, C.goldHi);
        p.rect(3, 5, 3, 4, C.bronze);
      } else {
        p.rect(5, 6, 10, 2, C.goldHi);
        p.rect(12, 4, 2, 6, C.sparkWhite);
        p.rect(5, 5, 2, 4, C.gold);
      }
      p.pset(10, 3, C.sparkWhite);
      p.outlineInk();
      return p.toBuf();
    };
    return [make(false), make(true)];
  })();

  // Animated Crystal Switch (2-frame pulsing orb)
  const crystalSwitch: [PixelBuf, PixelBuf] = (() => {
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(18, 22);
      p.framedBox(4, 15, 10, 6, C.silver, C.steel, C.darkIron);
      p.ellipse(9, 9, 5.2, 5.2, C.ruby);
      p.ellipse(8, 8, 3.2, 3.2, alt ? C.sparkWhite : C.redHi);
      p.pset(7, 6, C.sparkWhite);
      p.outlineInk();
      return p.toBuf();
    };
    return [make(false), make(true)];
  })();

  // Animated Updraft Vent (2-frame rising wind swirls)
  const updraftVent: [PixelBuf, PixelBuf] = (() => {
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(18, 20);
      p.ellipse(9, 16, 6.5, 2.8, C.stoneMid);
      p.ellipse(9, 16, 4.5, 1.8, C.darkIron);
      const lift = alt ? -2 : 0;
      p.rect(5, 10 + lift, 2, 4, C.cyanHi);
      p.rect(9, 7 + lift, 2, 5, C.white);
      p.rect(12, 9 + lift, 2, 4, C.cyan);
      p.outlineInk();
      return p.toBuf();
    };
    return [make(false), make(true)];
  })();

  // Animated Buried Tin (2-frame glint)
  const buriedTin: [PixelBuf, PixelBuf] = (() => {
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(18, 18);
      p.ellipse(9, 14, 6.5, 2.8, C.woodMid);
      p.ellipse(9, 13, 4.5, 1.8, C.hemp);
      p.framedBox(7, 10, 5, 4, C.goldHi, C.gold, C.bronze);
      if (alt) {
        p.pset(12, 8, C.sparkWhite);
        p.pset(11, 9, C.goldHi);
      }
      p.outlineInk();
      return p.toBuf();
    };
    return [make(false), make(true)];
  })();

  return {
    '&': staticProp(
      (p) => {
        // Hoist rope: timber post & coiled hemp rope
        p.rect(8, 4, 4, 20, C.woodMid);
        p.rect(8, 4, 2, 20, C.woodHi);
        p.ellipse(10, 14, 5.5, 4.5, C.hemp);
        p.ellipse(10, 13, 4.5, 3.2, C.hempHi);
        p.rect(10, 10, 5, 2, C.goldHi);
      },
      20,
      26,
    ),
    '@': staticProp(
      (p) => {
        // Brass bell on gallows frame
        p.rect(4, 3, 3, 21, C.woodMid);
        p.rect(4, 3, 12, 3, C.woodHi);
        p.ellipse(12, 12, 4.2, 4.8, C.gold);
        p.rect(8, 14, 9, 2, C.goldHi);
        p.pset(12, 16, C.sparkWhite);
      },
      20,
      26,
    ),
    E: staticProp(
      (p) => {
        // Berry bush with ruby berries
        p.foliageLobe(10, 11, 8, 7.5, C.limeHi, C.leafMid, C.leafDark, 601);
        p.rect(6, 9, 2, 2, C.ruby);
        p.pset(6, 9, C.redHi);
        p.rect(12, 8, 2, 2, C.ruby);
        p.rect(9, 13, 2, 2, C.ruby);
        p.rect(14, 13, 2, 2, C.ruby);
      },
      20,
      20,
    ),
    $: staticProp(
      (p) => {
        // Brass water tap spigot
        p.rect(7, 9, 4, 12, C.bronze);
        p.rect(7, 9, 8, 3, C.gold);
        p.rect(6, 6, 6, 2, C.goldHi);
        p.rect(13, 11, 2, 3, C.gold);
        p.rect(13, 15, 2, 3, C.cyanHi);
      },
      18,
      22,
    ),
    '?': staticProp(
      (p) => {
        // Reset clockwork dial post
        p.rect(7, 12, 4, 11, C.woodMid);
        p.ellipse(9, 8, 5.5, 5.5, C.gold);
        p.ellipse(9, 8, 3.8, 3.8, C.white);
        p.rect(9, 5, 1, 4, C.ink);
        p.rect(9, 8, 3, 1, C.ruby);
      },
      18,
      24,
    ),
    T: brazier,
    Y: windVane,
    c: staticProp(
      (p) => {
        // Log chock
        p.ellipse(9, 12, 6.5, 4.5, C.woodMid);
        p.ellipse(6, 12, 2.5, 4.0, C.hempHi);
        p.rect(8, 8, 2, 8, C.gold);
      },
      18,
      18,
    ),
    l: staticProp(
      (p) => {
        // Mossy fallen log
        p.framedBox(2, 8, 20, 9, C.woodHi, C.woodMid, C.barkDark);
        p.ellipse(4, 12, 2.5, 4, C.hempHi);
        p.pset(4, 12, C.woodDark);
        p.foliageLobe(13, 8, 4, 2, C.limeHi, C.leafMid, C.leafDark, 610);
      },
      24,
      18,
    ),
    o: staticProp(
      (p) => {
        // Sculpted mossy boulder
        p.ellipse(11, 11, 8.5, 7.5, C.stoneMid);
        p.ellipse(9, 8, 5.5, 4.2, C.stoneHi);
        p.foliageLobe(13, 7, 4, 2.2, C.limeHi, C.leafMid, C.leafDark, 611);
      },
      22,
      20,
    ),
    b: staticProp(
      (p) => {
        // Shrub
        p.foliageLobe(9, 10, 7.2, 6.8, C.limeHi, C.leafMid, C.leafDark, 612);
      },
      18,
      18,
    ),
    B: staticProp(
      (p) => {
        // Thorny bramble tangle
        p.foliageLobe(11, 12, 8.5, 8.0, C.woodHi, C.barkDark, C.leafDark, 613);
        for (let i = 0; i < 7; i++) {
          p.pset(5 + i * 2, 7 + ((i * 5) % 9), C.limeHi);
        }
      },
      22,
      22,
    ),
    y: staticProp(
      (p) => {
        // Thorn gate arch
        p.rect(3, 5, 4, 18, C.leafDark);
        p.rect(15, 5, 4, 18, C.leafDark);
        p.foliageLobe(11, 6, 8.5, 4.0, C.limeHi, C.leafMid, C.leafDark, 614);
        p.rect(7, 9, 8, 12, C.woodDark);
        p.pset(11, 6, C.ruby);
      },
      22,
      24,
    ),
    '*': staticProp(
      (p) => {
        // Hazard snapping tulip
        p.rect(8, 12, 2, 7, C.leafMid);
        p.ellipse(9, 17, 5, 2, C.leafDark);
        p.ellipse(9, 8, 5.2, 5.2, C.ruby);
        p.rect(6, 4, 2, 3, C.goldHi);
        p.rect(10, 4, 2, 3, C.goldHi);
      },
      18,
      20,
    ),
    g: staticProp(
      (p) => {
        // Iron bar grate
        p.framedBox(2, 4, 16, 14, C.silver, C.iron, C.darkIron);
        for (let x = 5; x <= 14; x += 3) {
          p.rect(x, 5, 2, 12, C.silver);
          p.rect(x + 2, 6, 1, 10, C.ink);
        }
      },
      20,
      19,
    ),
    m: staticProp(
      (p) => {
        // Mousehole stone arch
        p.stoneMasonry(3, 5, 12, 13, C.stoneHi, C.stoneMid, C.stoneDark);
        p.ellipse(9, 14, 3.5, 4.5, C.ink);
      },
      18,
      19,
    ),
    t: staticProp(
      (p) => {
        // Mine-cart rail segment
        p.rect(3, 12, 14, 5, C.woodMid);
        p.rect(4, 10, 3, 8, C.silver);
        p.rect(13, 10, 3, 8, C.silver);
      },
      20,
      19,
    ),
    '!': staticProp(
      (p) => {
        // Steel spikes
        p.ellipse(9, 16, 6.5, 2, C.darkIron);
        for (let x = 5; x <= 13; x += 4) {
          p.rect(x, 8, 2, 8, C.silver);
          p.pset(x, 6, C.white);
          p.pset(x, 7, C.white);
        }
      },
      18,
      19,
    ),
    X: staticProp(
      (p) => {
        // Toggle spikes with brass socket collars
        p.ellipse(9, 16, 6.5, 2, C.bronze);
        for (let x = 5; x <= 13; x += 4) {
          p.rect(x, 9, 2, 7, C.goldHi);
          p.pset(x, 7, C.white);
          p.pset(x, 8, C.silver);
        }
      },
      18,
      19,
    ),
    C: crystalSwitch,
    O: staticProp(
      (p) => {
        // Brass floor switch
        p.ellipse(9, 14, 6.8, 3.2, C.stoneDark);
        p.ellipse(9, 12, 5.2, 2.5, C.goldHi);
      },
      18,
      18,
    ),
    Q: staticProp(
      (p) => {
        // Heavy iron-gold pressure plate
        p.framedBox(2, 10, 16, 7, C.silver, C.iron, C.darkIron);
        p.framedBox(5, 11, 10, 4, C.goldHi, C.gold, C.bronze);
      },
      20,
      18,
    ),
    R: staticProp(
      (p) => {
        // Raised crimson barrier bollard
        p.framedBox(4, 5, 12, 15, C.redHi, C.ruby, C.garnet);
        p.rect(6, 7, 3, 4, C.white);
      },
      20,
      21,
    ),
    U: staticProp(
      (p) => {
        // Raised sapphire-blue barrier bollard
        p.framedBox(4, 5, 12, 15, C.cyanHi, C.azure, C.darkIron);
        p.rect(6, 7, 3, 4, C.white);
      },
      20,
      21,
    ),
    K: (() => {
      const b = fromObjPaletteGrid('villager', [
        '................',
        '................',
        '.....666666.....',
        '....62211226....',
        '...6216666226...',
        '...6226..6226...',
        '....62222226....',
        '.....662266.....',
        '......6226......',
        '......622666....',
        '......622126....',
        '......622666....',
        '......6226......',
        '......622666....',
        '......622426....',
        '......666666....',
        '......666666....',
        '................',
      ]);
      return [b, b];
    })(),
    M: staticProp(
      (p) => {
        // Magnetic rail pylon
        p.framedBox(3, 9, 12, 8, C.silver, C.steel, C.darkIron);
        p.rect(5, 6, 3, 5, C.ruby);
        p.rect(10, 6, 3, 5, C.azure);
      },
      18,
      18,
    ),
    J: staticProp(
      (p) => {
        // Coiled brass spring pad
        p.rect(4, 15, 10, 3, C.darkIron);
        p.rect(6, 11, 6, 4, C.silver);
        p.framedBox(3, 8, 12, 4, C.goldHi, C.gold, C.bronze);
      },
      18,
      19,
    ),
    V: updraftVent,
    S: staticProp(
      (p) => {
        // Cast-iron & brass sluice wheel valve
        p.rect(8, 12, 4, 9, C.darkIron);
        p.ellipse(10, 9, 6.2, 6.2, C.ruby);
        p.ellipse(10, 9, 3.8, 3.8, C.ink);
        p.rect(9, 4, 2, 10, C.goldHi);
        p.rect(5, 8, 10, 2, C.goldHi);
      },
      20,
      22,
    ),
    i: staticProp(
      (p) => {
        // One-way turnstile latch
        p.rect(4, 5, 3, 16, C.woodMid);
        p.rect(6, 9, 11, 3, C.goldHi);
        p.rect(14, 7, 3, 7, C.silver);
      },
      20,
      22,
    ),
    z: staticProp(
      (p) => {
        // Tall timber zipline anchor post with brass pulley
        p.rect(8, 4, 4, 23, C.woodMid);
        p.rect(8, 4, 2, 23, C.woodHi);
        p.rect(5, 21, 10, 5, C.woodDark);
        p.ellipse(10, 6, 4.0, 4.0, C.goldHi);
        p.pset(10, 6, C.ink);
      },
      20,
      28,
    ),
    Z: buriedTin,
  };
}

// Chars handled purely by 3D terrain / 3D crates / 3D architectural buildings — MUST return null in getTilePropSprite!
const PURE_TERRAIN_OR_LANDMARK_CHARS = new Set<string>([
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
  // Architectural & structural block tiles rendered in 3D by buildings3d.ts:
  'G',
  'D',
  'N',
  'I',
  '=',
  'L',
]);

// ============================================================================
// 8. Sprite Atlas Shelf Packer & Public API
// ============================================================================

interface SpriteSpec {
  id: string;
  frames: [PixelBuf, PixelBuf];
  worldW: number;
  worldH: number;
  shadowRadius: number;
  castsShadow: boolean;
}

export function buildSpriteAtlas(): SpriteAtlasData {
  const specs: SpriteSpec[] = [];

  const addSpec = (
    id: string,
    frames: [PixelBuf, PixelBuf],
    worldW: number,
    worldH: number,
    shadowRadius: number,
    castsShadow: boolean,
  ): void => {
    specs.push({ id, frames, worldW, worldH, shadowRadius, castsShadow });
  };

  // 1. Sneak hero
  addSpec('sneak', buildSneakFrames(), 1.15, 1.25, 0.42, true);

  // 2. Woodland trees (sizes 2, 3, 4 x variants 0, 1, 2)
  const treeDims: Record<number, { worldW: number; worldH: number; shadow: number }> = {
    2: { worldW: 2.2, worldH: 2.6, shadow: 0.8 },
    3: { worldW: 3.1, worldH: 3.6, shadow: 1.1 },
    4: { worldW: 4.1, worldH: 4.6, shadow: 1.45 },
  };
  const sizes = [2, 3, 4];
  for (let sIdx = 0; sIdx < sizes.length; sIdx++) {
    const sz = sizes[sIdx] ?? 2;
    const dim = treeDims[sz] ?? { worldW: 2.2, worldH: 2.6, shadow: 0.8 };
    for (let v = 0; v < 3; v++) {
      const buf = buildTreeSpriteBuf(sz, v);
      addSpec(`tree_${sz}_${v}`, [buf, buf], dim.worldW, dim.worldH, dim.shadow, true);
    }
  }

  // 3. Thicket crowns (variants 0, 1, 2)
  for (let v = 0; v < 3; v++) {
    const buf = buildThicketCrownBuf(v);
    addSpec(`crown_${v}`, [buf, buf], 1.7, 1.55, 0.65, true);
  }

  // 4. All 5 Brambles Wardens
  addSpec('warden_watcher_owl', buildWatcherOwl(), 1.7, 2.0, 0.65, true);
  addSpec('warden_gatekeeper_beetle', buildGatekeeperBeetle(), 1.85, 1.75, 0.75, true);
  addSpec('warden_charger_boar', buildChargerBoar(), 1.95, 1.85, 0.8, true);
  addSpec('warden_dozing_toad', buildDozingToad(), 1.85, 1.85, 0.8, true);
  addSpec('warden_shell_tortoise', buildShellTortoise(), 2.0, 1.75, 0.85, true);

  // 5. Collectible & character/gag markers (architectural buildings & optical pedestals are 3D blocks)
  addSpec('marker_curio', buildCurioSprite(), 1.05, 1.15, 0.42, true);
  addSpec('marker_bead', buildLostBeadSprite(), 0.9, 1.1, 0.35, true);
  addSpec('marker_dormouse', buildClockworkDormouse(), 1.0, 1.1, 0.38, true);
  const gagBuf = buildTrainingDummyGag();
  addSpec('marker_gag', [gagBuf, gagBuf], 1.15, 1.35, 0.45, true);

  // 7. Bomb Crests (7 types)
  const crestEntries = Object.entries(BOMB_CREST_GRIDS);
  for (let i = 0; i < crestEntries.length; i++) {
    const entry = crestEntries[i];
    if (!entry) continue;
    const [bKey, grid] = entry;
    const buf = fromColorGrid(grid);
    addSpec(`crest_${bKey}`, [buf, buf], 0.55, 0.55, 0, false);
  }

  // 8. Non-shadow-casting flora tufts
  const flora = buildFloraSprites();
  const tgA = flora.tallGrassA;
  const tgB = flora.tallGrassB;
  const fnA = flora.fernA;
  const fnB = flora.fernB;
  const flG = flora.flowerGold;
  const flR = flora.flowerRose;
  const flV = flora.flowerViolet;
  const dryS = flora.dryStraw;
  if (tgA) addSpec('flora_tall_grass_0', [tgA, tgA], 0.88, 0.78, 0, false);
  if (tgB) addSpec('flora_tall_grass_1', [tgB, tgB], 0.88, 0.78, 0, false);
  if (fnA) addSpec('flora_fern_0', [fnA, fnA], 0.85, 0.72, 0, false);
  if (fnB) addSpec('flora_fern_1', [fnB, fnB], 0.85, 0.72, 0, false);
  if (flG) addSpec('flora_flower_0', [flG, flG], 0.82, 0.68, 0, false);
  if (flR) addSpec('flora_flower_1', [flR, flR], 0.82, 0.68, 0, false);
  if (flV) addSpec('flora_flower_2', [flV, flV], 0.82, 0.68, 0, false);
  if (dryS) addSpec('flora_dry_straw', [dryS, dryS], 0.8, 0.54, 0, false);

  // 9. All 38 interactive & filter tile props (castsShadow: true)
  const propFrames = buildInteractiveProps();
  const propKeys = Object.keys(propFrames);
  for (let i = 0; i < propKeys.length; i++) {
    const ch = propKeys[i];
    if (!ch) continue;
    const pair = propFrames[ch];
    if (!pair) continue;
    const worldW = Math.round((pair[0].w / 18.5) * 100) / 100;
    const worldH = Math.round((pair[0].h / 18.5) * 100) / 100;
    addSpec(`prop_${ch}`, pair, worldW, worldH, Math.min(0.5, worldW * 0.38), true);
  }

  // Deduplicate identical PixelBuf references so static 1-frame sprites pack once!
  interface PlacedBuf {
    buf: PixelBuf;
    slotX: number;
    slotY: number;
  }
  const placedMap = new Map<PixelBuf, PlacedBuf>();
  const placedList: PlacedBuf[] = [];
  let curX = 0;
  let curY = 0;
  let rowH = 0;

  const ensurePlaced = (buf: PixelBuf): PlacedBuf => {
    const existing = placedMap.get(buf);
    if (existing) return existing;
    const slotW = buf.w + GUTTER_PX * 2;
    const slotH = buf.h + GUTTER_PX * 2;
    if (curX + slotW > ATLAS_WIDTH) {
      curY += rowH;
      curX = 0;
      rowH = 0;
    }
    const item: PlacedBuf = { buf, slotX: curX, slotY: curY };
    curX += slotW;
    if (slotH > rowH) rowH = slotH;
    placedMap.set(buf, item);
    placedList.push(item);
    return item;
  };

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    if (!sp) continue;
    ensurePlaced(sp.frames[0]);
    ensurePlaced(sp.frames[1]);
  }

  const atlasHeight = Math.max(32, Math.ceil((curY + rowH) / 4) * 4);
  const rgba = new Uint8Array(ATLAS_WIDTH * atlasHeight * 4);

  // Blit each placed frame with 2px clamped border gutter on all 4 sides
  for (let i = 0; i < placedList.length; i++) {
    const item = placedList[i];
    if (!item) continue;
    const { buf, slotX, slotY } = item;
    const slotW = buf.w + GUTTER_PX * 2;
    const slotH = buf.h + GUTTER_PX * 2;
    for (let sy = 0; sy < slotH; sy++) {
      const srcY = Math.max(0, Math.min(buf.h - 1, sy - GUTTER_PX));
      const dstY = slotY + sy;
      for (let sx = 0; sx < slotW; sx++) {
        const srcX = Math.max(0, Math.min(buf.w - 1, sx - GUTTER_PX));
        const dstX = slotX + sx;
        const srcOff = (srcY * buf.w + srcX) * 4;
        const dstOff = (dstY * ATLAS_WIDTH + dstX) * 4;
        rgba[dstOff] = buf.rgba[srcOff] ?? 0;
        rgba[dstOff + 1] = buf.rgba[srcOff + 1] ?? 0;
        rgba[dstOff + 2] = buf.rgba[srcOff + 2] ?? 0;
        rgba[dstOff + 3] = buf.rgba[srcOff + 3] ?? 0;
      }
    }
  }

  const toUv = (buf: PixelBuf): UvRect => {
    const item = placedMap.get(buf);
    const ix = (item?.slotX ?? 0) + GUTTER_PX;
    const iy = (item?.slotY ?? 0) + GUTTER_PX;
    return {
      u0: ix / ATLAS_WIDTH,
      v0: iy / atlasHeight,
      u1: (ix + buf.w) / ATLAS_WIDTH,
      v1: (iy + buf.h) / atlasHeight,
      pxW: buf.w,
      pxH: buf.h,
    };
  };

  const sprites: Record<string, SpriteEntry> = {};
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    if (!sp) continue;
    sprites[sp.id] = {
      frames: [toUv(sp.frames[0]), toUv(sp.frames[1])],
      worldW: sp.worldW,
      worldH: sp.worldH,
      shadowRadius: sp.shadowRadius,
      castsShadow: sp.castsShadow,
    };
  }

  // Alias 'squeak' crest directly to 'decoy'
  if (sprites.crest_decoy) {
    sprites.crest_squeak = sprites.crest_decoy;
  }

  const fallbackEntry: SpriteEntry = sprites.sneak ?? {
    frames: [
      { u0: 0, v0: 0, u1: 1, v1: 1, pxW: 24, pxH: 24 },
      { u0: 0, v0: 0, u1: 1, v1: 1, pxW: 24, pxH: 24 },
    ],
    worldW: 1.15,
    worldH: 1.25,
    shadowRadius: 0.42,
    castsShadow: true,
  };

  const getSneakSprite = (): SpriteEntry => sprites.sneak ?? fallbackEntry;

  const getTreeSprite = (size: number, variant: number): SpriteEntry => {
    const clampedSize = size >= 4 ? 4 : size === 3 ? 3 : 2;
    const v = ((Math.floor(variant) % 3) + 3) % 3;
    return sprites[`tree_${clampedSize}_${v}`] ?? sprites.tree_2_0 ?? fallbackEntry;
  };

  const getThicketCrownSprite = (variant: number): SpriteEntry => {
    const v = ((Math.floor(variant) % 3) + 3) % 3;
    return sprites[`crown_${v}`] ?? sprites.crown_0 ?? fallbackEntry;
  };

  const getMarkerSprite = (marker: MapMarker): SpriteEntry | null => {
    switch (marker.kind) {
      case 'lookout':
      case 'dam':
      case 'nook':
      case 'twin_nook':
      case 'hidden_nook':
      case 'cave':
      case 'emitter':
      case 'mirror':
        return null;
      case 'warden': {
        const arch = marker.meta.archetype ?? 'watcher_owl';
        return sprites[`warden_${arch}`] ?? sprites.warden_watcher_owl ?? null;
      }
      case 'curio':
        return sprites.marker_curio ?? null;
      case 'bead':
        return sprites.marker_bead ?? null;
      case 'dormouse':
        return sprites.marker_dormouse ?? null;
      case 'gag':
        return sprites.marker_gag ?? null;
      default:
        return null;
    }
  };

  const getBombCrestSprite = (bombType: string): SpriteEntry | null => {
    const key = bombType.trim().toLowerCase();
    return sprites[`crest_${key}`] ?? null;
  };

  const getTilePropSprite = (char: string, lx: number, ly: number): SpriteEntry | null => {
    if (PURE_TERRAIN_OR_LANDMARK_CHARS.has(char)) {
      return null;
    }
    const h = hash2(lx, ly, 91);
    if (char === '"') {
      return sprites[`flora_tall_grass_${h & 1}`] ?? null;
    }
    if (char === 'f') {
      return sprites[`flora_fern_${h & 1}`] ?? null;
    }
    if (char === 'v') {
      return sprites[`flora_flower_${h % 3}`] ?? null;
    }
    if (char === ',') {
      return sprites.flora_dry_straw ?? null;
    }
    return sprites[`prop_${char}`] ?? null;
  };

  return {
    width: ATLAS_WIDTH,
    height: atlasHeight,
    rgba,
    sprites,
    getTreeSprite,
    getThicketCrownSprite,
    getTilePropSprite,
    getMarkerSprite,
    getBombCrestSprite,
    getSneakSprite,
  };
}
