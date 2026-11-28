"""Schema-driven tile vocabulary, shared mechanics spec, and serializable BiomeMap data model.

Loads `data/schemas/tiles.json` and `data/schemas/mechanics.json` as the single
sources of truth shared between the Python biome generator/linter and the
TypeScript runtime.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
import json
from pathlib import Path
from typing import Any


DEFAULT_MECHANICS_PATH = Path(__file__).resolve().parents[2] / "data" / "schemas" / "mechanics.json"


@dataclass(frozen=True)
class MechanicsSpec:
    """Validated Python view over `data/schemas/mechanics.json`."""

    version: int
    raw: dict[str, Any]
    walk_speed: float
    roll_max_gap_tiles: int
    ledge_hop_max_face_rows: int
    vault_max_face_rows: int
    mousehole_max_tunnel_steps: int
    wind_blast_jump_min_pits: int
    wind_blast_jump_max_pits: int
    ice_self_cryo_max_spike_tiles: int
    ice_self_cryo_launch_tile_ids: tuple[str, ...]
    rock_spike_plug_tiles: int
    warden_inner_sight_radius: float
    warden_default_outer_sight_radius: float
    warden_bramble_cloak_reduction: float
    warden_archetype_counters: dict[str, set[str]]
    warden_friendly_ferry_archetypes: frozenset[str]
    warden_sleeping_archetypes: frozenset[str]


def load_mechanics_spec(schema_path: str | Path | None = None) -> MechanicsSpec:
    """Load and validate `data/schemas/mechanics.json`."""
    p = Path(schema_path) if schema_path is not None else DEFAULT_MECHANICS_PATH
    raw = json.loads(p.read_text(encoding="utf-8"))
    version = int(raw["version"])
    if version != 1:
        raise ValueError(f"Unsupported mechanics.json version: {version}")

    mv = raw["movement"]
    kit = raw["bombs"]["kit"]
    wardens = raw["wardens"]

    counters: dict[str, set[str]] = {}
    friendly: set[str] = set()
    sleeping: set[str] = set()
    for arch_id, spec in wardens["archetypes"].items():
        counters[arch_id] = set(spec["counters"])
        if spec.get("friendlyFerry"):
            friendly.add(arch_id)
        if spec.get("sleepsUntilDisturbed"):
            sleeping.add(arch_id)

    return MechanicsSpec(
        version=version,
        raw=raw,
        walk_speed=float(mv["walkSpeedTilesPerSec"]),
        roll_max_gap_tiles=int(mv["rollMaxGapTiles"]),
        ledge_hop_max_face_rows=int(mv["ledgeHopMaxFaceRows"]),
        vault_max_face_rows=int(mv["vaultMaxFaceRows"]),
        mousehole_max_tunnel_steps=int(mv["mouseholeMaxTunnelSteps"]),
        wind_blast_jump_min_pits=int(kit["wind"]["blastJumpMinPits"]),
        wind_blast_jump_max_pits=int(kit["wind"]["blastJumpMaxPits"]),
        ice_self_cryo_max_spike_tiles=int(kit["ice"]["selfCryoMaxSpikeTiles"]),
        ice_self_cryo_launch_tile_ids=tuple(kit["ice"]["selfCryoLaunchTileIds"]),
        rock_spike_plug_tiles=int(kit["rock"]["spikePlugTiles"]),
        warden_inner_sight_radius=float(wardens["innerSightRadiusTiles"]),
        warden_default_outer_sight_radius=float(wardens["defaultOuterSightRadiusTiles"]),
        warden_bramble_cloak_reduction=float(wardens["brambleCloakSightReductionTiles"]),
        warden_archetype_counters=counters,
        warden_friendly_ferry_archetypes=frozenset(friendly),
        warden_sleeping_archetypes=frozenset(sleeping),
    )


MECHANICS = load_mechanics_spec()


@dataclass(frozen=True)
class TileDef:
    id: str
    char: str
    walkable: bool
    optical_pass: bool
    unlocked_by: str | None
    category: str


class TileVocab:
    """Validated bijective lookup over `data/schemas/tiles.json`."""

    def __init__(self, schema_path: str | Path):
        p = Path(schema_path)
        raw = json.loads(p.read_text(encoding="utf-8"))
        self.version: int = int(raw["version"])
        self.tiles: list[TileDef] = []
        self.by_id: dict[str, TileDef] = {}
        self.by_char: dict[str, TileDef] = {}

        for entry in raw["tiles"]:
            td = TileDef(
                id=entry["id"],
                char=entry["char"],
                walkable=bool(entry["walkable"]),
                optical_pass=bool(entry["optical_pass"]),
                unlocked_by=entry.get("unlocked_by"),
                category=entry["category"],
            )
            if len(td.char) != 1:
                raise ValueError(f"Tile '{td.id}' char must be length 1, got {td.char!r}")
            if td.id in self.by_id:
                raise ValueError(f"Duplicate tile id in schema: {td.id!r}")
            if td.char in self.by_char:
                prev = self.by_char[td.char].id
                raise ValueError(f"Duplicate tile char {td.char!r}: used by both {prev!r} and {td.id!r}")
            self.tiles.append(td)
            self.by_id[td.id] = td
            self.by_char[td.char] = td

    def ch(self, tile_id: str) -> str:
        return self.by_id[tile_id].char

    def walkable_chars_for_kit(self, kit: set[str]) -> set[str]:
        """Return tile chars directly walkable in-place for a given item/tunic kit.

        Directional / bounded-span traversal primitives are modeled geometrically
        as directed edges in `linter.bfs_reachable_for_kit` rather than flat
        infinite walkability:
          - `1-3` row `S/E/W` cliff ledge hops (`TECHNICAL.md` §3.2)
          - `wind`: horizontal `1-2` tile `^` pit jumps ONLY (never climbs cliffs; `GAME.md` §4.4)
          - `updraft_vent` (`V`) & `spring_pad` (`J`): environmental upward cliff-climb launchers
          - `spikes` (`!`): `Self-Cryo` (`ice`) slides up to `6` `!` tiles only when launched from
            `;` shallow-water frost or an environmental `V` updraft/gust vent; otherwise `rock`
            crosses `1-2` `!` tiles (single active Rock block + step/roll) and empty-handed
            `B=Roll` crosses `1` `!` tile (`GAME.md` §4.6-4.7)
          - `mousehole` (`m`): always passable empty-handed (`0` items; `TECHNICAL.md` §3.2)
        """
        out: set[str] = set()
        for td in self.tiles:
            if td.walkable:
                out.add(td.char)
                continue
            ub = td.unlocked_by
            if not ub:
                continue
            if ub == "fire" and "fire" in kit:
                out.add(td.char)
            elif ub == "bomb" and "bomb" in kit:
                out.add(td.char)
            elif ub in ("fire_or_bomb", "bomb_or_fire") and ("fire" in kit or "bomb" in kit):
                out.add(td.char)
            elif ub == "ice" and "ice" in kit:
                out.add(td.char)
            elif ub.startswith("cloak:") and ub in kit:
                out.add(td.char)
        return out

    @property
    def zero_item_road_chars(self) -> set[str]:
        return {self.ch("cobble_road"), self.ch("dirt_path"), self.ch("plaza"), self.ch("bridge"), self.ch("lookout")}

    @property
    def water_conduit_chars(self) -> set[str]:
        return {
            self.ch("shallow_water"),
            self.ch("dry_channel"),
            self.ch("sluice_valve"),
            self.ch("deep_water"),
            self.ch("current_n"),
            self.ch("current_s"),
            self.ch("current_e"),
            self.ch("current_w"),
            self.ch("waterfall"),
            self.ch("bridge"),
            self.ch("grate"),
            self.ch("dam_gate"),
            self.ch("raft_dock"),
        }

    @property
    def cliff_lip_and_cap_chars(self) -> set[str]:
        return {td.char for td in self.tiles if td.category in ("cliff_lip", "cliff_cap")}


@dataclass
class Marker:
    id: str
    kind: str  # lookout, dam, nook, twin_nook, hidden_nook, cave, curio, bead, warden, dormouse, mirror, gag, emitter
    x: int     # local x in [0, w)
    y: int     # local y in [0, h)
    wx: int    # world x
    wy: int    # world y
    label: str
    meta: dict[str, Any] = field(default_factory=dict)


@dataclass
class RayOverlay:
    kind: str  # laser, sound_cone, zipline
    x0: int
    y0: int
    x1: int
    y1: int
    label: str = ""


@dataclass
class CliffRibbonSpec:
    id: str
    archetype: str
    mode: str
    coords: list[tuple[int, int]]


@dataclass
class CanopyTree:
    x: int
    y: int
    size: int     # 4, 3, or 2 (every covered tile is marked `canopy_solid` on grid!)
    variant: int  # palette variant 0..2


def _encode_owner_rle(owner_grid: list[list[str]]) -> list[list[Any]]:
    """Compact per-row run-length encoding `[[owner, count], ...]` for JSON export."""
    rows_rle: list[list[Any]] = []
    for row in owner_grid:
        if not row:
            rows_rle.append([])
            continue
        cur = row[0]
        cnt = 1
        rle: list[Any] = []
        for cell in row[1:]:
            if cell == cur:
                cnt += 1
            else:
                rle.append([cur, cnt])
                cur = cell
                cnt = 1
        rle.append([cur, cnt])
        rows_rle.append(rle)
    return rows_rle


def _encode_coord_spans_world(coords_local: set[tuple[int, int]], wx0: int, wy0: int) -> list[list[int]]:
    """Encode a set of `(lx, ly)` tiles as sorted world-coordinate row intervals `[wy, wx_start, wx_end]`."""
    by_y: dict[int, list[int]] = {}
    for lx, ly in coords_local:
        by_y.setdefault(ly + wy0, []).append(lx + wx0)
    spans: list[list[int]] = []
    for wy in sorted(by_y):
        xs = sorted(by_y[wy])
        s = xs[0]
        p = xs[0]
        for x in xs[1:]:
            if x == p + 1:
                p = x
            else:
                spans.append([wy, s, p])
                s = p = x
        spans.append([wy, s, p])
    return spans


@dataclass
class BiomeMap:
    biome_id: str
    title: str
    dominant_bomb: str
    wx0: int
    wy0: int
    w: int
    h: int
    default_owner: str
    grid: list[list[str]]
    biome_owner: list[list[str]]
    protected: list[list[bool]]
    markers: list[Marker] = field(default_factory=list)
    rays: list[RayOverlay] = field(default_factory=list)
    ribbons: list[CliffRibbonSpec] = field(default_factory=list)
    trees: list[CanopyTree] = field(default_factory=list)
    pass_tiles: set[tuple[int, int]] = field(default_factory=set)
    ridge_lip_tiles: set[tuple[int, int]] = field(default_factory=set)
    pocket_interiors: dict[str, set[tuple[int, int]]] = field(default_factory=dict)
    contraptions: list[dict[str, Any]] = field(default_factory=list)
    hydrology_graph: dict[str, Any] = field(default_factory=dict)
    gated_pockets: list[dict[str, Any]] = field(default_factory=list)
    vignettes: list[dict[str, Any]] = field(default_factory=list)
    toybox_entries: list[dict[str, Any]] = field(default_factory=list)
    toybox_clusters: list[dict[str, Any]] = field(default_factory=list)
    shortcuts: list[dict[str, Any]] = field(default_factory=list)
    underworld_tunnels: list[dict[str, Any]] = field(default_factory=list)
    oneway_latches: dict[tuple[int, int], tuple[int, int]] = field(default_factory=dict)  # local (lx,ly) -> allowed travel (dx,dy)
    zipline_edges: dict[tuple[int, int], tuple[int, int]] = field(default_factory=dict)   # local start -> local landing
    tortoise_ferry_edges: dict[tuple[int, int], tuple[tuple[int, int], list[set[str]]]] = field(default_factory=dict)  # local near bank -> (far bank, unlock_kits)
    solved_gate_unlocks: dict[tuple[int, int], list[set[str]]] = field(default_factory=dict)  # local `G`/`N`/`I` barrier -> candidate item sets that unlock its contraption

    @classmethod
    def create(
        cls,
        biome_id: str,
        title: str,
        dominant_bomb: str,
        wx0: int,
        wy0: int,
        w: int,
        h: int,
        grass_char: str,
    ) -> "BiomeMap":
        default_owner = biome_id.replace("the-", "")
        return cls(
            biome_id=biome_id,
            title=title,
            dominant_bomb=dominant_bomb,
            wx0=wx0,
            wy0=wy0,
            w=w,
            h=h,
            default_owner=default_owner,
            grid=[[grass_char for _ in range(w)] for _ in range(h)],
            biome_owner=[[default_owner for _ in range(w)] for _ in range(h)],
            protected=[[False for _ in range(w)] for _ in range(h)],
        )

    def in_bounds(self, lx: int, ly: int) -> bool:
        return 0 <= lx < self.w and 0 <= ly < self.h

    def to_local(self, wx: int, wy: int) -> tuple[int, int]:
        return wx - self.wx0, wy - self.wy0

    def to_world(self, lx: int, ly: int) -> tuple[int, int]:
        return lx + self.wx0, ly + self.wy0

    def set(self, lx: int, ly: int, ch: str, protect: bool = False) -> None:
        if self.in_bounds(lx, ly):
            self.grid[ly][lx] = ch
            if protect:
                self.protected[ly][lx] = True

    def set_world(self, wx: int, wy: int, ch: str, protect: bool = False) -> None:
        self.set(wx - self.wx0, wy - self.wy0, ch, protect=protect)

    def get(self, lx: int, ly: int, default: str = "#") -> str:
        if self.in_bounds(lx, ly):
            return self.grid[ly][lx]
        return default

    def get_world(self, wx: int, wy: int, default: str = "#") -> str:
        return self.get(wx - self.wx0, wy - self.wy0, default=default)

    def add_marker_world(
        self,
        id_: str,
        kind: str,
        wx: int,
        wy: int,
        label: str,
        **meta: Any,
    ) -> Marker:
        lx, ly = self.to_local(wx, wy)
        m = Marker(id=id_, kind=kind, x=lx, y=ly, wx=wx, wy=wy, label=label, meta=meta)
        self.markers.append(m)
        return m

    def to_json_dict(self, tile_schema_version: int, linter_report: dict[str, Any]) -> dict[str, Any]:
        """Serialize complete biome map data for TypeScript runtime & Puzzle Lab."""
        enriched_pockets: list[dict[str, Any]] = []
        for p in self.gated_pockets:
            pid = p["id"]
            interior_pts = self.pocket_interiors.get(pid, set())
            entry = dict(p)
            entry["interior_tile_count"] = len(interior_pts)
            entry["interior_world_spans"] = _encode_coord_spans_world(interior_pts, self.wx0, self.wy0)
            enriched_pockets.append(entry)

        return {
            "format": "sneak-biome-map-v1",
            "tile_schema_version": tile_schema_version,
            "biome_id": self.biome_id,
            "title": self.title,
            "dominant_bomb": self.dominant_bomb,
            "window": {"wx0": self.wx0, "wy0": self.wy0, "w": self.w, "h": self.h},
            "default_owner": self.default_owner,
            "rows": ["".join(row) for row in self.grid],
            "owner_rle": _encode_owner_rle(self.biome_owner),
            "tree_tuple_fields": ["wx", "wy", "size", "variant"],
            "trees": [[t.x + self.wx0, t.y + self.wy0, t.size, t.variant] for t in self.trees],
            "markers": [asdict(m) for m in self.markers],
            "rays": [
                {
                    "kind": r.kind,
                    "wx0": r.x0 + self.wx0,
                    "wy0": r.y0 + self.wy0,
                    "wx1": r.x1 + self.wx0,
                    "wy1": r.y1 + self.wy0,
                    "label": r.label,
                }
                for r in self.rays
            ],
            "contraptions": self.contraptions,
            "hydrology_graph": self.hydrology_graph,
            "gated_pockets": enriched_pockets,
            "toybox_entries": self.toybox_entries,
            "toybox_clusters": self.toybox_clusters,
            "vignettes": self.vignettes,
            "shortcuts": self.shortcuts,
            "underworld_tunnels": self.underworld_tunnels,
            "cliffs": [
                {
                    "id": rb.id,
                    "archetype": rb.archetype,
                    "mode": rb.mode,
                    "world_coords": [[lx + self.wx0, ly + self.wy0] for (lx, ly) in rb.coords],
                }
                for rb in self.ribbons
            ],
            "linter_report": linter_report,
        }


def _format_compact_json(obj: Any, indent: int = 0) -> str:
    """Pure linear O(N) deterministic JSON formatter (zero regexes, zero backtracking)."""
    if indent > 24:
        raise ValueError("JSON nesting depth exceeded safety bound")
    pad = " " * indent
    inner_pad = " " * (indent + 2)
    if isinstance(obj, dict):
        if not obj:
            return "{}"
        if all(isinstance(v, (int, float, str, bool)) or v is None for v in obj.values()) and len(obj) <= 6:
            parts = [f"{json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}" for k, v in obj.items()]
            one_line = "{ " + ", ".join(parts) + " }"
            if len(one_line) <= 110:
                return one_line
        items = [f"{inner_pad}{json.dumps(k, ensure_ascii=False)}: {_format_compact_json(v, indent + 2)}" for k, v in obj.items()]
        return "{\n" + ",\n".join(items) + "\n" + pad + "}"
    if isinstance(obj, list):
        if not obj:
            return "[]"
        if all(isinstance(x, (int, float, bool)) or x is None for x in obj) and len(obj) <= 8:
            return "[" + ", ".join(json.dumps(x, ensure_ascii=False) for x in obj) + "]"
        if len(obj) == 2 and isinstance(obj[0], str) and isinstance(obj[1], int):
            return f"[{json.dumps(obj[0], ensure_ascii=False)}, {obj[1]}]"
        items = [f"{inner_pad}{_format_compact_json(x, indent + 2)}" for x in obj]
        return "[\n" + ",\n".join(items) + "\n" + pad + "]"
    return json.dumps(obj, ensure_ascii=False)


def dumps_compact_map_json(data: dict[str, Any]) -> str:
    """Deterministic, git-friendly JSON serializer (~150 KB, O(N), zero regexes)."""
    return _format_compact_json(data, 0) + "\n"
