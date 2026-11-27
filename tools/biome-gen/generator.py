"""100% generic data-driven Organic Continuous Biome Generator (L3 -> L2 -> L1).

Generates authentic *Link's Awakening* / *Minish Cap* woodland & crag topography:
  - Gently meandering highland border escarpments ("up from both sides", 0 CAD straight bars)
  - FBM domain-warped metaball glade basins separated by wide (`6-16` tile), undulating
    mixed-terrain massifs (ancient oak groves, rocky crag outcrops, curved 2-row bluff
    escarpments, woodland tarns, and grated aqueduct creeks — ZERO rectangular hedge boxes!)
  - Funnel-shaped natural chokepoint passes wedged between boulder/oak shoulders
  - Cohesive interior grove islands framing genuinely open sunlit clearings (0 salt-and-pepper scatter)
  - Flood-fill interior discovery from each pocket's `probe_world` (0 rectangle assumptions)

All loops are strictly bounded (`AGENTS.md` Rule #2: zero `while` loops).
"""

from __future__ import annotations

from collections import deque
import math
import random
from typing import Any

from tiles import (
    BiomeMap,
    CanopyTree,
    CliffRibbonSpec,
    RayOverlay,
    TileVocab,
)

DIR_DELTAS: dict[str, tuple[int, int]] = {
    "N": (0, -1),
    "S": (0, 1),
    "E": (1, 0),
    "W": (-1, 0),
}


def reflect_dir(d: str, slash: str) -> str:
    """Reflect cardinal direction `N/S/E/W` off a 45° mirror (`\\` or `/`)."""
    dx, dy = DIR_DELTAS[d]
    if slash == "\\":
        ndx, ndy = dy, dx
    elif slash == "/":
        ndx, ndy = -dy, -dx
    else:
        raise ValueError(f"Invalid mirror slash {slash!r}; expected '\\\\' or '/'")
    for k, v in DIR_DELTAS.items():
        if v == (ndx, ndy):
            return k
    raise RuntimeError("Unreachable mirror reflection")


def _hash2(ix: int, iy: int, seed: int) -> float:
    """Deterministic lattice hash in `[-1.0, +1.0]`."""
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = n ^ (n >> 16)
    return (n / 2147483647.5) - 1.0


def _value_noise2(x: float, y: float, seed: int) -> float:
    ix = math.floor(x)
    iy = math.floor(y)
    fx = x - ix
    fy = y - iy
    ux = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0)
    uy = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0)
    v00 = _hash2(ix, iy, seed)
    v10 = _hash2(ix + 1, iy, seed)
    v01 = _hash2(ix, iy + 1, seed)
    v11 = _hash2(ix + 1, iy + 1, seed)
    a = v00 + ux * (v10 - v00)
    b = v01 + ux * (v11 - v01)
    return a + uy * (b - a)


def fbm2(x: float, y: float, seed: int) -> float:
    """Smooth 2-octave fractional Brownian motion in `[-1.0, +1.0]`."""
    return 0.67 * _value_noise2(x, y, seed) + 0.33 * _value_noise2(x * 2.13 + 17.3, y * 2.13 - 11.7, seed + 97)


class BiomeGenerator:
    """Generic L3 -> L2 -> L1 organic continuous biome generator."""

    def __init__(
        self,
        vocab: TileVocab,
        estate_skeleton: dict[str, Any],
        biome_spec: dict[str, Any],
    ):
        self.vocab = vocab
        self.skeleton = estate_skeleton
        self.spec = biome_spec
        self.biome_id: str = biome_spec["biome_id"]
        self.seed: int = int(biome_spec.get("seed", 1))
        self.rng = random.Random(self.seed)

        biome_meta = next((b for b in estate_skeleton["biomes"] if b["id"] == self.biome_id), None)
        if biome_meta is None:
            raise ValueError(f"Biome {self.biome_id!r} not found in estate_skeleton.json")
        self.biome_meta = biome_meta

        win = biome_spec["window"]
        self.bmap = BiomeMap.create(
            biome_id=self.biome_id,
            title=biome_meta["title"],
            dominant_bomb=biome_meta["dominant_bomb"],
            wx0=int(win["wx0"]),
            wy0=int(win["wy0"]),
            w=int(win["w"]),
            h=int(win["h"]),
            grass_char=vocab.ch("grass"),
        )
        self.bmap.contraptions = list(biome_spec.get("contraptions", []))
        self.bmap.hydrology_graph = dict(biome_spec.get("hydrology_graph", {}))
        self.bmap.gated_pockets = list(biome_spec.get("gated_pockets", []))
        self.bmap.toybox_clusters = list(biome_spec.get("toybox_clusters", []))
        self.bmap.vignettes = list(biome_spec.get("vignettes", []))
        self.bmap.shortcuts = list(biome_spec.get("shortcuts", []))
        self.bmap.underworld_tunnels = list(biome_spec.get("underworld_tunnels", []))

        self._ridge_mask: set[tuple[int, int]] = set()
        self._massif_mask: set[tuple[int, int]] = set()
        self._gate_mask: set[tuple[int, int]] = set()
        self._shortcut_mask: set[tuple[int, int]] = set()
        self._laser_corridor: set[tuple[int, int]] = set()

    def generate(self) -> BiomeMap:
        self._pass1_l3_macro_skeleton()
        self._pass2_l2_organic_massifs_contraptions_and_pois()
        self._pass3_l1_cliffs_groves_beads_and_wardens()
        self._discover_flood_fill_pocket_interiors()
        return self.bmap

    # ------------------------------------------------------------------
    # Geometry & Painting Helpers
    # ------------------------------------------------------------------
    def _fill_world_rect(self, x0: int, y0: int, x1: int, y1: int, ch: str, protect: bool = False) -> None:
        for wy in range(y0, y1 + 1):
            for wx in range(x0, x1 + 1):
                self.bmap.set_world(wx, wy, ch, protect=protect)

    def _paint_polyline(
        self,
        pts: list[list[int]] | list[tuple[int, int]],
        ch: str,
        radius: float,
        protect: bool = True,
        respect_protected: bool = False,
        allow_through_massif: bool = False,
    ) -> None:
        r_ceil = int(math.ceil(radius)) + 1
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            steps = max(abs(x1 - x0), abs(y1 - y0), 1) * 2
            for i in range(steps + 1):
                t = i / steps
                cx = x0 + (x1 - x0) * t
                cy = y0 + (y1 - y0) * t
                # Gentle sub-tile organic curve on dirt footpaths
                if ch == self.vocab.ch("dirt_path"):
                    wob = 0.9 * math.sin(t * math.pi) * fbm2(cx * 0.08, cy * 0.08, self.seed + 31)
                    cx += wob
                    cy -= wob
                for dy in range(-r_ceil, r_ceil + 1):
                    for dx in range(-r_ceil, r_ceil + 1):
                        if dx * dx + dy * dy <= radius * radius:
                            wx, wy = int(round(cx + dx)), int(round(cy + dy))
                            lx, ly = self.bmap.to_local(wx, wy)
                            if not self.bmap.in_bounds(lx, ly) or (wx, wy) in self._ridge_mask:
                                continue
                            if respect_protected and self.bmap.protected[ly][lx]:
                                continue
                            if not allow_through_massif and (wx, wy) in self._massif_mask and (wx, wy) not in self._gate_mask:
                                continue
                            if allow_through_massif:
                                self._massif_mask.discard((wx, wy))
                            self.bmap.set(lx, ly, ch, protect=protect)

    def _clear_clearing_world(self, wx: int, wy: int, rad: float, floor_ch: str) -> None:
        r_int = int(math.ceil(rad)) + 1
        for dy in range(-r_int, r_int + 1):
            for dx in range(-r_int, r_int + 1):
                tx, ty = wx + dx, wy + dy
                if (tx, ty) in self._ridge_mask:
                    continue
                wob = 0.6 * fbm2(tx * 0.2, ty * 0.2, self.seed + 51)
                if math.hypot(dx, dy) <= rad + wob:
                    self._massif_mask.discard((tx, ty))
                    self.bmap.set_world(tx, ty, floor_ch, protect=True)

    # ------------------------------------------------------------------
    # PASS 1 (L3): Owner Regions, Meandering Highland Ridges, Ring Road & Hydrology
    # ------------------------------------------------------------------
    def _ridge_meander_offset(self, coord: int, c0: int, c1: int, amp: float, pin_intervals: list[tuple[int, int]], salt: int) -> int:
        if amp <= 0.0:
            return 0
        # Smoothly damp meander to 0 near endpoints, road passes, and Twin Divide
        edge_dist = min(coord - c0, c1 - coord)
        damp = min(1.0, max(0.0, edge_dist / 10.0))
        for p0, p1 in pin_intervals:
            if p0 <= coord <= p1:
                return 0
            d_pin = min(abs(coord - p0), abs(coord - p1))
            damp = min(damp, min(1.0, d_pin / 9.0))
        raw = amp * damp * fbm2(coord * 0.045, salt * 3.7, self.seed + salt)
        return int(round(raw))

    def _pass1_l3_macro_skeleton(self) -> None:
        v = self.vocab

        # 1. Initial biome ownership regions
        for reg in self.spec.get("owner_regions", []):
            owner = reg["owner"]
            x0, y0, x1, y1 = reg["rect"]
            for wy in range(y0, y1 + 1):
                for wx in range(x0, x1 + 1):
                    lx, ly = self.bmap.to_local(wx, wy)
                    if self.bmap.in_bounds(lx, ly):
                        self.bmap.biome_owner[ly][lx] = owner

        # Collect road-pass pin intervals so ridges straighten cleanly through stone pass gates
        pass_x_pins = [(p["rect"][0] - 3, p["rect"][2] + 3) for p in self.spec.get("road_passes", [])]
        pass_y_pins = [(p["rect"][1] - 3, p["rect"][3] + 3) for p in self.spec.get("road_passes", [])]

        ch_face = v.ch("ledge_face")
        ch_crest = v.ch("ridge_crest")
        ch_lip_n = v.ch("ledge_n")
        ch_lip_s = v.ch("ledge_s")
        ch_lip_w = v.ch("ledge_w")
        ch_lip_e = v.ch("ledge_e")
        ch_rock = v.ch("rock_wall")
        ch_fence = v.ch("low_fence")

        # 2. Stamp Gently Meandering Raised Elevation Ridge Escarpments ("Up From Both Sides")
        crest_centers: list[tuple[str, int, int, str | None]] = []
        for r_idx, ridge in enumerate(self.spec.get("raised_border_ridges", [])):
            x0, y0, x1, y1 = ridge["rect"]
            orient = ridge["orientation"]
            amp = float(ridge.get("meander_amp", 0.0))
            twin_y = ridge.get("twin_trench_y")
            rid = ridge["id"]

            if orient == "horizontal":
                base_mid_y = (y0 + y1) // 2
                half_h = (y1 - y0) // 2
                prev_mid: int | None = None
                for wx in range(x0, x1 + 1):
                    off = self._ridge_meander_offset(wx, x0, x1, amp, pass_x_pins, 101 + r_idx * 17)
                    mid_y = base_mid_y + off
                    wy_lo, wy_hi = mid_y - half_h, mid_y + half_h
                    for wy in range(wy_lo, wy_hi + 1):
                        if wy == mid_y:
                            ch = ch_crest
                        elif wy == mid_y - 1 and half_h >= 3:
                            ch = ch_lip_n
                        elif wy == mid_y + 1 and half_h >= 3:
                            ch = ch_lip_s
                        else:
                            ch = ch_face
                        self.bmap.set_world(wx, wy, ch, protect=True)
                        self._ridge_mask.add((wx, wy))
                    # Seal 1-tile meander steps with `#` rock buttress so `H` crest never opens a diagonal seam
                    if prev_mid is not None and prev_mid != mid_y:
                        for sy in range(min(prev_mid, mid_y) - 1, max(prev_mid, mid_y) + 2):
                            self.bmap.set_world(wx, sy, ch_rock, protect=True)
                            self._ridge_mask.add((wx, sy))
                    prev_mid = mid_y
                    crest_centers.append(("h", wx, mid_y, rid))
            else:
                base_mid_x = (x0 + x1) // 2
                half_w = (x1 - x0) // 2
                pins = list(pass_y_pins)
                if twin_y:
                    pins.append((twin_y[0] - 4, twin_y[1] + 4))
                prev_mid = None
                for wy in range(y0, y1 + 1):
                    off = self._ridge_meander_offset(wy, y0, y1, amp, pins, 211 + r_idx * 19)
                    mid_x = base_mid_x + off
                    wx_lo, wx_hi = mid_x - half_w, mid_x + half_w
                    in_trench = twin_y is not None and twin_y[0] <= wy <= twin_y[1]
                    is_trench_shoulder = twin_y is not None and wy in (twin_y[0] - 1, twin_y[1] + 1)
                    for wx in range(wx_lo, wx_hi + 1):
                        if is_trench_shoulder:
                            ch = ch_rock
                        elif in_trench:
                            if wx == wx_lo:
                                ch = ch_lip_e
                            elif wx == wx_hi:
                                ch = ch_lip_w
                            elif wx == mid_x:
                                ch = ch_fence
                            else:
                                ch = ch_face
                        else:
                            if wx == mid_x:
                                ch = ch_crest
                            elif wx == mid_x - 1 and half_w >= 3:
                                ch = ch_lip_w
                            elif wx == mid_x + 1 and half_w >= 3:
                                ch = ch_lip_e
                            else:
                                ch = ch_face
                        self.bmap.set_world(wx, wy, ch, protect=True)
                        self._ridge_mask.add((wx, wy))
                    if prev_mid is not None and prev_mid != mid_x:
                        for sx in range(min(prev_mid, mid_x) - 1, max(prev_mid, mid_x) + 2):
                            self.bmap.set_world(sx, wy, ch_rock, protect=True)
                            self._ridge_mask.add((sx, wy))
                    prev_mid = mid_x
                    crest_centers.append(("v", mid_x, wy, rid))

        # Keep `biome_owner` synchronized with meandering ridge spines so no default-owner tile leaks across!
        for kind_hv, cx, cy, rid in crest_centers:
            if kind_hv == "h" and "north_quarry" in rid:
                for wy in range(self.bmap.wy0, cy + 1):
                    lx, ly = self.bmap.to_local(cx, wy)
                    if self.bmap.in_bounds(lx, ly):
                        self.bmap.biome_owner[ly][lx] = "quarry"
            elif kind_hv == "h" and "garden_south" in rid:
                for wy in range(self.bmap.wy0, cy + 1):
                    lx, ly = self.bmap.to_local(cx, wy)
                    if self.bmap.in_bounds(lx, ly) and cx >= 170:
                        self.bmap.biome_owner[ly][lx] = "garden"
            elif kind_hv == "v" and "garden_west" in rid:
                for wx in range(cx, self.bmap.wx0 + self.bmap.w):
                    lx, ly = self.bmap.to_local(wx, cy)
                    if self.bmap.in_bounds(lx, ly) and cy <= 500:
                        self.bmap.biome_owner[ly][lx] = "garden"
            elif kind_hv == "v" and "east_shore" in rid:
                for wx in range(cx, self.bmap.wx0 + self.bmap.w):
                    lx, ly = self.bmap.to_local(wx, cy)
                    if self.bmap.in_bounds(lx, ly) and cy >= 500:
                        self.bmap.biome_owner[ly][lx] = "shore"

        # Reinforce ridge T-junction corners so intersecting spines have solid rock/crest cores
        for ridge in self.spec.get("raised_border_ridges", []):
            x0, y0, x1, y1 = ridge["rect"]
            if ridge["orientation"] == "horizontal" and float(ridge.get("meander_amp", 0.0)) == 0.0:
                mid_y = (y0 + y1) // 2
                for wx in range(x0, x1 + 1):
                    self.bmap.set_world(wx, mid_y, ch_crest, protect=True)
            elif ridge["orientation"] == "vertical" and float(ridge.get("meander_amp", 0.0)) == 0.0:
                mid_x = (x0 + x1) // 2
                for wy in range(y0, y1 + 1):
                    self.bmap.set_world(mid_x, wy, ch_crest, protect=True)

        # 3. Paint Ring Road, Feeder Roads & Mountain Road Passes
        for road in self.spec.get("roads", []):
            tile_ch = v.ch(road["tile"])
            self._paint_polyline(road["waypoints"], tile_ch, float(road["radius"]), protect=True, allow_through_massif=True)

        ch_cobble = v.ch("cobble_road")
        for rpass in self.spec.get("road_passes", []):
            rx0, ry0, rx1, ry1 = rpass["rect"]
            for wy in range(ry0 - 1, ry1 + 2):
                for wx in range(rx0 - 1, rx1 + 2):
                    if rx0 <= wx <= rx1 and ry0 <= wy <= ry1:
                        self.bmap.set_world(wx, wy, ch_cobble, protect=True)
                        self._ridge_mask.discard((wx, wy))
                    elif (wx, wy) in self._ridge_mask:
                        self.bmap.set_world(wx, wy, ch_rock, protect=True)
            bx0, by0, bx1, by1 = rpass["pass_band"]
            for wy in range(by0, by1 + 1):
                for wx in range(bx0, bx1 + 1):
                    lx, ly = self.bmap.to_local(wx, wy)
                    if self.bmap.in_bounds(lx, ly):
                        self.bmap.pass_tiles.add((lx, ly))

        # 4. Stamp Roadside Lookout from `estate_skeleton.json`
        lo = self.biome_meta.get("lookout")
        if lo:
            lx_w, ly_w = int(lo["x"]), int(lo["y"])
            self._clear_clearing_world(lx_w, ly_w, 3.6, v.ch("plaza"))
            self.bmap.set_world(lx_w, ly_w, v.ch("lookout"), protect=True)
            self.bmap.add_marker_world(lo["id"], "lookout", lx_w, ly_w, f"{lo['id']} {lo['name']}")

        # 5. Rasterize Hydrology Graph (`nodes` + `segments`) & Culvert Bridges
        hydro = self.spec.get("hydrology_graph", {})
        nodes_by_id: dict[str, dict[str, Any]] = {n["id"]: n for n in hydro.get("nodes", [])}

        for seg in hydro.get("segments", []):
            n0 = nodes_by_id[seg["from"]]
            n1 = nodes_by_id[seg["to"]]
            seg_ch = v.ch(seg.get("initial_tile", seg["tile"]))
            half_w = max(0, int(seg.get("width", 3)) // 2)
            x0, y0 = int(n0["x"]), int(n0["y"])
            x1, y1 = int(n1["x"]), int(n1["y"])
            steps = max(abs(x1 - x0), abs(y1 - y0), 1)
            for i in range(steps + 1):
                cx = int(round(x0 + (x1 - x0) * (i / steps)))
                cy = int(round(y0 + (y1 - y0) * (i / steps)))
                for dy in range(-half_w, half_w + 1):
                    for dx in range(-half_w, half_w + 1):
                        wx, wy = cx + dx, cy + dy
                        if (wx, wy) in self._ridge_mask:
                            continue
                        self.bmap.set_world(wx, wy, seg_ch, protect=True)

        for node in hydro.get("nodes", []):
            nx, ny = int(node["x"]), int(node["y"])
            kind = node["kind"]
            rad = float(node.get("radius", 0))
            if kind in ("source", "local_sink") and rad > 0:
                default_w = "deep_water" if kind == "source" else "shallow_water"
                wch = v.ch(node.get("initial_tile", default_w))
                r_i = int(math.ceil(rad)) + 2
                for dy in range(-r_i, r_i + 1):
                    for dx in range(-r_i, r_i + 1):
                        wob = 1.1 * fbm2((nx + dx) * 0.18, (ny + dy) * 0.18, self.seed + 63)
                        if math.hypot(dx, dy) <= rad + wob and (nx + dx, ny + dy) not in self._ridge_mask:
                            self.bmap.set_world(nx + dx, ny + dy, wch, protect=True)
                if kind == "local_sink" and node.get("sunken_plinth"):
                    self.bmap.set_world(nx, ny + 1, v.ch("plaza"), protect=True)
            elif kind == "veil":
                for dx in range(-1, 2):
                    self.bmap.set_world(nx + dx, ny, v.ch("waterfall"), protect=True)
            elif kind == "y_sluice":
                self.bmap.set_world(nx, ny, v.ch("sluice_valve"), protect=True)
            elif kind == "raft_dock":
                self._fill_world_rect(nx - 1, ny - 1, nx + 1, ny + 1, v.ch("raft_dock"), protect=True)

        for culv in self.spec.get("culvert_bridges", []):
            cx0, cy0, cx1, cy1 = culv["rect"]
            self._fill_world_rect(cx0, cy0, cx1, cy1, v.ch("bridge"), protect=True)

        dam = self.biome_meta.get("dam")
        if dam:
            dx_w, dy_w = int(dam["x"]), int(dam["y"])
            for sdy in (-1, 0, 1):
                for sdx in (-1, 0, 1):
                    if self.bmap.get_world(dx_w + sdx, dy_w + sdy) not in v.water_conduit_chars:
                        self.bmap.set_world(dx_w + sdx, dy_w + sdy, v.ch("plaza"), protect=True)
            # Ensure dry stone abutment on the south & west approaches to the Dam gate
            self.bmap.set_world(dx_w - 1, dy_w, v.ch("plaza"), protect=True)
            self.bmap.set_world(dx_w, dy_w + 1, v.ch("plaza"), protect=True)
            self.bmap.set_world(dx_w - 1, dy_w + 1, v.ch("plaza"), protect=True)
            self.bmap.set_world(dx_w, dy_w, v.ch("dam_gate"), protect=True)
            self.bmap.add_marker_world(dam["id"], "dam", dx_w, dy_w, f"{dam['id']} {dam['name']}")

    # ------------------------------------------------------------------
    # PASS 2 (L2): Organic Metaball Glades, Undulating Massifs, Chokepoint Gates & POIs
    # ------------------------------------------------------------------
    @staticmethod
    def _lobe_signed_dist(wx_p: float, wy_p: float, lobes: list[list[float]]) -> float:
        """Signed approximate tile distance to a union of ellipses (negative inside, positive outside)."""
        best = 1e9
        for cx, cy, rx, ry in lobes:
            norm = math.hypot((wx_p - cx) / max(1.0, rx), (wy_p - cy) / max(1.0, ry))
            d_tiles = (norm - 1.0) * min(rx, ry)
            if d_tiles < best:
                best = d_tiles
        return best

    def _pass2_l2_organic_massifs_contraptions_and_pois(self) -> None:
        v = self.vocab
        water_chars = {
            v.ch("shallow_water"),
            v.ch("dry_channel"),
            v.ch("sluice_valve"),
            v.ch("deep_water"),
            v.ch("current_n"),
            v.ch("current_s"),
            v.ch("current_e"),
            v.ch("current_w"),
            v.ch("waterfall"),
        }
        ch_grate = v.ch("grate")
        ch_canopy = v.ch("canopy_solid")
        ch_rock = v.ch("rock_wall")
        ch_face = v.ch("ledge_face")
        ch_lip_s = v.ch("ledge_s")

        # 1. Build list of all organic regions (open 0-item glades + gated pocket glades) with AABB bounds
        regions: list[dict[str, Any]] = []
        for og in self.spec.get("open_glades", []):
            lobes = og.get("lobes", [])
            if not lobes:
                continue
            bx0 = min(c[0] - c[2] for c in lobes) - 22.0
            bx1 = max(c[0] + c[2] for c in lobes) + 22.0
            by0 = min(c[1] - c[3] for c in lobes) - 22.0
            by1 = max(c[1] + c[3] for c in lobes) + 22.0
            regions.append({"id": og["id"], "kind": "open", "style": "ancient_thicket", "lobes": lobes, "bbox": (bx0, by0, bx1, by1)})
        for gp in self.spec.get("gated_pockets", []):
            lobes = gp.get("lobes", [])
            if not lobes:
                continue
            bx0 = min(c[0] - c[2] for c in lobes) - 22.0
            bx1 = max(c[0] + c[2] for c in lobes) + 22.0
            by0 = min(c[1] - c[3] for c in lobes) - 22.0
            by1 = max(c[1] + c[3] for c in lobes) + 22.0
            regions.append(
                {
                    "id": gp["id"],
                    "kind": "pocket",
                    "style": gp.get("barrier_style", "ancient_thicket"),
                    "lobes": lobes,
                    "bbox": (bx0, by0, bx1, by1),
                }
            )

        # Evaluate FBM-warped Voronoi-metaball field across the biome window:
        # Every pair of neighboring glades is separated by an undulating `>= 6.2`-tile natural massif!
        bluff_crest_pts: set[tuple[int, int]] = set()
        for ly in range(self.bmap.h):
            wy = ly + self.bmap.wy0
            for lx in range(self.bmap.w):
                wx = lx + self.bmap.wx0
                if (wx, wy) in self._ridge_mask:
                    continue
                wx_p = wx + 6.0 * fbm2(wx * 0.042, wy * 0.042, self.seed + 11)
                wy_p = wy + 6.0 * fbm2(wx * 0.042 + 31.7, wy * 0.042 - 19.3, self.seed + 23)

                d1, r1 = 1e9, None
                d2, r2 = 1e9, None
                for reg in regions:
                    bx0, by0, bx1, by1 = reg["bbox"]
                    if not (bx0 <= wx_p <= bx1 and by0 <= wy_p <= by1):
                        continue
                    d = self._lobe_signed_dist(wx_p, wy_p, reg["lobes"])
                    if d < d1:
                        d2, r2 = d1, r1
                        d1, r1 = d, reg
                    elif d < d2:
                        d2, r2 = d, reg

                in_glade = (d1 < 0.0) and ((d2 - d1) > 6.2)
                if in_glade:
                    continue

                # `(wx, wy)` lies in the undulating natural terrain massif between glades!
                cur = self.bmap.get(lx, ly)
                if cur in (v.ch("cobble_road"), v.ch("bridge"), v.ch("lookout")):
                    continue
                if cur in water_chars:
                    # Seal any water/dry-aqueduct tile crossing a massif between distinct glades with iron culvert grates (`g`)
                    self.bmap.set(lx, ly, ch_grate, protect=True)
                    continue
                if self.bmap.protected[ly][lx]:
                    continue

                style = r1["style"] if r1 else "ancient_thicket"
                if r2 and "bluff_escarpment" in (r1["style"], r2["style"]) and abs(d2 - d1) <= 2.4:
                    bluff_crest_pts.add((wx, wy))
                    self.bmap.set(lx, ly, ch_rock, protect=True)
                elif style == "crag_and_thicket" and fbm2(wx * 0.14, wy * 0.14, self.seed + 41) > 0.22:
                    self.bmap.set(lx, ly, ch_rock, protect=True)
                else:
                    self.bmap.set(lx, ly, ch_canopy, protect=False)
                self._massif_mask.add((wx, wy))

        # Sculpt the SW Bluff Escarpment crest into a curved 2-row rocky cliff face + boulders
        for wx, wy in sorted(bluff_crest_pts):
            if (wx, wy - 1) not in bluff_crest_pts and (wx, wy + 1) in bluff_crest_pts and (wx, wy + 2) in bluff_crest_pts:
                self.bmap.set_world(wx, wy, ch_lip_s, protect=True)
                self.bmap.set_world(wx, wy + 1, ch_face, protect=True)
                self.bmap.set_world(wx, wy + 2, ch_face, protect=True)

        # 2. Stamp Organic Woodland Tarn (`moat_pond`) if declared on any pocket
        for pocket in self.spec.get("gated_pockets", []):
            pond = pocket.get("moat_pond")
            if not pond:
                continue
            pcx, pcy = float(pond["cx"]), float(pond["cy"])
            orx, ory = float(pond["outer_rx"]), float(pond["outer_ry"])
            irx, iry = float(pond["island_rx"]), float(pond["island_ry"])
            scan_x = int(math.ceil(orx)) + 4
            scan_y = int(math.ceil(ory)) + 4
            for dy in range(-scan_y, scan_y + 1):
                for dx in range(-scan_x, scan_x + 1):
                    wx, wy = int(pcx + dx), int(pcy + dy)
                    if (wx, wy) in self._ridge_mask:
                        continue
                    sh_wob = 0.11 * fbm2(wx * 0.16, wy * 0.16, self.seed + 71)
                    is_wob = 0.10 * fbm2(wx * 0.22, wy * 0.22, self.seed + 83)
                    d_out = math.hypot(dx / orx, dy / ory) + sh_wob
                    d_isl = math.hypot(dx / irx, dy / iry) + is_wob
                    if d_isl <= 1.0:
                        self._massif_mask.discard((wx, wy))
                        self.bmap.set_world(wx, wy, v.ch("grass"), protect=True)
                    elif d_out <= 1.0:
                        self._massif_mask.discard((wx, wy))
                        self.bmap.set_world(wx, wy, v.ch("deep_water"), protect=True)
                    elif d_out <= 1.12:
                        self._massif_mask.discard((wx, wy))
                        self.bmap.set_world(wx, wy, v.ch("shallow_water"), protect=True)

        # 3. Carve Natural Funnel Passes & Wedge Chokepoint Obstacles (`gates`) Between Boulder/Oak Shoulders
        for pocket in self.spec.get("gated_pockets", []):
            bstyle = pocket.get("barrier_style", "ancient_thicket")
            shoulder_ch = ch_rock if bstyle in ("bluff_escarpment", "crag_and_thicket") else ch_canopy
            for gate in pocket.get("gates", []):
                gx, gy = int(gate["at"][0]), int(gate["at"][1])
                fx, fy = int(gate["from"][0]), int(gate["from"][1])
                tx, ty = int(gate["to"][0]), int(gate["to"][1])
                axis = gate.get("axis", "ew")
                depth = int(gate.get("depth", 2))
                width = int(gate.get("width", 3))
                gch = v.ch(gate["tile"])

                # Carve gentle winding approach trail from outer glade -> throat -> inner glade
                self._paint_polyline(
                    [[fx, fy], [gx, gy], [tx, ty]],
                    v.ch("dirt_path"),
                    radius=1.35,
                    protect=True,
                    allow_through_massif=True,
                )

                half_w = width // 2
                d_lo = -(depth // 2)
                d_hi = d_lo + depth - 1

                if axis == "ew":
                    # Reinforce solid north/south throat shoulders so Sneak cannot slip around diagonally
                    for sdx in range(d_lo - 1, d_hi + 2):
                        for sdy in range(-half_w - 3, half_w + 4):
                            wx, wy = gx + sdx, gy + sdy
                            if abs(sdy) > half_w:
                                self.bmap.set_world(wx, wy, shoulder_ch, protect=True)
                                self._massif_mask.add((wx, wy))
                        for sdy in range(-half_w, half_w + 1):
                            if d_lo <= sdx <= d_hi:
                                self.bmap.set_world(gx + sdx, gy + sdy, gch, protect=True)
                                self._gate_mask.add((gx + sdx, gy + sdy))
                                self._massif_mask.discard((gx + sdx, gy + sdy))
                    # Accent gate throat with two natural mossy gatepost boulders
                    self.bmap.set_world(gx + d_lo - 1, gy - half_w - 1, v.ch("boulder"), protect=True)
                    self.bmap.set_world(gx + d_lo - 1, gy + half_w + 1, v.ch("boulder"), protect=True)
                else:
                    # `axis == "ns"`: reinforce solid west/east throat shoulders
                    for sdy in range(d_lo - 1, d_hi + 2):
                        for sdx in range(-half_w - 3, half_w + 4):
                            wx, wy = gx + sdx, gy + sdy
                            if abs(sdx) > half_w:
                                self.bmap.set_world(wx, wy, shoulder_ch, protect=True)
                                self._massif_mask.add((wx, wy))
                        for sdx in range(-half_w, half_w + 1):
                            if d_lo <= sdy <= d_hi:
                                self.bmap.set_world(gx + sdx, gy + sdy, gch, protect=True)
                                self._gate_mask.add((gx + sdx, gy + sdy))
                                self._massif_mask.discard((gx + sdx, gy + sdy))
                    self.bmap.set_world(gx - half_w - 1, gy + d_lo - 1, v.ch("boulder"), protect=True)
                    self.bmap.set_world(gx + half_w + 1, gy + d_lo - 1, v.ch("boulder"), protect=True)

        # 3b. Stamp Multi-Prop Toybox Entry Contraptions on Pocket Entrances (`0` bare B/% doors!)
        self._stamp_toybox_entries()

        # 4. Stamp Nooks from `estate_skeleton.json` (organic rounded clearing + small 3x3 stone doorstep + Doorway Bomb Crest)
        biome_nooks = [n for n in self.skeleton["nooks"] if n["biome"] == self.biome_id and n["layer"] == "surface"]
        twin_ids = {n["twin_with"] for n in biome_nooks if n.get("twin_with")}
        partner_nooks = [n for n in self.skeleton["nooks"] if n["id"] in twin_ids and n["layer"] == "surface"]

        for nook in biome_nooks + partner_nooks:
            nx, ny = int(nook["x"]), int(nook["y"])
            lx, ly = self.bmap.to_local(nx, ny)
            if not self.bmap.in_bounds(lx, ly):
                continue
            self._clear_clearing_world(nx, ny, 3.8, v.ch("grass"))
            self._fill_world_rect(nx - 1, ny - 1, nx + 1, ny + 1, v.ch("plaza"), protect=True)
            self.bmap.set_world(nx, ny, v.ch("nook_door"), protect=True)
            mk_kind = (
                "twin_nook"
                if nook["kind"] == "twin"
                else ("hidden_nook" if nook["kind"] == "hidden" else "nook")
            )
            self.bmap.add_marker_world(
                nook["id"],
                mk_kind,
                nx,
                ny,
                f"{nook['id']}: {nook['name']}",
                nook_name=nook["name"],
                nook_biome=nook["biome"],
                twin_with=nook.get("twin_with"),
                allowed_bombs=nook.get("allowed_bombs"),
            )

        # 5. Stamp Multi-Viewport Contraptions & Clear Optical Corridors
        for con in self.spec.get("contraptions", []):
            kind = con["kind"]
            if kind in ("laser_relay", "cross_border_twin"):
                em = con["emitter"]
                ex, ey, cur_dir = int(em["x"]), int(em["y"]), em["dir"]
                self._clear_clearing_world(ex, ey, 2.2, v.ch("grass"))
                self._fill_world_rect(ex - 1, ey - 1, ex + 1, ey + 1, v.ch("plaza"), protect=True)
                self.bmap.set_world(ex, ey, v.ch("brazier"), protect=True)
                self.bmap.add_marker_world(f"{con['id']}_EMIT", "emitter", ex, ey, "Sunbeam Emitter", dir=cur_dir)

                pts: list[tuple[int, int]] = [(ex, ey)]
                for mir in con.get("mirrors", []):
                    mx, my = int(mir["x"]), int(mir["y"])
                    pts.append((mx, my))
                    cur_dir = reflect_dir(cur_dir, mir["slash"])
                tgt = con["target"]
                tx, ty = int(tgt["x"]), int(tgt["y"])
                pts.append((tx, ty))

                keep_chars = water_chars | {
                    v.ch("ledge_face"),
                    v.ch("ledge_w"),
                    v.ch("ledge_e"),
                    v.ch("ledge_n"),
                    v.ch("ledge_s"),
                    v.ch("low_fence"),
                    v.ch("dam_gate"),
                    v.ch("nook_door"),
                    v.ch("brazier"),
                }
                for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                    steps = max(abs(bx - ax), abs(by - ay), 1)
                    for i in range(steps + 1):
                        rx = int(round(ax + (bx - ax) * (i / steps)))
                        ry = int(round(ay + (by - ay) * (i / steps)))
                        self._laser_corridor.add((rx, ry))
                        cur_ch = self.bmap.get_world(rx, ry)
                        if cur_ch not in keep_chars and (rx, ry) not in self._ridge_mask:
                            self._massif_mask.discard((rx, ry))
                            self.bmap.set_world(rx, ry, v.ch("grass"), protect=True)
                    lx0, ly0 = self.bmap.to_local(ax, ay)
                    lx1, ly1 = self.bmap.to_local(bx, by)
                    self.bmap.rays.append(RayOverlay("laser", lx0, ly0, lx1, ly1, con["id"]))

                for mir in con.get("mirrors", []):
                    mx, my = int(mir["x"]), int(mir["y"])
                    mount_ch = v.ch("pillar_l") if mir.get("mount") == "pillar_l" else v.ch("plaza")
                    self._clear_clearing_world(mx, my, 2.0, v.ch("grass"))
                    self.bmap.set_world(mx, my, mount_ch, protect=True)
                    if "wire_from" in mir:
                        wx_q, wy_q = int(mir["wire_from"][0]), int(mir["wire_from"][1])
                        self.bmap.set_world(wx_q, wy_q, v.ch("heavy_switch"), protect=True)
                    if "crate_start" in mir:
                        wx_w, wy_w = int(mir["crate_start"][0]), int(mir["crate_start"][1])
                        self.bmap.set_world(wx_w, wy_w, v.ch("wood_crate"), protect=True)
                    self.bmap.add_marker_world(
                        mir["id"],
                        "mirror",
                        mx,
                        my,
                        f"{mir['id']} ({mir['slash']})",
                        slash=mir["slash"],
                        initial_slash=mir.get("initial_slash", mir["slash"]),
                    )

                for bgate in con.get("beam_gates", []):
                    self.bmap.set_world(int(bgate["x"]), int(bgate["y"]), v.ch(bgate["tile"]), protect=True)

                for lgate in con.get("locked_gates", []):
                    gx_l, gy_l = int(lgate["x"]), int(lgate["y"])
                    w_tile = v.ch(lgate.get("wall_tile", "low_fence"))
                    for wcx, wcy in lgate.get("wall_cells", []):
                        self.bmap.set_world(int(wcx), int(wcy), w_tile, protect=True)
                    self.bmap.set_world(gx_l, gy_l, v.ch("gate"), protect=True)
                    gloc = self.bmap.to_local(gx_l, gy_l)
                    self.bmap.solved_gate_unlocks[gloc] = [set(k) for k in lgate.get("unlock_kits", [["fire"]])]

                smoke = con.get("smoke_lane")
                if smoke:
                    sx0, sy0, sx1, sy1 = smoke["rect"]
                    self._fill_world_rect(sx0, sy0, sx1, sy1, v.ch("dry_grass"), protect=True)
                    if "cover_rect" in smoke:
                        cx0, cy0, cx1, cy1 = smoke["cover_rect"]
                        self._fill_world_rect(cx0, cy0, cx1, cy1, v.ch("tall_grass"), protect=True)

                if tx != int(self.biome_meta["dam"]["x"]) or ty != int(self.biome_meta["dam"]["y"]):
                    self.bmap.set_world(tx, ty, v.ch("plaza"), protect=True)

                rhorn = con.get("reverse_horn")
                if rhorn:
                    hx0, hy0 = rhorn["from"]
                    hx1, hy1 = rhorn["to"]
                    steps = max(abs(hx1 - hx0), abs(hy1 - hy0), 1)
                    for i in range(steps + 1):
                        rx = int(round(hx0 + (hx1 - hx0) * (i / steps)))
                        ry = int(round(hy0 + (hy1 - hy0) * (i / steps)))
                        self._laser_corridor.add((rx, ry))
                        if (rx, ry) not in self._ridge_mask:
                            self._massif_mask.discard((rx, ry))
                            self.bmap.set_world(rx, ry, v.ch("plaza"), protect=True)
                    lx0, ly0 = self.bmap.to_local(hx0, hy0)
                    lx1, ly1 = self.bmap.to_local(hx1, hy1)
                    self.bmap.rays.append(RayOverlay("sound_cone", lx0, ly0, lx1, ly1, f"{con['id']}_horn"))

            elif kind == "zipline_shortcut":
                zx0, zy0 = con["from"]
                zx1, zy1 = con["to"]
                self.bmap.set_world(zx0, zy0, v.ch("zipline_anchor"), protect=True)
                self.bmap.set_world(zx1, zy1, v.ch("plaza"), protect=True)
                lx0, ly0 = self.bmap.to_local(zx0, zy0)
                lx1, ly1 = self.bmap.to_local(zx1, zy1)
                self.bmap.rays.append(RayOverlay("zipline", lx0, ly0, lx1, ly1, con["id"]))

        # 6. Stamp Winding Footpaths, Underworld Portals, Curios, Dormice & Squeak Gags
        for fp in self.spec.get("footpaths", []):
            self._paint_polyline(fp, v.ch("dirt_path"), 1.15, protect=True, respect_protected=True)

        for uw in self.spec.get("underworld_portals", []):
            ux, uy = int(uw["x"]), int(uw["y"])
            collar = uw.get("collar_gate")
            if collar:
                wall_ch = v.ch(collar.get("wall_tile", "rock_wall"))
                gate_ch = v.ch(collar.get("gate_tile", "cracked"))
                gdx, gdy = DIR_DELTAS[collar.get("gate_dir", "S")]
                for dy in range(-2, 3):
                    for dx in range(-2, 3):
                        wx_c, wy_c = ux + dx, uy + dy
                        if (wx_c, wy_c) in self._ridge_mask:
                            continue
                        if max(abs(dx), abs(dy)) == 2:
                            self.bmap.set_world(wx_c, wy_c, wall_ch, protect=True)
                            self._massif_mask.add((wx_c, wy_c))
                        else:
                            self._massif_mask.discard((wx_c, wy_c))
                            self.bmap.set_world(wx_c, wy_c, v.ch("dirt_path"), protect=True)
                for gs in (2, 3):
                    gx_c, gy_c = ux + gdx * gs, uy + gdy * gs
                    self._massif_mask.discard((gx_c, gy_c))
                    self._gate_mask.add((gx_c, gy_c))
                    self.bmap.set_world(gx_c, gy_c, gate_ch, protect=True)
                    if collar.get("unlock_kits"):
                        self.bmap.solved_gate_unlocks[self.bmap.to_local(gx_c, gy_c)] = [
                            set(k) for k in collar["unlock_kits"]
                        ]
                for prop in collar.get("props", []):
                    self.bmap.set_world(int(prop["x"]), int(prop["y"]), v.ch(prop["tile"]), protect=True)
                self._massif_mask.discard((ux + gdx * 4, uy + gdy * 4))
                self.bmap.set_world(ux + gdx * 4, uy + gdy * 4, v.ch("dirt_path"), protect=True)
            else:
                self._clear_clearing_world(ux, uy, 2.2, v.ch("grass"))
            self.bmap.set_world(ux, uy, v.ch("underworld_portal"), protect=True)
            self.bmap.add_marker_world(uw["id"], "cave", ux, uy, uw["label"])

        for cur in self.spec.get("curios", []):
            cx, cy = int(cur["x"]), int(cur["y"])
            self._clear_clearing_world(cx, cy, 2.6, v.ch("wildflower"))
            self.bmap.set_world(cx, cy, v.ch("plaza"), protect=True)
            self.bmap.add_marker_world(cur["id"], "curio", cx, cy, cur["label"])

        for dor in self.spec.get("dormice", []):
            dx, dy = int(dor["x"]), int(dor["y"])
            self._clear_clearing_world(dx, dy, 1.8, v.ch("tall_grass"))
            self.bmap.add_marker_world(dor["id"], "dormouse", dx, dy, dor["label"])

        for gag in self.spec.get("gags", []):
            gx, gy = int(gag["x"]), int(gag["y"])
            self._clear_clearing_world(gx, gy, 1.8, v.ch("dirt_path"))
            self.bmap.add_marker_world(gag["id"], "gag", gx, gy, gag["label"])

        # 7. Stamp Reusable Toybox Puzzle Vignettes, Glade Toybox Prop Clusters & Canopy Labyrinths
        self._stamp_vignettes()
        self._stamp_toybox_clusters()

        # 8. Stamp World-Knitting One-Way Outbound Return Shortcuts (`1` per Deep Excursion!)
        self._stamp_shortcuts()

    def _stamp_toybox_entries(self) -> None:
        """Stamp physical multi-prop Toybox Entry Contraptions on pocket entrances (0 bare B/% doors!)."""
        v = self.vocab
        ch_rock = v.ch("rock_wall")
        ch_canopy = v.ch("canopy_solid")
        ch_dirt = v.ch("dirt_path")
        ch_plaza = v.ch("plaza")
        ch_pit = v.ch("pit")
        ch_draw = v.ch("drawbridge_up")

        for pocket in self.spec.get("gated_pockets", []):
            pid = pocket["id"]
            bstyle = pocket.get("barrier_style", "ancient_thicket")
            shoulder_ch = ch_rock if bstyle in ("bluff_escarpment", "crag_and_thicket") else ch_canopy

            for entry in pocket.get("toybox_entries", []):
                kind = entry["kind"]
                gx, gy = int(entry["at"][0]), int(entry["at"][1])
                fx, fy = int(entry["from"][0]), int(entry["from"][1])
                tx, ty = int(entry["to"][0]), int(entry["to"][1])
                axis = entry.get("axis", "ew")
                unlock_kits = [set(k) for k in entry.get("unlock_kits", [[self.bmap.dominant_bomb]])]

                if kind == "tortoise_ferry_crossing" and entry.get("variant") == "tarn_slip":
                    # Cozy Shell Tortoise ferry dock on the bank of an organic `moat_pond` tarn!
                    self._paint_polyline([[fx, fy], [gx, gy + 2]], ch_dirt, radius=1.25, protect=True, allow_through_massif=True)
                    self._fill_world_rect(gx - 2, gy + 1, gx + 2, gy + 3, ch_plaza, protect=True)
                    for sy in range(gy + 1, gy + 4):
                        for sx in range(gx - 2, gx + 3):
                            self._massif_mask.discard((sx, sy))
                    self.bmap.set_world(gx, gy, v.ch("shallow_water"), protect=True)
                    self.bmap.set_world(gx, gy + 1, v.ch("shallow_water"), protect=True)
                    self.bmap.set_world(gx - 1, gy + 1, v.ch("mag_rail"), protect=True)
                    self.bmap.set_world(gx - 1, gy + 2, v.ch("mag_rail"), protect=True)
                    self.bmap.set_world(gx + 1, gy + 1, v.ch("raft_dock"), protect=True)
                    self.bmap.set_world(gx + 1, gy + 2, v.ch("berry_bush"), protect=True)
                    self.bmap.set_world(gx + 2, gy + 2, v.ch("brass_bell"), protect=True)
                    self.bmap.set_world(gx - 2, gy + 2, v.ch("reset_post"), protect=True)
                    near_loc = self.bmap.to_local(gx, gy + 2)
                    far_loc = self.bmap.to_local(tx, ty)
                    self.bmap.set_world(tx, ty, ch_plaza, protect=True)
                    self.bmap.toybox_entries.append({**entry, "pocket_id": pid})
                    continue

                if axis == "ew":
                    dx_in, dy_in = (1 if tx > fx else -1), 0
                    px_p, py_p = 0, 1
                else:
                    dx_in, dy_in = 0, (1 if ty > fy else -1)
                    px_p, py_p = 1, 0

                def cell(along: int, perp: int) -> tuple[int, int]:
                    return gx + dx_in * along + px_p * perp, gy + dy_in * along + py_p * perp

                def put(along: int, perp: int, ch: str, is_barrier: bool = False) -> None:
                    wx_c, wy_c = cell(along, perp)
                    if (wx_c, wy_c) in self._ridge_mask:
                        return
                    self.bmap.set_world(wx_c, wy_c, ch, protect=True)
                    if is_barrier:
                        self._gate_mask.add((wx_c, wy_c))
                        self._massif_mask.discard((wx_c, wy_c))
                    elif ch in (ch_rock, ch_canopy):
                        self._massif_mask.add((wx_c, wy_c))
                    else:
                        self._massif_mask.discard((wx_c, wy_c))

                # Connect outer & inner footpaths strictly up to `along = -4` and `along = +4`
                out_stub = cell(-4, 0)
                in_stub = cell(+4, 0)
                self._paint_polyline([[fx, fy], [out_stub[0], out_stub[1]]], ch_dirt, radius=1.3, protect=True, allow_through_massif=True)
                self._paint_polyline([[in_stub[0], in_stub[1]], [tx, ty]], ch_dirt, radius=1.3, protect=True, allow_through_massif=True)
                self._clear_clearing_world(out_stub[0], out_stub[1], 1.6, ch_dirt)
                self._clear_clearing_world(in_stub[0], in_stub[1], 1.6, ch_dirt)

                # Seal a solid 7-deep x 13-wide shoulder collar before carving the toybox mechanism
                for al in range(-3, 4):
                    for pp in range(-6, 7):
                        put(al, pp, shoulder_ch)

                # Common entry/exit approaches
                for al in (-3, -2):
                    put(al, 0, ch_dirt)
                put(+3, 0, ch_dirt)
                if kind != "tortoise_ferry_crossing":
                    put(+2, 0, ch_dirt)

                if kind == "rope_drawbridge":
                    for al in (-3, -2):
                        for pp in (-1, 0, 1):
                            put(al, pp, ch_plaza)
                    put(-3, +2, ch_plaza)
                    put(-3, +3, ch_plaza)
                    put(-3, -2, v.ch("reset_post"))
                    put(-2, -2, v.ch("brazier"))
                    for al in (-1, 0, 1):
                        for pp in (-1, 1):
                            put(al, pp, ch_pit, is_barrier=True)
                        put(al, 0, ch_draw, is_barrier=True)
                    # Solid `#` curb along `pp = +2` prevents Wind-jumping off `^` into the fuse box!
                    for al in (-2, -1, 0, 1, 2):
                        put(al, +2, ch_rock)
                    put(-2, +3, v.ch("low_fence"), is_barrier=True)
                    for al_f, pp_f in ((-1, +3), (0, +3), (+1, +3), (+1, +4), (+2, +4)):
                        put(al_f, pp_f, v.ch("dry_grass"))
                    put(+2, +3, v.ch("hoist_rope"), is_barrier=True)

                elif kind == "felled_log_ravine":
                    for al in (-3, -2):
                        for pp in (-1, 0, 1):
                            put(al, pp, ch_plaza)
                    put(-3, -2, v.ch("reset_post"))
                    put(-2, -2, v.ch("wood_crate"), is_barrier=True)
                    for al in (-1, 0, 1):
                        for pp in (-1, 1):
                            put(al, pp, ch_pit, is_barrier=True)
                        put(al, 0, ch_draw, is_barrier=True)
                    # Solid `#` curb along `pp = +2` isolates the `'g'` grate frost chute from `^`!
                    for al in (-2, -1, 0, 1, 2):
                        put(al, +2, ch_rock)
                    put(-3, +1, v.ch("shallow_water"))
                    put(-3, +2, v.ch("shallow_water"))
                    put(-3, +3, v.ch("shallow_water"))
                    put(-2, +3, v.ch("grate"), is_barrier=True)
                    put(-1, +3, ch_dirt)
                    put(0, +3, v.ch("log_chock"), is_barrier=True)
                    put(+1, +3, v.ch("fallen_log"), is_barrier=True)
                    put(+2, +3, v.ch("fallen_log"), is_barrier=True)

                elif kind == "tidy_gatekeeper_yard":
                    for al in (-3, -2):
                        for pp in (-1, 0, 1):
                            put(al, pp, ch_plaza)
                    for pp in (-2, -1, 1, 2):
                        put(-1, pp, v.ch("low_fence"), is_barrier=True)
                    put(-1, 0, v.ch("gate"), is_barrier=True)
                    for al in (0, 1, 2):
                        put(al, -2, ch_rock)
                        put(al, +2, ch_rock)
                    put(+2, -1, ch_rock)
                    put(+2, +1, ch_rock)
                    for al in (0, 1):
                        for pp in (-1, 0, 1):
                            put(al, pp, ch_plaza)
                    put(+2, 0, ch_plaza)
                    put(0, -1, v.ch("brazier"), is_barrier=True)
                    put(+1, +1, v.ch("wood_crate"), is_barrier=True)
                    put(0, +1, v.ch("heavy_switch"))
                    put(-2, +2, v.ch("brass_bell"), is_barrier=True)
                    put(-3, -2, v.ch("berry_bush"), is_barrier=True)
                    put(-3, +2, v.ch("reset_post"), is_barrier=True)

                elif kind == "charger_ram_barricade":
                    for al in (-3, -2, -1):
                        for pp in (-1, 0, 1):
                            put(al, pp, ch_dirt)
                    put(-2, -1, v.ch("shallow_water"))
                    put(-3, -1, v.ch("shallow_water"))
                    for pp in (-1, 0, 1):
                        put(0, pp, v.ch("ram_barricade"), is_barrier=True)
                    put(+1, 0, ch_dirt)
                    put(-1, +2, v.ch("brass_bell"), is_barrier=True)
                    put(-3, +2, v.ch("berry_bush"), is_barrier=True)
                    put(-2, -2, v.ch("log_chock"), is_barrier=True)
                    put(-3, -2, v.ch("reset_post"), is_barrier=True)

                elif kind == "tortoise_ferry_crossing":
                    # 4-tile wide dry `!` thorn-spike bed bridged by luring/pulling a `shell_tortoise` ferry!
                    for al in (-3, -2):
                        for pp in (-1, 0, 1):
                            put(al, pp, ch_plaza)
                    for al in (-1, 0, 1, 2):
                        for pp in (-2, -1, 0, 1, 2):
                            put(al, pp, v.ch("spikes"), is_barrier=True)
                    for pp in (-1, 0, 1):
                        put(+3, pp, ch_plaza)
                    put(+3, +1, v.ch("raft_dock"))
                    put(-2, -1, v.ch("mag_rail"))
                    put(-3, -1, v.ch("mag_rail"))
                    put(-2, +2, v.ch("brass_bell"), is_barrier=True)
                    put(-3, +2, v.ch("berry_bush"), is_barrier=True)
                    put(-3, -2, v.ch("reset_post"), is_barrier=True)

                elif kind == "creek_sluice_ford":
                    for al in (-3, -2):
                        for pp in (-1, 0, 1):
                            put(al, pp, ch_plaza)
                    for al in (-1, 0, 1):
                        for pp in (-1, 1):
                            put(al, pp, v.ch("waterfall"), is_barrier=True)
                        put(al, 0, ch_draw, is_barrier=True)
                    put(-2, -1, ch_rock)
                    put(-2, +1, ch_rock)
                    put(+2, -1, ch_rock)
                    put(+2, +1, ch_rock)
                    # Solid `#` curb along `pp = +2` isolates the `'g'` grate chute from `|` waterfall!
                    for al in (-2, -1, 0, 1, 2):
                        put(al, +2, ch_rock)
                    put(-3, +1, v.ch("shallow_water"))
                    put(-3, +2, v.ch("shallow_water"))
                    put(-3, +3, v.ch("shallow_water"))
                    put(-2, +3, v.ch("grate"), is_barrier=True)
                    put(-1, +3, v.ch("dry_grass"))
                    put(-1, +4, v.ch("dry_grass"))
                    put(0, +4, v.ch("dry_grass"))
                    put(+1, +4, v.ch("dry_grass"))
                    put(0, +3, v.ch("log_chock"), is_barrier=True)
                    put(+1, +3, v.ch("hoist_rope"), is_barrier=True)
                    put(+2, +3, v.ch("fallen_log"), is_barrier=True)
                    put(-3, -2, v.ch("water_tap"), is_barrier=True)
                    put(-2, -2, v.ch("reset_post"), is_barrier=True)
                    put(-2, -3, v.ch("wood_crate"), is_barrier=True)

                elif kind == "wind_vane_lift_bridge":
                    for al in (-3, -2):
                        for pp in (-1, 0, 1):
                            put(al, pp, ch_plaza)
                    for al in (-1, 0, 1):
                        for pp in (-1, 1):
                            put(al, pp, ch_pit, is_barrier=True)
                        put(al, 0, ch_draw, is_barrier=True)
                    put(+2, -1, v.ch("wind_vane"), is_barrier=True)
                    put(+2, +1, v.ch("hoist_rope"), is_barrier=True)
                    put(-2, -2, v.ch("low_fence"), is_barrier=True)
                    put(-2, +1, v.ch("dry_grass"))
                    put(-3, -2, v.ch("reset_post"), is_barrier=True)
                    put(-3, +2, v.ch("wood_crate"), is_barrier=True)

                else:
                    raise ValueError(f"Unknown toybox_entry kind: {kind!r}")

                self.bmap.toybox_entries.append({**entry, "pocket_id": pid})

    def _stamp_toybox_clusters(self) -> None:
        """Stamp tactile outdoor Toybox Prop Clusters across glades (berry ponds, water-tap beds, chocked logs, mag-rails)."""
        v = self.vocab
        for cl in self.spec.get("toybox_clusters", []):
            cx, cy = int(cl["x"]), int(cl["y"])
            kind = cl["kind"]
            self._clear_clearing_world(cx, cy, 2.4, v.ch("grass"))
            if kind == "berry_splash_pond":
                self._fill_world_rect(cx - 1, cy - 1, cx + 1, cy + 1, v.ch("shallow_water"), protect=True)
                self.bmap.set_world(cx, cy, v.ch("deep_water"), protect=True)
                self.bmap.set_world(cx - 2, cy, v.ch("berry_bush"), protect=True)
                self.bmap.set_world(cx + 2, cy - 1, v.ch("wood_crate"), protect=True)
            elif kind == "weir_tap_garden":
                self._fill_world_rect(cx - 1, cy, cx + 1, cy + 1, v.ch("dry_grass"), protect=True)
                self.bmap.set_world(cx - 2, cy, v.ch("water_tap"), protect=True)
                self.bmap.set_world(cx + 2, cy, v.ch("brazier"), protect=True)
                self.bmap.set_world(cx, cy - 1, v.ch("low_fence"), protect=True)
            elif kind == "rolling_log_run":
                self.bmap.set_world(cx - 1, cy, v.ch("log_chock"), protect=True)
                self.bmap.set_world(cx, cy, v.ch("fallen_log"), protect=True)
                self.bmap.set_world(cx + 1, cy, v.ch("fallen_log"), protect=True)
                self.bmap.set_world(cx + 2, cy, v.ch("heavy_switch"), protect=True)
                self.bmap.set_world(cx - 2, cy - 1, v.ch("reset_post"), protect=True)
            elif kind == "mag_rail_crate_pull":
                for dx in (-1, 0, 1):
                    self.bmap.set_world(cx + dx, cy, v.ch("mag_rail"), protect=True)
                self.bmap.set_world(cx, cy - 1, v.ch("grate"), protect=True)
                self.bmap.set_world(cx + 2, cy, v.ch("wood_crate"), protect=True)
                self.bmap.set_world(cx - 2, cy, v.ch("floor_switch"), protect=True)
            elif kind == "bell_lantern_post":
                self.bmap.set_world(cx - 1, cy, v.ch("brass_bell"), protect=True)
                self.bmap.set_world(cx + 1, cy, v.ch("brazier"), protect=True)
                self.bmap.set_world(cx, cy + 1, v.ch("berry_bush"), protect=True)
                self.bmap.set_world(cx, cy - 1, v.ch("plaza"), protect=True)
            elif kind == "wind_vane_mill":
                self.bmap.set_world(cx, cy, v.ch("wind_vane"), protect=True)
                self.bmap.set_world(cx + 1, cy, v.ch("hoist_rope"), protect=True)
                self.bmap.set_world(cx - 1, cy, v.ch("wood_crate"), protect=True)
                self.bmap.set_world(cx, cy + 1, v.ch("dry_grass"), protect=True)

    def _stamp_vignettes(self) -> None:
        v = self.vocab
        for vig in self.spec.get("vignettes", []):
            kind = vig["kind"]
            if kind == "smoke_perch_choke":
                # Narrow canyon/canopy throat watched by a Perched Watcher with 3 toybox counters:
                #   (1) Upwind `,` dry-grass smoke patch, (2) `@` Brass Bell lure, (3) `"` stealth grass + 1-tile Rock gap!
                cx, cy = int(vig["choke_center"][0]), int(vig["choke_center"][1])
                axis = vig.get("axis", "ns")
                wall_ch = v.ch(vig.get("wall_tile", "rock_wall"))
                if axis == "ns":
                    for dy in (-2, -1, 0, 1, 2):
                        for dx in (-6, -5, -4, -3, 3, 4, 5, 6):
                            if (cx + dx, cy + dy) not in self._ridge_mask:
                                self.bmap.set_world(cx + dx, cy + dy, wall_ch, protect=True)
                                self._massif_mask.add((cx + dx, cy + dy))
                        for dx in (-2, -1, 0, 1, 2):
                            self._massif_mask.discard((cx + dx, cy + dy))
                            self.bmap.set_world(cx + dx, cy + dy, v.ch("grass"), protect=True)
                    # Upwind dry-grass smoke strip + stealth tall-grass stepping stones + Brass Bell
                    self._fill_world_rect(cx - 2, cy - 3, cx + 1, cy - 2, v.ch("dry_grass"), protect=True)
                    self.bmap.set_world(cx - 2, cy - 1, v.ch("tall_grass"), protect=True)
                    self.bmap.set_world(cx - 2, cy + 1, v.ch("tall_grass"), protect=True)
                    self.bmap.set_world(cx + 3, cy - 3, v.ch("brass_bell"), protect=True)
                else:
                    for dx in (-2, -1, 0, 1, 2):
                        for dy in (-6, -5, -4, -3, 3, 4, 5, 6):
                            if (cx + dx, cy + dy) not in self._ridge_mask:
                                self.bmap.set_world(cx + dx, cy + dy, wall_ch, protect=True)
                                self._massif_mask.add((cx + dx, cy + dy))
                        for dy in (-2, -1, 0, 1, 2):
                            self._massif_mask.discard((cx + dx, cy + dy))
                            self.bmap.set_world(cx + dx, cy + dy, v.ch("grass"), protect=True)
                    self._fill_world_rect(cx - 3, cy + 1, cx - 1, cy + 2, v.ch("dry_grass"), protect=True)
                    self.bmap.set_world(cx - 1, cy - 2, v.ch("tall_grass"), protect=True)
                    self.bmap.set_world(cx + 1, cy - 2, v.ch("tall_grass"), protect=True)
                    self.bmap.set_world(cx - 3, cy - 3, v.ch("brass_bell"), protect=True)

            elif kind == "ravine_log_bowl":
                # Narrow ravine choke guarded by a Charger Boar with a `c` chocked rolling log + `@` Bell + `"` grass!
                cx, cy = int(vig["choke_center"][0]), int(vig["choke_center"][1])
                for dx in (-2, -1, 0, 1, 2):
                    for dy in (-5, -4, -3, 3, 4, 5):
                        if (cx + dx, cy + dy) not in self._ridge_mask:
                            self.bmap.set_world(cx + dx, cy + dy, v.ch("rock_wall"), protect=True)
                            self._massif_mask.add((cx + dx, cy + dy))
                    for dy in (-2, -1, 0, 1, 2):
                        self._massif_mask.discard((cx + dx, cy + dy))
                        self.bmap.set_world(cx + dx, cy + dy, v.ch("dirt_path") if dy == 0 else v.ch("grass"), protect=True)
                self.bmap.set_world(cx + 2, cy - 2, v.ch("log_chock"), protect=True)
                self.bmap.set_world(cx + 3, cy + 2, v.ch("brass_bell"), protect=True)
                self.bmap.set_world(cx - 1, cy + 2, v.ch("tall_grass"), protect=True)
                self.bmap.set_world(cx + 1, cy + 2, v.ch("tall_grass"), protect=True)

            elif kind == "courtyard_ring_lock":
                # Walled puzzle courtyard around a Nook (`nx, ny`) with `G` gate (or open Warden-choked mouth) + local props!
                nx, ny = int(vig["nook_pos"][0]), int(vig["nook_pos"][1])
                gx, gy = int(vig["gate_pos"][0]), int(vig["gate_pos"][1])
                rx, ry = int(vig.get("half_w", 3)), int(vig.get("half_h", 3))
                wall_ch = v.ch(vig.get("wall_tile", "low_fence"))
                for dy in range(-ry, ry + 1):
                    for dx in range(-rx, rx + 1):
                        wx, wy = nx + dx, ny + dy
                        if (wx, wy) == (nx, ny):
                            continue
                        if abs(dx) == rx or abs(dy) == ry:
                            self.bmap.set_world(wx, wy, wall_ch, protect=True)
                        elif self.bmap.get_world(wx, wy) != v.ch("nook_door"):
                            self.bmap.set_world(wx, wy, v.ch("plaza"), protect=True)
                if vig.get("open_mouth", False):
                    self.bmap.set_world(gx, gy, v.ch("dirt_path"), protect=True)
                else:
                    self.bmap.set_world(gx, gy, v.ch("gate"), protect=True)
                    gloc = self.bmap.to_local(gx, gy)
                    self.bmap.solved_gate_unlocks[gloc] = [set(k) for k in vig["unlock_kits"]]
                for prop in vig.get("props", []):
                    self.bmap.set_world(int(prop["x"]), int(prop["y"]), v.ch(prop["tile"]), protect=True)

            elif kind == "canopy_labyrinth":
                # Genuine 1x-zoom Canopy Hedge Maze (`k` walls + 2-tile winding lanes + 2 dead ends + wildflower breadcrumbs!)
                x0, y0, x1, y1 = vig["box"]
                for wy in range(y0, y1 + 1):
                    for wx in range(x0, x1 + 1):
                        if (wx, wy) not in self._ridge_mask:
                            self.bmap.set_world(wx, wy, v.ch("canopy_solid"), protect=True)
                for corridor in vig["corridors"]:
                    self._paint_polyline(corridor, v.ch("grass"), radius=1.05, protect=True, allow_through_massif=True)
                for bcx, bcy in vig.get("breadcrumbs", []):
                    self.bmap.set_world(int(bcx), int(bcy), v.ch("wildflower"), protect=True)
                nx, ny = int(vig["nook_pos"][0]), int(vig["nook_pos"][1])
                self._fill_world_rect(nx - 1, ny - 1, nx + 1, ny + 1, v.ch("plaza"), protect=True)
                self.bmap.set_world(nx, ny, v.ch("nook_door"), protect=True)

    def _carve_1tile_manhattan(self, x0: int, y0: int, x1: int, y1: int, ch: str) -> None:
        cx, cy = x0, y0
        max_s = abs(x1 - x0) + abs(y1 - y0) + 2
        for _ in range(max_s):
            if (cx, cy) not in self._ridge_mask and (cx, cy) not in self._gate_mask and (cx, cy) not in self._shortcut_mask:
                self._massif_mask.discard((cx, cy))
                if self.bmap.get_world(cx, cy) not in self.vocab.zero_item_road_chars:
                    self.bmap.set_world(cx, cy, ch, protect=True)
            if (cx, cy) == (x1, y1):
                break
            if cx != x1:
                cx += 1 if x1 > cx else -1
            elif cy != y1:
                cy += 1 if y1 > cy else -1

    def _stamp_shortcuts(self) -> None:
        v = self.vocab
        for sc in self.spec.get("shortcuts", []):
            kind = sc["kind"]
            fx, fy = int(sc["from"][0]), int(sc["from"][1])
            tx, ty = int(sc["to"][0]), int(sc["to"][1])

            if kind == "oneway_latch":
                ax, ay = int(sc["at"][0]), int(sc["at"][1])
                dx_out, dy_out = DIR_DELTAS[sc["out_dir"]]
                # Seal a 3-deep x 13-wide stone gatehouse collar around `(ax, ay)` so FBM-warped glades cannot wrap around!
                px_perp, py_perp = -dy_out, dx_out
                for s_along in (-1, 0, 1):
                    for s_perp in range(-6, 7):
                        wx_c = ax + dx_out * s_along + px_perp * s_perp
                        wy_c = ay + dy_out * s_along + py_perp * s_perp
                        if (wx_c, wy_c) not in self._ridge_mask:
                            self.bmap.set_world(wx_c, wy_c, v.ch("rock_wall"), protect=True)
                            self._massif_mask.add((wx_c, wy_c))
                in_x, in_y = ax - dx_out, ay - dy_out
                out_x, out_y = ax + dx_out, ay + dy_out
                self.bmap.set_world(ax, ay, v.ch("oneway_latch"), protect=True)
                self._shortcut_mask.add((ax, ay))
                self.bmap.oneway_latches[self.bmap.to_local(ax, ay)] = (dx_out, dy_out)
                self.bmap.set_world(in_x, in_y, v.ch("dirt_path"), protect=True)
                self._massif_mask.discard((in_x, in_y))
                self.bmap.set_world(out_x, out_y, v.ch("dirt_path"), protect=True)
                self._massif_mask.discard((out_x, out_y))
                self._carve_1tile_manhattan(fx, fy, in_x, in_y, v.ch("dirt_path"))
                self._carve_1tile_manhattan(out_x, out_y, tx, ty, v.ch("dirt_path"))

            elif kind == "zipline":
                self._clear_clearing_world(fx, fy, 1.4, v.ch("plaza"))
                self.bmap.set_world(fx, fy, v.ch("zipline_anchor"), protect=True)
                self.bmap.set_world(tx, ty, v.ch("plaza"), protect=True)
                lx0, ly0 = self.bmap.to_local(fx, fy)
                lx1, ly1 = self.bmap.to_local(tx, ty)
                self.bmap.zipline_edges[(lx0, ly0)] = (lx1, ly1)
                self.bmap.rays.append(RayOverlay("zipline", lx0, ly0, lx1, ly1, sc["id"]))

    # ------------------------------------------------------------------
    # PASS 3 (L1): 2D Escher Cliffs, Cohesive Grove Massifs, 16 Lost Beads & Wardens
    # ------------------------------------------------------------------
    def _stamp_2d_cliff_ribbon(self, cliff_cfg: dict[str, Any]) -> None:
        v = self.vocab
        rid: str = cliff_cfg["id"]
        archetype: str = cliff_cfg["archetype"]
        mode: str = cliff_cfg["mode"]
        waypoints: list[list[int]] = cliff_cfg["waypoints"]
        side_drop_dir: str = cliff_cfg.get("side_drop_dir", "W")
        lip_gap_wx: int | None = cliff_cfg.get("lip_gap_wx")

        pts: list[tuple[int, int, int]] = []
        for (x0, y0, f0), (x1, y1, f1) in zip(waypoints, waypoints[1:]):
            steps = max(abs(x1 - x0), abs(y1 - y0), 1)
            for s in range(steps + 1):
                wx = int(round(x0 + (x1 - x0) * (s / steps)))
                wy = int(round(y0 + (y1 - y0) * (s / steps)))
                fc = f0 if s < steps else f1
                if not pts or (pts[-1][0], pts[-1][1]) != (wx, wy):
                    pts.append((wx, wy, fc))

        coords_local: list[tuple[int, int]] = []
        n = len(pts)
        for i, (wx, wy, fcnt) in enumerate(pts):
            lx, ly = self.bmap.to_local(wx, wy)
            if not self.bmap.in_bounds(lx, ly):
                continue
            prev_pt = pts[i - 1] if i > 0 else None
            next_pt = pts[i + 1] if i + 1 < n else None
            dx_in = (wx - prev_pt[0]) if prev_pt else 0
            dy_in = (wy - prev_pt[1]) if prev_pt else 0
            dx_out = (next_pt[0] - wx) if next_pt else 0
            dy_out = (next_pt[1] - wy) if next_pt else 0

            if prev_pt is None:
                ch = (
                    v.ch("ledge_cap_w")
                    if dx_out > 0
                    else (
                        v.ch("ledge_cap_e")
                        if dx_out < 0
                        else (v.ch("ledge_cap_n") if dy_out > 0 else v.ch("ledge_cap_s"))
                    )
                )
            elif next_pt is None:
                ch = (
                    v.ch("ledge_cap_e")
                    if dx_in > 0
                    else (
                        v.ch("ledge_cap_w")
                        if dx_in < 0
                        else (v.ch("ledge_cap_s") if dy_in > 0 else v.ch("ledge_cap_n"))
                    )
                )
            elif (dx_in != 0 and dy_out != 0) or (dy_in != 0 and dx_out != 0):
                has_n = dy_in > 0 or dy_out < 0
                has_s = dy_in < 0 or dy_out > 0
                has_w = dx_in > 0 or dx_out < 0
                has_e = dx_in < 0 or dx_out > 0
                if has_s and has_e:
                    ch = v.ch("ledge_corner_tl")
                elif has_s and has_w:
                    ch = v.ch("ledge_corner_tr")
                elif has_n and has_e:
                    ch = v.ch("ledge_corner_bl")
                else:
                    ch = v.ch("ledge_corner_br")
            elif dy_in != 0 or dy_out != 0:
                ch = v.ch("ledge_w") if side_drop_dir == "W" else v.ch("ledge_e")
            else:
                ch = v.ch("ledge_s")

            if lip_gap_wx is not None and wx == lip_gap_wx:
                self.bmap.set(lx, ly, v.ch("dirt_path"), protect=True)
            elif lip_gap_wx is not None and wx == lip_gap_wx - 1 and ch == v.ch("ledge_s"):
                self.bmap.set(lx, ly, v.ch("ledge_cap_e"), protect=True)
                coords_local.append((lx, ly))
            elif lip_gap_wx is not None and wx == lip_gap_wx + 1 and ch == v.ch("ledge_s"):
                self.bmap.set(lx, ly, v.ch("ledge_cap_w"), protect=True)
                coords_local.append((lx, ly))
            else:
                self.bmap.set(lx, ly, ch, protect=True)
                coords_local.append((lx, ly))

            for r in range(1, fcnt + 1):
                if self.bmap.in_bounds(lx, ly + r):
                    self.bmap.set(lx, ly + r, v.ch("ledge_face"), protect=True)

        for sx, sy in cliff_cfg.get("alcove_shrubs", []):
            if lip_gap_wx is not None and sx == lip_gap_wx:
                continue
            self.bmap.set_world(sx, sy, v.ch("shrub"), protect=True)

        self.bmap.ribbons.append(CliffRibbonSpec(id=rid, archetype=archetype, mode=mode, coords=coords_local))

    def _compute_ring_road_tiles(self) -> set[tuple[int, int]]:
        v = self.vocab
        road_chars = v.zero_item_road_chars
        lo = self.biome_meta["lookout"]
        sx, sy = self.bmap.to_local(int(lo["x"]), int(lo["y"]))
        seen: set[tuple[int, int]] = {(sx, sy)}
        q: deque[tuple[int, int]] = deque([(sx, sy)])
        max_steps = self.bmap.w * self.bmap.h + 1
        for _ in range(max_steps):
            if not q:
                break
            x, y = q.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if self.bmap.in_bounds(nx, ny) and (nx, ny) not in seen:
                    if self.bmap.grid[ny][nx] in road_chars:
                        seen.add((nx, ny))
                        q.append((nx, ny))
        else:
            raise RuntimeError(f"_compute_ring_road_tiles exceeded max_steps={max_steps}")
        return seen

    def _pass3_l1_cliffs_groves_beads_and_wardens(self) -> None:
        targets = self.spec.get("targets", {})

        # 1. Stamp 2D Escher Cliff Ribbons
        for cliff_cfg in self.spec.get("cliffs", []):
            self._stamp_2d_cliff_ribbon(cliff_cfg)

        # 2. Place `16` Lost Beads (`targets.lost_bead_count`) across sunlit woodland clearings
        bead_target = int(targets.get("lost_bead_count", 16))
        self._place_lost_beads(bead_target)

        # 3. Crown undulating Massifs & Cohesive Interior Grove Islands (leaving sunlit clearings open!)
        self._populate_massif_crowns_and_interior_grove_islands()

        # 4. Place Wardens (0 Ring Road overlap + auto-tuned within target off-road % band!)
        self._place_and_tune_wardens(
            min_pct=float(targets.get("warden_coverage_min_pct", 25.0)),
            max_pct=float(targets.get("warden_coverage_max_pct", 30.0)),
        )

    def _place_lost_beads(self, count: int) -> None:
        v = self.vocab
        ch_grass = v.ch("grass")
        ch_rock = v.ch("rock_wall")
        ch_plaza = v.ch("plaza")
        ch_dirt = v.ch("dirt_path")
        ch_braz = v.ch("brazier")

        existing_pois: list[tuple[int, int]] = [
            (m.wx, m.wy)
            for m in self.bmap.markers
            if m.kind in ("lookout", "dam", "nook", "twin_nook", "hidden_nook", "cave", "curio", "dormouse", "gag")
        ]
        for pocket in self.spec.get("gated_pockets", []):
            pw = pocket.get("probe_world")
            if pw:
                existing_pois.append((int(pw[0]), int(pw[1])))
        for sc in self.spec.get("shortcuts", []):
            existing_pois.append((int(sc["from"][0]), int(sc["from"][1])))
            existing_pois.append((int(sc["to"][0]), int(sc["to"][1])))

        valid_spots: list[tuple[int, int]] = []
        for gy in range(self.bmap.wy0 + 16, self.bmap.wy0 + self.bmap.h - 14, 15):
            for gx in range(self.bmap.wx0 + 14, self.bmap.wx0 + self.bmap.w - 14, 15):
                found_pt: tuple[int, int] | None = None
                for rad in range(0, 8):
                    for dy in range(-rad, rad + 1):
                        for dx in range(-rad, rad + 1):
                            if max(abs(dx), abs(dy)) != rad:
                                continue
                            wx, wy = gx + dx, gy + dy
                            lx, ly = self.bmap.to_local(wx, wy)
                            if not (4 <= lx < self.bmap.w - 4 and 4 <= ly < self.bmap.h - 4):
                                continue
                            if self.bmap.biome_owner[ly][lx] != self.bmap.default_owner:
                                continue
                            if all(
                                not self.bmap.protected[ly + sy][lx + sx]
                                and self.bmap.grid[ly + sy][lx + sx] == ch_grass
                                for sy in range(-3, 4)
                                for sx in range(-3, 4)
                            ):
                                found_pt = (wx, wy)
                                break
                        if found_pt:
                            break
                    if found_pt:
                        break
                if found_pt:
                    valid_spots.append(found_pt)

        used_pts: list[tuple[int, int]] = list(existing_pois)
        for placed in range(1, count + 1):
            best_pt: tuple[int, int] | None = None
            best_score = -1.0
            for wx, wy in valid_spots:
                min_d2 = min((wx - ux) ** 2 + (wy - uy) ** 2 for ux, uy in used_pts) if used_pts else 1e9
                if min_d2 < 18 ** 2:
                    continue
                # Farthest-point blue-noise selection fills quiet glades evenly without leaving >48-tile gaps
                jitter = 0.25 * self.rng.random()
                score = math.sqrt(min_d2) + jitter
                if score > best_score:
                    best_score = score
                    best_pt = (wx, wy)
            if best_pt is None:
                break
            bx, by = best_pt
            used_pts.append((bx, by))

            # Protect a clean 7x7 walkable grass moat around `(bx, by)` so every 5-second micro-puzzle
            # has an unobstructed outer ring while its center plinth `(bx, by)` is physically gated!
            self._fill_world_rect(bx - 3, by - 3, bx + 3, by + 3, ch_grass, protect=True)

            pattern = placed % 5
            if pattern == 0:
                # 1. Dry 2-tile spike stepping niche -> requires `Rock Bomb` (1 stone block + 1-tile Roll; no `;` frost)!
                anomaly_kind, req_bomb = "spike_stepping_niche", "rock"
                for wy_s in range(by - 1, by + 3):
                    self.bmap.set_world(bx - 1, wy_s, ch_rock, protect=True)
                    self.bmap.set_world(bx + 1, wy_s, ch_rock, protect=True)
                self.bmap.set_world(bx, by - 1, ch_rock, protect=True)
                self.bmap.set_world(bx, by, ch_plaza, protect=True)
                self.bmap.set_world(bx, by + 1, v.ch("spikes"), protect=True)
                self.bmap.set_world(bx, by + 2, v.ch("spikes"), protect=True)
                self.bmap.set_world(bx, by + 3, ch_dirt, protect=True)
            elif pattern == 1:
                # 2. Briar-wrapped brazier shrine -> requires `Fire Bomb` to burn `B`!
                anomaly_kind, req_bomb = "briar_brazier_shrine", "fire"
                for wy_s in range(by - 1, by + 2):
                    self.bmap.set_world(bx - 1, wy_s, ch_rock, protect=True)
                    self.bmap.set_world(bx + 1, wy_s, ch_rock, protect=True)
                self.bmap.set_world(bx, by - 1, ch_braz, protect=True)
                self.bmap.set_world(bx, by, ch_plaza, protect=True)
                self.bmap.set_world(bx, by + 1, v.ch("bramble"), protect=True)
                self.bmap.set_world(bx, by + 2, ch_dirt, protect=True)
            elif pattern == 2:
                # 3. Deep-water lily moat -> requires `Ice Bomb` to freeze `~`!
                anomaly_kind, req_bomb = "lily_ring_gap", "ice"
                self._fill_world_rect(bx - 1, by - 1, bx + 1, by + 1, v.ch("deep_water"), protect=True)
                self.bmap.set_world(bx, by, ch_plaza, protect=True)
                self.bmap.set_world(bx, by + 2, v.ch("shallow_water"), protect=True)
            elif pattern == 3:
                # 4. 2-tile chasm weathervane plinth -> requires `Wind Bomb` horizontal 2-tile `^` jump!
                anomaly_kind, req_bomb = "chasm_weathervane_plinth", "wind"
                for wy_s in range(by - 1, by + 3):
                    self.bmap.set_world(bx - 1, wy_s, ch_rock, protect=True)
                    self.bmap.set_world(bx + 1, wy_s, ch_rock, protect=True)
                self.bmap.set_world(bx, by - 1, v.ch("wind_vane"), protect=True)
                self.bmap.set_world(bx, by, ch_plaza, protect=True)
                self.bmap.set_world(bx, by + 1, v.ch("pit"), protect=True)
                self.bmap.set_world(bx, by + 2, v.ch("pit"), protect=True)
                self.bmap.set_world(bx, by + 3, ch_dirt, protect=True)
            else:
                # 5. Cracked hollow boulder cairn -> requires `Bomb` to shatter `%`!
                anomaly_kind, req_bomb = "cracked_boulder_cairn", "bomb"
                for wy_s in range(by - 1, by + 2):
                    self.bmap.set_world(bx - 1, wy_s, ch_rock, protect=True)
                    self.bmap.set_world(bx + 1, wy_s, ch_rock, protect=True)
                self.bmap.set_world(bx, by - 1, ch_rock, protect=True)
                self.bmap.set_world(bx, by, ch_plaza, protect=True)
                self.bmap.set_world(bx, by + 1, v.ch("cracked"), protect=True)
                self.bmap.set_world(bx, by + 2, ch_dirt, protect=True)

            self.bmap.add_marker_world(
                f"BEAD-{placed:02d}",
                "bead",
                bx,
                by,
                f"Lost Bead #{placed} ({req_bomb})",
                anomaly_kind=anomaly_kind,
                required_bomb=req_bomb,
            )

    def _populate_massif_crowns_and_interior_grove_islands(self) -> None:
        v = self.vocab
        ch_grass = v.ch("grass")
        ch_canopy = v.ch("canopy_solid")
        grove_thresh = float(self.spec.get("interior_grove_threshold", 0.34))

        # A. Dense Multi-Scale Overlapping Canopy Crowns across the `canopy_solid` Massifs
        #    Jittered staggered placement of 4x4 Oaks & 3x3 Maples + 2x2 fringe thickets (0 regular rows!)
        covered_canopy: set[tuple[int, int]] = set()
        m_row = 0
        for ly_base in range(1, self.bmap.h - 4, 3):
            m_row += 1
            x_shift = 2 if (m_row & 1) else 0
            for lx_base in range(1 + x_shift, self.bmap.w - 4, 3):
                jx = lx_base + self.rng.randint(-1, 1)
                jy = ly_base + self.rng.randint(-1, 1)
                if not self.bmap.in_bounds(jx, jy) or self.bmap.get(jx, jy) != ch_canopy:
                    continue
                order = (4, 3, 2) if self.rng.random() < 0.55 else (3, 4, 2)
                for sz in order:
                    if jx + sz > self.bmap.w or jy + sz > self.bmap.h:
                        continue
                    if all(self.bmap.get(jx + dx, jy + dy) == ch_canopy for dy in range(sz) for dx in range(sz)):
                        variant = 0 if sz == 4 else (1 if self.rng.random() < 0.6 else 2)
                        self.bmap.trees.append(CanopyTree(x=jx, y=jy, size=sz, variant=variant))
                        for dy in range(sz):
                            for dx in range(sz):
                                covered_canopy.add((jx + dx, jy + dy))
                        break

        # Fill any uncovered 2x2 edge lobes of `canopy_solid` with berry thickets so no bare dark-floor squares show
        for ly in range(1, self.bmap.h - 2, 2):
            for lx in range(1, self.bmap.w - 2, 2):
                if (lx, ly) in covered_canopy or self.bmap.get(lx, ly) != ch_canopy:
                    continue
                if all(self.bmap.get(lx + dx, ly + dy) == ch_canopy for dy in (0, 1) for dx in (0, 1)):
                    self.bmap.trees.append(CanopyTree(x=lx, y=ly, size=2, variant=(lx + ly) % 3))
                    for dy in (0, 1):
                        for dx in (0, 1):
                            covered_canopy.add((lx + dx, ly + dy))

        # B. Cohesive Interior Grove Islands inside Glades (NO uniform salt-and-pepper scatter!):
        #    Trees grow ONLY where smooth `fbm2 > grove_thresh`, forming natural 8-14 tile tree clumps
        #    surrounded by wide, breathable sunlit *Link's Awakening* clearings!
        row_idx = 0
        for ly_base in range(4, self.bmap.h - 6, 3):
            row_idx += 1
            x_shift = 2 if (row_idx & 1) else 0
            for lx_base in range(4 + x_shift, self.bmap.w - 6, 3):
                lx = lx_base + self.rng.randint(-1, 1)
                ly = ly_base + self.rng.randint(-1, 1)
                if not (2 <= lx < self.bmap.w - 5 and 2 <= ly < self.bmap.h - 5):
                    continue
                owner = self.bmap.biome_owner[ly][lx]
                if owner not in (self.bmap.default_owner, "garden"):
                    continue
                wx, wy = self.bmap.to_world(lx, ly)
                grove_val = fbm2(wx * 0.058, wy * 0.058, self.seed + 77)
                if grove_val <= grove_thresh:
                    continue

                size = 4 if grove_val > 0.52 else (3 if grove_val > 0.41 else 2)

                # Require a 2-tile walkable moat around interior grove islands so they NEVER seal off glade paths!
                can_place = True
                for sy in range(-2, size + 2):
                    for sx in range(-2, size + 2):
                        tx, ty = lx + sx, ly + sy
                        if not self.bmap.in_bounds(tx, ty):
                            can_place = False
                            break
                        twx, twy = self.bmap.to_world(tx, ty)
                        if (twx, twy) in self._laser_corridor or (twx, twy) in self._gate_mask:
                            can_place = False
                            break
                        inside_crown = 0 <= sx < size and 0 <= sy < size
                        if inside_crown:
                            if self.bmap.protected[ty][tx] or self.bmap.grid[ty][tx] != ch_grass:
                                can_place = False
                                break
                        else:
                            # Keep interior grove islands separated from massif walls & roads so clearings flow around them!
                            if (twx, twy) in self._massif_mask or (twx, twy) in self._ridge_mask:
                                can_place = False
                                break
                            if self.bmap.grid[ty][tx] in v.zero_item_road_chars | {v.ch("nook_door"), v.ch("dam_gate")}:
                                can_place = False
                                break
                    if not can_place:
                        break

                if not can_place:
                    continue

                for sy in range(size):
                    for sx in range(size):
                        self.bmap.set(lx + sx, ly + sy, ch_canopy, protect=False)
                variant = 0 if size == 4 else (1 if self.rng.random() < 0.62 else 2)
                self.bmap.trees.append(CanopyTree(x=lx, y=ly, size=size, variant=variant))

        # Sort all canopy crowns strictly back-to-front by bottom Y
        self.bmap.trees.sort(key=lambda t: (t.y + t.size, t.x))

        # C. Cohesive Woodland Undergrowth Patches (fern fringes along canopy edges, clustered wildflower meadows,
        #    stealth tall-grass patches, and occasional mossy boulders/fallen logs hugging forest toes!)
        for ly in range(2, self.bmap.h - 2):
            for lx in range(2, self.bmap.w - 2):
                if self.bmap.protected[ly][lx] or self.bmap.grid[ly][lx] != ch_grass:
                    continue
                wx, wy = self.bmap.to_world(lx, ly)
                if (wx, wy) in self._laser_corridor or (wx, wy) in self._gate_mask:
                    continue
                owner = self.bmap.biome_owner[ly][lx]
                adj_canopy = sum(
                    1
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                    if self.bmap.get(lx + dx, ly + dy) in (ch_canopy, v.ch("rock_wall"))
                )
                meadow_n = fbm2(wx * 0.11, wy * 0.11, self.seed + 131)
                patch_n = fbm2(wx * 0.16, wy * 0.16, self.seed + 167)

                if owner == self.bmap.default_owner:
                    if adj_canopy > 0:
                        # Natural woodland fringe hugging grove/crag edges
                        if patch_n > 0.18:
                            self.bmap.grid[ly][lx] = v.ch("fern")
                        elif patch_n < -0.32:
                            self.bmap.grid[ly][lx] = v.ch("tall_grass")
                        elif adj_canopy >= 2 and self.rng.random() < 0.08:
                            # Tucked into a concave forest nook, never blocking a corridor
                            self.bmap.grid[ly][lx] = v.ch("boulder") if self.rng.random() < 0.6 else v.ch("fallen_log")
                    else:
                        # Cohesive sunlit meadow patches (not random per-tile confetti!)
                        if meadow_n > 0.36:
                            self.bmap.grid[ly][lx] = v.ch("wildflower")
                        elif meadow_n < -0.36:
                            self.bmap.grid[ly][lx] = v.ch("tall_grass")
                        elif 0.18 < patch_n < 0.34:
                            self.bmap.grid[ly][lx] = v.ch("fern")
                        elif patch_n < -0.44:
                            self.bmap.grid[ly][lx] = v.ch("dry_grass")
                elif owner == "shore":
                    if meadow_n > 0.28:
                        self.bmap.grid[ly][lx] = v.ch("wildflower")

    def _place_and_tune_wardens(self, min_pct: float, max_pct: float) -> None:
        v = self.vocab
        road_tiles = self._compute_ring_road_tiles()

        warden_specs = list(self.spec.get("wardens", []))
        placed_wardens: list[dict[str, Any]] = []
        for wcfg in warden_specs:
            wx, wy = int(wcfg["x"]), int(wcfg["y"])
            lx, ly = self.bmap.to_local(wx, wy)
            base_r = int(wcfg["radius"])
            max_safe_r = base_r + 8
            for rx, ry in road_tiles:
                d = int(math.floor(math.hypot(rx - lx, ry - ly))) - 1
                if d < max_safe_r:
                    max_safe_r = d
            max_safe_r = max(3, max_safe_r)
            placed_wardens.append(
                {
                    "id": wcfg["id"],
                    "archetype": wcfg.get("archetype", "watcher_owl"),
                    "counter_items": wcfg.get("counter_items"),
                    "wx": wx,
                    "wy": wy,
                    "lx": lx,
                    "ly": ly,
                    "label": wcfg["label"],
                    "radius": min(base_r, max_safe_r),
                    "max_safe_r": max_safe_r,
                }
            )

        full_walkable = v.walkable_chars_for_kit(
            {"bomb", "fire", "decoy", "wind", "magnet", "ice", "rock", "cloak:bramble"}
        ) | {v.ch("gate"), v.ch("drawbridge_up"), v.ch("ram_barricade")}
        offroad_turf_set: set[tuple[int, int]] = set()
        for ly in range(self.bmap.h):
            for lx in range(self.bmap.w):
                if self.bmap.biome_owner[ly][lx] == self.bmap.default_owner and (lx, ly) not in road_tiles:
                    if self.bmap.grid[ly][lx] in full_walkable:
                        offroad_turf_set.add((lx, ly))

        def coverage_pct() -> float:
            if not offroad_turf_set:
                return 0.0
            covered: set[tuple[int, int]] = set()
            for wd in placed_wardens:
                if wd["archetype"] == "shell_tortoise":
                    continue
                r = wd["radius"]
                r2 = r * r
                wlx, wly = wd["lx"], wd["ly"]
                for dy in range(-r, r + 1):
                    for dx in range(-r, r + 1):
                        if dx * dx + dy * dy <= r2:
                            pt = (wlx + dx, wly + dy)
                            if pt in offroad_turf_set:
                                covered.add(pt)
            return (100.0 * len(covered)) / len(offroad_turf_set)

        target_mid = 0.5 * (min_pct + max_pct)
        for _step in range(12):
            pct = coverage_pct()
            if min_pct <= pct <= max_pct:
                break
            delta = 1 if pct < target_mid else -1
            changed = False
            for wd in placed_wardens:
                if wd["archetype"] == "shell_tortoise":
                    continue
                nr = max(3, min(wd["max_safe_r"], wd["radius"] + delta))
                if nr != wd["radius"]:
                    wd["radius"] = nr
                    changed = True
                    if abs(coverage_pct() - target_mid) <= 0.5 * (max_pct - min_pct):
                        break
            if not changed:
                break

        for wd in placed_wardens:
            for sdy in (-1, 0, 1):
                for sdx in (-1, 0, 1):
                    tlx, tly = wd["lx"] + sdx, wd["ly"] + sdy
                    if self.bmap.in_bounds(tlx, tly) and not self.bmap.protected[tly][tlx]:
                        self.bmap.set(tlx, tly, v.ch("grass"), protect=True)
            self.bmap.add_marker_world(
                wd["id"],
                "warden",
                wd["wx"],
                wd["wy"],
                wd["label"],
                archetype=wd["archetype"],
                counter_items=wd["counter_items"],
                radius=wd["radius"],
            )

    # ------------------------------------------------------------------
    # Post-Generation Flood-Fill Pocket Interior Discovery (Zero Rectangles!)
    # ------------------------------------------------------------------
    def _discover_flood_fill_pocket_interiors(self) -> None:
        """Define each gated pocket's interior by bounded flood-fill from `probe_world`
        with all perimeter gates, outbound shortcut latches, deep water, cliffs, grates,
        and solid canopy/rock massifs closed.
        """
        v = self.vocab
        open_floor_chars = v.walkable_chars_for_kit(set()) | {
            v.ch("shrub"),
            v.ch("gate"),
            v.ch("wood_crate"),
            v.ch("push_stone"),
            v.ch("brazier"),
            v.ch("crystal_switch"),
            v.ch("brass_bell"),
            v.ch("log_chock"),
            v.ch("wind_vane"),
        }
        max_steps = self.bmap.w * self.bmap.h + 1

        for pocket in self.spec.get("gated_pockets", []):
            pid = pocket["id"]
            pwx, pwy = int(pocket["probe_world"][0]), int(pocket["probe_world"][1])
            sx, sy = self.bmap.to_local(pwx, pwy)
            if not self.bmap.in_bounds(sx, sy):
                self.bmap.pocket_interiors[pid] = set()
                continue

            seen: set[tuple[int, int]] = {(sx, sy)}
            q: deque[tuple[int, int]] = deque([(sx, sy)])
            for _ in range(max_steps):
                if not q:
                    break
                x, y = q.popleft()
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if not self.bmap.in_bounds(nx, ny) or (nx, ny) in seen:
                        continue
                    nwx, nwy = self.bmap.to_world(nx, ny)
                    if (nwx, nwy) in self._gate_mask or (nwx, nwy) in self._shortcut_mask or (nwx, nwy) in self._ridge_mask:
                        continue
                    if self.bmap.grid[ny][nx] in open_floor_chars:
                        seen.add((nx, ny))
                        q.append((nx, ny))
            else:
                raise RuntimeError(f"_discover_flood_fill_pocket_interiors exceeded max_steps={max_steps}")

            self.bmap.pocket_interiors[pid] = seen
