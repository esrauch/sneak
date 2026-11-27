/**
 * Wind Waker-inspired flat gouache RGB555 woodland palettes & regional BiomeOwner
 * tints for The Brambles 3D renderer.
 *
 * - Colours are 15-bit hardware RGB555 (`rgb555`, `hsl555`, `isRgb555`).
 * - Broad meadow, biscuit-sand path, travertine stone, and canopy surfaces stay
 *   sunny, clean, and high-key (`L = 55%–85%`) with restrained gouache saturation
 *   (`S = 14%–46%`) and hue-shifted viridian or warm-taupe shadows, reserving higher
 *   chroma (`S = 58%–70%`) for interactive focal accents and Great Sea cerulean water.
 * - `INK = hsl555(24, 24, 17)` provides a deep warm espresso-sepia outline (`L ~ 18%`)
 *   instead of harsh pitch-black.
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

/** Deep warm espresso-sepia Wind Waker ink outline (`L ~ 17.6%`, never harsh black). */
export const INK: Rgb = hsl555(24, 24, 17);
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
    INK, // 6: espresso-sepia ink outline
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
    hsl555(88, 44, 71), // 2: sunlit golden-sage tip
    hsl555(118, 38, 50), // 3: woodland clover leaf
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
    hsl555(186, 30, 95), // 1: sky-ivory mirror glint
    hsl555(44, 66, 74), // 2: warm lantern gold
    hsl555(190, 56, 74), // 3: airy lagoon-aqua crystal
    hsl555(202, 58, 55), // 4: Wind Waker cerulean
    hsl555(214, 44, 35), // 5: deep sea-azure shade
    INK, // 6: ink outline
  ],
  villager: [
    hsl555(44, 30, 94), // 1: warm ivory dial / steel glint
    hsl555(43, 64, 66), // 2: polished sunlit brass
    hsl555(37, 42, 74), // 3: sun-bleached hemp / cedar highlight
    hsl555(29, 38, 50), // 4: warm honeyed-oak timber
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
    hsl555(88, 44, 71), // 1: sunlit golden-sage oak crown
    hsl555(120, 38, 50), // 2: mid woodland canopy leaf
    hsl555(152, 33, 32), // 3: cool blue-spruce / viridian shade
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
    // Wind Waker Great Sea cerulean water & crisp sky-ivory wave-lace foam
    water: [
      grassBase,
      hsl555(186, 28, 95), // 1: crisp sky-ivory wave-lace foam
      hsl555(202, 60, 56), // 2: vivid Great Sea cerulean body
      hsl555(208, 52, 40), // 3: deep cerulean-cobalt shelf
    ],
    shallow: [
      hsl555(41, 38, 77), // 0: creamy sunlit biscuit-sand bank
      hsl555(186, 28, 95), // 1: crisp sky-ivory wave glint
      hsl555(189, 54, 70), // 2: luminous Outset lagoon-turquoise shallows
      hsl555(197, 46, 52), // 3: clean aqua-cerulean shelf rim
    ],
    // Warm Wind Waker cedar, golden straw & walnut spiral grain
    wood: [
      grassBase,
      hsl555(41, 44, 72), // 1: sunlit golden-straw / honeyed cedar
      hsl555(30, 37, 52), // 2: warm cedar plank body
      hsl555(25, 30, 33), // 3: walnut spiral grain & timber seam
    ],
    // Flat pastel Wind Waker 3-petal wildflowers with clean viridian stems
    red: [
      grassBase,
      hsl555(12, 56, 84), // 1: coral-blossom flat petal
      hsl555(38, 62, 74), // 2: warm sunny pollen heart
      grassShade, // 3: clean viridian-sage stem
    ],
    blue: [
      grassBase,
      hsl555(212, 50, 85), // 1: sky-periwinkle flat petal
      hsl555(44, 60, 78), // 2: creamy buttercup pollen heart
      grassShade, // 3: clean viridian-sage stem
    ],
    steel: [
      grassBase,
      hsl555(210, 18, 81), // 1: sun-washed silver-steel bevel
      hsl555(215, 17, 58), // 2: flat slate-steel body
      hsl555(218, 19, 36), // 3: clean slate-iron groove
    ],
    // Windfall Island broad rounded flagstones: 2 flat travertine shades + soft warm-taupe mortar
    cobble: [
      hsl555(42, 22, 80), // 0: flat sunlit travertine flagstone A
      grassBase, // 1: outer biome grass border for 47-state blob
      hsl555(39, 19, 70), // 2: flat warm limestone flagstone B
      hsl555(34, 15, 45), // 3: clean 2px soft warm-taupe mortar channel
    ],
    plaza: [
      hsl555(43, 22, 84), // 0: sunlit sanctuary travertine highlight
      hsl555(41, 19, 75), // 1: flat dressed sanctuary flagstone A
      hsl555(39, 16, 66), // 2: flat warm sanctuary flagstone B
      hsl555(35, 14, 45), // 3: clean soft warm-taupe mortar channel
    ],
    canal: [
      hsl555(45, 16, 77), // 0: dry limestone coping highlight
      hsl555(164, 13, 59), // 1: flat carved aqueduct limestone bed
      hsl555(172, 15, 45), // 2: damp mossy channel block
      hsl555(184, 17, 32), // 3: clean wet sluice joint
    ],
    pit: [
      hsl555(226, 15, 42), // 0: abyssal rock rim
      hsl555(232, 16, 31), // 1: deep shaft stone
      hsl555(238, 16, 23), // 2: ravine shadow stratum
      INK, // 3: espresso-slate abyssal void
    ],
  };
}

/**
 * Regional 4-colour flat gouache tile palettes keyed by `BiomeOwner`:
 * - `brambles`: Outset / Forest Haven sunlit spring meadow & creamy biscuit-sand path
 * - `garden`: lush courtyard clover-emerald lawn & pale ivory-biscuit walk
 * - `quarry`: Windfall / Dragon Roost highland olive-meadow & warm sandstone path
 * - `shore`: breezy Outset coastal lawn & sun-washed Mercay beach sand
 */
export const BG_PALETTES: Record<BiomeOwner, Record<BgPaletteId, BgPalette>> = {
  brambles: makeOwnerBgPalettes(
    // 0: sunlit brushstroke grass arc, 1: flat Outset meadow green, 2: biscuit-sand path, 3: turf rim
    [hsl555(80, 44, 75), hsl555(101, 41, 59), hsl555(39, 38, 75), hsl555(132, 31, 42)],
    // 0: sunlit limestone brow, 1: flat warm travertine, 2: warm earth/taupe shade, 3: chiseled seam
    [hsl555(42, 24, 81), hsl555(40, 20, 65), hsl555(36, 17, 49), hsl555(30, 17, 35)],
    // 0: meadow ground, 1: sunlit leaf tip, 2: flat woodland frond, 3: deep viridian moss
    [hsl555(101, 41, 59), hsl555(88, 44, 70), hsl555(120, 38, 50), hsl555(152, 33, 32)],
  ),
  garden: makeOwnerBgPalettes(
    // Lush courtyard clover-emerald meadow & pale ivory-biscuit walk
    [hsl555(84, 44, 77), hsl555(112, 40, 60), hsl555(41, 35, 78), hsl555(140, 32, 43)],
    // Pale dressed sanctuary ashlar
    [hsl555(44, 21, 85), hsl555(42, 17, 68), hsl555(38, 15, 51), hsl555(33, 15, 37)],
    // Trimmed sunlit garden foliage
    [hsl555(112, 40, 60), hsl555(94, 44, 71), hsl555(128, 38, 51), hsl555(158, 33, 33)],
  ),
  quarry: makeOwnerBgPalettes(
    // Highland olive-meadow & warm weathered sandstone-sand path
    [hsl555(78, 41, 73), hsl555(95, 35, 57), hsl555(37, 34, 72), hsl555(126, 28, 40)],
    // Cool weathered Windfall slate-limestone
    [hsl555(43, 16, 79), hsl555(41, 14, 62), hsl555(214, 13, 47), hsl555(218, 15, 34)],
    // Hardy highland scrub-pine foliage
    [hsl555(95, 35, 57), hsl555(85, 39, 67), hsl555(116, 34, 47), hsl555(150, 30, 30)],
  ),
  shore: makeOwnerBgPalettes(
    // Breezy coastal island lawn & sunny Mercay beach sand path
    [hsl555(82, 46, 78), hsl555(105, 43, 63), hsl555(43, 40, 79), hsl555(136, 33, 44)],
    // Sun-bleached coastal sandstone
    [hsl555(41, 25, 83), hsl555(39, 22, 67), hsl555(35, 18, 50), hsl555(29, 17, 36)],
    // Coastal willow & sea-reed foliage
    [hsl555(105, 43, 63), hsl555(91, 45, 72), hsl555(124, 39, 53), hsl555(160, 35, 34)],
  ),
};
