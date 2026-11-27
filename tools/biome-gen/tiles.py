"""Tile vocabulary and spatial data structures for the L3->L2->L1 Biome Generator (v2)."""

from dataclasses import dataclass, field

# Terrain & Architectural Tile IDs (16x16 orthographic grid)
VOID = " "
CHASM = "#"          # Untraversable border chasm / sheer canyon rock
DEEP_WATER = "~"     # Deep water / moat / river channel (rafts/ice/ferries)
CURRENT_N = "1"      # Flowing stream North (6.5 tiles/s raft transit)
CURRENT_S = "2"      # Flowing stream South
CURRENT_E = "3"      # Flowing stream East
CURRENT_W = "4"      # Flowing stream West
SHALLOW = ";"        # Walkable shallow water / lily flat (freezes to slick frost)
WATERFALL = "|"      # Cascading waterfall / drip douse veil

GRASS = "."          # Open walkable meadow / woodland turf
FERN = "f"           # Walkable woodland fern / mossy carpet (breaks up flat grass!)
FLOWER = "w"         # Walkable wildflower clover patch
TALL_GRASS = "\""    # Stealth cover tall grass (hides Sneak in outer sight band)
LEAF_LITTER = ","    # Dry leaf-litter fuse trail (burns + raises 5s smoke cloud!)
DIRT_PATH = ":"      # Off-road mossy/dirt footpath
COBBLESTONE = "="    # Unblocked Estate Ring Road / Feeder cobblestone
BRIDGE = "H"         # Timber/stone drawbridge or culvert bridge
PLAZA = "+"          # Cobblestone plaza (Lookout / Courtyard)

TREE_SOLID = "T"     # Trunk / impassable footprint of canopy trees
SHRUB = "s"          # 1x1 Mabe-Village style woodland bush / berry shrub (shakable/burnable!)
FALLEN_LOG = "l"     # Mossy fallen hollow log (low obstacle / woodland prop)
BOULDER = "o"        # Mossy field boulder
ROCK_WALL = "R"      # Solid stone outcrop / ruin wall
CRACKED = "%"        # Bomb-breakable rock / log chock / rubble plug
BRAMBLE = "B"        # Fire-burnable briar hedgerow (channels glades, burns away with Fire!)
THORN_GATE = "Y"     # Needle-thorn underbrush (HARD GATE: requires Bramble-Stitch Cloak!)
TULIP = "*"          # Fragile prize tulip (stepping/blasting triggers Gardener shoo-back!)
FENCE = "-"          # Low wooden balustrade (airborne throws/lasers/sound cross)
GRATE = "g"          # Slotted floor grate (frost-sliding crates, lasers, gusts cross)
MOUSEHOLE = "m"      # Mouse-only tunnel (through wall or 1-3 row cliff face)

# Link's Awakening 2D Escher Cliff Ribbon Tiles (zero stored 0/1/2 height!)
LEDGE_N = "N"        # Un-hoppable north cliff rim
LEDGE_S = "S"        # South-facing cliff lip (hop S across contiguous LEDGE_FACE stack)
LEDGE_E = "E"        # East-facing vertical cliff lip (hop E)
LEDGE_W = "W"        # West-facing vertical cliff lip (hop W)
LEDGE_CORNER_TL = "7"  # Lip corner connecting right + down
LEDGE_CORNER_TR = "9"  # Lip corner connecting left + down
LEDGE_CORNER_BL = "3"  # Lip corner connecting up + right
LEDGE_CORNER_BR = "5"  # Lip corner connecting up + left
LEDGE_CAP_W = "("    # Rounded left lip end-cap terminating cleanly onto flat ground
LEDGE_CAP_E = ")"    # Rounded right lip end-cap terminating cleanly onto flat ground
LEDGE_CAP_N = "^"    # Rounded top vertical lip end-cap
LEDGE_CAP_S = "v"    # Rounded bottom vertical lip end-cap
LEDGE_FACE = "F"     # Vertical brown cliff wall row (stackable 1..3 rows high!)
RAMP = "/"           # Two-way stone stair / mossy slope cut into a cliff ribbon
PILLAR_L = "L"       # Raisable floor pillar / mirror periscope

# Landmarks & Portals
NOOK_DOOR = "D"      # Nook archway entrance (22x26 single-screen puzzle inside)
DAM_CORE = "X"       # Headwater Automaton Dam gate
LOOKOUT = "A"        # Roadside Lookout tower base
CAVE_PORTAL = "U"    # 1:1 Surface <-> Underworld well / sinkhole / mine stair
ZIPLINE_TOP = "Z"    # Kick-down Spool Zip-Line anchor (world-knitting shortcut)

WALKABLE_GROUND = {GRASS, FERN, FLOWER}

WALKABLE_BASE = WALKABLE_GROUND | {
    TALL_GRASS, LEAF_LITTER, DIRT_PATH, COBBLESTONE, BRIDGE, PLAZA,
    SHALLOW, WATERFALL, RAMP, PILLAR_L, NOOK_DOOR, LOOKOUT, CAVE_PORTAL, ZIPLINE_TOP,
}

# Walkable with 7-Bomb Kit (0 Tunics): % cracked, B brambles, s shrubs (Fire/Bomb), ~ water (Ice), m mousehole, X dam
WALKABLE_WITH_7_BOMBS = WALKABLE_BASE | {
    CRACKED, BRAMBLE, SHRUB, DEEP_WATER, CURRENT_N, CURRENT_S, CURRENT_E, CURRENT_W, MOUSEHOLE, DAM_CORE,
}

CLIFF_CAP_TILES = {LEDGE_CAP_W, LEDGE_CAP_E, LEDGE_CAP_N, LEDGE_CAP_S}

CLIFF_LIP_TILES = CLIFF_CAP_TILES | {
    LEDGE_N, LEDGE_S, LEDGE_E, LEDGE_W,
    LEDGE_CORNER_TL, LEDGE_CORNER_TR, LEDGE_CORNER_BL, LEDGE_CORNER_BR,
}

SOLID_ANCHOR_TILES = {
    CHASM, DEEP_WATER, TREE_SOLID, SHRUB, FALLEN_LOG, BOULDER,
    ROCK_WALL, LEDGE_FACE, BRAMBLE, THORN_GATE, CRACKED, RAMP, MOUSEHOLE,
}


@dataclass
class CanopyTree:
    x: int          # Top-left tile x
    y: int          # Top-left tile y
    size: int       # 4 = Ancient Oak, 3 = Woodland Maple/Rowan, 2 = Dense Berry Thicket
    variant: int    # 0 = deep emerald, 1 = mossy olive, 2 = warm autumn-hazel


@dataclass
class Marker:
    kind: str
    id: str
    x: int
    y: int
    label: str = ""
    meta: dict = field(default_factory=dict)


@dataclass
class RaySegment:
    kind: str       # 'laser', 'sound_cone', 'zipline', 'gust'
    x0: int
    y0: int
    x1: int
    y1: int
    label: str = ""


@dataclass
class EscherRibbonRecord:
    id: str
    archetype: str  # 'mabe_alcove', 'l_bend_escher', 'stepped_s_curve', 'anchored_alcove'
    mode: str       # 'open_escher' or 'anchored_barrier'
    max_face_rows: int


@dataclass
class BiomeMap:
    biome_id: str
    title: str
    wx0: int
    wy0: int
    w: int
    h: int
    grid: list[list[str]]
    biome_owner: list[list[str]]
    trees: list[CanopyTree] = field(default_factory=list)
    markers: list[Marker] = field(default_factory=list)
    rays: list[RaySegment] = field(default_factory=list)
    ribbons: list[EscherRibbonRecord] = field(default_factory=list)
    pass_tiles: set[tuple[int, int]] = field(default_factory=set)

    def in_bounds(self, lx: int, ly: int) -> bool:
        return 0 <= lx < self.w and 0 <= ly < self.h

    def get(self, lx: int, ly: int) -> str:
        if not self.in_bounds(lx, ly):
            return CHASM
        return self.grid[ly][lx]

    def set(self, lx: int, ly: int, ch: str) -> None:
        if self.in_bounds(lx, ly):
            self.grid[ly][lx] = ch

    def to_local(self, wx: int, wy: int) -> tuple[int, int]:
        return wx - self.wx0, wy - self.wy0

    def to_world(self, lx: int, ly: int) -> tuple[int, int]:
        return lx + self.wx0, ly + self.wy0
