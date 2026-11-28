/**
 * Pure Node+Browser `Uint8Array` RGBA + 3D Normal `60°` billboard sprite atlas builder
 * for The Brambles 3D Wind Waker cel renderer (`THREE.Texture.flipY = false`).
 *
 * Conventions:
 * - `v0 = py / height` is top row `0` (crown/head); `v1 = (py + h) / height` is bottom row `h`
 *   (feet / trunk roots / plinth base planted directly on `groundY`).
 * - Every frame slot is padded with a `2px` clamped border gutter on all 4 sides on BOTH
 *   `rgba` and `normalRgba` so `THREE.NearestFilter` never bleeds across neighbouring sprites.
 * - `rgba` stores clean, flat, unshaded Wind Waker gouache RGB555 material colours (zero pixel
 *   checkerboarding or GBC stipple!) with warm sepia-espresso `INK` outlines.
 * - `normalRgba` (`THREE.NoColorSpace`) stores analytic yaw-local unit 3D normals:
 *   `+X` right across sprite, `+Y` world-UP (`+1` skyward, `-1` groundward), `+Z` viewer-out (`>= 0`),
 *   packed as `RGB = round((n * 0.5 + 0.5) * 255)`, with `A = 255` on cel-lit gouache interior pixels
 *   and `A = 0` on dark `INK` outline / pupil pixels and live emissive spark/flame cores!
 */
import type { MapMarker, SneakSpriteKey, SpriteAtlasData, SpriteEntry, UvRect } from '../types';
import { INK, OBJ_PALETTES, type ObjPaletteId, type Rgb, hsl555 } from './palette';

const GUTTER_PX = 2;
const ATLAS_WIDTH = 1024;

export interface PixelBuf {
  w: number;
  h: number;
  rgba: Uint8Array;
  normalRgba: Uint8Array;
}

function hash2(a: number, b: number, seed = 0): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Normalize `(nx, ny, nz)` in yaw-local space (`+X` right, `+Y` world-up, `+Z` viewer-out)
 * and pack into `[R, G, B, litMask]`.
 */
export function packNormal(
  nx: number,
  ny: number,
  nz: number,
  litMask = 255,
): readonly [number, number, number, number] {
  const len = Math.hypot(nx, ny, nz);
  const ux = len > 1e-6 ? nx / len : 0;
  const uy = len > 1e-6 ? ny / len : 0;
  const uz = len > 1e-6 ? nz / len : 1;
  const r = Math.max(0, Math.min(255, Math.round((ux * 0.5 + 0.5) * 255)));
  const g = Math.max(0, Math.min(255, Math.round((uy * 0.5 + 0.5) * 255)));
  const b = Math.max(0, Math.min(255, Math.round((uz * 0.5 + 0.5) * 255)));
  return [r, g, b, litMask];
}

const INK_NORMAL = packNormal(0, 0, 1, 0);
const UP_GROUND_NORMAL = packNormal(0, 1, 0, 255);
const EMISSIVE_NORMAL = packNormal(0, 1, 0.5, 0);

// Flat Wind Waker gouache RGB555 woodland material swatches (distinct from INK)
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
  fawnHi: hsl555(35, 44, 78),
  fawn: hsl555(32, 38, 67),
  fawnShade: hsl555(28, 32, 49),
  pink: hsl555(354, 52, 78),
  pinkShade: hsl555(350, 40, 58),
  // Sparks, Fire, Brass & Toybox Focal Points
  sparkWhite: hsl555(48, 50, 95),
  goldHi: hsl555(46, 70, 80),
  gold: hsl555(41, 66, 64),
  bronze: hsl555(33, 48, 45),
  orange: hsl555(25, 70, 60),
  redHi: hsl555(10, 62, 76),
  ruby: hsl555(6, 64, 56),
  garnet: hsl555(356, 46, 37),
  // Flat Wind Waker Woodland Foliage & Canopy Greens
  limeHi: hsl555(88, 44, 68),
  leafHi: hsl555(98, 41, 62),
  leafMid: hsl555(116, 38, 52),
  leafDark: hsl555(146, 33, 36),
  pineHi: hsl555(128, 37, 56),
  pineMid: hsl555(146, 35, 44),
  pineDark: hsl555(164, 32, 31),
  // Honeyed Cedar, Walnut Bark & Sun-Bleached Hemp
  hempHi: hsl555(40, 42, 80),
  hemp: hsl555(37, 36, 67),
  woodHi: hsl555(33, 40, 62),
  woodMid: hsl555(29, 36, 49),
  woodDark: hsl555(26, 30, 37),
  barkDark: hsl555(24, 28, 29),
  // Sun-Washed Travertine Stone, Cerulean Gems & Pastel Petals
  stoneHi: hsl555(43, 22, 81),
  stoneMid: hsl555(40, 18, 67),
  stoneDark: hsl555(35, 15, 48),
  cyanHi: hsl555(186, 52, 86),
  cyan: hsl555(194, 58, 66),
  azure: hsl555(206, 52, 50),
  jadeHi: hsl555(160, 50, 78),
  jade: hsl555(166, 44, 52),
  violetHi: hsl555(216, 48, 84),
  violet: hsl555(222, 44, 74),
  butterHi: hsl555(48, 56, 86),
  butter: hsl555(44, 54, 78),
  coralHi: hsl555(12, 52, 84),
  coral: hsl555(8, 48, 76),
} as const;

function isInkRgb(rgb: Rgb): boolean {
  return rgb[0] === C.ink[0] && rgb[1] === C.ink[1] && rgb[2] === C.ink[2];
}

function createEmptyNormalBuf(pixelCount: number): Uint8Array {
  const buf = new Uint8Array(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    buf[off] = INK_NORMAL[0];
    buf[off + 1] = INK_NORMAL[1];
    buf[off + 2] = INK_NORMAL[2];
    buf[off + 3] = 0;
  }
  return buf;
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
  const h = rows.length;
  const w = rows[0]?.length ?? 16;
  const p = new PixelPainter(w, h);
  const cx = (w - 1) * 0.5;
  const cy = (h - 1) * 0.5;
  const rx = Math.max(1, w * 0.5);
  const ry = Math.max(1, h * 0.5);
  for (let y = 0; y < h; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < w; x++) {
      const ch = row[x] ?? '.';
      if (ch === '.' || ch === ' ') continue;
      const rgb = cmap[ch] ?? C.ink;
      const lx = ((x - cx) / rx) * 0.55;
      const ly = -((y - cy) / ry) * 0.45 + 0.2;
      const lz = Math.sqrt(Math.max(0.15, 1 - lx * lx - ly * ly));
      p.pset(x, y, rgb, lx, ly, lz);
    }
  }
  return p.toBuf();
}

class PixelPainter {
  readonly w: number;
  readonly h: number;
  readonly rgba: Uint8Array;
  readonly normalRgba: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.rgba = new Uint8Array(w * h * 4);
    this.normalRgba = createEmptyNormalBuf(w * h);
  }

  pset(x: number, y: number, rgb: Rgb, nx = 0, ny = 0.28, nz = 0.96, litMask = 255): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const off = (iy * this.w + ix) * 4;
    this.rgba[off] = rgb[0];
    this.rgba[off + 1] = rgb[1];
    this.rgba[off + 2] = rgb[2];
    this.rgba[off + 3] = 255;

    const nPack = isInkRgb(rgb) ? INK_NORMAL : packNormal(nx, ny, nz, litMask);
    this.normalRgba[off] = nPack[0];
    this.normalRgba[off + 1] = nPack[1];
    this.normalRgba[off + 2] = nPack[2];
    this.normalRgba[off + 3] = nPack[3];
  }

  psetInk(x: number, y: number, rgb: Rgb = C.ink): void {
    this.pset(x, y, rgb, 0, 0, 1, 0);
  }

  psetEmissive(x: number, y: number, rgb: Rgb): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const off = (iy * this.w + ix) * 4;
    this.rgba[off] = rgb[0];
    this.rgba[off + 1] = rgb[1];
    this.rgba[off + 2] = rgb[2];
    this.rgba[off + 3] = 255;
    this.normalRgba[off] = EMISSIVE_NORMAL[0];
    this.normalRgba[off + 1] = EMISSIVE_NORMAL[1];
    this.normalRgba[off + 2] = EMISSIVE_NORMAL[2];
    this.normalRgba[off + 3] = 0;
  }

  psetFlora(x: number, y: number, rgb: Rgb): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const off = (iy * this.w + ix) * 4;
    this.rgba[off] = rgb[0];
    this.rgba[off + 1] = rgb[1];
    this.rgba[off + 2] = rgb[2];
    this.rgba[off + 3] = 255;
    this.normalRgba[off] = UP_GROUND_NORMAL[0];
    this.normalRgba[off + 1] = UP_GROUND_NORMAL[1];
    this.normalRgba[off + 2] = UP_GROUND_NORMAL[2];
    this.normalRgba[off + 3] = 255;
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
    this.normalRgba[off] = INK_NORMAL[0];
    this.normalRgba[off + 1] = INK_NORMAL[1];
    this.normalRgba[off + 2] = INK_NORMAL[2];
    this.normalRgba[off + 3] = 0;
  }

  isOpaque(x: number, y: number): boolean {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return false;
    return (this.rgba[(iy * this.w + ix) * 4 + 3] ?? 0) > 0;
  }

  rect(
    x0: number,
    y0: number,
    rw: number,
    rh: number,
    rgb: Rgb,
    nx = 0,
    ny = 0.25,
    nz = 0.96,
    litMask = 255,
  ): void {
    const ix0 = Math.round(x0);
    const iy0 = Math.round(y0);
    const ix1 = Math.round(x0 + rw);
    const iy1 = Math.round(y0 + rh);
    for (let y = iy0; y < iy1; y++) {
      for (let x = ix0; x < ix1; x++) {
        this.pset(x, y, rgb, nx, ny, nz, litMask);
      }
    }
  }

  /**
   * Flat-albedo beveled 3D box: pure flat gouache colour with analytic beveled edge normals
   * so raking cross-sun carves crisp top/side cel planes without baked pixel bands!
   */
  beveledBox(x0: number, y0: number, rw: number, rh: number, flatColor: Rgb, bevelPx = 2): void {
    const ix0 = Math.round(x0);
    const iy0 = Math.round(y0);
    const iw = Math.max(1, Math.round(rw));
    const ih = Math.max(1, Math.round(rh));
    const cx = ix0 + (iw - 1) * 0.5;
    const cy = iy0 + (ih - 1) * 0.5;
    const hw = Math.max(1, iw * 0.5);
    const hh = Math.max(1, ih * 0.5);

    for (let y = iy0; y < iy0 + ih; y++) {
      for (let x = ix0; x < ix0 + iw; x++) {
        let nx = ((x - cx) / hw) * 0.28;
        let ny = -((y - cy) / hh) * 0.22 + 0.22;
        if (x - ix0 < bevelPx) nx -= 0.52;
        else if (ix0 + iw - 1 - x < bevelPx) nx += 0.52;
        if (y - iy0 < bevelPx) ny += 0.55;
        else if (iy0 + ih - 1 - y < bevelPx) ny -= 0.42;
        const nz = Math.sqrt(Math.max(0.12, 1 - Math.min(0.88, nx * nx + ny * ny)));
        this.pset(x, y, flatColor, nx, ny, nz);
      }
    }
  }

  /**
   * Smooth 3D ellipsoid dome/body painted with pure flat gouache `flatColor` and analytic
   * surface normals `(lx, ly + yBias, lz)`.
   */
  ellipsoid(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    flatColor: Rgb,
    yBias = 0.1,
    litMask = 255,
  ): void {
    const xMin = Math.max(0, Math.floor(cx - rx - 1));
    const xMax = Math.min(this.w - 1, Math.ceil(cx + rx + 1));
    const yMin = Math.max(0, Math.floor(cy - ry - 1));
    const yMax = Math.min(this.h - 1, Math.ceil(cy + ry + 1));
    const invRx = 1 / Math.max(0.5, rx);
    const invRy = 1 / Math.max(0.5, ry);
    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const lx = (x - cx) * invRx;
        const dy = (y - cy) * invRy;
        const r2 = lx * lx + dy * dy;
        if (r2 <= 1.0) {
          const ly = -dy + yBias;
          const lz = Math.sqrt(Math.max(0.06, 1.0 - r2));
          this.pset(x, y, flatColor, lx, ly, lz, litMask);
        }
      }
    }
  }

  /**
   * Vertical / flared cylinder (trunks, timber posts, stakes, legs, bollards) with flat
   * gouache albedo and smooth horizontal cylinder normal `((x - cx)/hw * 0.85, nyTilt, lz)`.
   */
  cylinderV(
    cx: number,
    y0: number,
    y1: number,
    halfWTop: number,
    halfWBot: number,
    flatColor: Rgb,
    nyTilt = 0.12,
  ): void {
    const iy0 = Math.max(0, Math.round(y0));
    const iy1 = Math.min(this.h - 1, Math.round(y1));
    const span = Math.max(1, iy1 - iy0);
    for (let y = iy0; y <= iy1; y++) {
      const t = (y - iy0) / span;
      const hw = Math.max(0.6, halfWTop + (halfWBot - halfWTop) * t);
      const xMin = Math.max(0, Math.floor(cx - hw));
      const xMax = Math.min(this.w - 1, Math.ceil(cx + hw));
      for (let x = xMin; x <= xMax; x++) {
        const u = (x - cx) / hw;
        if (Math.abs(u) > 1.02) continue;
        const nx = Math.max(-0.92, Math.min(0.92, u * 0.85));
        const ny = nyTilt;
        const lz = Math.sqrt(Math.max(0.08, 1 - nx * nx - ny * ny));
        this.pset(x, y, flatColor, nx, ny, lz);
      }
    }
  }

  /**
   * Horizontal cylinder (logs, rails, crossbars) with flat gouache albedo and vertical
   * cylinder curve normal.
   */
  cylinderH(x0: number, x1: number, cy: number, halfH: number, flatColor: Rgb): void {
    const ix0 = Math.max(0, Math.round(x0));
    const ix1 = Math.min(this.w - 1, Math.round(x1));
    const midX = (ix0 + ix1) * 0.5;
    const halfLen = Math.max(1, (ix1 - ix0) * 0.5);
    const yMin = Math.max(0, Math.floor(cy - halfH));
    const yMax = Math.min(this.h - 1, Math.ceil(cy + halfH));
    for (let y = yMin; y <= yMax; y++) {
      const v = (y - cy) / Math.max(0.6, halfH);
      if (Math.abs(v) > 1.02) continue;
      const ny = Math.max(-0.9, Math.min(0.9, -v * 0.85 + 0.1));
      for (let x = ix0; x <= ix1; x++) {
        const nx = ((x - midX) / halfLen) * 0.22;
        const lz = Math.sqrt(Math.max(0.08, 1 - Math.min(0.92, nx * nx + ny * ny)));
        this.pset(x, y, flatColor, nx, ny, lz);
      }
    }
  }

  /**
   * Wind Waker flat gouache foliage lobe:
   * - Paints 100% pure, flat, unshaded `flatLeafColor` inside a softly scalloped lobe silhouette
   *   (zero pixel stippling or checkerboarding!).
   * - Encodes a smooth 3D puffed-sphere normal blended `65%` local lobe puff + `35%` overall
   *   crown dome normal `((x - domeCx)/domeR, -(y - domeCy)/domeR + 0.25, 0.7)` so raking `36°`
   *   cross-sun slices bold, curved Wind Waker sunlit vs cobalt-shadow cel shapes!
   */
  foliageLobe(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    flatLeafColor: Rgb,
    domeCx?: number,
    domeCy?: number,
    domeR?: number,
    phase = 0,
  ): void {
    const xMin = Math.max(1, Math.floor(cx - rx - 2));
    const xMax = Math.min(this.w - 2, Math.ceil(cx + rx + 2));
    const yMin = Math.max(1, Math.floor(cy - ry - 2));
    const yMax = Math.min(this.h - 2, Math.ceil(cy + ry + 2));
    const hasDome =
      domeCx !== undefined && domeCy !== undefined && domeR !== undefined && domeR > 0.5;

    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const lx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const ang = Math.atan2(dy, lx);
        const scallop = 1 + 0.055 * Math.sin(ang * 3 + phase);
        const r2 = (lx * lx + dy * dy) * scallop;
        if (r2 > 1.0) continue;

        const ly = -dy;
        const lz = Math.sqrt(Math.max(0.08, 1 - lx * lx - ly * ly));
        const pLen = Math.hypot(lx, ly, lz);
        const pnx = lx / pLen;
        const pny = ly / pLen;
        const pnz = lz / pLen;

        let nx = pnx;
        let ny = pny;
        let nz = pnz;
        if (hasDome) {
          const ddx = (x - domeCx) / domeR;
          const ddy = -(y - domeCy) / domeR + 0.25;
          const ddz = 0.7;
          const dLen = Math.hypot(ddx, ddy, ddz);
          nx = pnx * 0.65 + (ddx / dLen) * 0.35;
          ny = pny * 0.65 + (ddy / dLen) * 0.35;
          nz = Math.max(0.06, pnz * 0.65 + (ddz / dLen) * 0.35);
        }

        this.pset(x, y, flatLeafColor, nx, ny, nz, 255);
      }
    }
  }

  /**
   * Clean flat-gouache ashlar stone block pattern (wide rounded stones, soft taupe mortar seams)
   * with smooth upward/viewer-tilted 3D normals.
   */
  flatStoneMasonry(
    x0: number,
    y0: number,
    rw: number,
    rh: number,
    stoneA: Rgb,
    stoneB: Rgb,
    mortar: Rgb,
    nxBias = 0,
    nyBias = 0.28,
    nzBias = 0.94,
  ): void {
    const ix0 = Math.round(x0);
    const iy0 = Math.round(y0);
    const iw = Math.round(rw);
    const ih = Math.round(rh);
    const courseH = Math.max(5, Math.round(ih / 3));
    const blockW = Math.max(7, Math.round(iw / 2));
    for (let y = iy0; y < iy0 + ih; y++) {
      const ly = y - iy0;
      const course = Math.floor(ly / courseH);
      const inCourse = ly % courseH;
      const stagger = (course & 1) * Math.floor(blockW * 0.5);
      for (let x = ix0; x < ix0 + iw; x++) {
        const lx = x - ix0 + stagger;
        const blockIdx = Math.floor(lx / blockW);
        const inBlock = lx % blockW;
        const isMortar = inCourse === courseH - 1 || inBlock === blockW - 1;
        const col = isMortar ? mortar : (course + blockIdx) % 2 === 0 ? stoneA : stoneB;
        this.pset(x, y, col, nxBias, nyBias, nzBias);
      }
    }
  }

  line(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    rgb: Rgb,
    mode: 'lit' | 'ink' | 'flora' | 'emissive' = 'lit',
    nx = 0,
    ny = 0.35,
    nz = 0.93,
  ): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
    const rCeil = Math.max(0, Math.ceil(radius));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      for (let dy = -rCeil; dy <= rCeil; dy++) {
        for (let dx = -rCeil; dx <= rCeil; dx++) {
          if (dx * dx + dy * dy <= radius * radius + 0.15) {
            const tx = Math.round(px + dx);
            const ty = Math.round(py + dy);
            if (mode === 'ink') this.psetInk(tx, ty, rgb);
            else if (mode === 'flora') this.psetFlora(tx, ty, rgb);
            else if (mode === 'emissive') this.psetEmissive(tx, ty, rgb);
            else this.pset(tx, ty, rgb, nx, ny, nz);
          }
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
          this.psetInk(x, y, C.ink);
        }
      }
    }
  }

  toBuf(): PixelBuf {
    return { w: this.w, h: this.h, rgba: this.rgba, normalRgba: this.normalRgba };
  }
}

// ============================================================================
// 1. Hero Sprites: Sneak — Upressed 48x48 Wind Waker HD port of microbomber's
//    hand-pixelled mouse (Scale3x + corner smoothing + native 1px cel ink +
//    smooth 48x48 3D dome normals; upright idle + 4-frame quadruped gallop + roll)
// ============================================================================

const MICROBOMBER_MOUSE_PALETTE: Record<string, readonly [number, number, number]> = {
  '1': C.goldHi, // live tail-tip spark
  '2': C.pink, // pink ears, paws, nose
  '3': C.fawn, // warm fawn fur
  '4': C.woodMid, // brown shade & tail cord
  '5': C.cream, // bright cream belly / white-hot spark
  '6': C.ink, // crisp dark ink outline & eyes
};

function scale3xGrid(src: string[][], w: number, h: number): string[][] {
  const outW = w * 3;
  const outH = h * 3;
  const out: string[][] = Array.from({ length: outH }, () => new Array<string>(outW).fill('.'));
  const at = (x: number, y: number): string => {
    if (x < 0 || y < 0 || x >= w || y >= h) return '.';
    return src[y]?.[x] ?? '.';
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const A = at(x - 1, y - 1);
      const B = at(x, y - 1);
      const C0 = at(x + 1, y - 1);
      const D = at(x - 1, y);
      const E = at(x, y);
      const F = at(x + 1, y);
      const G = at(x - 1, y + 1);
      const H = at(x, y + 1);
      const I = at(x + 1, y + 1);

      let e0 = E;
      let e1 = E;
      let e2 = E;
      let e3 = E;
      const e4 = E;
      let e5 = E;
      let e6 = E;
      let e7 = E;
      let e8 = E;

      if (B !== H && D !== F) {
        e0 = D === B ? D : E;
        e1 = (D === B && E !== C0) || (B === F && E !== A) ? B : E;
        e2 = B === F ? F : E;
        e3 = (D === B && E !== G) || (D === H && E !== A) ? D : E;
        e5 = (B === F && E !== I) || (H === F && E !== C0) ? F : E;
        e6 = D === H ? D : E;
        e7 = (D === H && E !== I) || (H === F && E !== G) ? H : E;
        e8 = H === F ? F : E;
      }

      const ox = x * 3;
      const oy = y * 3;
      const r0 = out[oy];
      const r1 = out[oy + 1];
      const r2 = out[oy + 2];
      if (r0 && r1 && r2) {
        r0[ox] = e0;
        r0[ox + 1] = e1;
        r0[ox + 2] = e2;
        r1[ox] = e3;
        r1[ox + 1] = e4;
        r1[ox + 2] = e5;
        r2[ox] = e6;
        r2[ox + 1] = e7;
        r2[ox + 2] = e8;
      }
    }
  }

  return out;
}

function rasterizeMicrobomberMouse(rows: readonly string[]): PixelBuf {
  const srcW = 16;
  const srcH = 16;
  const outW = 48;
  const outH = 48;

  const rawAt = (x: number, y: number): string => {
    if (x < 0 || y < 0 || x >= srcW || y >= srcH) return '.';
    return rows[y]?.[x] ?? '.';
  };

  // Pass 1: Separate body interior colors from outer '6' outline, internal creases, eyes, and tail spark
  const bodyGrid: string[][] = Array.from({ length: srcH }, () =>
    new Array<string>(srcW).fill('.'),
  );
  const eyeCoords: Array<{ gx: number; gy: number }> = [];
  const sparkCoords: Array<{ gx: number; gy: number; hot: boolean }> = [];
  const creaseCoords: Array<{ gx: number; gy: number }> = [];

  for (let gy = 0; gy < srcH; gy++) {
    const bodyRow = bodyGrid[gy];
    if (!bodyRow) continue;
    for (let gx = 0; gx < srcW; gx++) {
      const ch = rawAt(gx, gy);
      if (ch === '.') {
        continue;
      }

      const up = rawAt(gx, gy - 1);
      const dn = rawAt(gx, gy + 1);
      const lt = rawAt(gx - 1, gy);
      const rt = rawAt(gx + 1, gy);

      // Detect white-hot tail spark ('5' isolated from body fur '3'/'2')
      if (ch === '1') {
        sparkCoords.push({ gx, gy, hot: false });
        continue;
      }
      if (ch === '5') {
        const touchesBody =
          up === '3' ||
          dn === '3' ||
          lt === '3' ||
          rt === '3' ||
          up === '2' ||
          dn === '2' ||
          lt === '2' ||
          rt === '2';
        if (!touchesBody) {
          sparkCoords.push({ gx, gy, hot: true });
          continue;
        }
      }

      if (ch === '6') {
        // Expressive eye pixel: '6' flanked by fawn fur '3' on left and right
        if (lt === '3' && rt === '3') {
          eyeCoords.push({ gx, gy });
          bodyRow[gx] = '3';
          continue;
        }

        const touchesAir = up === '.' || dn === '.' || lt === '.' || rt === '.';
        if (!touchesAir) {
          // Internal seam/crease (e.g. ear/head divider or tucked paw split)
          creaseCoords.push({ gx, gy });
        }

        // Fill outline slot with nearest interior color only if adjacent to body interior
        // (keeps exact 16x16 silhouette while letting Scale3x smooth curves before 1px outlineInk!)
        const neigh = [
          dn,
          up,
          lt,
          rt,
          rawAt(gx - 1, gy - 1),
          rawAt(gx + 1, gy - 1),
          rawAt(gx - 1, gy + 1),
          rawAt(gx + 1, gy + 1),
        ];
        let fill = '.';
        for (let i = 0; i < neigh.length; i++) {
          const n = neigh[i] ?? '.';
          if (n === '3' || n === '2' || n === '5' || n === '4') {
            fill = n;
            break;
          }
        }
        // Only fill inner creases (not outer air-adjacent border pixels) so silhouette stays tight and cute!
        bodyRow[gx] = touchesAir ? '.' : fill;
        continue;
      }

      bodyRow[gx] = ch;
    }
  }

  // Pass 2: AdvMAME Scale3x (16x16 -> 48x48) for crisp, smooth diagonal curves without staircase blocks
  const scaled = scale3xGrid(bodyGrid, srcW, srcH);

  // Pass 3: Single gentle 48x48 corner-rounding pass on the outer silhouette (eliminates remaining 3px steps)
  const smooth: string[][] = scaled.map((r) => r.slice());
  const sAt = (x: number, y: number): string => {
    if (x < 0 || y < 0 || x >= outW || y >= outH) return '.';
    return scaled[y]?.[x] ?? '.';
  };
  for (let y = 1; y < outH - 1; y++) {
    const smoothRow = smooth[y];
    if (!smoothRow) continue;
    for (let x = 1; x < outW - 1; x++) {
      const c = sAt(x, y);
      const u = sAt(x, y - 1);
      const d = sAt(x, y + 1);
      const l = sAt(x - 1, y);
      const r = sAt(x + 1, y);
      if (c === '.') {
        // Fill concave 90° air notch if two orthogonal neighbors are solid body
        if (u !== '.' && l !== '.' && d === '.' && r === '.') smoothRow[x] = u;
        else if (u !== '.' && r !== '.' && d === '.' && l === '.') smoothRow[x] = u;
        else if (d !== '.' && l !== '.' && u === '.' && r === '.') smoothRow[x] = d;
        else if (d !== '.' && r !== '.' && u === '.' && l === '.') smoothRow[x] = d;
      } else {
        // Shave sharp 1px protruding stair-corner only if surrounded by air on 2 adjacent sides + opposite
        let airCount = 0;
        if (u === '.') airCount++;
        if (d === '.') airCount++;
        if (l === '.') airCount++;
        if (r === '.') airCount++;
        if (airCount >= 3 && c !== '4') {
          smoothRow[x] = '.';
        }
      }
    }
  }

  // Shift down by 2px so feet + 1px ink outline plant right on y = 47 (ground contact!)
  let maxSolidY = 0;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      if ((smooth[y]?.[x] ?? '.') !== '.') {
        maxSolidY = y;
      }
    }
  }
  const shiftY = Math.max(0, Math.min(3, outH - 2 - maxSolidY));

  // Compute body centroid & extents in 48x48 space for smooth Wind Waker 3D dome normals
  let minX = outW;
  let maxX = -1;
  let minY = outH;
  let maxY = -1;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const ch = smooth[y]?.[x] ?? '.';
      if (ch === '2' || ch === '3' || ch === '4' || ch === '5') {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const cx = minX <= maxX ? (minX + maxX) * 0.5 : 23.5;
  const cy = minY <= maxY ? (minY + maxY) * 0.5 : 30.0;
  const rx = Math.max(7, (maxX - minX) * 0.5 + 3);
  const ry = Math.max(7, (maxY - minY) * 0.5 + 3);

  const p = new PixelPainter(outW, outH);

  // Paint smoothed 48x48 interior gouache + smooth 3D dome normals (A = 255)
  for (let y = 0; y < outH; y++) {
    const dy = y + shiftY;
    if (dy < 0 || dy >= outH) continue;
    for (let x = 0; x < outW; x++) {
      const ch = smooth[y]?.[x] ?? '.';
      if (ch === '.') continue;
      const rgb = MICROBOMBER_MOUSE_PALETTE[ch];
      if (!rgb) continue;

      const u = Math.max(-1, Math.min(1, (x - cx) / rx));
      const v = Math.max(-1, Math.min(1, (y - cy) / ry));
      const nx = u * 0.72;
      const ny = -v * 0.65 + 0.22;
      const nz = Math.sqrt(Math.max(0.18, 1 - nx * nx - Math.min(0.8, ny * ny)));
      p.pset(x, dy, rgb, nx, ny, nz);
    }
  }

  // Paint thin 1px internal cel creases (ear/brow/paw separators) in crisp sepia ink (A = 0)
  for (let i = 0; i < creaseCoords.length; i++) {
    const cr = creaseCoords[i];
    if (!cr) continue;
    const cx0 = cr.gx * 3 + 1;
    const cy0 = cr.gy * 3 + 1 + shiftY;
    p.psetInk(cx0, cy0, C.ink);
    // Connect horizontally if adjacent crease exists to keep lines continuous
    if (rawAt(cr.gx + 1, cr.gy) === '6') {
      p.psetInk(cx0 + 1, cy0, C.ink);
      p.psetInk(cx0 + 2, cy0, C.ink);
    }
    if (rawAt(cr.gx, cr.gy + 1) === '6') {
      p.psetInk(cx0, cy0 + 1, C.ink);
      p.psetInk(cx0, cy0 + 2, C.ink);
    }
  }

  // Paint crisp 2x3 expressive eyes with 1px white specular glint (A = 0)
  for (let i = 0; i < eyeCoords.length; i++) {
    const eye = eyeCoords[i];
    if (!eye) continue;
    const ex = eye.gx * 3 + 1;
    const ey = eye.gy * 3 + shiftY;
    p.rect(ex, ey, 2, 3, C.ink, 0, 0, 1, 0);
    p.psetEmissive(ex, ey, C.sparkWhite);
  }

  // Native 1px crisp Wind Waker espresso-ink outer outline around the smooth 48x48 silhouette!
  p.outlineInk();

  // Paint crisp glowing tail-tip spark (diamond star, emissive A = 0) on top
  for (let i = 0; i < sparkCoords.length; i++) {
    const sp = sparkCoords[i];
    if (!sp) continue;
    const sx = sp.gx * 3 + 1;
    const sy = sp.gy * 3 + 1 + shiftY;
    const core = sp.hot ? C.sparkWhite : C.goldHi;
    const halo = sp.hot ? C.goldHi : C.orange;
    p.psetEmissive(sx, sy, core);
    p.psetEmissive(sx - 1, sy, halo);
    p.psetEmissive(sx + 1, sy, halo);
    p.psetEmissive(sx, sy - 1, halo);
    p.psetEmissive(sx, sy + 1, halo);
  }

  return p.toBuf();
}

function buildSneakSouthIdleFrames(): [PixelBuf, PixelBuf] {
  return [
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '..66......66....',
      '..626....626.1..',
      '..6226666226.4..',
      '...66333366..4..',
      '...63333336..4..',
      '...63633636.4...',
      '....632236..4...',
      '...63255236.4...',
      '...635555364....',
      '....6333364.....',
      '...626..626.....',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '..66......66....',
      '..626....626.5..',
      '..6226666226.4..',
      '...66333366..4..',
      '...63333336..4..',
      '...63433436.4...',
      '....632236..4...',
      '...63255236.4...',
      '...635555364....',
      '....6333364.....',
      '...626..626.....',
    ]),
  ];
}

function buildSneakSouthGallopFrames(): [PixelBuf, PixelBuf, PixelBuf, PixelBuf] {
  return [
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.......1........',
      '.......4........',
      '.....664666.....',
      '...6663333666...',
      '...6263333626...',
      '...6226666226...',
      '....66333366....',
      '....63633636....',
      '.....632236.....',
      '....626..66.....',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.......5........',
      '.......4........',
      '.....664666.....',
      '...6663333666...',
      '...6263333626...',
      '...6226666226...',
      '....66333366....',
      '....63633636....',
      '.....632236.....',
      '.....62..26.....',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.......1........',
      '.......4........',
      '.....664666.....',
      '...6663333666...',
      '...6263333626...',
      '...6226666226...',
      '....66333366....',
      '....63633636....',
      '.....632236.....',
      '.....66..626....',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.......1........',
      '.......4........',
      '.....664666.....',
      '...6663333666...',
      '...6263333626...',
      '...6226666226...',
      '....66333366....',
      '....63633636....',
      '.....632236.....',
      '.....626626.....',
    ]),
  ];
}

function buildSneakNorthIdleFrames(): [PixelBuf, PixelBuf] {
  return [
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '..66......66....',
      '..626....626....',
      '..6226666226....',
      '...66333366.....',
      '...63333336.1...',
      '...63333336.4...',
      '....633336..4...',
      '...63333336.4...',
      '...633333364....',
      '....6333364.....',
      '...626..626.....',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '..66......66....',
      '..626....626....',
      '..6226666226....',
      '...66333366.....',
      '...63333336.5...',
      '...63333336.4...',
      '....633336..4...',
      '...63333336.4...',
      '...633333364....',
      '....6333364.....',
      '...626..626.....',
    ]),
  ];
}

function buildSneakNorthGallopFrames(): [PixelBuf, PixelBuf, PixelBuf, PixelBuf] {
  return [
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '....66....66....',
      '...6226..6226...',
      '...6666666666...',
      '....63333336....',
      '...6333333336...',
      '...6333133336...',
      '...6333433336...',
      '....63343336....',
      '....626..66.....',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '....66....66....',
      '...6226..6226...',
      '...6666666666...',
      '....63333336....',
      '...6333333336...',
      '...6333533336...',
      '...6333433336...',
      '....66266266....',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '....66....66....',
      '...6226..6226...',
      '...6666666666...',
      '....63333336....',
      '...6333333336...',
      '...6333133336...',
      '...6333433336...',
      '....63343336....',
      '....66..626.....',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '....66....66....',
      '...6226..6226...',
      '...6666666666...',
      '....63333336....',
      '...6333333336...',
      '...6333133336...',
      '...6333433336...',
      '....62666626....',
    ]),
  ];
}

function buildSneakEastIdleFrames(): [PixelBuf, PixelBuf] {
  return [
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '....666.........',
      '...62226........',
      '...6222666......',
      '...66263336.....',
      '....66333636....',
      '....633333326...',
      '.....6333366....',
      '..1..633556.....',
      '..4.6333526.....',
      '...4633356......',
      '.....62.26......',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '....666.........',
      '...62226........',
      '...6222666......',
      '...66263336.....',
      '....66333636....',
      '....633333326...',
      '.....6333366....',
      '..5..633556.....',
      '..4.6333526.....',
      '...4633356......',
      '.....62.26......',
    ]),
  ];
}

function buildSneakEastGallopFrames(): [PixelBuf, PixelBuf, PixelBuf, PixelBuf] {
  return [
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.........66.....',
      '........6226....',
      '1...666662266...',
      '4..63333333336..',
      '.4633333333636..',
      '..6333333333326.',
      '..63555553366...',
      '.626.....626....',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.........66.....',
      '........6226....',
      '1...666662266...',
      '4..63333333336..',
      '.4633333333636..',
      '..6333333333326.',
      '...635555366....',
      '...6266626......',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.........66.....',
      '........6226....',
      '5...666662266...',
      '4..63333333336..',
      '.4633333333636..',
      '..6333333333326.',
      '..63555553366...',
      '626.......626...',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.........66.....',
      '........6226....',
      '1...666662266...',
      '4..63333333336..',
      '.4633333333636..',
      '..6333333333326.',
      '...635555366....',
      '....626626......',
    ]),
  ];
}

function buildSneakRollFrames(): [PixelBuf, PixelBuf] {
  return [
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.....66.........',
      '....6226666.....',
      '....62633336....',
      '....663333336...',
      '...6333553336...',
      '...6335553346...',
      '...6333533346...',
      '....63333346....',
      '.....66666641...',
    ]),
    rasterizeMicrobomberMouse([
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '...14666666.....',
      '....64333336....',
      '...6433353336...',
      '...6433555336...',
      '...6333553336...',
      '...633333366....',
      '....63333626....',
      '.....6666226....',
      '.........66.....',
    ]),
  ];
}

// ============================================================================
// 2. Woodland Trees (size 4: 72x84, size 3: 54x66, size 2: 42x50, variants 0..2)
//    & Thicket Crowns (36x32, variants 0..2) — Pure Flat Gouache + 3D Puff Normals
// ============================================================================

function buildTreeSpriteBuf(size: number, variant: number): PixelBuf {
  const w = size >= 4 ? 72 : size === 3 ? 54 : 42;
  const h = size >= 4 ? 84 : size === 3 ? 66 : 50;
  const p = new PixelPainter(w, h);

  const pal =
    variant === 2
      ? { topLeaf: C.pineHi, lowerLeaf: C.pineMid, bark: C.woodDark }
      : variant === 1
        ? { topLeaf: C.leafHi, lowerLeaf: C.leafMid, bark: C.woodMid }
        : { topLeaf: C.limeHi, lowerLeaf: C.leafMid, bark: C.woodMid };

  const cx = Math.floor(w / 2);
  const trunkTop = Math.floor(h * 0.5);
  const trunkHalfW = size >= 4 ? 7.5 : size === 3 ? 5.5 : 4.2;
  const rootFlare = size >= 4 ? 9.0 : size === 3 ? 6.5 : 4.5;

  // Smooth cylindrical gnarly trunk with flared roots down to y = h - 2 (outlineInk lands on h - 1)
  for (let y = trunkTop; y <= h - 2; y++) {
    const t = (y - trunkTop) / Math.max(1, h - 2 - trunkTop);
    const flare = t * t * rootFlare;
    const hw = trunkHalfW + flare;
    const x0 = Math.max(1, Math.floor(cx - hw));
    const x1 = Math.min(w - 2, Math.ceil(cx + hw));
    for (let x = x0; x <= x1; x++) {
      // Clean graphic root-cleft arch at very bottom
      if (t > 0.84 && Math.abs(x - (cx - 2)) <= 1.2) continue;
      if (size >= 4 && t > 0.86 && Math.abs(x - (cx + 4)) <= 1.1) continue;
      const nx = Math.max(-0.92, Math.min(0.92, ((x - cx) / hw) * 0.85));
      const ny = 0.12 - t * 0.08;
      const lz = Math.sqrt(Math.max(0.1, 1 - nx * nx - ny * ny));
      p.pset(x, y, pal.bark, nx, ny, lz);
    }
  }

  // Iconic Wind Waker graphic sepia-ink bark grain lines (A = 0!)
  p.line(cx - trunkHalfW * 0.35, trunkTop + 4, cx - trunkHalfW * 0.55, h - 5, 0.65, C.ink, 'ink');
  p.line(cx + trunkHalfW * 0.4, trunkTop + 6, cx + trunkHalfW * 0.65, h - 6, 0.65, C.ink, 'ink');

  // Ancient dark hollow on size 4 oak (A = 0 dark void!)
  if (size >= 4) {
    p.ellipsoid(cx + 1.5, h - 15, 3.4, 4.8, C.ink, 0, 0);
  }

  // Overall canopy crown dome anchor for 35% global dome normal blend
  const domeCx = cx;
  const domeCy = h * 0.3;
  const domeR = w * 0.44;

  if (variant === 2) {
    // Sculpted tiered pine-briar boughs: each tier is flat gouache with puffed 3D lobe normals
    const tiers = size >= 4 ? 4 : 3;
    for (let i = tiers - 1; i >= 0; i--) {
      const ty = h * (0.16 + i * 0.125);
      const rx = w * (0.21 + i * 0.075);
      const ry = h * (0.11 + i * 0.018);
      const col = i <= 1 ? pal.topLeaf : pal.lowerLeaf;
      p.foliageLobe(cx - rx * 0.38, ty + 1.5, rx * 0.68, ry * 0.88, col, domeCx, domeCy, domeR, i);
      p.foliageLobe(
        cx + rx * 0.38,
        ty + 1.5,
        rx * 0.68,
        ry * 0.88,
        col,
        domeCx,
        domeCy,
        domeR,
        i + 2,
      );
      p.foliageLobe(cx, ty, rx * 0.78, ry, col, domeCx, domeCy, domeR, i + 4);
    }
  } else {
    // Lush multi-lobed Wind Waker deciduous canopy: lower/outer puffs + upper sunlit crown puffs
    const phaseBase = size * 1.9 + variant * 2.7;
    p.foliageLobe(
      cx - w * 0.21,
      h * 0.39,
      w * 0.24,
      h * 0.17,
      pal.lowerLeaf,
      domeCx,
      domeCy,
      domeR,
      phaseBase + 0.5,
    );
    p.foliageLobe(
      cx + w * 0.21,
      h * 0.4,
      w * 0.24,
      h * 0.17,
      pal.lowerLeaf,
      domeCx,
      domeCy,
      domeR,
      phaseBase + 1.4,
    );
    p.foliageLobe(
      cx,
      h * 0.43,
      w * 0.29,
      h * 0.155,
      pal.lowerLeaf,
      domeCx,
      domeCy,
      domeR,
      phaseBase + 2.3,
    );
    p.foliageLobe(
      cx - w * 0.13,
      h * 0.25,
      w * 0.26,
      h * 0.18,
      pal.topLeaf,
      domeCx,
      domeCy,
      domeR,
      phaseBase + 3.1,
    );
    p.foliageLobe(
      cx + w * 0.13,
      h * 0.27,
      w * 0.25,
      h * 0.17,
      pal.topLeaf,
      domeCx,
      domeCy,
      domeR,
      phaseBase + 4.0,
    );
    p.foliageLobe(
      cx - 1,
      h * 0.165,
      w * 0.23,
      h * 0.145,
      pal.topLeaf,
      domeCx,
      domeCy,
      domeR,
      phaseBase + 5.2,
    );
  }

  // Variant 1: crisp flat pastel woodland blossoms nestled on outer puffs
  if (variant === 1) {
    const count = size >= 4 ? 7 : size === 3 ? 5 : 4;
    for (let i = 0; i < count; i++) {
      const bx = cx + Math.round(Math.sin(i * 2.2 + size) * (w * 0.25));
      const by = Math.round(h * 0.17 + ((i * 11) % Math.max(6, Math.floor(h * 0.26))));
      if (p.isOpaque(bx, by)) {
        const petalCol = i % 2 === 0 ? C.coralHi : C.butterHi;
        p.ellipsoid(bx, by, 1.8, 1.8, petalCol, 0.35);
        p.pset(bx, by, C.goldHi, 0, 0.5, 0.86);
      }
    }
  }

  p.outlineInk();
  return p.toBuf();
}

function buildThicketCrownBuf(variant: number): PixelBuf {
  const w = 36;
  const h = 32;
  const p = new PixelPainter(w, h);
  const lower = variant === 2 ? C.pineMid : C.leafMid;
  const upper = variant === 2 ? C.pineHi : variant === 1 ? C.leafHi : C.limeHi;
  const dCx = 18;
  const dCy = 15.5;
  const dR = 15.5;
  p.foliageLobe(11.5, 18.5, 9.5, 8.2, lower, dCx, dCy, dR, variant * 1.7);
  p.foliageLobe(24.5, 18.5, 9.5, 8.2, lower, dCx, dCy, dR, variant * 1.7 + 1.3);
  p.foliageLobe(18.0, 13.0, 11.5, 9.5, upper, dCx, dCy, dR, variant * 1.7 + 2.6);
  p.outlineInk();
  return p.toBuf();
}

// ============================================================================
// 3. The 5 Brambles Wardens (2-frame idle animations, flat gouache + 3D normals)
// ============================================================================

function buildWatcherOwl(): [PixelBuf, PixelBuf] {
  const w = 42;
  const h = 48;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 21;

    // Timber perch post planted down to y = 46 (outlineInk lands on 47)
    p.cylinderV(cx, 32, 46, 5.5, 6.2, C.woodMid, 0.12);
    p.line(cx - 2, 34, cx - 2, 45, 0.6, C.ink, 'ink');
    p.cylinderH(cx - 9, cx + 9, 31.5, 2.2, C.hemp);

    // Plump tawny owl body & folded wings
    const bodyY = alt ? 21 : 22.5;
    p.ellipsoid(cx - 9, bodyY + 1, 4.0, 7.5, C.woodDark, 0.08);
    p.ellipsoid(cx + 9, bodyY + 1, 4.0, 7.5, C.woodDark, 0.08);
    p.ellipsoid(cx, bodyY, 11.2, 9.8, C.woodMid, 0.15);

    // Flat cream breast shield with 3 graphic Wind Waker feather chevrons
    p.ellipsoid(cx, bodyY + 2.5, 6.8, 6.2, C.cream, 0.2);
    p.beveledBox(cx - 3, bodyY + 1, 2, 1, C.woodMid, 1);
    p.beveledBox(cx + 2, bodyY + 1, 2, 1, C.woodMid, 1);
    p.beveledBox(cx - 1, bodyY + 4, 2, 1, C.woodMid, 1);

    // Domed owl head & swept horned ear plumes
    const headY = alt ? 12 : 13.5;
    const earLift = alt ? 0 : 1.5;
    p.line(cx - 6, headY - 3, cx - 12, 3 + earLift, 2.1, C.barkDark, 'lit', -0.45, 0.45, 0.77);
    p.line(cx + 6, headY - 3, cx + 12, 3 + earLift, 2.1, C.barkDark, 'lit', 0.45, 0.45, 0.77);
    p.ellipsoid(cx, headY, 10.5, 7.8, C.fawnShade, 0.2);

    // Bold golden spectacles, dark INK pupils (A = 0), emissive glints & hooked beak
    p.ellipsoid(cx - 5.0, headY, 4.4, 4.2, C.gold, 0.28);
    p.ellipsoid(cx + 5.0, headY, 4.4, 4.2, C.gold, 0.28);
    p.rect(cx - 1, headY - 0.5, 3, 1.5, C.goldHi, 0, 0.35, 0.94);
    p.ellipsoid(cx - 5.0, headY, 2.6, 2.6, C.goldHi, 0.35);
    p.ellipsoid(cx + 5.0, headY, 2.6, 2.6, C.goldHi, 0.35);
    p.ellipsoid(cx - 4.5, headY, 1.4, 1.5, C.ink, 0, 0);
    p.ellipsoid(cx + 4.5, headY, 1.4, 1.5, C.ink, 0, 0);
    p.psetEmissive(alt ? cx - 6 : cx - 5, headY - 1, C.sparkWhite);
    p.psetEmissive(alt ? cx + 3 : cx + 4, headY - 1, C.sparkWhite);
    p.cylinderV(cx, headY + 2.5, headY + 6.5, 2.0, 0.7, C.orange, 0.2);

    // Golden talons gripping perch
    p.cylinderV(cx - 5, 29.5, 32.5, 1.4, 1.1, C.gold, 0.2);
    p.cylinderV(cx + 5, 29.5, 32.5, 1.4, 1.1, C.gold, 0.2);

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildGatekeeperBeetle(): [PixelBuf, PixelBuf] {
  const w = 44;
  const h = 42;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 22;
    const legShift = alt ? 1.5 : 0;

    // 6 jointed iron-bronze legs down to y = 40 (outlineInk lands on 41)
    for (let i = 0; i < 3; i++) {
      const ly = 24 + i * 5.5;
      const shift = (i % 2) * legShift;
      p.cylinderH(5 + shift, 12, ly, 1.6, C.darkIron);
      p.cylinderV(4.5 + shift * 0.5, ly, Math.min(40, ly + 5), 1.5, 1.2, C.bronze, 0.15);
      p.cylinderH(32, 39 - shift, ly, 1.6, C.darkIron);
      p.cylinderV(39.5 - shift * 0.5, ly, Math.min(40, ly + 5), 1.5, 1.2, C.bronze, 0.15);
    }

    // Broad domed brass carapace (pure flat brass & bronze rim + smooth 3D dome normal!)
    p.ellipsoid(cx, 21.5, 14.8, 12.2, C.bronze, 0.15);
    p.ellipsoid(cx, 20.0, 13.0, 10.6, C.gold, 0.24);
    // Wing-case center seam (A = 0 ink groove) & flat golden rivets
    p.line(cx, 10, cx, 30, 0.65, C.ink, 'ink');
    p.ellipsoid(cx - 4.5, 15, 1.2, 1.2, C.goldHi, 0.45);
    p.ellipsoid(cx + 4.5, 15, 1.2, 1.2, C.goldHi, 0.45);
    p.ellipsoid(cx - 4.5, 24, 1.2, 1.2, C.goldHi, 0.45);
    p.ellipsoid(cx + 4.5, 24, 1.2, 1.2, C.goldHi, 0.45);

    // Armored slate-iron head, ruby eyes & animated golden pincer mandibles at y = 31..40
    p.ellipsoid(cx, 32, 9.5, 5.0, C.darkIron, 0.15);
    p.psetEmissive(cx - 5.5, 32, C.ruby);
    p.psetEmissive(cx + 5.5, 32, C.ruby);
    const pinch = alt ? 1.5 : 0;
    p.cylinderV(cx - 7.5 + pinch, 34.5, 40, 2.2, 1.2, C.goldHi, 0.25);
    p.cylinderV(cx + 7.5 - pinch, 34.5, 40, 2.2, 1.2, C.goldHi, 0.25);

    // Proud central rhino horn at crown
    p.cylinderV(cx, 3, 11, 1.1, 2.6, C.goldHi, 0.3);

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildChargerBoar(): [PixelBuf, PixelBuf] {
  const w = 48;
  const h = 44;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 25;
    const heave = alt ? -1.5 : 0;

    // Cloven dark hooves planted on y = 36..42 (outlineInk lands on 43)
    p.cylinderV(13, 35, 42, 2.2, 1.8, C.barkDark, 0.1);
    p.cylinderV(20, 36, 42, 2.2, 1.8, C.barkDark, 0.1);
    p.cylinderV(28, 36, 42, 2.2, 1.8, C.barkDark, 0.1);
    p.cylinderV(35, 35, 42, 2.2, 1.8, C.barkDark, 0.1);

    // Muscular russet-cedar briar body (flat gouache + smooth 3D ellipsoid normal)
    p.ellipsoid(cx, 23.5 + heave, 16.2, 12.2, C.woodMid, 0.18);
    // Spiky dark dorsal briar mane
    for (let x = 13; x <= 36; x += 4) {
      p.cylinderV(x, 7.5 + heave + (x % 2), 13 + heave, 0.8, 2.0, C.barkDark, 0.35);
    }

    // Lowered charging head facing front-left
    p.ellipsoid(16, 26.5, 9.8, 8.2, C.woodDark, 0.16);
    // Flat peach snout with dark INK nostrils (A = 0)
    p.ellipsoid(10, 29.5, 4.8, 3.8, C.pink, 0.22);
    p.psetInk(8.5, 29.5, C.ink);
    p.psetInk(11.5, 29.5, C.ink);

    // Fierce glowing amber eyes (emissive A = 0)
    p.ellipsoid(13.5, 24, 1.6, 1.4, C.goldHi, 0.3, 0);
    p.ellipsoid(20.5, 24, 1.6, 1.4, C.goldHi, 0.3, 0);

    // Curved ivory tusks
    p.cylinderV(5.0, 25.5, 31, 1.0, 1.8, C.white, 0.35);
    p.cylinderV(18.5, 28.5, 34, 1.0, 1.8, C.white, 0.35);

    if (alt) {
      // Snort steam puff
      p.ellipsoid(4.0, 33.5, 2.2, 1.8, C.white, 0.4);
    }

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildDozingToad(): [PixelBuf, PixelBuf] {
  const w = 44;
  const h = 44;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 21;

    // Webbed front feet planted at y = 40..42 (outlineInk lands on 43)
    p.ellipsoid(11, 40.5, 5.2, 2.2, C.leafDark, 0.28);
    p.ellipsoid(31, 40.5, 5.2, 2.2, C.leafDark, 0.28);

    // Squat olive-sage mossy toad body (pure flat gouache + wide 3D dome normal)
    p.ellipsoid(cx, 29.5, 16.8, 11.8, C.leafMid, 0.2);

    // Cream vocal throat sac (puffs between frame 0 and 1!)
    p.ellipsoid(cx, 32.5, alt ? 11.2 : 9.5, alt ? 6.6 : 5.4, C.cream, 0.22);

    // Bulging sleeping eye domes with closed sepia-INK lids (A = 0)
    p.ellipsoid(cx - 7.5, 19.0, 4.8, 4.2, C.limeHi, 0.28);
    p.ellipsoid(cx + 7.5, 19.0, 4.8, 4.2, C.limeHi, 0.28);
    p.line(cx - 10.5, 19.5, cx - 4.5, 19.5, 0.7, C.ink, 'ink');
    p.line(cx + 4.5, 19.5, cx + 10.5, 19.5, 0.7, C.ink, 'ink');

    // Individual 3D warty moss bumps on back
    p.ellipsoid(cx - 9.5, 28, 2.6, 2.2, C.limeHi, 0.3);
    p.ellipsoid(cx + 9.5, 27, 2.8, 2.2, C.limeHi, 0.3);
    p.ellipsoid(cx, 23.5, 2.8, 2.0, C.limeHi, 0.3);

    // Rising airy aqua sleep bubble on upper right!
    const bx = alt ? 34 : 31.5;
    const by = alt ? 8 : 12;
    const br = alt ? 5.2 : 4.0;
    p.ellipsoid(bx, by, br, br, C.cyanHi, 0.25);
    p.psetEmissive(bx - 1.5, by - 1.5, C.white);

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildShellTortoise(): [PixelBuf, PixelBuf] {
  const w = 48;
  const h = 42;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const cx = 25;

    // Sturdy mossy flipper-legs planted down to y = 40 (outlineInk lands on 41)
    p.ellipsoid(13.5, 38.0, 4.8, 2.8, C.leafDark, 0.22);
    p.ellipsoid(36.0, 38.0, 4.8, 2.8, C.leafDark, 0.22);
    p.ellipsoid(21.0, 39.0, 4.2, 2.2, C.leafMid, 0.22);
    p.ellipsoid(30.0, 39.0, 4.2, 2.2, C.leafMid, 0.22);

    // Wide rounded slate-iron lower shell rim with brass rivets
    p.ellipsoid(cx, 25.5, 18.0, 10.8, C.iron, 0.16);
    for (let x = 12; x <= 38; x += 6) {
      p.ellipsoid(x, 30, 1.3, 1.3, C.goldHi, 0.4);
    }

    // Flat-topped hexagonal travertine ferry deck (upward-tilted normal!)
    p.ellipsoid(cx, 18.5, 15.2, 7.2, C.stoneHi, 0.65);
    p.flatStoneMasonry(cx - 11, 14, 22, 9, C.stoneHi, C.stoneMid, C.stoneDark, 0, 0.78, 0.62);

    // Gentle tortoise head peeking out on left
    const hy = alt ? 25.5 : 27.0;
    p.ellipsoid(6.5, hy, 4.8, 4.2, C.leafHi, 0.22);
    p.psetInk(5.0, hy - 1, C.ink);

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

// ============================================================================
// 4. Curios, Lost Beads, Clockwork Dormouse & Gag Props
// ============================================================================

function buildCurioSprite(): [PixelBuf, PixelBuf] {
  const w = 28;
  const h = 32;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    // Beveled travertine plinth planted down to y = 30 (outlineInk lands on 31)
    p.beveledBox(4, 24, 20, 7, C.stoneMid, 2);
    // Crimson velvet cushion
    p.ellipsoid(14, 21.5, 9.2, 3.8, C.ruby, 0.25);
    // Gleaming brass & silver pocketwatch heirloom
    p.ellipsoid(14, 13.0, 6.6, 6.6, C.gold, 0.22);
    p.ellipsoid(14, 13.0, 4.4, 4.4, C.silver, 0.28);
    p.cylinderV(14, 4.5, 6.5, 1.6, 1.2, C.goldHi, 0.35);
    p.line(14, 10, 14, 13, 0.6, C.ink, 'ink');
    p.line(14, 13, 16.5, 13, 0.6, C.ink, 'ink');
    p.psetEmissive(alt ? 11.5 : 15.5, alt ? 10.5 : 11.5, C.sparkWhite);
    if (alt) {
      p.psetEmissive(21, 6, C.sparkWhite);
      p.psetEmissive(20, 7, C.goldHi);
      p.psetEmissive(22, 7, C.goldHi);
    }
    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildLostBeadSprite(): [PixelBuf, PixelBuf] {
  const w = 26;
  const h = 30;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    // Mossy stone ground socket planted at y = 25..28 (outlineInk lands on 29)
    p.ellipsoid(13, 26.8, 7.8, 2.4, C.stoneMid, 0.35);
    p.ellipsoid(13, 25.8, 4.8, 1.5, C.stoneDark, 0.2);

    // Hovering faceted lagoon-aqua crystal bead
    const cy = alt ? 11.5 : 13.5;
    const r = 7;
    for (let dy = -r; dy <= r; dy++) {
      const hw = r - Math.abs(dy);
      for (let dx = -hw; dx <= hw; dx++) {
        const nx = (dx / r) * 0.78;
        const ny = (-dy / r) * 0.78 + 0.18;
        const lz = Math.sqrt(Math.max(0.15, 1 - Math.min(0.88, nx * nx + ny * ny)));
        const col = Math.abs(dx) + Math.abs(dy) <= 3 ? C.cyanHi : C.cyan;
        p.pset(13 + dx, cy + dy, col, nx, ny, lz);
      }
    }
    // Live golden-white inner bead gleam (A = 0)
    p.ellipsoid(13, cy, 2.0, 2.0, C.goldHi, 0.3, 0);
    p.psetEmissive(11.5, cy - 2, C.sparkWhite);
    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildClockworkDormouse(): [PixelBuf, PixelBuf] {
  const w = 28;
  const h = 30;
  const make = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    // Little bronze clockwork wheels planted at y = 26..28 (outlineInk lands on 29)
    p.ellipsoid(9.5, 26.8, 2.6, 2.2, C.bronze, 0.2);
    p.ellipsoid(18.5, 26.8, 2.6, 2.2, C.bronze, 0.2);

    // Rotating brass wind-up key on back
    p.cylinderV(11, 10, 16, 1.0, 1.0, C.gold, 0.2);
    if (!alt) {
      p.ellipsoid(9.0, 9.0, 2.4, 2.0, C.goldHi, 0.3);
      p.ellipsoid(13.0, 9.0, 2.4, 2.0, C.goldHi, 0.3);
    } else {
      p.cylinderV(11, 7.5, 11.0, 1.6, 1.6, C.goldHi, 0.3);
    }

    // Curled bronze spring tail on left
    p.line(6, 22, 3, 18, 1.0, C.bronze, 'lit', -0.5, 0.3, 0.8);

    // Plump polished-brass dormouse body & head facing right
    p.ellipsoid(13.5, 21.5, 7.8, 5.2, C.gold, 0.22);
    p.ellipsoid(20.0, 19.5, 4.8, 4.2, C.goldHi, 0.25);
    // Round brass/pink ear, dark INK eye (A = 0), and pink nose
    p.ellipsoid(18.5, 14.8, 2.6, 2.6, C.goldHi, 0.28);
    p.ellipsoid(18.5, 15.0, 1.4, 1.4, C.pink, 0.25);
    p.psetInk(21.5, 18.5, C.ink);
    p.ellipsoid(24.5, 20.2, 1.3, 1.1, C.pink, 0.3);

    p.outlineInk();
    return p.toBuf();
  };
  return [make(false), make(true)];
}

function buildTrainingDummyGag(): PixelBuf {
  const w = 30;
  const h = 36;
  const p = new PixelPainter(w, h);
  const cx = 15;
  // Wooden stake post & straw base planted down to y = 34 (outlineInk lands on 35)
  p.cylinderV(cx, 23, 34, 2.2, 2.4, C.woodMid, 0.12);
  p.ellipsoid(cx, 33.5, 6.8, 1.8, C.woodDark, 0.35);
  // Crossbar arms
  p.cylinderH(3, 27, 15.5, 2.0, C.hemp);
  // Burlap dummy torso with crisp flat ruby/white target bullseye
  p.beveledBox(8, 12, 14, 13, C.hemp, 2);
  p.ellipsoid(cx, 18.5, 4.4, 4.4, C.ruby, 0.22);
  p.ellipsoid(cx, 18.5, 2.2, 2.2, C.white, 0.26);
  // Straw head & crooked steel pot helmet
  p.ellipsoid(cx, 8.5, 4.8, 4.2, C.hempHi, 0.22);
  p.beveledBox(9, 2, 12, 5, C.steel, 2);
  p.outlineInk();
  return p.toBuf();
}

// ============================================================================
// 5. Crisp 20x20 Doorway Bomb Crests (castsShadow: false, flat gouache + relief normal)
// ============================================================================

function buildBombCrests(): Record<string, PixelBuf> {
  const makeCrest = (fn: (p: PixelPainter) => void): PixelBuf => {
    const p = new PixelPainter(20, 20);
    fn(p);
    p.outlineInk();
    return p.toBuf();
  };

  return {
    bomb: makeCrest((p) => {
      p.ellipsoid(10, 11.5, 6.2, 6.2, C.darkIron, 0.25);
      p.cylinderV(10, 4.5, 6.5, 2.2, 2.2, C.steel, 0.3);
      p.line(10, 4, 13, 2.5, 0.8, C.gold, 'lit', 0.2, 0.4, 0.88);
      p.ellipsoid(14.5, 2.8, 1.8, 1.8, C.goldHi, 0.3, 0);
      p.psetEmissive(14.5, 2.8, C.sparkWhite);
    }),
    fire: makeCrest((p) => {
      p.ellipsoid(10, 12.0, 6.2, 5.8, C.ruby, 0.25);
      p.cylinderV(10, 4.0, 11.0, 1.5, 4.5, C.orange, 0.3);
      p.ellipsoid(10, 12.5, 3.6, 3.6, C.goldHi, 0.3, 0);
      p.ellipsoid(10, 13.0, 1.8, 1.8, C.sparkWhite, 0.3, 0);
    }),
    decoy: makeCrest((p) => {
      p.ellipsoid(5.5, 5.5, 3.2, 3.2, C.goldHi, 0.25);
      p.ellipsoid(5.5, 5.8, 1.8, 1.8, C.pink, 0.25);
      p.ellipsoid(14.5, 5.5, 3.2, 3.2, C.goldHi, 0.25);
      p.ellipsoid(14.5, 5.8, 1.8, 1.8, C.pink, 0.25);
      p.ellipsoid(10, 11.2, 5.6, 5.2, C.gold, 0.25);
      p.psetInk(8, 10.5, C.ink);
      p.psetInk(12, 10.5, C.ink);
      p.ellipsoid(10, 12.5, 1.4, 1.1, C.pink, 0.3);
    }),
    wind: makeCrest((p) => {
      p.ellipsoid(10, 10, 6.4, 6.4, C.cyan, 0.25);
      p.ellipsoid(10, 9.2, 4.2, 3.8, C.cyanHi, 0.3);
      p.ellipsoid(10.8, 9.8, 1.8, 1.8, C.white, 0.35);
      p.line(5, 13, 14, 13, 1.1, C.cyanHi, 'lit', 0, 0.4, 0.9);
    }),
    magnet: makeCrest((p) => {
      p.ellipsoid(10, 11.5, 6.5, 6.0, C.ruby, 0.25);
      p.clearPx(9, 8);
      p.clearPx(10, 8);
      p.clearPx(11, 8);
      p.clearPx(9, 9);
      p.clearPx(10, 9);
      p.clearPx(11, 9);
      p.clearPx(9, 10);
      p.clearPx(10, 10);
      p.clearPx(11, 10);
      p.beveledBox(4, 4, 4, 7, C.ruby, 1);
      p.beveledBox(12, 4, 4, 7, C.ruby, 1);
      p.beveledBox(4, 3, 4, 3, C.white, 1);
      p.beveledBox(12, 3, 4, 3, C.white, 1);
    }),
    ice: makeCrest((p) => {
      const r = 6;
      for (let dy = -r; dy <= r; dy++) {
        const hw = r - Math.abs(dy);
        for (let dx = -hw; dx <= hw; dx++) {
          const nx = (dx / r) * 0.6;
          const ny = (-dy / r) * 0.6 + 0.2;
          const lz = Math.sqrt(Math.max(0.2, 1 - nx * nx - ny * ny));
          p.pset(
            10 + dx,
            10 + dy,
            Math.abs(dx) + Math.abs(dy) <= 3 ? C.white : C.cyanHi,
            nx,
            ny,
            lz,
          );
        }
      }
    }),
    rock: makeCrest((p) => {
      p.ellipsoid(10, 11.0, 6.8, 5.8, C.stoneMid, 0.22);
      p.beveledBox(6, 7, 8, 5, C.stoneHi, 1);
    }),
  };
}

// ============================================================================
// 6. Ground Flora Tufts ('"', 'f', 'v', ',') — Pure Flat Gouache + Upward (0, 1, 0) Normals
// ============================================================================

function paintFloraBlade(
  p: PixelPainter,
  baseX: number,
  baseY: number,
  tipX: number,
  tipY: number,
  bendX: number,
  baseW: number,
  bodyCol: Rgb,
  tipCol: Rgb,
): void {
  const steps = Math.max(4, Math.ceil(Math.hypot(tipX - baseX, tipY - baseY) * 2.2));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const inv = 1 - t;
    const qx = inv * inv * baseX + 2 * inv * t * bendX + t * t * tipX;
    const qy = inv * baseY + t * tipY;
    const halfW = Math.max(0.45, baseW * (1 - t * 0.82));
    const col = t > 0.62 ? tipCol : bodyCol;
    const rCeil = Math.ceil(halfW);
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      if (Math.abs(dx) <= halfW) {
        p.psetFlora(Math.round(qx + dx), Math.round(qy), col);
      }
    }
  }
}

function paintFloraDisc(p: PixelPainter, cx: number, cy: number, r: number, col: Rgb): void {
  const rCeil = Math.ceil(r);
  for (let dy = -rCeil; dy <= rCeil; dy++) {
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      if (dx * dx + dy * dy <= r * r + 0.15) {
        p.psetFlora(Math.round(cx + dx), Math.round(cy + dy), col);
      }
    }
  }
}

function buildFloraSprites(): Record<string, PixelBuf> {
  const w = 24;
  const h = 22;

  const makeTallGrass = (mirror: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    const mx = (x: number): number => (mirror ? w - 1 - x : x);
    // Root tuft grounded on y = 20..21
    for (let x = 6; x <= 17; x++) {
      p.psetFlora(mx(x), 20, C.leafDark);
      if (x >= 7 && x <= 16) p.psetFlora(mx(x), 21, C.leafDark);
    }
    paintFloraBlade(p, mx(8), 20, mx(3), 7, mx(5), 1.9, C.leafMid, C.limeHi);
    paintFloraBlade(p, mx(10), 20, mx(7), 3, mx(8), 2.1, C.leafMid, C.limeHi);
    paintFloraBlade(p, mx(12), 20, mx(13), 2, mx(12), 2.2, C.leafMid, C.limeHi);
    paintFloraBlade(p, mx(14), 20, mx(18), 4, mx(16), 2.0, C.leafMid, C.limeHi);
    paintFloraBlade(p, mx(16), 20, mx(21), 9, mx(19), 1.8, C.leafMid, C.leafHi);
    return p.toBuf();
  };

  const makeFern = (alt: boolean): PixelBuf => {
    const p = new PixelPainter(w, h);
    for (let x = 7; x <= 16; x++) {
      p.psetFlora(x, 20, C.leafDark);
      if (x >= 8 && x <= 15) p.psetFlora(x, 21, C.leafDark);
    }
    const spread = alt ? 1 : 0;
    paintFloraBlade(p, 11, 20, 2, 11 + spread, 6, 2.3, C.leafMid, C.leafHi);
    paintFloraBlade(p, 12, 20, 21, 11 + spread, 17, 2.3, C.leafMid, C.leafHi);
    paintFloraBlade(p, 11, 20, 5, 5, 8, 2.4, C.leafMid, C.limeHi);
    paintFloraBlade(p, 12, 20, 18, 5, 15, 2.4, C.leafMid, C.limeHi);
    paintFloraBlade(p, 11.5, 20, 11.5, 3 + spread, 11.5, 2.2, C.leafHi, C.limeHi);
    return p.toBuf();
  };

  const makeWildflower = (petalCol: Rgb, centerCol: Rgb): PixelBuf => {
    const p = new PixelPainter(w, h);
    // Clean flat sage leaf rosette grounded on y = 20..21
    for (let x = 7; x <= 16; x++) {
      p.psetFlora(x, 20, C.leafDark);
      if (x >= 8 && x <= 15) p.psetFlora(x, 21, C.leafDark);
    }
    paintFloraBlade(p, 11, 20, 4, 13, 7, 2.1, C.leafMid, C.leafMid);
    paintFloraBlade(p, 12, 20, 19, 13, 16, 2.1, C.leafMid, C.leafMid);
    paintFloraBlade(p, 11, 20, 8, 7, 9, 1.4, C.leafMid, C.leafMid);
    paintFloraBlade(p, 12, 20, 15, 8, 14, 1.4, C.leafMid, C.leafMid);

    // Two crisp 3-petal Wind Waker pastel blossoms (100% flat gouache + (0, 1, 0) normal!)
    const drawBlossom = (bx: number, by: number): void => {
      paintFloraDisc(p, bx, by - 2.2, 2.1, petalCol);
      paintFloraDisc(p, bx - 2.1, by + 1.2, 2.1, petalCol);
      paintFloraDisc(p, bx + 2.1, by + 1.2, 2.1, petalCol);
      paintFloraDisc(p, bx, by, 1.5, centerCol);
    };
    drawBlossom(8, 7);
    drawBlossom(15.5, 9);
    return p.toBuf();
  };

  const makeDryStraw = (): PixelBuf => {
    const p = new PixelPainter(24, 18);
    for (let x = 6; x <= 17; x++) {
      p.psetFlora(x, 16, C.woodDark);
      if (x >= 7 && x <= 16) p.psetFlora(x, 17, C.woodDark);
    }
    paintFloraBlade(p, 8, 16, 4, 5, 6, 1.8, C.hemp, C.hempHi);
    paintFloraBlade(p, 11, 16, 10, 3, 10, 2.0, C.hemp, C.hempHi);
    paintFloraBlade(p, 13, 16, 15, 4, 14, 2.0, C.hemp, C.hempHi);
    paintFloraBlade(p, 16, 16, 20, 6, 18, 1.8, C.woodHi, C.hempHi);
    return p.toBuf();
  };

  return {
    tallGrassA: makeTallGrass(false),
    tallGrassB: makeTallGrass(true),
    fernA: makeFern(false),
    fernB: makeFern(true),
    flowerGold: makeWildflower(C.butterHi, C.gold),
    flowerRose: makeWildflower(C.coralHi, C.butterHi),
    flowerViolet: makeWildflower(C.violetHi, C.butterHi),
    dryStraw: makeDryStraw(),
  };
}

// ============================================================================
// 7. All 32 Interactive / Filter Tile Props (60° Camera, Flat Gouache + 3D Normals)
// ============================================================================

interface PropEntryPair {
  frames: [PixelBuf, PixelBuf];
  origW: number;
  origH: number;
}

function buildInteractiveProps(): Record<string, PropEntryPair> {
  const S = 1.5;
  const staticProp = (
    fn: (p: PixelPainter, w: number, h: number) => void,
    origW = 20,
    origH = 22,
  ): PropEntryPair => {
    const w = Math.round(origW * S);
    const h = Math.round(origH * S);
    const p = new PixelPainter(w, h);
    fn(p, w, h);
    p.outlineInk();
    const b = p.toBuf();
    return { frames: [b, b], origW, origH };
  };

  // Animated Brazier ('T': 2-frame crackling fire bowl, emissive flame core A = 0!)
  const brazier: PropEntryPair = (() => {
    const origW = 20;
    const origH = 26;
    const w = Math.round(origW * S); // 30
    const h = Math.round(origH * S); // 39
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(w, h);
      p.beveledBox(7, 31, 16, 7, C.iron, 2);
      p.cylinderV(15, 23, 32, 4.2, 4.8, C.darkIron, 0.12);
      p.ellipsoid(15, 21, 10.5, 5.2, C.iron, 0.25);
      p.ellipsoid(15, 19.5, 8.2, 3.2, C.garnet, 0.35);
      // Crackling Wind Waker cel flame (outer ruby/orange + emissive A=0 gold/white core!)
      const fy = alt ? 12 : 13.5;
      p.ellipsoid(15, fy, 6.8, 6.8, C.ruby, 0.3, 0);
      p.ellipsoid(15, fy + 0.5, 4.8, 5.2, C.orange, 0.3, 0);
      p.ellipsoid(15, 15, 3.2, 3.2, C.goldHi, 0.3, 0);
      p.ellipsoid(15, 15.5, 1.6, 1.6, C.sparkWhite, 0.3, 0);
      p.cylinderV(alt ? 14 : 15.5, 4, 9, 1.2, 2.5, C.orange, 0.3);
      p.psetEmissive(alt ? 18 : 11, 6, C.goldHi);
      p.outlineInk();
      return p.toBuf();
    };
    return { frames: [make(false), make(true)], origW, origH };
  })();

  // Animated Wind Vane ('Y': 2-frame brass weathervane)
  const windVane: PropEntryPair = (() => {
    const origW = 20;
    const origH = 28;
    const w = Math.round(origW * S); // 30
    const h = Math.round(origH * S); // 42
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(w, h);
      p.beveledBox(9, 34, 12, 7, C.stoneMid, 2);
      p.cylinderV(15, 8, 35, 1.6, 1.8, C.iron, 0.12);
      p.ellipsoid(15, 21, 5.8, 2.2, C.steel, 0.35);
      if (!alt) {
        p.cylinderH(5, 25, 10, 1.6, C.gold);
        p.beveledBox(21, 6, 4, 8, C.goldHi, 1);
        p.beveledBox(5, 7, 4, 6, C.bronze, 1);
      } else {
        p.cylinderH(8, 22, 10, 1.6, C.goldHi);
        p.beveledBox(18, 6, 3, 8, C.goldHi, 1);
        p.beveledBox(8, 7, 3, 6, C.gold, 1);
      }
      p.psetEmissive(15, 5, C.sparkWhite);
      p.outlineInk();
      return p.toBuf();
    };
    return { frames: [make(false), make(true)], origW, origH };
  })();

  // Animated Crystal Switch ('C': 2-frame pulsing orb)
  const crystalSwitch: PropEntryPair = (() => {
    const origW = 18;
    const origH = 22;
    const w = Math.round(origW * S); // 27
    const h = Math.round(origH * S); // 33
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(w, h);
      p.beveledBox(6, 22, 15, 10, C.steel, 2);
      p.ellipsoid(13.5, 13.5, 7.8, 7.8, alt ? C.redHi : C.ruby, 0.25);
      p.ellipsoid(12, 11.5, 3.2, 3.2, C.sparkWhite, 0.35, 0);
      p.outlineInk();
      return p.toBuf();
    };
    return { frames: [make(false), make(true)], origW, origH };
  })();

  // Animated Updraft Vent ('V': 2-frame rising wind swirls)
  const updraftVent: PropEntryPair = (() => {
    const origW = 18;
    const origH = 20;
    const w = Math.round(origW * S); // 27
    const h = Math.round(origH * S); // 30
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(w, h);
      p.ellipsoid(13.5, 25.5, 9.8, 3.4, C.stoneMid, 0.45);
      p.ellipsoid(13.5, 25.5, 6.5, 2.2, C.darkIron, 0.2);
      const lift = alt ? -3 : 0;
      p.cylinderV(8, 14 + lift, 21 + lift, 1.5, 1.5, C.cyanHi, 0.3);
      p.cylinderV(13.5, 9 + lift, 18 + lift, 1.6, 1.6, C.white, 0.3);
      p.cylinderV(19, 13 + lift, 20 + lift, 1.5, 1.5, C.cyan, 0.3);
      p.outlineInk();
      return p.toBuf();
    };
    return { frames: [make(false), make(true)], origW, origH };
  })();

  // Animated Buried Tin ('Z': 2-frame glint)
  const buriedTin: PropEntryPair = (() => {
    const origW = 18;
    const origH = 18;
    const w = Math.round(origW * S); // 27
    const h = Math.round(origH * S); // 27
    const make = (alt: boolean): PixelBuf => {
      const p = new PixelPainter(w, h);
      p.ellipsoid(13.5, 22, 9.8, 3.8, C.woodMid, 0.4);
      p.ellipsoid(13.5, 20.5, 6.8, 2.5, C.hemp, 0.45);
      p.beveledBox(10, 15, 8, 6, C.gold, 2);
      if (alt) {
        p.psetEmissive(18, 12, C.sparkWhite);
        p.psetEmissive(17, 13, C.goldHi);
        p.psetEmissive(19, 13, C.goldHi);
      }
      p.outlineInk();
      return p.toBuf();
    };
    return { frames: [make(false), make(true)], origW, origH };
  })();

  // Villager Clockwork Key ('K': clean flat brass key upright in ground)
  const villagerKey: PropEntryPair = staticProp(
    (p, w, h) => {
      const cx = Math.floor(w / 2);
      p.ellipsoid(cx, 10, 6.2, 5.5, C.gold, 0.25);
      p.ellipsoid(cx, 10, 2.4, 2.2, C.ink, 0, 0);
      p.cylinderV(cx, 15, h - 2, 1.8, 1.8, C.gold, 0.15);
      p.beveledBox(cx + 1, h - 11, 5, 3, C.goldHi, 1);
      p.beveledBox(cx + 1, h - 6, 5, 3, C.goldHi, 1);
    },
    18,
    18,
  );

  return {
    '&': staticProp(
      (p, w, h) => {
        const cx = Math.floor(w / 2);
        p.cylinderV(cx, 6, h - 2, 3.0, 3.4, C.woodMid, 0.12);
        p.line(cx - 1, 8, cx - 1, h - 4, 0.6, C.ink, 'ink');
        p.ellipsoid(cx, 21, 8.2, 6.5, C.hemp, 0.22);
        p.cylinderH(cx, cx + 7, 15, 1.5, C.goldHi);
      },
      20,
      26,
    ),
    '@': staticProp(
      (p, _w, h) => {
        p.cylinderV(8, 5, h - 2, 2.4, 2.8, C.woodMid, 0.12);
        p.line(8, 7, 8, h - 4, 0.55, C.ink, 'ink');
        p.cylinderH(6, 24, 6, 2.2, C.woodHi);
        p.ellipsoid(19, 18, 6.2, 7.0, C.gold, 0.2);
        p.cylinderH(13, 25, 22, 1.6, C.goldHi);
        p.psetEmissive(19, 25, C.sparkWhite);
      },
      20,
      26,
    ),
    E: staticProp(
      (p, w, h) => {
        const cx = w * 0.5;
        p.cylinderV(cx, h - 7, h - 2, 3.0, 4.0, C.woodMid, 0.1);
        p.foliageLobe(cx - 4, h * 0.56, 8.5, 7.5, C.leafMid, cx, h * 0.5, 12, 0.7);
        p.foliageLobe(cx + 4, h * 0.58, 8.5, 7.5, C.leafMid, cx, h * 0.5, 12, 1.9);
        p.foliageLobe(cx, h * 0.42, 9.8, 8.2, C.limeHi, cx, h * 0.5, 12, 3.1);
        p.ellipsoid(9, 14, 2.0, 2.0, C.ruby, 0.35);
        p.ellipsoid(19, 12, 2.0, 2.0, C.ruby, 0.35);
        p.ellipsoid(14, 19, 2.0, 2.0, C.ruby, 0.35);
        p.ellipsoid(21, 19, 2.0, 2.0, C.ruby, 0.35);
      },
      20,
      20,
    ),
    $: staticProp(
      (p, _w, h) => {
        p.cylinderV(13, 13, h - 2, 2.8, 3.2, C.bronze, 0.12);
        p.cylinderH(12, 22, 15, 2.2, C.gold);
        p.cylinderH(10, 17, 10, 1.5, C.goldHi);
        p.cylinderV(21, 16, 20, 1.5, 1.5, C.gold, 0.15);
        p.ellipsoid(21, 24, 1.8, 2.4, C.cyanHi, 0.3);
      },
      18,
      22,
    ),
    '?': staticProp(
      (p, w, h) => {
        const cx = Math.floor(w / 2);
        p.cylinderV(cx, 17, h - 2, 2.8, 3.2, C.woodMid, 0.12);
        p.line(cx - 1, 19, cx - 1, h - 4, 0.55, C.ink, 'ink');
        p.ellipsoid(cx, 12, 8.2, 8.2, C.gold, 0.25);
        p.ellipsoid(cx, 12, 5.6, 5.6, C.white, 0.3);
        p.line(cx, 7.5, cx, 12, 0.65, C.ink, 'ink');
        p.line(cx, 12, cx + 4, 12, 0.7, C.ruby, 'lit', 0, 0.35, 0.94);
      },
      18,
      24,
    ),
    T: brazier,
    Y: windVane,
    c: staticProp(
      (p, w, h) => {
        p.cylinderH(5, w - 5, h - 8, 6.2, C.woodMid);
        p.ellipsoid(8, h - 8, 3.6, 5.8, C.hempHi, 0.2);
        p.cylinderV(13, h - 14, h - 2, 1.4, 1.4, C.gold, 0.2);
      },
      18,
      18,
    ),
    l: staticProp(
      (p, w, h) => {
        p.cylinderH(4, w - 4, h - 8, 6.2, C.woodMid);
        p.line(9, h - 9, w - 6, h - 9, 0.6, C.ink, 'ink');
        p.ellipsoid(6, h - 8, 3.6, 5.8, C.hempHi, 0.2);
        p.foliageLobe(20, h - 14, 6.2, 3.4, C.limeHi, 20, h - 14, 8, 1.1);
      },
      24,
      18,
    ),
    o: staticProp(
      (p, w, h) => {
        p.ellipsoid(w * 0.5, h - 10, 12.5, 9.0, C.stoneMid, 0.22);
        p.foliageLobe(w * 0.56, h - 17, 6.2, 3.5, C.limeHi, w * 0.5, h - 13, 12, 2.1);
      },
      22,
      20,
    ),
    b: staticProp(
      (p, w, h) => {
        const cx = w * 0.5;
        p.cylinderV(cx, h - 6, h - 2, 2.5, 3.2, C.woodMid, 0.1);
        p.foliageLobe(cx - 3.5, h * 0.58, 7.2, 6.5, C.leafMid, cx, h * 0.5, 11, 0.4);
        p.foliageLobe(cx + 3.5, h * 0.58, 7.2, 6.5, C.leafMid, cx, h * 0.5, 11, 1.6);
        p.foliageLobe(cx, h * 0.42, 8.6, 7.2, C.limeHi, cx, h * 0.5, 11, 2.8);
      },
      18,
      18,
    ),
    B: staticProp(
      (p, w, h) => {
        const cx = w * 0.5;
        p.cylinderV(cx, h - 7, h - 2, 4.0, 5.0, C.barkDark, 0.1);
        p.foliageLobe(cx - 4.5, h * 0.58, 9.2, 8.2, C.woodDark, cx, h * 0.52, 13, 0.9);
        p.foliageLobe(cx + 4.5, h * 0.58, 9.2, 8.2, C.leafDark, cx, h * 0.52, 13, 2.2);
        p.foliageLobe(cx, h * 0.42, 10.2, 8.5, C.leafMid, cx, h * 0.52, 13, 3.5);
        for (let i = 0; i < 6; i++) {
          p.ellipsoid(8 + i * 3.5, 11 + ((i * 7) % 12), 1.2, 1.2, C.limeHi, 0.4);
        }
      },
      22,
      22,
    ),
    y: staticProp(
      (p, w, h) => {
        p.cylinderV(7, 8, h - 2, 2.8, 3.2, C.leafDark, 0.12);
        p.cylinderV(w - 7, 8, h - 2, 2.8, 3.2, C.leafDark, 0.12);
        p.beveledBox(10, 13, w - 20, h - 15, C.woodMid, 2);
        p.foliageLobe(w * 0.5, 9, 12.5, 5.8, C.limeHi, w * 0.5, 9, 13, 1.2);
        p.ellipsoid(w * 0.5, 9, 2.0, 2.0, C.ruby, 0.35);
      },
      22,
      24,
    ),
    '*': staticProp(
      (p, w, h) => {
        const cx = w * 0.5;
        p.ellipsoid(cx, h - 4, 7.5, 2.6, C.leafDark, 0.35);
        p.cylinderV(cx, 17, h - 3, 1.8, 2.2, C.leafMid, 0.12);
        p.ellipsoid(cx, 12, 7.6, 7.4, C.ruby, 0.22);
        p.cylinderV(cx - 3.5, 5, 9, 1.0, 1.8, C.goldHi, 0.35);
        p.cylinderV(cx + 3.5, 5, 9, 1.0, 1.8, C.goldHi, 0.35);
      },
      18,
      20,
    ),
    g: staticProp(
      (p, w, h) => {
        p.beveledBox(3, 5, w - 6, h - 7, C.iron, 2);
        for (let x = 7; x <= w - 8; x += 5) {
          p.cylinderV(x, 7, h - 4, 1.4, 1.4, C.silver, 0.15);
          p.line(x + 2, 8, x + 2, h - 5, 0.55, C.ink, 'ink');
        }
      },
      20,
      19,
    ),
    m: staticProp(
      (p, w, h) => {
        p.flatStoneMasonry(4, 7, w - 8, h - 9, C.stoneHi, C.stoneMid, C.stoneDark);
        // Dark sepia doorway void (A = 0!)
        p.ellipsoid(w * 0.5, h - 7, 5.2, 6.8, C.ink, 0, 0);
      },
      18,
      19,
    ),
    t: staticProp(
      (p, w, h) => {
        p.cylinderH(4, w - 4, h - 7, 3.2, C.woodMid);
        p.cylinderV(7.5, h - 13, h - 2, 2.2, 2.2, C.silver, 0.25);
        p.cylinderV(w - 7.5, h - 13, h - 2, 2.2, 2.2, C.silver, 0.25);
      },
      20,
      19,
    ),
    '!': staticProp(
      (p, w, h) => {
        p.ellipsoid(w * 0.5, h - 4, 9.5, 2.8, C.darkIron, 0.35);
        for (let x = 7; x <= w - 7; x += 6) {
          p.cylinderV(x, 9, h - 4, 0.6, 2.2, C.silver, 0.28);
          p.psetEmissive(x, 8, C.white);
        }
      },
      18,
      19,
    ),
    X: staticProp(
      (p, w, h) => {
        p.ellipsoid(w * 0.5, h - 4, 9.5, 2.8, C.bronze, 0.35);
        for (let x = 7; x <= w - 7; x += 6) {
          p.cylinderV(x, 10, h - 4, 0.6, 2.2, C.goldHi, 0.28);
          p.psetEmissive(x, 9, C.white);
        }
      },
      18,
      19,
    ),
    C: crystalSwitch,
    O: staticProp(
      (p, w, h) => {
        p.ellipsoid(w * 0.5, h - 5, 10.2, 4.2, C.stoneDark, 0.45);
        p.ellipsoid(w * 0.5, h - 7.5, 7.8, 3.6, C.goldHi, 0.55);
      },
      18,
      18,
    ),
    Q: staticProp(
      (p, w, h) => {
        p.beveledBox(3, h - 12, w - 6, 10, C.iron, 2);
        p.beveledBox(7, h - 10, w - 14, 6, C.gold, 2);
      },
      20,
      18,
    ),
    R: staticProp(
      (p, w, h) => {
        p.cylinderV(w * 0.5, 7, h - 2, 7.5, 8.2, C.ruby, 0.16);
        p.ellipsoid(w * 0.5, 7.5, 7.5, 3.2, C.redHi, 0.65);
      },
      20,
      21,
    ),
    U: staticProp(
      (p, w, h) => {
        p.cylinderV(w * 0.5, 7, h - 2, 7.5, 8.2, C.azure, 0.16);
        p.ellipsoid(w * 0.5, 7.5, 7.5, 3.2, C.cyanHi, 0.65);
      },
      20,
      21,
    ),
    K: villagerKey,
    M: staticProp(
      (p, w, h) => {
        p.beveledBox(4, h - 13, w - 8, 11, C.steel, 2);
        p.cylinderV(8.5, 8, h - 12, 2.2, 2.2, C.ruby, 0.2);
        p.cylinderV(w - 8.5, 8, h - 12, 2.2, 2.2, C.azure, 0.2);
      },
      18,
      18,
    ),
    J: staticProp(
      (p, w, h) => {
        p.beveledBox(5, h - 6, w - 10, 4, C.darkIron, 1);
        p.cylinderV(w * 0.5, h - 13, h - 6, 4.5, 4.5, C.silver, 0.15);
        p.beveledBox(4, h - 17, w - 8, 5, C.gold, 2);
      },
      18,
      19,
    ),
    V: updraftVent,
    S: staticProp(
      (p, w, h) => {
        const cx = w * 0.5;
        p.cylinderV(cx, 17, h - 2, 3.0, 3.4, C.darkIron, 0.12);
        p.ellipsoid(cx, 13.5, 9.2, 9.2, C.ruby, 0.24);
        p.ellipsoid(cx, 13.5, 5.2, 5.2, C.ink, 0, 0);
        p.cylinderV(cx, 6, 21, 1.4, 1.4, C.goldHi, 0.25);
        p.cylinderH(cx - 7, cx + 7, 13.5, 1.4, C.goldHi);
      },
      20,
      22,
    ),
    i: staticProp(
      (p, _w, h) => {
        p.cylinderV(7.5, 7, h - 2, 2.4, 2.8, C.woodMid, 0.12);
        p.cylinderH(9, 25, 14.5, 2.2, C.goldHi);
        p.beveledBox(21, 10, 5, 10, C.silver, 1);
      },
      20,
      22,
    ),
    z: staticProp(
      (p, w, h) => {
        const cx = w * 0.5;
        p.beveledBox(7, h - 9, w - 14, 7, C.woodDark, 2);
        p.cylinderV(cx, 6, h - 8, 3.0, 3.2, C.woodMid, 0.12);
        p.line(cx - 1, 13, cx - 1, h - 10, 0.55, C.ink, 'ink');
        p.ellipsoid(cx, 9, 6.0, 6.0, C.goldHi, 0.26);
        p.ellipsoid(cx, 9, 1.6, 1.6, C.ink, 0, 0);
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

  // 1. Sneak hero (exact microbomber pixel-art mouse: upright idle + 4-frame quadruped gallop + roll)
  const sneakSouthIdleFrames = buildSneakSouthIdleFrames();
  const sneakSouthGallop = buildSneakSouthGallopFrames();
  const sneakNorthGallop = buildSneakNorthGallopFrames();
  const sneakEastGallop = buildSneakEastGallopFrames();
  addSpec('sneak', sneakSouthIdleFrames, 1.25, 1.25, 0.42, true);
  addSpec('sneak_s_idle', sneakSouthIdleFrames, 1.25, 1.25, 0.42, true);
  addSpec('sneak_s_run', [sneakSouthGallop[0], sneakSouthGallop[1]], 1.25, 1.25, 0.42, true);
  addSpec('sneak_s_run_b', [sneakSouthGallop[2], sneakSouthGallop[3]], 1.25, 1.25, 0.42, true);
  addSpec('sneak_n_idle', buildSneakNorthIdleFrames(), 1.25, 1.25, 0.42, true);
  addSpec('sneak_n_run', [sneakNorthGallop[0], sneakNorthGallop[1]], 1.25, 1.25, 0.42, true);
  addSpec('sneak_n_run_b', [sneakNorthGallop[2], sneakNorthGallop[3]], 1.25, 1.25, 0.42, true);
  addSpec('sneak_e_idle', buildSneakEastIdleFrames(), 1.25, 1.25, 0.42, true);
  addSpec('sneak_e_run', [sneakEastGallop[0], sneakEastGallop[1]], 1.25, 1.25, 0.42, true);
  addSpec('sneak_e_run_b', [sneakEastGallop[2], sneakEastGallop[3]], 1.25, 1.25, 0.42, true);
  addSpec('sneak_roll', buildSneakRollFrames(), 1.25, 1.25, 0.42, true);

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

  // 5. Collectible & character/gag markers
  addSpec('marker_curio', buildCurioSprite(), 1.05, 1.15, 0.42, true);
  addSpec('marker_bead', buildLostBeadSprite(), 0.9, 1.1, 0.35, true);
  addSpec('marker_dormouse', buildClockworkDormouse(), 1.0, 1.1, 0.38, true);
  const gagBuf = buildTrainingDummyGag();
  addSpec('marker_gag', [gagBuf, gagBuf], 1.15, 1.35, 0.45, true);

  // 6. Bomb Crests (7 types)
  const crestMap = buildBombCrests();
  const crestEntries = Object.entries(crestMap);
  for (let i = 0; i < crestEntries.length; i++) {
    const entry = crestEntries[i];
    if (!entry) continue;
    const [bKey, buf] = entry;
    addSpec(`crest_${bKey}`, [buf, buf], 0.55, 0.55, 0, false);
  }

  // 7. Non-shadow-casting ground flora tufts (pure upward (0, 1, 0) normals!)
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

  // 8. All 32 interactive & filter tile props (castsShadow: true)
  const propMap = buildInteractiveProps();
  const propKeys = Object.keys(propMap);
  for (let i = 0; i < propKeys.length; i++) {
    const ch = propKeys[i];
    if (!ch) continue;
    const entry = propMap[ch];
    if (!entry) continue;
    const worldW = Math.round((entry.origW / 18.5) * 100) / 100;
    const worldH = Math.round((entry.origH / 18.5) * 100) / 100;
    addSpec(`prop_${ch}`, entry.frames, worldW, worldH, Math.min(0.5, worldW * 0.38), true);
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
  const totalPixels = ATLAS_WIDTH * atlasHeight;
  const rgba = new Uint8Array(totalPixels * 4);
  const normalRgba = createEmptyNormalBuf(totalPixels);

  // Blit each placed frame with identical 2px clamped border gutter on BOTH rgba and normalRgba!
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

        normalRgba[dstOff] = buf.normalRgba[srcOff] ?? INK_NORMAL[0];
        normalRgba[dstOff + 1] = buf.normalRgba[srcOff + 1] ?? INK_NORMAL[1];
        normalRgba[dstOff + 2] = buf.normalRgba[srcOff + 2] ?? INK_NORMAL[2];
        normalRgba[dstOff + 3] = buf.normalRgba[srcOff + 3] ?? 0;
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
      { u0: 0, v0: 0, u1: 1, v1: 1, pxW: 36, pxH: 36 },
      { u0: 0, v0: 0, u1: 1, v1: 1, pxW: 36, pxH: 36 },
    ],
    worldW: 1.15,
    worldH: 1.25,
    shadowRadius: 0.42,
    castsShadow: true,
  };

  const getSneakSprite = (): SpriteEntry => sprites.sneak ?? fallbackEntry;

  const getSneakAnimSprite = (key: SneakSpriteKey): SpriteEntry =>
    sprites[key] ?? sprites.sneak_s_idle ?? fallbackEntry;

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
    normalRgba,
    sprites,
    getTreeSprite,
    getThicketCrownSprite,
    getTilePropSprite,
    getMarkerSprite,
    getBombCrestSprite,
    getSneakSprite,
    getSneakAnimSprite,
  };
}
