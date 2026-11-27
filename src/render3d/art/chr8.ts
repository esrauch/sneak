/**
 * Quarter-tile (`8×8` or `16×16` `SubTile`) composer and 47-state seamless 8-neighbour
 * blob autotile resolver for flat-gouache `32×32` Wind Waker terrain tiles.
 *
 * Every tile is composed from four equal quadrants `[TL, TR, BL, BR]` (`16×16` each for
 * `32×32` tiles), with horizontal/vertical flip symmetry (`fH`, `fV`, `fHV`) so all 47
 * canonical 8-neighbour blob shapes join seamlessly without duplicate art.
 */
import type { NeighbourMask8 } from '../types';
import type { BgPaletteId } from './palette';

export type Chr8 = readonly [string, string, string, string, string, string, string, string];
export type SubTile = readonly string[];

export interface BgTile {
  quads: readonly [BgPaletteId, BgPaletteId, BgPaletteId, BgPaletteId];
  rows: readonly string[];
}

export type NeighbourMask = NeighbourMask8;

export function fH<T extends SubTile>(q: T): T {
  return q.map((r) => [...r].reverse().join('')) as unknown as T;
}

export function fV<T extends SubTile>(q: T): T {
  return [...q].reverse() as unknown as T;
}

export function fHV<T extends SubTile>(q: T): T {
  return fV(fH(q));
}

export function composeBg(
  quarters: readonly [SubTile, SubTile, SubTile, SubTile],
  quads: BgTile['quads'],
): BgTile {
  const [tl, tr, bl, br] = quarters;
  const hTop = tl.length;
  const hBot = bl.length;
  const rows: string[] = [];
  for (let y = 0; y < hTop; y++) {
    rows.push(`${tl[y] ?? ''}${tr[y] ?? ''}`);
  }
  for (let y = 0; y < hBot; y++) {
    rows.push(`${bl[y] ?? ''}${br[y] ?? ''}`);
  }
  return { quads, rows };
}

/**
 * Five `16×16` (or `8×8`) subtiles defined for the North-West quadrant (top-left)
 * generate all 47 8-neighbour blob shapes via quadrant mirroring:
 * - `full`:    both orthogonal neighbours + diagonal match
 * - `edgeH`:   North differs, West matches (horizontal top rim)
 * - `edgeV`:   West differs, North matches (vertical left rim)
 * - `outerNW`: both North and West differ (rounded outer convex corner)
 * - `innerNW`: North and West match, North-West diagonal differs (concave bend)
 */
export interface BlobKit {
  pal: BgPaletteId;
  full: SubTile;
  edgeH: SubTile;
  edgeV: SubTile;
  outerNW: SubTile;
  innerNW: SubTile;
  fullS?: SubTile;
  edgeVS?: SubTile;
  edgeS?: SubTile;
  outerSW?: SubTile;
  innerSW?: SubTile;
}

export function resolveBlobTile(kit: BlobKit, nb: NeighbourMask8): BgTile {
  const tl: SubTile =
    !nb.n && !nb.w
      ? kit.outerNW
      : !nb.n && nb.w
        ? kit.edgeH
        : nb.n && !nb.w
          ? kit.edgeV
          : !nb.nw
            ? kit.innerNW
            : kit.full;

  const tr: SubTile =
    !nb.n && !nb.e
      ? fH(kit.outerNW)
      : !nb.n && nb.e
        ? fH(kit.edgeH)
        : nb.n && !nb.e
          ? fH(kit.edgeV)
          : !nb.ne
            ? fH(kit.innerNW)
            : fH(kit.full);

  const fullS = kit.fullS ?? fV(kit.full);
  const edgeVS = kit.edgeVS ?? fV(kit.edgeV);
  const edgeS = kit.edgeS ?? fV(kit.edgeH);
  const outerSW = kit.outerSW ?? fV(kit.outerNW);
  const innerSW = kit.innerSW ?? fV(kit.innerNW);

  const bl: SubTile =
    !nb.s && !nb.w
      ? outerSW
      : !nb.s && nb.w
        ? edgeS
        : nb.s && !nb.w
          ? edgeVS
          : !nb.sw
            ? innerSW
            : fullS;

  const br: SubTile =
    !nb.s && !nb.e
      ? fH(outerSW)
      : !nb.s && nb.e
        ? fH(edgeS)
        : nb.s && !nb.e
          ? fH(edgeVS)
          : !nb.se
            ? fH(innerSW)
            : fH(fullS);

  return composeBg([tl, tr, bl, br], [kit.pal, kit.pal, kit.pal, kit.pal]);
}

export const FULL_NEIGHBOUR_MASK: NeighbourMask8 = {
  n: true,
  ne: true,
  e: true,
  se: true,
  s: true,
  sw: true,
  w: true,
  nw: true,
};

/**
 * Packs any `NeighbourMask8` into its canonical 8-bit blob key (one of exactly 47 states),
 * masking off corner diagonals unless both adjacent cardinal neighbours are present.
 */
export function canonicalBlobBits(nb?: NeighbourMask8): number {
  if (!nb) return 0xff;
  const n = nb.n ? 1 : 0;
  const e = nb.e ? 1 : 0;
  const s = nb.s ? 1 : 0;
  const w = nb.w ? 1 : 0;
  const ne = n && e && nb.ne ? 1 : 0;
  const se = s && e && nb.se ? 1 : 0;
  const sw = s && w && nb.sw ? 1 : 0;
  const nw = n && w && nb.nw ? 1 : 0;
  return n | (e << 1) | (s << 2) | (w << 3) | (ne << 4) | (se << 5) | (sw << 6) | (nw << 7);
}

export function bitsToNeighbourMask(bits: number): NeighbourMask8 {
  return {
    n: (bits & 1) !== 0,
    e: (bits & 2) !== 0,
    s: (bits & 4) !== 0,
    w: (bits & 8) !== 0,
    ne: (bits & 16) !== 0,
    se: (bits & 32) !== 0,
    sw: (bits & 64) !== 0,
    nw: (bits & 128) !== 0,
  };
}

/** The exact 47 canonical 8-bit blob keys in ascending order. */
export const CANONICAL_47_BLOB_BITS: readonly number[] = (() => {
  const out: number[] = [];
  for (let bits = 0; bits < 256; bits++) {
    const mask = bitsToNeighbourMask(bits);
    if (canonicalBlobBits(mask) === bits) {
      out.push(bits);
    }
  }
  return out;
})();
