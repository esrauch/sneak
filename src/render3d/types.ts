export type BiomeOwner = 'brambles' | 'garden' | 'quarry' | 'shore';

export interface TileDef {
  id: string;
  char: string;
  walkable: boolean;
  optical_pass: boolean;
  unlocked_by: string | null;
  category: string;
}

export interface TileSchema {
  version: number;
  description: string;
  tiles: TileDef[];
}

export interface MapWindow {
  wx0: number;
  wy0: number;
  w: number;
  h: number;
}

export type TreeTuple = readonly [number, number, number, number];

export interface MapMarkerMeta {
  archetype?: string;
  slash?: string;
  radius?: number;
  nook_name?: string;
  nook_biome?: string;
  twin_with?: string | null;
  allowed_bombs?: string[];
  [key: string]: unknown;
}

export interface MapMarker {
  id: string;
  kind: string;
  x: number;
  y: number;
  wx: number;
  wy: number;
  label: string;
  meta: MapMarkerMeta;
}

export interface MapRay {
  kind: 'laser' | 'sound_cone' | 'zipline';
  wx0: number;
  wy0: number;
  wx1: number;
  wy1: number;
  label: string;
}

export interface MapCliff {
  id: string;
  archetype: string;
  mode: string;
  world_coords: Array<[number, number]>;
}

export interface BramblesMapData {
  format: string;
  tile_schema_version: number;
  biome_id: string;
  title: string;
  dominant_bomb: string;
  window: MapWindow;
  default_owner: BiomeOwner;
  rows: string[];
  owner_rle: Array<Array<[BiomeOwner, number]>>;
  tree_tuple_fields?: string[];
  trees: TreeTuple[];
  markers: MapMarker[];
  rays: MapRay[];
  cliffs: MapCliff[];
  [key: string]: unknown;
}

export function tileCenterX(lx: number): number {
  return lx + 0.5;
}

export function tileCenterZ(ly: number): number {
  return ly + 0.5;
}

export function worldToLocal(win: MapWindow, wx: number, wy: number): { lx: number; ly: number } {
  return { lx: wx - win.wx0, ly: wy - win.wy0 };
}

export type RampDir = 'none' | 'n' | 's' | 'e' | 'w';

export type WaterKind =
  'none' | 'shallow' | 'deep' | 'current_n' | 'current_s' | 'current_e' | 'current_w' | 'waterfall';

export interface CellColumnSpec {
  char: string;
  tileId: string;
  owner: BiomeOwner;
  yTop: number;
  yRampLow: number;
  rampDir: RampDir;
  isDeckSpan: boolean;
  yDeckBottom: number;
  yUnderFloor: number;
  waterKind: WaterKind;
  waterY: number;
}

export interface BramblesHeightfield {
  width: number;
  height: number;
  wx0: number;
  wy0: number;
  cells: CellColumnSpec[];
  cellAt(lx: number, ly: number): CellColumnSpec;
  groundYAt(lx: number, ly: number): number;
  groundYAtWorld(wx: number, wy: number): number;
}

export interface UvRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  pxW: number;
  pxH: number;
}

export interface NeighbourMask8 {
  n: boolean;
  ne: boolean;
  e: boolean;
  se: boolean;
  s: boolean;
  sw: boolean;
  w: boolean;
  nw: boolean;
}

export type BuildingFaceKey =
  | 'shrine_wall'
  | 'shrine_plinth'
  | 'shrine_lintel'
  | 'shrine_roof_slope'
  | 'shrine_roof_top'
  | 'twin_jade_pillar'
  | 'twin_gold_pillar'
  | 'hidden_moss_roof'
  | 'oak_bark_wall'
  | 'oak_bark_top'
  | 'timber_beam'
  | 'balcony_deck'
  | 'wood_shingle_slope'
  | 'dam_masonry'
  | 'dam_parapet'
  | 'owl_relief_stone'
  | 'brass_lens_0'
  | 'brass_lens_1'
  | 'iron_portcullis'
  | 'dark_recess'
  | 'studded_door'
  | 'drawbridge_leaf'
  | 'fence_rail'
  | 'mirror_frame_brass'
  | 'mirror_glass'
  | 'lantern_glow';

export interface TerrainAtlasData {
  width: number;
  height: number;
  rgba: Uint8Array;
  uvs: Record<string, UvRect>;
  resolveTopUv(
    char: string,
    owner: BiomeOwner,
    lx: number,
    ly: number,
    roadMask?: NeighbourMask8,
    waterMask?: NeighbourMask8,
    solidMask?: NeighbourMask8,
  ): UvRect;
  resolveSideUv(
    char: string,
    owner: BiomeOwner,
    heightDelta: number,
    lx: number,
    ly: number,
  ): UvRect;
  resolveWaterUv(waterKind: WaterKind, frame: number): UvRect;
  resolvePropBoxUv(char: 'W' | 'P', face: 'top' | 'side'): UvRect;
  resolveBuildingUv(key: BuildingFaceKey): UvRect;
}

export type SneakFacing4 = 's' | 'n' | 'e' | 'w';
export type SneakAnimKind = 'idle' | 'run' | 'roll' | 'hop';

export type SneakSpriteKey =
  | 'sneak_s_idle'
  | 'sneak_s_run'
  | 'sneak_s_run_b'
  | 'sneak_n_idle'
  | 'sneak_n_run'
  | 'sneak_n_run_b'
  | 'sneak_e_idle'
  | 'sneak_e_run'
  | 'sneak_e_run_b'
  | 'sneak_roll';

export interface SneakPose {
  lx: number;
  lz: number;
  groundY: number;
  airY: number;
  facing: SneakFacing4;
  anim: SneakAnimKind;
  frame: 0 | 1 | 2 | 3;
  squashX: number;
  squashY: number;
}

export interface SpriteEntry {
  frames: readonly [UvRect, UvRect];
  worldW: number;
  worldH: number;
  shadowRadius: number;
  castsShadow: boolean;
}

export interface SpriteAtlasData {
  width: number;
  height: number;
  rgba: Uint8Array;
  /** Parallel normal map (same width x height & 2px gutters, NoColorSpace):
   *  RGB = unit normal (nx, ny, nz) * 0.5 + 0.5 in yaw-local space (+X right, +Y world-up, +Z viewer-out);
   *  A = 255 for cel-lit interior gouache pixels, A = 0 for dark sepia INK outline/pupil pixels! */
  normalRgba: Uint8Array;
  sprites: Record<string, SpriteEntry>;
  getTreeSprite(size: number, variant: number): SpriteEntry;
  getThicketCrownSprite(variant: number): SpriteEntry;
  getTilePropSprite(char: string, lx: number, ly: number): SpriteEntry | null;
  getMarkerSprite(marker: MapMarker): SpriteEntry | null;
  getBombCrestSprite(bombType: string): SpriteEntry | null;
  getSneakSprite(): SpriteEntry;
  getSneakAnimSprite(key: SneakSpriteKey): SpriteEntry;
}
