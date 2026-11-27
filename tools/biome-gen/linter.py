"""Comprehensive 9-Check Continuous Biome Linter (Full Movement, Warden & Whole-Interior Model).

Enforces:
  1. Tile vocabulary bijection & PUZZLE_MECHANICS.md symbol parity (`tiles.json`)
  2. OVERWORLD.md <-> `estate_skeleton.json` <-> `BiomeMap` 1:1 coordinate & name parity
  3. 0-item Ring Road continuity
  4. Hard-split raised elevation border isolation (0 cross-biome leaks with full kit)
  5. Whole-pocket interior ablation gating & dominant-bomb necessity audit (with full
     1-3 row S/E/W ledge hops, Wind horizontal 1-2 tile pit jump ONLY, environmental
     updraft `V` / spring pad `J` cliff ascent, 1-block Rock / B=Roll spike bounds,
     0-item mouseholes, and Warden two-band sight/shoo-back!)
  6. 2D Link's Awakening cliff-ribbon grammar (0 orphan cliff tiles)
  7. Tile-by-tile Laser + 90° Mirror raytracer & 0.5x/0.25x zoom framing bounds
  8. HydrologyGraph DAG structure (source -> dam -> y_sluice -> local + trunk) & tile conduit continuity
  9. Hard quantitative doc targets (25-30% Warden off-road coverage, 16 Beads, 3 Curios, POI walk spacing)

All graph/BFS loops are strictly bounded (`AGENTS.md` Rule #2: zero `while` loops).
"""

from __future__ import annotations

from collections import deque
import math
from pathlib import Path
import re
from typing import Any

from generator import DIR_DELTAS, reflect_dir
from tiles import BiomeMap, TileVocab

ALL_7_BOMBS: set[str] = {"bomb", "fire", "decoy", "wind", "magnet", "ice", "rock"}
ALL_CLOAKS: set[str] = {"cloak:bramble", "cloak:frost", "cloak:cinder", "cloak:gale"}
FULL_KIT: set[str] = ALL_7_BOMBS | ALL_CLOAKS

WARDEN_ARCHETYPE_COUNTERS: dict[str, set[str]] = {
    "watcher_owl": {"fire", "decoy", "rock"},
    "dozing_toad": {"bomb", "fire", "decoy"},
    "gatekeeper_beetle": {"decoy", "ice", "bomb"},
    "charger_boar": {"decoy", "ice", "bomb", "rock"},
    "pack_otter": {"decoy", "ice"},
    "strict_gatekeeper": {"decoy"},
}


def _has_optical_los(bmap: BiomeMap, vocab: TileVocab, x0: int, y0: int, x1: int, y1: int) -> bool:
    """Bounded Bresenham optical line-of-sight check between two local coordinates."""
    steps = max(abs(x1 - x0), abs(y1 - y0), 1)
    for s in range(1, steps):
        lx = int(round(x0 + (x1 - x0) * (s / steps)))
        ly = int(round(y0 + (y1 - y0) * (s / steps)))
        td = vocab.by_char.get(bmap.get(lx, ly))
        if td is None or not td.optical_pass:
            return False
    return True


def compute_warden_shoo_tiles(bmap: BiomeMap, vocab: TileVocab, kit: set[str]) -> set[tuple[int, int]]:
    """Compute tiles where uncountered Overworld Wardens detect & shoo Sneak back (`TECHNICAL.md` §5).

    - Inner Solid Band (`d <= 2.2` tiles): immediate `!` shoo-back even in tall grass.
    - Outer Striped Band (`2.2 < d <= outer_r`, `0` for sleeping `dozing_toad`, up to `7.5`
      tiles in unobstructed LOS for active Watchers/Chargers/Gatekeepers; `-1.0` with
      `cloak:bramble`): shoos Sneak back on exposed ground unless hidden in `tall_grass` (`"`)
      or `1`-tile `canopy_solid` (`k`) foliage shadow.
    """
    shoo: set[tuple[int, int]] = set()
    ch_tall = vocab.ch("tall_grass")
    ch_canopy = vocab.ch("canopy_solid")
    safe_thresholds = {vocab.ch("nook_door"), vocab.ch("lookout"), vocab.ch("dam_gate")}

    for wm in bmap.markers:
        if wm.kind != "warden":
            continue
        arch = wm.meta.get("archetype", "watcher_owl")
        custom_counters = wm.meta.get("counter_items")
        counters = set(custom_counters) if custom_counters else WARDEN_ARCHETYPE_COUNTERS.get(arch, {"decoy", "ice"})
        if kit & counters:
            # Sneak carries an active counter tool to blind, lure, daze, shove, or eclipse this Warden
            continue

        rad = float(wm.meta.get("radius", 12))
        inner_r = 2.2
        if arch == "dozing_toad":
            outer_r = inner_r
        else:
            outer_r = min(rad, 7.5) - (1.0 if "cloak:bramble" in kit else 0.0)

        scan = int(math.ceil(outer_r)) + 1
        for dy in range(-scan, scan + 1):
            for dx in range(-scan, scan + 1):
                tx, ty = wm.x + dx, wm.y + dy
                if not bmap.in_bounds(tx, ty):
                    continue
                d = math.hypot(dx, dy)
                if d <= inner_r:
                    shoo.add((tx, ty))
                elif d <= outer_r:
                    tch = bmap.get(tx, ty)
                    if tch in safe_thresholds or tch == ch_tall:
                        continue
                    in_canopy_shadow = any(
                        bmap.get(tx + ndx, ty + ndy) == ch_canopy
                        for ndx, ndy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                    )
                    if in_canopy_shadow:
                        continue
                    if _has_optical_los(bmap, vocab, wm.x, wm.y, tx, ty):
                        shoo.add((tx, ty))
    return shoo


def bfs_reachable_for_kit(
    bmap: BiomeMap,
    vocab: TileVocab,
    start: tuple[int, int],
    kit: set[str],
    blocked: set[tuple[int, int]] | None = None,
    apply_wardens: bool = True,
) -> set[tuple[int, int]]:
    """Bounded continuous surface reachability BFS implementing the complete movement & Warden model:

      1. Standard 4-way movement onto walkable & kit-unlocked tiles (`fire` -> `B`, `bomb` -> `%`,
         `ice` -> `~`/`1..4`/`!`, `cloak:*` -> tunic gates).
      2. Full `1-3` row `S / E / W` one-way cliff ledge hops (`TECHNICAL.md` §3.2; `N` is never hoppable).
      3. `wind`: horizontal blast-jump across `1-2` consecutive `^` pit tiles ONLY (NEVER climbs cliffs!).
      4. Environmental `updraft_vent` (`V`) & `spring_pad` (`J`): standing on `V` or `J` vaults Sneak
         upward (`low -> high`) across an adjacent `0..2` `F` face stack + rim lip onto the terrace above.
      5. `spikes` (`!`): without `ice`, `rock` crosses `1-2` `!` tiles (single active Rock block +
         step/roll) and empty-handed `B = Roll` crosses `1` `!` tile (unless disabled by `cloak:gale`).
      6. `mousehole` (`m`): always usable empty-handed (`0` items!), tunneling through `m` and `0..3`
         contiguous cliff tiles onto the walkable terrace beyond.
      7. Overworld Wardens (`TECHNICAL.md` §5): two-band sight & shoo-back (`compute_warden_shoo_tiles`).
    """
    warden_shoo = compute_warden_shoo_tiles(bmap, vocab, kit) if apply_wardens else set()
    eff_blocked = (blocked or set()) | warden_shoo
    walkable = vocab.walkable_chars_for_kit(kit)

    has_wind = "wind" in kit
    has_ice = "ice" in kit
    has_rock = "rock" in kit
    can_roll = "cloak:gale" not in kit

    ch_pit = vocab.ch("pit")
    ch_spike = vocab.ch("spikes")
    ch_mouse = vocab.ch("mousehole")
    ch_face = vocab.ch("ledge_face")
    env_lift_chars = {vocab.ch("updraft_vent"), vocab.ch("spring_pad")}

    s_lips = {
        vocab.ch("ledge_s"),
        vocab.ch("ledge_corner_bl"),
        vocab.ch("ledge_corner_br"),
        vocab.ch("ledge_cap_w"),
        vocab.ch("ledge_cap_e"),
    }
    n_lips = {vocab.ch("ledge_n"), vocab.ch("ledge_corner_tl"), vocab.ch("ledge_corner_tr")}
    w_lips = {
        vocab.ch("ledge_w"),
        vocab.ch("ledge_corner_tl"),
        vocab.ch("ledge_corner_bl"),
        vocab.ch("ledge_cap_n"),
        vocab.ch("ledge_cap_s"),
    }
    e_lips = {
        vocab.ch("ledge_e"),
        vocab.ch("ledge_corner_tr"),
        vocab.ch("ledge_corner_br"),
        vocab.ch("ledge_cap_n"),
        vocab.ch("ledge_cap_s"),
    }
    all_cliff_tunnel = vocab.cliff_lip_and_cap_chars | {ch_face}

    if not bmap.in_bounds(*start) or start in (blocked or set()):
        return set()

    seen: set[tuple[int, int]] = {start}
    q: deque[tuple[int, int]] = deque([start])

    def try_enqueue(tx: int, ty: int) -> None:
        if bmap.in_bounds(tx, ty) and (tx, ty) not in eff_blocked and (tx, ty) not in seen:
            if bmap.grid[ty][tx] in walkable:
                seen.add((tx, ty))
                q.append((tx, ty))

    max_iters = bmap.w * bmap.h + 1
    for _ in range(max_iters):
        if not q:
            break
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if not bmap.in_bounds(nx, ny) or (nx, ny) in eff_blocked:
                continue
            nch = bmap.grid[ny][nx]

            # 1. Direct walkable / kit-broken step
            if nch in walkable:
                if (nx, ny) not in seen:
                    seen.add((nx, ny))
                    q.append((nx, ny))
                continue

            # 2. Full `1-3` row `S / E / W` one-way cliff ledge hop (`TECHNICAL.md` §3.2)
            is_drop_lip = (
                (dy == 1 and nch in s_lips)
                or (dx == -1 and nch in w_lips)
                or (dx == 1 and nch in e_lips)
            )
            if is_drop_lip:
                f_cnt = 0
                for step in range(2, 6):
                    fx, fy = x + dx * step, y + dy * step
                    if bmap.in_bounds(fx, fy) and bmap.grid[fy][fx] == ch_face:
                        f_cnt += 1
                    else:
                        break
                if f_cnt <= 3:
                    lx_land = x + dx * (2 + f_cnt)
                    ly_land = y + dy * (2 + f_cnt)
                    try_enqueue(lx_land, ly_land)

            # 3. `Wind Bomb`: horizontal 1-2 tile `^` pit jump ONLY (never climbs up cliffs!)
            if has_wind and nch == ch_pit:
                for jump_len in (2, 3):
                    all_pit = all(
                        bmap.in_bounds(x + dx * s, y + dy * s)
                        and (x + dx * s, y + dy * s) not in eff_blocked
                        and bmap.grid[y + dy * s][x + dx * s] == ch_pit
                        for s in range(1, jump_len)
                    )
                    if all_pit:
                        try_enqueue(x + dx * jump_len, y + dy * jump_len)

            # 4. Fixed Environmental Updraft (`V`) & Spring Pad (`J`): upward cliff ascent (`low -> high`)
            cur_ch = bmap.grid[y][x]
            if cur_ch in env_lift_chars:
                opp_lips = (
                    s_lips if dy == -1 else (n_lips if dy == 1 else (w_lips if dx == 1 else e_lips))
                )
                if nch in opp_lips:
                    try_enqueue(x + dx * 2, y + dy * 2)
                elif nch == ch_face:
                    for f_cnt in (1, 2):
                        lip_x, lip_y = x + dx * (1 + f_cnt), y + dy * (1 + f_cnt)
                        all_face = all(
                            bmap.in_bounds(x + dx * s, y + dy * s)
                            and (x + dx * s, y + dy * s) not in eff_blocked
                            and bmap.grid[y + dy * s][x + dx * s] == ch_face
                            for s in range(1, 1 + f_cnt)
                        )
                        if all_face and bmap.in_bounds(lip_x, lip_y) and (lip_x, lip_y) not in eff_blocked and bmap.grid[lip_y][lip_x] in opp_lips:
                            try_enqueue(x + dx * (2 + f_cnt), y + dy * (2 + f_cnt))

            # 5. Bounded spike crossing (`!`):
            #    - `Self-Cryo` (`ice`) slides across wide spike fields (up to 6 tiles) ONLY when launched
            #      from freezable `;` shallow water (slick frost) or propelled by `wind`!
            #    - Otherwise, `rock` crosses 1-2 `!` tiles (1 active Rock block + step/roll) and
            #      empty-handed `B = Roll` crosses 1 `!` tile (unless disabled by `cloak:gale`).
            if nch == ch_spike:
                cryo_slide = has_ice and (cur_ch == vocab.ch("shallow_water") or has_wind)
                max_spikes = 6 if cryo_slide else (2 if has_rock else (1 if can_roll else 0))
                for sp_cnt in range(1, max_spikes + 1):
                    jump_len = sp_cnt + 1
                    all_sp = all(
                        bmap.in_bounds(x + dx * s, y + dy * s)
                        and (x + dx * s, y + dy * s) not in eff_blocked
                        and bmap.grid[y + dy * s][x + dx * s] == ch_spike
                        for s in range(1, jump_len)
                    )
                    if all_sp:
                        try_enqueue(x + dx * jump_len, y + dy * jump_len)

            # 5. Empty-handed Mousehole (`m`) tunnel (`0` items required!)
            if nch == ch_mouse:
                for step in range(2, 6):
                    tx, ty = x + dx * step, y + dy * step
                    if not bmap.in_bounds(tx, ty) or (tx, ty) in eff_blocked:
                        break
                    tch = bmap.grid[ty][tx]
                    if tch in all_cliff_tunnel or tch == ch_mouse:
                        continue
                    try_enqueue(tx, ty)
                    break
    else:
        raise RuntimeError(f"bfs_reachable_for_kit exceeded max_iters={max_iters}")

    return seen


def _parse_overworld_md(overworld_md_path: Path) -> dict[str, Any]:
    """Extract canonical Nooks (`R1..R6`, `T01..T54`), Lookouts (`▲1..▲6`), and Dams (`★1..★6`) from OVERWORLD.md."""
    text = overworld_md_path.read_text(encoding="utf-8")

    nooks: dict[str, dict[str, Any]] = {}
    re_bomb = re.compile(
        r"\|\s*\*\*(R[1-6])\*\*\s*\|\s*\*\*([^*]+)\*\*\s*\|\s*`(surface|underworld):\((\d+),\s*(\d+)\)`"
    )
    for m in re_bomb.finditer(text):
        nid, name, layer, xs, ys = m.groups()
        nooks[nid] = {"id": nid, "name": name.strip(), "layer": layer, "x": int(xs), "y": int(ys)}

    re_trial = re.compile(
        r"(?:\*\*|`)(T\d{2})(?:\*\*|`)\s*\*\"([^\"]+)\"\*[^|]*\|\s*\*?\*?`(surface|underworld):\((\d+),\s*(\d+)\)`"
    )
    for m in re_trial.finditer(text):
        nid, name, layer, xs, ys = m.groups()
        nooks[nid] = {"id": nid, "name": name.strip(), "layer": layer, "x": int(xs), "y": int(ys)}

    lookouts: dict[str, dict[str, Any]] = {}
    for m in re.finditer(r"\*\*`(▲[1-6])`\s*([^*]+)\*\*\s*`\((\d+),\s*(\d+)\)`", text):
        lid, lname, xs, ys = m.groups()
        lookouts[lid] = {"id": lid, "name": lname.strip(), "x": int(xs), "y": int(ys)}

    dams: dict[str, dict[str, Any]] = {}
    for m in re.finditer(r"\*\*`(★[1-6])`\s*([^*]+)\*\*\s*`\((\d+),\s*(\d+)\)`", text):
        did, dname, xs, ys = m.groups()
        dams[did] = {"id": did, "name": dname.strip(), "x": int(xs), "y": int(ys)}

    return {"nooks": nooks, "lookouts": lookouts, "dams": dams}


def lint_biome(
    bmap: BiomeMap,
    vocab: TileVocab,
    estate_skeleton: dict[str, Any],
    biome_spec: dict[str, Any],
    overworld_md_path: str | Path,
) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []
    metrics: dict[str, Any] = {}
    targets = biome_spec.get("targets", {})
    max_bfs_steps = bmap.w * bmap.h + 1

    # ==================================================================
    # CHECK 1: Tile Vocabulary Bijection & PUZZLE_MECHANICS.md Non-Clash
    # ==================================================================
    expected_canonical = {
        "pit": "^",
        "spikes": "!",
        "low_fence": "=",
        "brazier": "T",
        "wood_crate": "W",
        "current_e": "3",
        "bramble": "B",
        "cracked": "%",
        "deep_water": "~",
        "shallow_water": ";",
        "grate": "g",
        "mousehole": "m",
    }
    for tid, exp_ch in expected_canonical.items():
        actual = vocab.by_id.get(tid)
        if actual is None or actual.char != exp_ch:
            errors.append(f"[Check 1] Canonical tile '{tid}' expected char {exp_ch!r}, got {actual.char if actual else None!r}")
    if vocab.by_id["mousehole"].unlocked_by is not None:
        errors.append("[Check 1] 'mousehole' must have unlocked_by=null (usable with 0 items)!")
    if vocab.by_id["spikes"].unlocked_by is not None:
        errors.append("[Check 1] 'spikes' must have unlocked_by=null (modeled geometrically via frost/gust Self-Cryo, 1-block Rock, or 1-tile Roll)!")
    metrics["unique_tile_count"] = len(vocab.tiles)

    # ==================================================================
    # CHECK 2: OVERWORLD.md <-> estate_skeleton.json <-> BiomeMap Parity
    # ==================================================================
    ow_doc = _parse_overworld_md(Path(overworld_md_path))
    if len(ow_doc["nooks"]) != 60:
        errors.append(f"[Check 2] Expected 60 Nooks parsed from OVERWORLD.md, got {len(ow_doc['nooks'])}")

    skel_nooks = {n["id"]: n for n in estate_skeleton["nooks"]}
    parity_mismatches = 0
    for nid, doc_n in ow_doc["nooks"].items():
        sn = skel_nooks.get(nid)
        if sn is None:
            errors.append(f"[Check 2] Nook {nid} in OVERWORLD.md missing from estate_skeleton.json")
            parity_mismatches += 1
            continue
        if (sn["name"], sn["layer"], sn["x"], sn["y"]) != (doc_n["name"], doc_n["layer"], doc_n["x"], doc_n["y"]):
            errors.append(
                f"[Check 2] Nook {nid} drift: skeleton=({sn['name']!r}, {sn['layer']}, {sn['x']}, {sn['y']}) "
                f"vs OVERWORLD.md=({doc_n['name']!r}, {doc_n['layer']}, {doc_n['x']}, {doc_n['y']})"
            )
            parity_mismatches += 1

    for binfo in estate_skeleton["biomes"]:
        lo = binfo.get("lookout")
        if lo and lo["id"] in ow_doc["lookouts"]:
            dl = ow_doc["lookouts"][lo["id"]]
            if (lo["name"], lo["x"], lo["y"]) != (dl["name"], dl["x"], dl["y"]):
                errors.append(f"[Check 2] Lookout {lo['id']} drift vs OVERWORLD.md: {lo} vs {dl}")
                parity_mismatches += 1
        dm = binfo.get("dam")
        if dm and dm["id"] in ow_doc["dams"]:
            dd = ow_doc["dams"][dm["id"]]
            if (dm["name"], dm["x"], dm["y"]) != (dd["name"], dd["x"], dm["y"]):
                errors.append(f"[Check 2] Dam {dm['id']} drift vs OVERWORLD.md: {dm} vs {dd}")
                parity_mismatches += 1

    for mk in bmap.markers:
        if mk.id in skel_nooks:
            sn = skel_nooks[mk.id]
            if (mk.wx, mk.wy) != (sn["x"], sn["y"]) or mk.meta.get("nook_name") != sn["name"]:
                errors.append(f"[Check 2] Map marker {mk.id} drifted from estate_skeleton.json")
                parity_mismatches += 1
    metrics["doc_parity_mismatches"] = parity_mismatches

    # ==================================================================
    # CHECK 3: 0-Item Ring Road Continuity (Bounded BFS)
    # ==================================================================
    lookouts = [m for m in bmap.markers if m.kind == "lookout"]
    if not lookouts:
        errors.append("[Check 3] Missing roadside Lookout marker!")
        lo_pos = (0, 0)
    else:
        lo_pos = (lookouts[0].x, lookouts[0].y)

    road_chars = vocab.zero_item_road_chars
    road_seen: set[tuple[int, int]] = {lo_pos}
    q_road: deque[tuple[int, int]] = deque([lo_pos])
    for _ in range(max_bfs_steps):
        if not q_road:
            break
        rx, ry = q_road.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = rx + dx, ry + dy
            if bmap.in_bounds(nx, ny) and (nx, ny) not in road_seen and bmap.grid[ny][nx] in road_chars:
                road_seen.add((nx, ny))
                q_road.append((nx, ny))
    else:
        raise RuntimeError(f"Ring Road BFS exceeded max_bfs_steps={max_bfs_steps}")

    for rpass in biome_spec.get("road_passes", []):
        rx0, ry0, rx1, ry1 = rpass["rect"]
        cx, cy = bmap.to_local((rx0 + rx1) // 2, (ry0 + ry1) // 2)
        if (cx, cy) not in road_seen:
            errors.append(f"[Check 3] Road pass '{rpass['id']}' at world ({(rx0+rx1)//2}, {(ry0+ry1)//2}) disconnected from Lookout on 0-item Ring Road!")
    metrics["ring_road_tiles"] = len(road_seen)

    # ==================================================================
    # CHECK 4: Hard-Split Raised Elevation Border Isolation (0 Surface Leaks)
    # ==================================================================
    # Tested WITHOUT Wardens (`apply_wardens=False`) so borders never rely on a Warden to stop leaks!
    sealed_reach = bfs_reachable_for_kit(bmap, vocab, lo_pos, FULL_KIT, blocked=bmap.pass_tiles, apply_wardens=False)
    border_leaks = [
        bmap.to_world(lx, ly)
        for (lx, ly) in sealed_reach
        if bmap.biome_owner[ly][lx] != bmap.default_owner
    ]
    metrics["cross_border_surface_leaks"] = len(border_leaks)
    if border_leaks:
        errors.append(
            f"[Check 4] Found {len(border_leaks)} cross-border surface leaks when road passes are blocked (sample: {border_leaks[:5]})!"
        )

    # ==================================================================
    # CHECK 5: Whole-Interior Ablation Gating & Dominant-Bomb Necessity Audit
    # ==================================================================
    dom_bomb = bmap.dominant_bomb
    full_walkable_chars = vocab.walkable_chars_for_kit(FULL_KIT)
    biome_turf: set[tuple[int, int]] = {
        (lx, ly)
        for ly in range(bmap.h)
        for lx in range(bmap.w)
        if bmap.biome_owner[ly][lx] == bmap.default_owner and bmap.grid[ly][lx] in full_walkable_chars
    }
    total_turf = max(1, len(biome_turf))

    reach_zero = bfs_reachable_for_kit(bmap, vocab, lo_pos, set()) & biome_turf
    reach_no_dom = bfs_reachable_for_kit(bmap, vocab, lo_pos, FULL_KIT - {dom_bomb}) & biome_turf
    reach_all_bombs = bfs_reachable_for_kit(bmap, vocab, lo_pos, ALL_7_BOMBS) & biome_turf
    reach_full = bfs_reachable_for_kit(bmap, vocab, lo_pos, FULL_KIT) & biome_turf

    pct_zero = round((100.0 * len(reach_zero)) / total_turf, 1)
    pct_no_dom = round((100.0 * len(reach_no_dom)) / total_turf, 1)
    pct_all_bombs = round((100.0 * len(reach_all_bombs)) / total_turf, 1)
    pct_full = round((100.0 * len(reach_full)) / total_turf, 1)
    pct_gated_by_dom = round(pct_full - pct_no_dom, 1)

    metrics["reach_0_items_pct"] = pct_zero
    metrics["reach_without_dominant_pct"] = pct_no_dom
    metrics["reach_all_7_bombs_pct"] = pct_all_bombs
    metrics["reach_full_kit_pct"] = pct_full
    metrics["dominant_bomb_gated_pct"] = pct_gated_by_dom
    metrics["zero_item_warden_shoo_tiles"] = len(compute_warden_shoo_tiles(bmap, vocab, set()) & biome_turf)

    own_nooks = [
        m for m in bmap.markers
        if m.kind in ("nook", "twin_nook", "hidden_nook") and m.meta.get("nook_biome") == bmap.biome_id
    ]
    nooks_zero = [m.id for m in own_nooks if (m.x, m.y) in reach_zero]
    nooks_no_dom = [m.id for m in own_nooks if (m.x, m.y) in reach_no_dom]
    nooks_all_bombs = [m.id for m in own_nooks if (m.x, m.y) in reach_all_bombs]
    nooks_full = [m.id for m in own_nooks if (m.x, m.y) in reach_full]
    dom_gated_nooks = [m.id for m in own_nooks if (m.x, m.y) in reach_full and (m.x, m.y) not in reach_no_dom]

    metrics["nooks_reachable_0_items"] = nooks_zero
    metrics["nooks_reachable_without_dominant"] = nooks_no_dom
    metrics["nooks_reachable_all_7_bombs"] = nooks_all_bombs
    metrics["nooks_reachable_full_kit"] = nooks_full
    metrics["dominant_gated_nooks"] = dom_gated_nooks

    for m in own_nooks:
        if (m.x, m.y) not in reach_full:
            errors.append(f"[Check 5] Biome Nook {m.id} at ({m.wx}, {m.wy}) is UNREACHABLE even with full kit!")

    max_zero = float(targets.get("zero_item_max_biome_pct", 45.0))
    if pct_zero > max_zero:
        errors.append(f"[Check 5] 0-item reachability is {pct_zero}% > max allowed {max_zero}% (biome fails to gate territory)!")

    min_dom_pct = float(targets.get("dominant_item_min_gated_pct", 28.0))
    if pct_gated_by_dom < min_dom_pct:
        errors.append(
            f"[Check 5] Dominant bomb '{dom_bomb}' only gates {pct_gated_by_dom}% of biome (< {min_dom_pct}% target)!"
        )

    min_dom_nooks = int(targets.get("dominant_item_min_gated_nooks", 4))
    if len(dom_gated_nooks) < min_dom_nooks:
        errors.append(
            f"[Check 5] Dominant bomb '{dom_bomb}' only gates {len(dom_gated_nooks)} Nooks ({dom_gated_nooks}) < {min_dom_nooks} target!"
        )

    dam_markers = [m for m in bmap.markers if m.kind == "dam"]
    for dm in dam_markers:
        if (dm.x, dm.y) not in reach_full:
            errors.append(f"[Check 5] Headwater Dam {dm.id} unreachable with full kit!")
        if (dm.x, dm.y) in reach_no_dom:
            errors.append(f"[Check 5] Headwater Dam {dm.id} is reachable WITHOUT dominant bomb '{dom_bomb}'!")

    # Whole-interior flood-fill per-pocket ablation check:
    #   (a) Flood-fill from `probe_world` (with gates closed) must NOT spill onto Ring Road / Lookout,
    #       and must meet `min_interior_tiles`!
    #   (b) Full movement + Warden BFS without `required_item` must reach ZERO tiles of `walkable_interior`!
    ablated_cache: dict[str, set[tuple[int, int]]] = {}
    pocket_results: list[dict[str, Any]] = []
    for pocket in bmap.gated_pockets:
        pid = pocket["id"]
        req = pocket["required_item"]
        pwx, pwy = pocket["probe_world"]
        plx, ply = bmap.to_local(pwx, pwy)
        min_int = int(pocket.get("min_interior_tiles", 60))

        raw_interior = bmap.pocket_interiors.get(pid, set())
        walkable_interior = raw_interior & biome_turf
        spilled_to_road = bool(raw_interior & road_seen) or (lo_pos in raw_interior)

        if req not in ablated_cache:
            ablated_cache[req] = bfs_reachable_for_kit(bmap, vocab, lo_pos, FULL_KIT - {req})
        ablated_reach = ablated_cache[req]

        leaked_pts = ablated_reach & walkable_interior
        reached_pts = reach_full & walkable_interior
        probe_reached = (plx, ply) in reach_full
        reach_interior_pct = round((100.0 * len(reached_pts)) / max(1, len(walkable_interior)), 1)

        pocket_results.append(
            {
                "id": pid,
                "required_item": req,
                "walkable_interior_tiles": len(walkable_interior),
                "flood_fill_enclosed": not spilled_to_road,
                "leaked_interior_tiles": len(leaked_pts),
                "reachable_interior_pct_with_item": reach_interior_pct,
                "sealed_without_item": (not spilled_to_road) and len(leaked_pts) == 0 and (plx, ply) not in ablated_reach,
                "reachable_with_item": probe_reached and reach_interior_pct >= 95.0,
            }
        )
        if spilled_to_road:
            errors.append(f"[Check 5] Gated pocket '{pid}' organic barrier has a gap (flood-fill spilled onto Ring Road / Lookout)!")
        if len(walkable_interior) < min_int:
            errors.append(
                f"[Check 5] Gated pocket '{pid}' flood-filled interior is only {len(walkable_interior)} tiles (< {min_int} min_interior_tiles)!"
            )
        if leaked_pts or (plx, ply) in ablated_reach:
            sample = [bmap.to_world(lx, ly) for lx, ly in list(leaked_pts)[:4]]
            errors.append(
                f"[Check 5] Gated pocket '{pid}' LEAKED {len(leaked_pts)}/{len(walkable_interior)} interior tiles without '{req}' (sample: {sample})!"
            )
        if not probe_reached or reach_interior_pct < 95.0:
            errors.append(
                f"[Check 5] Gated pocket '{pid}' incomplete with '{req}' (probe_reached={probe_reached}, interior={reach_interior_pct}%)!"
            )
    metrics["gated_pockets_verified"] = len(pocket_results)

    # ==================================================================
    # CHECK 6: 2D Link's Awakening Cliff-Ribbon Grammar
    # ==================================================================
    cliff_chars = vocab.cliff_lip_and_cap_chars | {vocab.ch("rock_wall")}
    orphan_cliffs: list[tuple[int, int]] = []
    for rb in bmap.ribbons:
        for lx, ly in rb.coords:
            ch = bmap.get(lx, ly)
            if ch not in vocab.cliff_lip_and_cap_chars:
                continue
            nbrs = sum(
                1 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                if bmap.get(lx + dx, ly + dy) in cliff_chars
            )
            if nbrs == 0:
                orphan_cliffs.append(bmap.to_world(lx, ly))
    metrics["orphan_cliff_tiles"] = len(orphan_cliffs)
    metrics["escher_ribbon_count"] = len(bmap.ribbons)
    if orphan_cliffs:
        errors.append(f"[Check 6] Found {len(orphan_cliffs)} orphan 1-tile cliff lip fragments: {orphan_cliffs[:5]}")

    # ==================================================================
    # CHECK 7: Real Laser + 90° Mirror Raytracer & 0.5x/0.25x Zoom Framing
    # ==================================================================
    survey_w, survey_h = targets.get("survey_zoom_box", [44, 52])
    wide_w, wide_h = targets.get("wide_zoom_box", [88, 104])
    lookout_by_id = {m.id: m for m in lookouts}
    raytraced_ok = 0

    for con in bmap.contraptions:
        cid = con["id"]
        kind = con["kind"]
        stage_pts: list[tuple[int, int]] = []

        if kind in ("laser_relay", "cross_border_twin"):
            em = con["emitter"]
            cx, cy = int(em["x"]), int(em["y"])
            cur_dir = em["dir"]
            stage_pts.append((cx, cy))

            mirrors_by_pos = {(int(m["x"]), int(m["y"])): m for m in con.get("mirrors", [])}
            for m in con.get("mirrors", []):
                stage_pts.append((int(m["x"]), int(m["y"])))
            tx, ty = int(con["target"]["x"]), int(con["target"]["y"])
            stage_pts.append((tx, ty))

            allowed_beam_gates: dict[tuple[int, int], str] = {
                (int(bg["x"]), int(bg["y"])): vocab.ch(bg["tile"])
                for bg in con.get("beam_gates", [])
            }

            hit_target = False
            for _step in range(1, 400):
                dx, dy = DIR_DELTAS[cur_dir]
                cx += dx
                cy += dy
                lx, ly = bmap.to_local(cx, cy)
                if not bmap.in_bounds(lx, ly):
                    errors.append(f"[Check 7] Contraption '{cid}' beam exited map at ({cx}, {cy}) before hitting target ({tx}, {ty})!")
                    break
                if (cx, cy) == (tx, ty):
                    hit_target = True
                    break
                if (cx, cy) in mirrors_by_pos:
                    cur_dir = reflect_dir(cur_dir, mirrors_by_pos[(cx, cy)]["slash"])
                    continue
                if (cx, cy) in allowed_beam_gates and bmap.get(lx, ly) == allowed_beam_gates[(cx, cy)]:
                    continue
                tdef = vocab.by_char.get(bmap.get(lx, ly))
                if tdef is None or not tdef.optical_pass:
                    errors.append(
                        f"[Check 7] Contraption '{cid}' beam blocked at ({cx}, {cy}) by opaque tile {bmap.get(lx, ly)!r} ({tdef.id if tdef else '?'})!"
                    )
                    break
            if hit_target:
                raytraced_ok += 1
            else:
                errors.append(f"[Check 7] Contraption '{cid}' beam failed to reach target ({tx}, {ty})!")

            if "reverse_horn" in con:
                hx0, hy0 = con["reverse_horn"]["from"]
                hx1, hy1 = con["reverse_horn"]["to"]
                stage_pts.extend([(hx0, hy0), (hx1, hy1)])
                steps = max(abs(hx1 - hx0), abs(hy1 - hy0), 1)
                for s in range(1, steps):
                    rx = int(round(hx0 + (hx1 - hx0) * (s / steps)))
                    ry = int(round(hy0 + (hy1 - hy0) * (s / steps)))
                    tdef = vocab.by_char.get(bmap.get_world(rx, ry))
                    if tdef is None or not tdef.optical_pass:
                        errors.append(f"[Check 7] Twin reverse_horn blocked at ({rx}, {ry}) by {tdef.id if tdef else '?'}!")
                        break
                for tm in bmap.markers:
                    if tm.kind == "twin_nook":
                        stage_pts.append((tm.wx, tm.wy))
                xs = [p[0] for p in stage_pts]
                ys = [p[1] for p in stage_pts]
                if (max(xs) - min(xs) + 1) > survey_w or (max(ys) - min(ys) + 1) > survey_h:
                    errors.append(
                        f"[Check 7] Cross-border twin '{cid}' span ({max(xs)-min(xs)+1}x{max(ys)-min(ys)+1}) exceeds 0.5x Survey ({survey_w}x{survey_h})!"
                    )

        elif kind == "zipline_shortcut":
            stage_pts = [tuple(con["from"]), tuple(con["to"])]
            raytraced_ok += 1

        for (ax, ay), (bx, by) in zip(stage_pts, stage_pts[1:]):
            if abs(bx - ax) + 1 > survey_w or abs(by - ay) + 1 > survey_h:
                errors.append(
                    f"[Check 7] Contraption '{cid}' stage leg ({ax},{ay})->({bx},{by}) exceeds 0.5x Survey ({survey_w}x{survey_h})!"
                )
        frame_pts = list(stage_pts)
        lo_id = con.get("lookout_framed_by")
        if lo_id and lo_id in lookout_by_id:
            lm = lookout_by_id[lo_id]
            frame_pts.append((lm.wx, lm.wy))
        fxs = [p[0] for p in frame_pts]
        fys = [p[1] for p in frame_pts]
        if (max(fxs) - min(fxs) + 1) > wide_w or (max(fys) - min(fys) + 1) > wide_h:
            errors.append(
                f"[Check 7] Contraption '{cid}' (+ Lookout {lo_id}) span ({max(fxs)-min(fxs)+1}x{max(fys)-min(fys)+1}) exceeds 0.25x Wide ({wide_w}x{wide_h})!"
            )

    metrics["contraptions_verified"] = raytraced_ok

    # ==================================================================
    # CHECK 8: HydrologyGraph DAG & Tile Conduit Continuity (Bounded BFS)
    # ==================================================================
    hydro = bmap.hydrology_graph
    nodes = {n["id"]: n for n in hydro.get("nodes", [])}
    segs = hydro.get("segments", [])
    kinds_present = {n["kind"] for n in nodes.values()}
    branches_present = {s["branch"] for s in segs}

    for req_kind in ("source", "dam", "y_sluice", "local_sink", "outlet"):
        if req_kind not in kinds_present:
            errors.append(f"[Check 8] HydrologyGraph missing required node kind '{req_kind}'!")
    if "local" not in branches_present or "trunk" not in branches_present:
        errors.append("[Check 8] HydrologyGraph Y-sluice must define both 'local' and 'trunk' downstream branches!")

    conduit_chars = vocab.water_conduit_chars
    conduit_tiles: set[tuple[int, int]] = {
        (lx, ly)
        for ly in range(bmap.h)
        for lx in range(bmap.w)
        if bmap.grid[ly][lx] in conduit_chars
    }

    hydro_ok_segs = 0
    for seg in segs:
        n0 = nodes[seg["from"]]
        n1 = nodes[seg["to"]]
        s_loc = bmap.to_local(int(n0["x"]), int(n0["y"]))
        e_loc = bmap.to_local(int(n1["x"]), int(n1["y"]))
        seen_w: set[tuple[int, int]] = {s_loc} if s_loc in conduit_tiles else set()
        qw: deque[tuple[int, int]] = deque(seen_w)
        for _ in range(max_bfs_steps):
            if not qw:
                break
            wx_l, wy_l = qw.popleft()
            if (wx_l, wy_l) == e_loc:
                break
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = wx_l + dx, wy_l + dy
                if (nx, ny) in conduit_tiles and (nx, ny) not in seen_w:
                    seen_w.add((nx, ny))
                    qw.append((nx, ny))
        else:
            raise RuntimeError(f"Hydrology BFS exceeded max_bfs_steps={max_bfs_steps}")
        if e_loc in seen_w:
            hydro_ok_segs += 1
        else:
            errors.append(f"[Check 8] Hydrology segment '{seg['id']}' ({seg['from']} -> {seg['to']}) has broken water conduit on tile grid!")
    metrics["hydrology_segments_verified"] = hydro_ok_segs

    # ==================================================================
    # CHECK 9: Hard Quantitative Doc Target Assertions
    # ==================================================================
    wardens = [m for m in bmap.markers if m.kind == "warden"]
    road_intrusions = 0
    for wm in wardens:
        rad = int(wm.meta.get("radius", 10))
        for rx, ry in road_seen:
            if (rx - wm.x) ** 2 + (ry - wm.y) ** 2 <= rad * rad:
                road_intrusions += 1
    metrics["warden_ring_road_intrusions"] = road_intrusions
    if road_intrusions > 0:
        errors.append(f"[Check 9] Warden sight cones overlap {road_intrusions} Ring Road tiles (must be 0)!")

    offroad_turf_set = biome_turf - road_seen
    covered_pts: set[tuple[int, int]] = set()
    for wm in wardens:
        r = int(wm.meta.get("radius", 10))
        r2 = r * r
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if dx * dx + dy * dy <= r2:
                    pt = (wm.x + dx, wm.y + dy)
                    if pt in offroad_turf_set:
                        covered_pts.add(pt)
    w_pct = round((100.0 * len(covered_pts)) / max(1, len(offroad_turf_set)), 1)
    metrics["warden_offroad_coverage_pct"] = w_pct
    w_min = float(targets.get("warden_coverage_min_pct", 25.0))
    w_max = float(targets.get("warden_coverage_max_pct", 30.0))
    if not (w_min <= w_pct <= w_max):
        errors.append(f"[Check 9] Warden off-road coverage is {w_pct}%, outside target [{w_min}%, {w_max}%]!")

    bead_count = sum(1 for m in bmap.markers if m.kind == "bead")
    curio_count = sum(1 for m in bmap.markers if m.kind == "curio")
    metrics["bead_count"] = bead_count
    metrics["curio_count"] = curio_count
    exp_beads = int(targets.get("lost_bead_count", 16))
    exp_curios = int(targets.get("curio_count", 3))
    if bead_count != exp_beads:
        errors.append(f"[Check 9] Lost Bead count is {bead_count}, expected {exp_beads}!")
    if curio_count != exp_curios:
        errors.append(f"[Check 9] Curio count is {curio_count}, expected {exp_curios}!")

    pois = [
        (m.wx, m.wy)
        for m in bmap.markers
        if bmap.biome_owner[m.y][m.x] == bmap.default_owner
        and m.kind in ("lookout", "dam", "nook", "twin_nook", "hidden_nook", "cave", "curio", "bead", "dormouse", "gag")
    ]
    nn_dists: list[float] = []
    for i, (px, py) in enumerate(pois):
        best = min(
            math.hypot(px - qx, py - qy)
            for j, (qx, qy) in enumerate(pois)
            if i != j
        )
        nn_dists.append(best)
    avg_nn = round(sum(nn_dists) / max(1, len(nn_dists)), 1)
    max_nn = round(max(nn_dists) if nn_dists else 0.0, 1)
    avg_walk_s = round(avg_nn / 3.25, 1)
    metrics["poi_count"] = len(pois)
    metrics["avg_poi_nearest_neighbor_tiles"] = avg_nn
    metrics["max_poi_nearest_neighbor_tiles"] = max_nn
    metrics["avg_poi_walk_seconds"] = avg_walk_s
    metrics["canopy_tree_count"] = len(bmap.trees)

    s_min = float(targets.get("poi_avg_walk_sec_min", 5.5))
    s_max = float(targets.get("poi_avg_walk_sec_max", 12.5))
    nn_max_allowed = float(targets.get("poi_max_nearest_tiles", 48.0))
    if not (s_min <= avg_walk_s <= s_max):
        errors.append(f"[Check 9] Avg POI walk spacing is {avg_walk_s}s ({avg_nn} tiles), outside [{s_min}s, {s_max}s]!")
    if max_nn > nn_max_allowed:
        errors.append(f"[Check 9] Max isolated POI nearest-neighbor distance is {max_nn} tiles > {nn_max_allowed} max!")

    return {
        "ok": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "metrics": metrics,
        "pocket_ablation": pocket_results,
    }
