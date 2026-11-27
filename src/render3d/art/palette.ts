/**
 * Wind Waker / Phantom Hourglass / Spirit Tracks / Ocarina of Time 3D-inspired
 * RGB555 woodland palettes & regional BiomeOwner tints for The Brambles 3D renderer.
 *
 * - Colours are 15-bit hardware RGB555 (`rgb555`, `hsl555`, `isRgb555`).
 * - Broad meadow, stone, and canopy surfaces stay high-key and airy (`L = 56%–85%`)
 *   with restrained gouache saturation (`S = 14%–45%`) and hue-shifted cool viridian
 *   or warm taupe shadows, reserving higher chroma (`S = 58%–70%`) strictly for small
 *   interactive focal points (sparks, braziers, berries, crests, crystals).
 * - `INK = hsl555(26, 22, 20)` provides a soft DS-Zelda sepia-umber outline (`L ~ 21%`)
 *   instead of harsh black.
 */
import type { BiomeOwner } from '../types';

export type Rgb = readonly [number, number, number];

/** Snap an 8-bit channel triple to the nearest RGB555 colour, expanded back to 8 bits. */
export function rgb555(r: number, g: number, b: number): Rgb {
  const q = (v: number): number => {
    const five = Math.max(0, Math.min(31, Math.round(v / 8.225)));
    return (five << 3) | (five >> 2);
  };
  return [q(r), q(g), q(b)];
}

/**
 * Convert HSL (`hDeg` in degrees, `sPct` 0..100, `lPct` 0..100) to sRGB and
 * quantize directly to 15-bit hardware RGB555.
 */
export function hsl555(hDeg: number, sPct: number, lPct: number): Rgb {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) {
    r1 = c;
    g1 = x;
  } else if (h < 120) {
    r1 = x;
    g1 = c;
  } else if (h < 180) {
    g1 = c;
    b1 = x;
  } else if (h < 240) {
    g1 = x;
    b1 = c;
  } else if (h < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return rgb555((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
}

/** Convert an 8-bit `Rgb` triple to `[hDeg (0..360), s (0..1), l (0..1)]`. */
export function rgbToHsl(c: Rgb): readonly [number, number, number] {
  const r = c[0] / 255;
  const g = c[1] / 255;
  const b = c[2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) {
    return [0, 0, l];
  }
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) {
    h = 60 * (((g - b) / d + 6) % 6);
  } else if (max === g) {
    h = 60 * ((b - r) / d + 2);
  } else {
    h = 60 * ((r - g) / d + 4);
  }
  return [h, s, l];
}

/** True if `c` is exactly representable in 15-bit RGB555. */
export function isRgb555(c: Rgb): boolean {
  const [r, g, b] = rgb555(c[0], c[1], c[2]);
  return r === c[0] && g === c[1] && b === c[2];
}

/** Warm DS-Zelda sepia-umber / deep walnut-slate outline (`L ~ 21%`, never harsh black). */
export const INK: Rgb = hsl555(26, 22, 20);
export const INK_RGB: Rgb = INK;

export function cssRgb(c: Rgb): string {
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

export const BIOME_OWNERS: readonly BiomeOwner[] = ['brambles', 'garden', 'quarry', 'shore'];

export const OBJ_PALETTE_IDS = [
  'mouse',
  'powder',
  'fire',
  'green',
  'violet',
  'spectral',
  'villager',
  'crimson',
  'oak',
  'brass',
  'jade',
  'toad',
  'boar',
  'owl',
  'tortoise',
] as const;
export type ObjPaletteId = (typeof OBJ_PALETTE_IDS)[number];

export type ObjPalette = readonly [Rgb, Rgb, Rgb, Rgb, Rgb, Rgb];

/** Sprite palettes of 6 RGB555 colours each (indices '1'..'6'; '.' is transparent). */
export const OBJ_PALETTES: Record<ObjPaletteId, ObjPalette> = {
  mouse: [
    hsl555(46, 70, 76), // 1: live fuse spark
    hsl555(354, 52, 78), // 2: soft peach-rose ears, paws, nose
    hsl555(33, 40, 70), // 3: warm sunlit fawn fur
    hsl555(28, 32, 48), // 4: cinnamon-brown shade & fuse cord
    hsl555(42, 30, 90), // 5: warm cream belly
    INK, // 6: sepia-umber ink outline
  ],
  powder: [
    hsl555(46, 35, 95), // 1: sunlit cream-white spark & specular
    hsl555(38, 70, 64), // 2: live amber-gold fuse spark
    hsl555(210, 20, 76), // 3: brushed steel collar / highlight
    hsl555(216, 22, 48), // 4: weathered slate-iron sheen
    hsl555(220, 20, 31), // 5: cast slate-iron body
    INK, // 6: ink outline
  ],
  fire: [
    hsl555(48, 45, 95), // 1: incandescent sunlit core
    hsl555(45, 70, 74), // 2: warm butter-flame yellow
    hsl555(26, 68, 58), // 3: tangerine blaze orange
    hsl555(8, 64, 54), // 4: warm vermilion-ruby
    hsl555(356, 46, 35), // 5: deep berry-ember shadow
    INK, // 6: ink outline
  ],
  green: [
    hsl555(48, 35, 94), // 1: sunlit glint
    hsl555(88, 43, 71), // 2: sunlit golden-sage tip
    hsl555(118, 37, 50), // 3: woodland clover leaf
    hsl555(150, 32, 33), // 4: cool viridian canopy moss
    hsl555(8, 62, 55), // 5: warm berry / eye focal accent
    INK, // 6: ink outline
  ],
  violet: [
    hsl555(46, 32, 94), // 1: ivory highlight
    hsl555(43, 66, 72), // 2: warm honey-amber accent
    hsl555(232, 44, 80), // 3: soft periwinkle-lavender pastel
    hsl555(248, 38, 56), // 4: muted iris-violet
    hsl555(258, 32, 35), // 5: deep twilight-plum
    INK, // 6: ink outline
  ],
  spectral: [
    hsl555(186, 30, 94), // 1: sky-ivory mirror glint
    hsl555(44, 66, 74), // 2: warm lantern gold
    hsl555(190, 56, 74), // 3: airy lagoon-aqua crystal
    hsl555(202, 54, 55), // 4: Wind Waker cerulean
    hsl555(214, 42, 35), // 5: deep sea-azure shade
    INK, // 6: ink outline
  ],
  villager: [
    hsl555(44, 30, 94), // 1: warm ivory dial / steel glint
    hsl555(43, 64, 66), // 2: polished sunlit brass
    hsl555(37, 40, 74), // 3: sun-bleached hemp / cedar highlight
    hsl555(29, 38, 49), // 4: warm honeyed-oak timber
    hsl555(25, 30, 32), // 5: cinnamon-walnut shade
    INK, // 6: ink outline
  ],
  crimson: [
    hsl555(44, 30, 94), // 1: warm ivory specular
    hsl555(44, 66, 70), // 2: sunlit gold trim
    hsl555(10, 58, 76), // 3: soft coral-rose highlight
    hsl555(6, 62, 54), // 4: warm vermilion-crimson
    hsl555(356, 46, 34), // 5: deep berry-garnet shadow
    INK, // 6: ink outline
  ],
  oak: [
    hsl555(88, 43, 71), // 1: sunlit golden-sage oak crown
    hsl555(120, 36, 50), // 2: mid woodland canopy leaf
    hsl555(152, 32, 32), // 3: cool blue-spruce / viridian shade
    hsl555(32, 38, 54), // 4: sunlit honeyed oak bark
    hsl555(25, 28, 32), // 5: gnarly walnut root shadow
    INK, // 6: ink outline
  ],
  brass: [
    hsl555(48, 48, 92), // 1: specular brass gleam
    hsl555(43, 64, 66), // 2: polished sunlit brass
    hsl555(34, 48, 46), // 3: warm antique bronze
    hsl555(42, 18, 70), // 4: dressed travertine / brushed steel
    hsl555(36, 14, 46), // 5: soft warm taupe stone shadow
    INK, // 6: ink outline
  ],
  jade: [
    hsl555(162, 42, 92), // 1: pale seafoam glint
    hsl555(162, 52, 72), // 2: glowing pastel jade rune
    hsl555(168, 44, 48), // 3: rich sea-jade
    hsl555(42, 22, 74), // 4: sunlit shrine travertine
    hsl555(100, 12, 45), // 5: soft mossy stone shadow
    INK, // 6: ink outline
  ],
  toad: [
    hsl555(44, 32, 90), // 1: throat cream / bubble glint
    hsl555(86, 40, 69), // 2: sunlit mossy wart
    hsl555(110, 34, 48), // 3: soft olive-sage toad skin
    hsl555(144, 30, 33), // 4: cool viridian bog shade
    hsl555(194, 50, 76), // 5: airy sky-aqua sleep bubble
    INK, // 6: ink outline
  ],
  boar: [
    hsl555(43, 36, 90), // 1: warm ivory tusk
    hsl555(40, 66, 64), // 2: amber eye / sunlit bristle tip
    hsl555(26, 38, 50), // 3: warm russet-cedar hide
    hsl555(22, 30, 36), // 4: chestnut coarse fur
    hsl555(22, 24, 26), // 5: deep walnut shadow
    INK, // 6: ink outline
  ],
  owl: [
    hsl555(44, 40, 86), // 1: pale cream breast feather
    hsl555(41, 66, 64), // 2: warm amber spectacles & beak
    hsl555(31, 36, 58), // 3: sunlit tawny wing plumage
    hsl555(26, 30, 41), // 4: cinnamon-walnut feather & perch
    hsl555(24, 25, 28), // 5: soft umber shadow
    INK, // 6: ink outline
  ],
  tortoise: [
    hsl555(43, 22, 84), // 1: sunlit travertine deck highlight
    hsl555(42, 58, 62), // 2: warm brass rim rivet
    hsl555(165, 10, 58), // 3: weathered sea-slate ferry shell
    hsl555(122, 26, 44), // 4: soft sage-mossy flipper/head
    hsl555(204, 14, 34), // 5: soft slate-iron shell shadow
    INK, // 6: ink outline
  ],
};

export const BG_PALETTE_IDS = [
  'floor',
  'wall',
  'foliage',
  'water',
  'shallow',
  'wood',
  'red',
  'blue',
  'steel',
  'cobble',
  'plaza',
  'canal',
  'pit',
] as const;
export type BgPaletteId = (typeof BG_PALETTE_IDS)[number];

export type BgPalette = readonly [Rgb, Rgb, Rgb, Rgb];

function makeOwnerBgPalettes(
  floor: BgPalette,
  wall: BgPalette,
  foliage: BgPalette,
): Record<BgPaletteId, BgPalette> {
  const grassBase = floor[1];
  const grassShade = floor[3];
  return {
    floor,
    wall,
    foliage,
    // Wind Waker / Phantom Hourglass luminous cerulean-aqua water & creamy sky-ivory foam
    water: [
      grassBase,
      hsl555(185, 28, 92), // 1: creamy sky-ivory foam & ripple crest
      hsl555(201, 56, 58), // 2: bright cerulean pond/river body
      hsl555(208, 48, 41), // 3: rich cerulean wake shade
    ],
    shallow: [
      hsl555(41, 36, 76), // 0: sun-bleached sandy gravel bank
      hsl555(185, 28, 92), // 1: creamy sky-ivory ripple glint
      hsl555(190, 50, 71), // 2: airy lagoon-aqua shallows
      hsl555(198, 44, 52), // 3: soft cerulean-aqua pebble shade
    ],
    // Honeyed cedar & cinnamon-walnut timber (soft walnut seam, never harsh black)
    wood: [
      grassBase,
      hsl555(36, 38, 69), // 1: sunlit honeyed-cedar / dry straw highlight
      hsl555(29, 35, 50), // 2: warm cinnamon-cedar plank body
      hsl555(25, 28, 32), // 3: soft walnut seam & timber shadow
    ],
    // Spirit Tracks / Wind Waker pastel wildflowers with soft sage leaf stems (no black blobs!)
    red: [
      grassBase,
      hsl555(12, 54, 84), // 1: airy coral-blossom outer petal
      hsl555(8, 48, 74), // 2: gentle rose-coral petal heart
      grassShade, // 3: soft viridian-sage stem/calyx
    ],
    blue: [
      grassBase,
      hsl555(214, 48, 84), // 1: soft sky-periwinkle outer petal
      hsl555(220, 44, 74), // 2: breezy periwinkle-blue petal heart
      grassShade, // 3: soft viridian-sage stem/calyx
    ],
    steel: [
      grassBase,
      hsl555(210, 18, 80), // 1: sun-washed silver-steel bevel
      hsl555(215, 16, 57), // 2: weathered slate-steel body
      hsl555(218, 18, 36), // 3: soft slate-iron joint
    ],
    // OoT 3D / Windfall sun-washed travertine cobbles with soft warm-taupe mortar
    cobble: [
      hsl555(42, 22, 82), // 0: sunlit travertine cobble crown
      grassBase, // 1: outer biome grass border for 47-state blob
      hsl555(39, 18, 67), // 2: warm dressed limestone cobble body
      hsl555(34, 15, 45), // 3: soft warm taupe mortar course (never black!)
    ],
    plaza: [
      hsl555(43, 22, 85), // 0: sunlit dressed travertine bevel
      hsl555(41, 18, 72), // 1: warm sanctuary flagstone face
      hsl555(38, 15, 57), // 2: weathered limestone bevel shade
      hsl555(35, 14, 44), // 3: soft warm taupe ashlar joint
    ],
    canal: [
      hsl555(46, 16, 76), // 0: dry stone highlight
      hsl555(160, 12, 58), // 1: carved aqueduct limestone bed
      hsl555(170, 15, 44), // 2: damp mossy stone channel
      hsl555(184, 16, 32), // 3: soft wet sluice seam
    ],
    pit: [
      hsl555(228, 14, 42), // 0: faint abyssal rock rim
      hsl555(234, 15, 31), // 1: dark shaft stone
      hsl555(240, 15, 24), // 2: deep ravine shadow
      INK, // 3: sepia-slate abyssal void
    ],
  };
}

/**
 * Regional 4-colour tile palettes keyed by `BiomeOwner`, following the bright,
 * hue-shifted Wind Waker / Spirit Tracks / OoT-3D painterly HSL pattern:
 * - `brambles`: sun-warmed spring olive-clover meadow & honeyed travertine
 * - `garden`: airy courtyard clover-sage & pale ivory limestone
 * - `quarry`: highland straw-olive grass & weathered Windfall slate-limestone
 * - `shore`: sunny coastal island lawn, Mercay sand paths & warm sandstone
 */
export const BG_PALETTES: Record<BiomeOwner, Record<BgPaletteId, BgPalette>> = {
  brambles: makeOwnerBgPalettes(
    // 0: golden-chartreuse tip, 1: spring olive-meadow, 2: warm oatmeal path, 3: viridian-sage crease
    [hsl555(82, 42, 75), hsl555(100, 38, 60), hsl555(38, 35, 72), hsl555(132, 30, 42)],
    // 0: sunlit limestone brow, 1: warm travertine face, 2: soft taupe shadow, 3: warm umber crevice
    [hsl555(42, 23, 80), hsl555(40, 19, 64), hsl555(36, 16, 48), hsl555(30, 16, 35)],
    // 0: meadow ground, 1: sunlit crown, 2: woodland mid leaf, 3: cool blue-spruce canopy shade
    [hsl555(100, 38, 60), hsl555(90, 42, 69), hsl555(120, 36, 50), hsl555(152, 32, 32)],
  ),
  garden: makeOwnerBgPalettes(
    // Airy courtyard clover-sage meadow & pale biscuit walk
    [hsl555(86, 42, 77), hsl555(112, 38, 61), hsl555(40, 32, 75), hsl555(140, 31, 43)],
    // Pale dressed courtyard ashlar
    [hsl555(45, 20, 84), hsl555(43, 16, 67), hsl555(39, 14, 50), hsl555(34, 14, 37)],
    // Trimmed sunlit garden hedge foliage
    [hsl555(112, 38, 61), hsl555(96, 42, 71), hsl555(128, 37, 51), hsl555(158, 32, 33)],
  ),
  quarry: makeOwnerBgPalettes(
    // Highland straw-olive grass & weathered gravel path
    [hsl555(78, 39, 73), hsl555(96, 33, 58), hsl555(36, 30, 70), hsl555(128, 26, 40)],
    // Cool weathered Windfall slate-limestone
    [hsl555(44, 14, 78), hsl555(42, 12, 61), hsl555(215, 12, 46), hsl555(220, 14, 34)],
    // Hardy highland scrub-pine foliage
    [hsl555(96, 33, 58), hsl555(86, 38, 67), hsl555(116, 32, 47), hsl555(150, 29, 30)],
  ),
  shore: makeOwnerBgPalettes(
    // Breezy island reed-lawn & sunny coastal sand path
    [hsl555(84, 45, 78), hsl555(104, 41, 64), hsl555(42, 38, 77), hsl555(136, 32, 44)],
    // Sun-bleached coastal sandstone
    [hsl555(41, 24, 83), hsl555(39, 22, 66), hsl555(35, 18, 49), hsl555(28, 17, 36)],
    // Coastal willow & sea-reed foliage
    [hsl555(104, 41, 64), hsl555(92, 44, 72), hsl555(124, 38, 53), hsl555(162, 34, 34)],
  ),
};
