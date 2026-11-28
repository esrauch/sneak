"""Comprehensive 10-Check Continuous Biome Linter (Full Movement, Warden, Tunnel & Whole-Interior Model).

Enforces:
  1. Tile vocabulary bijection & PUZZLE_MECHANICS.md symbol parity (`tiles.json`)
  2. OVERWORLD.md <-> `estate_skeleton.json` <-> `BiomeMap` 1:1 coordinate & name parity (Nooks, Lookouts, Dams, §2.5 `UW-*` entrances, and mandatory tunnel modeling for all cave mouths)
  3. 0-item Ring Road continuity
  4. Hard-split raised elevation border isolation (0 cross-biome surface leaks with full kit)
  5. Whole-pocket interior ablation gating & dominant-bomb necessity audit (with full
     1-3 row S/E/W ledge hops, Wind horizontal 1-2 tile pit jump ONLY, environmental
     updraft `V` / spring pad `J` cliff ascent, frost/gust Self-Cryo + 1-block Rock / B=Roll
     spike bounds, 0-item mouseholes, intra-/inter-biome `UW-*` cave tunnels, and Warden two-band sight/shoo-back!)
  6. 2D Link's Awakening cliff-ribbon grammar (0 orphan cliff tiles)
  7. Tile-by-tile initial-unsolved -> solved Laser + 90° Mirror raytracer, Twin `G` gates & 0.5x/0.25x zoom framing bounds
  8. Payoff-first HydrologyGraph DAG structure (source -> dam -> y_sluice -> local + dry `'a'` trunk + `'q'` dock) & tile conduit continuity
  9. Hard quantitative doc targets (25-30% Warden off-road coverage, 16 Lost Beads proven gated via local tile ablation across >= 4 bomb types, 3 Curios, POI walk spacing)
  10. Toybox surface Warden chokepoints (`>= 5` Nooks) & zero-leak one-way outbound return shortcuts (`'i'` / `'z'` -> Ring Road)

All graph/BFS loops are strictly bounded (`AGENTS.md` Rule #2: zero `while` loops).
"""

from __future__ import annotations

from collections import deque
import math
from pathlib import Path
import re
from typing import Any

from generator import DIR_DELTAS, reflect_dir
from tiles import MECHANICS, BiomeMap, TileVocab

ALL_7_BOMBS: set[str] = {"bomb", "fire", "decoy", "wind", "magnet", "ice", "rock"}
ALL_CLOAKS: set[str] = {"cloak:bramble", "cloak:frost", "cloak:cinder", "cloak:gale"}
FULL_KIT: set[str] = ALL_7_BOMBS | ALL_CLOAKS

WARDEN_ARCHETYPE_COUNTERS: dict[str, set[str]] = MECHANICS.warden_archetype_counters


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
        if arch in MECHANICS.warden_friendly_ferry_archetypes:
            continue
        custom_counters = wm.meta.get("counter_items")
        counters = set(custom_counters) if custom_counters else WARDEN_ARCHETYPE_COUNTERS.get(arch, {"decoy", "ice"})
        if kit & counters:
            # Sneak carries an active counter tool to blind, lure, daze, shove, or eclipse this Warden
            continue

        rad = float(wm.meta.get("radius", 12))
        inner_r = MECHANICS.warden_inner_sight_radius
        if arch in MECHANICS.warden_sleeping_archetypes:
            outer_r = inner_r
        else:
            outer_r = min(rad, MECHANICS.warden_default_outer_sight_radius) - (
                MECHANICS.warden_bramble_cloak_reduction if "cloak:bramble" in kit else 0.0
            )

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


def evaluate_toybox_entry_on_tiles(
    bmap: BiomeMap,
    vocab: TileVocab,
    entry: dict[str, Any],
    pre_reach: set[tuple[int, int]],
    kit: set[str],
) -> tuple[bool, str, list[tuple[int, int]]]:
    """Tile-by-tile physical causal simulator for all 7 Toybox Entry Contraptions.

    NEVER consults `entry['unlock_kits']` metadata! Instead inspects `bmap.grid`,
    `bmap.markers`, and `pre_reach` directly so any severed fuse, misplaced rope/chock,
    missing grate/fence filter, blocked Boar lane, or missing Tortoise/Gatekeeper
    causes both reachability and Check 5 to fail immediately.
    """
    kind = entry["kind"]
    gx, gy = int(entry["at"][0]), int(entry["at"][1])
    fx, fy = int(entry["from"][0]), int(entry["from"][1])
    tx, ty = int(entry["to"][0]), int(entry["to"][1])
    axis = entry.get("axis", "ew")

    ch_fence = vocab.ch("low_fence")
    ch_grate = vocab.ch("grate")
    ch_fuse = vocab.ch("dry_grass")
    ch_rope = vocab.ch("hoist_rope")
    ch_draw = vocab.ch("drawbridge_up")
    ch_pit = vocab.ch("pit")
    ch_chock = vocab.ch("log_chock")
    ch_log = vocab.ch("fallen_log")
    ch_gate = vocab.ch("gate")
    ch_braz = vocab.ch("brazier")
    ch_bell = vocab.ch("brass_bell")
    ch_berry = vocab.ch("berry_bush")
    ch_ram = vocab.ch("ram_barricade")
    ch_spike = vocab.ch("spikes")
    ch_rail = vocab.ch("mag_rail")
    ch_shallow = vocab.ch("shallow_water")
    ch_deep = vocab.ch("deep_water")
    ch_tap = vocab.ch("water_tap")
    ch_vane = vocab.ch("wind_vane")
    ch_fall = vocab.ch("waterfall")
    chute_open_chars = {vocab.ch("dirt_path"), vocab.ch("grass"), vocab.ch("plaza"), ch_shallow, ch_fuse}

    def adj4(pt: tuple[int, int]) -> list[tuple[int, int]]:
        return [(pt[0] + 1, pt[1]), (pt[0] - 1, pt[1]), (pt[0], pt[1] + 1), (pt[0], pt[1] - 1)]

    def can_lob_over_fence(target_loc: tuple[int, int]) -> bool:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sx, sy = target_loc[0] - 2 * dx, target_loc[1] - 2 * dy
            mx, my = target_loc[0] - dx, target_loc[1] - dy
            if (sx, sy) in pre_reach and bmap.in_bounds(mx, my) and bmap.get(mx, my) == ch_fence:
                return True
        return False

    # Special variant: Tarn Shell Tortoise Ferry Slip on an oval `moat_pond`
    if kind == "tortoise_ferry_crossing" and entry.get("variant") == "tarn_slip":
        near_loc = bmap.to_local(gx, gy + 2)
        far_loc = bmap.to_local(tx, ty)
        if near_loc not in pre_reach:
            return False, "near tarn dock not reached", []
        slip_loc = bmap.to_local(gx, gy)
        if bmap.get(*slip_loc) != ch_shallow:
            return False, "missing ';' shallow mudslide slip at tarn edge", []
        # Verify continuous water channel from slip across `~` deep tarn to `far_loc`
        seen_w: set[tuple[int, int]] = {slip_loc}
        qw: deque[tuple[int, int]] = deque([slip_loc])
        reaches_island = False
        has_deep = False
        for _ in range(600):
            if not qw:
                break
            wx_l, wy_l = qw.popleft()
            if bmap.get(wx_l, wy_l) == ch_deep:
                has_deep = True
            for nx, ny in adj4((wx_l, wy_l)):
                if (nx, ny) == far_loc:
                    reaches_island = True
                    break
                if bmap.in_bounds(nx, ny) and (nx, ny) not in seen_w and bmap.get(nx, ny) in (ch_shallow, ch_deep):
                    seen_w.add((nx, ny))
                    qw.append((nx, ny))
            if reaches_island:
                break
        if not (reaches_island and has_deep):
            return False, "broken water channel between tarn slip and island", []
        torts = [
            m for m in bmap.markers
            if m.kind == "warden"
            and m.meta.get("archetype") == "shell_tortoise"
            and (m.x, m.y) in pre_reach
            and math.hypot(m.x - near_loc[0], m.y - near_loc[1]) <= 4.0
        ]
        if not torts:
            return False, "missing reachable shell_tortoise on tarn slip dock", []
        rail_pts = {
            (near_loc[0] + dx, near_loc[1] + dy)
            for dy in range(-2, 3)
            for dx in range(-2, 3)
            if bmap.get(near_loc[0] + dx, near_loc[1] + dy) == ch_rail
        }
        rail_touches_water = any(
            bmap.get(rx + dx, ry + dy) in (ch_shallow, ch_deep)
            for (rx, ry) in rail_pts
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
        )
        has_lure_prop = any(
            bmap.get(near_loc[0] + dx, near_loc[1] + dy) in (ch_berry, ch_bell)
            for dy in range(-3, 4)
            for dx in range(-3, 4)
        )
        mag_ok = ("magnet" in kit) and len(rail_pts) >= 2 and rail_touches_water
        decoy_ice_ok = ({"decoy", "ice"} <= kit) and has_lure_prop
        if not (mag_ok or decoy_ice_ok):
            return False, "kit lacks magnet rail pull or decoy+ice frost slide for tarn tortoise", []
        return True, "ok", [far_loc]

    if axis == "ew":
        dx_in, dy_in = (1 if tx > fx else -1), 0
        px_p, py_p = 0, 1
    else:
        dx_in, dy_in = 0, (1 if ty > fy else -1)
        px_p, py_p = 1, 0

    def lcell(along: int, perp: int) -> tuple[int, int]:
        return bmap.to_local(gx + dx_in * along + px_p * perp, gy + dy_in * along + py_p * perp)

    if lcell(-2, 0) not in pre_reach:
        return False, "outer approach threshold not in pre_reach", []

    box_pts = {
        lcell(al, pp)
        for al in range(-3, 4)
        for pp in range(-5, 6)
        if bmap.in_bounds(*lcell(al, pp))
    }

    if kind == "rope_drawbridge":
        span = [lcell(-1, 0), lcell(0, 0), lcell(+1, 0)]
        if not all(bmap.get(*pt) == ch_draw for pt in span):
            return False, "missing 3-tile 'N' drawbridge_up span", []
        if not all(bmap.get(*lcell(al, pp)) == ch_pit for al in (-1, 0, 1) for pp in (-1, 1)):
            return False, "drawbridge span not flanked by 3-tile '^' chasm", []
        ropes = [pt for pt in box_pts if bmap.get(*pt) == ch_rope]
        if not ropes:
            return False, "missing '&' hoist_rope in contraption box", []
        rope_pt = ropes[0]
        if any(nb in pre_reach for nb in adj4(rope_pt)) or can_lob_over_fence(rope_pt):
            return False, "'&' hoist_rope is directly reachable/throwable without corner fuse", []
        # Trace `,` dry_grass fuse from fence-lobbable ignition tiles to `rope_pt`
        fuse_tiles = {pt for pt in box_pts if bmap.get(*pt) == ch_fuse}
        if fuse_tiles & pre_reach:
            return False, "',' fuse lane is walkable from pre_reach (missing '=' fence filter)", []
        ignitable = {pt for pt in fuse_tiles if can_lob_over_fence(pt)}
        if not ignitable:
            return False, "no ',' fuse head reachable by lobbing Fire over '=' low_fence", []
        seen_f = set(ignitable)
        qf: deque[tuple[int, int]] = deque(sorted(ignitable))
        for _ in range(len(fuse_tiles) + 2):
            if not qf:
                break
            cur_f = qf.popleft()
            for nf in adj4(cur_f):
                if nf in fuse_tiles and nf not in seen_f:
                    seen_f.add(nf)
                    qf.append(nf)
        if not any(nb in seen_f for nb in adj4(rope_pt)):
            return False, "severed ',' fuse chain: fire cannot reach '&' hoist_rope", []
        if "fire" not in kit:
            return False, "kit lacks 'fire' to ignite corner fuse", []
        return True, "ok", span + [lcell(+2, 0)]

    if kind == "felled_log_ravine":
        span = [lcell(-1, 0), lcell(0, 0), lcell(+1, 0)]
        if not all(bmap.get(*pt) == ch_draw for pt in span):
            return False, "missing 3-tile 'N' unfelled-span marker", []
        if not all(bmap.get(*lcell(al, pp)) == ch_pit for al in (-1, 0, 1) for pp in (-1, 1)):
            return False, "ravine span not flanked by 3-tile '^' gorge", []
        chocks = [pt for pt in box_pts if bmap.get(*pt) == ch_chock]
        if not chocks:
            return False, "missing 'c' log_chock", []
        chock_pt = chocks[0]
        if any(nb in pre_reach for nb in adj4(chock_pt)):
            return False, "'c' log_chock is directly walkable without 'g' grate chute", []
        adj_logs = [nb for nb in adj4(chock_pt) if bmap.get(*nb) == ch_log]
        if not adj_logs or not any(bmap.get(*nb2) == ch_log for lg in adj_logs for nb2 in adj4(lg)):
            return False, "'c' log_chock not braced against a >=2-tile 'l' fallen_log trunk", []
        # Trace straight cardinal `'g'` grate chute from `pre_reach` into `chock_pt`
        chute_launches: list[tuple[int, int]] = []
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            for dist_g in (2, 3, 4):
                sx, sy = chock_pt[0] - dx * dist_g, chock_pt[1] - dy * dist_g
                gx_l, gy_l = sx + dx, sy + dy
                if (sx, sy) not in pre_reach or bmap.get(gx_l, gy_l) != ch_grate:
                    continue
                mid_ok = all(
                    (sx + dx * s, sy + dy * s) not in pre_reach
                    and bmap.get(sx + dx * s, sy + dy * s) in chute_open_chars
                    for s in range(2, dist_g)
                )
                if mid_ok:
                    chute_launches.append((sx, sy))
        if not chute_launches:
            return False, "no unobstructed 'g' grate chute leading from pre_reach to 'c' log_chock", []
        if "bomb" not in kit:
            return False, "kit lacks 'bomb' to shatter 'c' log_chock", []
        can_propel = ("wind" in kit) or ("ice" in kit and any(bmap.get(*lp) == ch_shallow for lp in chute_launches))
        if not can_propel:
            return False, "kit lacks 'ice' (on ';' frost pad) or 'wind' to slide Bomb through 'g' grate", []
        return True, "ok", span + [lcell(+2, 0)]

    if kind == "tidy_gatekeeper_yard":
        gloc = lcell(-1, 0)
        if bmap.get(*gloc) != ch_gate:
            return False, "missing 'G' gate at tidy_gatekeeper_yard threshold", []
        if bmap.get(*lcell(-1, -1)) != ch_fence or bmap.get(*lcell(-1, +1)) != ch_fence:
            return False, "'G' gate not flanked by '=' low_fence balustrade", []
        keepers = [
            m for m in bmap.markers
            if m.kind == "warden"
            and m.meta.get("archetype") == "gatekeeper_beetle"
            and (m.x, m.y) not in pre_reach
            and math.hypot(m.x - gloc[0], m.y - gloc[1]) <= 6.5
        ]
        if not keepers:
            return False, "missing inside-yard gatekeeper_beetle Warden within 6.5 tiles of 'G'", []
        kp = keepers[0]
        braziers = [
            pt for pt in box_pts
            if bmap.get(*pt) == ch_braz and not any(nb in pre_reach for nb in adj4(pt)) and can_lob_over_fence(pt)
        ]
        bells = [
            pt for pt in box_pts
            if bmap.get(*pt) == ch_bell
            and any(nb in pre_reach for nb in adj4(pt))
            and math.hypot(pt[0] - kp.x, pt[1] - kp.y) <= 8.5
        ]
        if not braziers and not bells:
            return False, "tidy_gatekeeper_yard has neither fence-lobbable 'T' brazier nor outer '@' bell", []
        ice_ok = ("ice" in kit) and bool(braziers)
        bell_ok = ("bomb" in kit) and bool(bells)
        decoy_ok = ("decoy" in kit) and any(
            math.hypot(px - kp.x, py - kp.y) <= 6.5 for (px, py) in box_pts if (px, py) in pre_reach
        )
        if not (ice_ok or bell_ok or decoy_ok):
            return False, "kit cannot trigger tidy_gatekeeper_yard compulsion", []
        return True, "ok", [gloc, lcell(0, 0)]

    if kind == "charger_ram_barricade":
        bloc = lcell(0, 0)
        if not all(bmap.get(*lcell(0, pp)) == ch_ram for pp in (-1, 0, 1)):
            return False, "missing 3-wide 'I' ram_barricade across throat", []
        boars = [
            m for m in bmap.markers
            if m.kind == "warden"
            and m.meta.get("archetype") == "charger_boar"
            and any((m.x, m.y) == lcell(-k, 0) for k in range(2, 7))
        ]
        if not boars:
            return False, "missing aligned charger_boar Warden on outer cardinal lane", []
        boar = boars[0]
        # Verify every tile between `boar` and `bloc` is unobstructed charge ground!
        steps_b = max(abs(bloc[0] - boar.x), abs(bloc[1] - boar.y))
        step_dx = (bloc[0] - boar.x) // max(1, steps_b)
        step_dy = (bloc[1] - boar.y) // max(1, steps_b)
        lane_clear = all(
            bmap.get(boar.x + step_dx * s, boar.y + step_dy * s) in chute_open_chars
            for s in range(0, steps_b)
        )
        if not lane_clear or (boar.x, boar.y) not in pre_reach:
            return False, "charger_boar charge lane is obstructed or unreachable", []
        bells_near = [
            pt for pt in box_pts
            if bmap.get(*pt) == ch_bell
            and any(nb in pre_reach for nb in adj4(pt))
            and math.hypot(pt[0] - bloc[0], pt[1] - bloc[1]) <= 2.5
        ]
        decoy_ok = "decoy" in kit
        bell_ok = ("bomb" in kit) and bool(bells_near)
        if not (decoy_ok or bell_ok):
            return False, "kit lacks 'decoy' or 'bomb' (for '@' bell) to bait charger_boar into 'I'", []
        return True, "ok", [bloc, lcell(+1, 0)]

    if kind == "tortoise_ferry_crossing":
        near_loc = lcell(-2, 0)
        far_loc = lcell(+3, 0)
        spike_run = [lcell(-1, 0), lcell(0, 0), lcell(+1, 0), lcell(+2, 0)]
        if not all(bmap.get(*pt) == ch_spike for pt in spike_run):
            return False, "missing 4-tile '!' spike channel", []
        # Ensure dry banks (`0` ';' shallow water touching '!' spikes so Self-Cryo cannot bypass the Tortoise!)
        all_spikes = {pt for pt in box_pts if bmap.get(*pt) == ch_spike}
        if any(bmap.get(*nb) == ch_shallow for sp in all_spikes for nb in adj4(sp)):
            return False, "';' shallow water touches '!' spike ferry channel (allows Self-Cryo bypass)", []
        torts = [
            m for m in bmap.markers
            if m.kind == "warden"
            and m.meta.get("archetype") == "shell_tortoise"
            and (m.x, m.y) in pre_reach
            and math.hypot(m.x - near_loc[0], m.y - near_loc[1]) <= 3.5
        ]
        if not torts:
            return False, "missing reachable shell_tortoise on near spike-ferry dock", []
        rail_pts = {pt for pt in box_pts if bmap.get(*pt) == ch_rail and pt in pre_reach}
        rail_touches_spikes = any(nb in all_spikes for rp in rail_pts for nb in adj4(rp))
        has_lure = any(bmap.get(*pt) in (ch_berry, ch_bell) for pt in box_pts)
        mag_ok = ("magnet" in kit) and len(rail_pts) >= 2 and rail_touches_spikes
        decoy_ok = ("decoy" in kit) and has_lure
        if not (mag_ok or decoy_ok):
            return False, "kit lacks 'magnet' (rail pull) or 'decoy' (lure) for spike tortoise ferry", []
        return True, "ok", [far_loc]

    if kind == "creek_sluice_ford":
        span = [lcell(-1, 0), lcell(0, 0), lcell(+1, 0)]
        if not all(bmap.get(*pt) == ch_draw for pt in span):
            return False, "missing 3-tile 'N' creek raft-ford span", []
        if not all(bmap.get(*lcell(al, pp)) == ch_fall for al in (-1, 0, 1) for pp in (-1, 1)):
            return False, "creek ford not flanked by '|' cascade tiles", []
        if not any(bmap.get(*pt) == ch_tap and any(nb in pre_reach for nb in adj4(pt)) for pt in box_pts):
            return False, "missing reachable '$' water_tap at creek_sluice_ford", []
        # Verify `;` -> `'g'` -> `,` chute hitting BOTH `'c'` log_chock (straight slide) AND `'&'` hoist_rope (fuse branch) -> `'l'` log!
        chocks = [pt for pt in box_pts if bmap.get(*pt) == ch_chock]
        ropes = [pt for pt in box_pts if bmap.get(*pt) == ch_rope]
        if not chocks or not ropes:
            return False, "creek_sluice_ford missing 'c' log_chock or '&' hoist_rope", []
        chock_pt, rope_pt = chocks[0], ropes[0]
        if any(nb in pre_reach for nb in adj4(chock_pt)) or any(nb in pre_reach for nb in adj4(rope_pt)):
            return False, "creek_sluice_ford 'c' or '&' is directly walkable without 'g' grate", []
        if not any(bmap.get(*nb) == ch_log for nb in adj4(rope_pt)):
            return False, "'&' hoist_rope not adjacent to 'l' fallen_log", []
        # Check `'g'` grate straight slide into `chock_pt`
        grate_entry_fuse: set[tuple[int, int]] = set()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sx, sy = chock_pt[0] - 3 * dx, chock_pt[1] - 3 * dy
            gx_l, gy_l = chock_pt[0] - 2 * dx, chock_pt[1] - 2 * dy
            fx_l, fy_l = chock_pt[0] - dx, chock_pt[1] - dy
            if (sx, sy) in pre_reach and bmap.get(gx_l, gy_l) == ch_grate and bmap.get(fx_l, fy_l) == ch_fuse and (fx_l, fy_l) not in pre_reach:
                grate_entry_fuse.add((fx_l, fy_l))
        if not grate_entry_fuse:
            return False, "missing pre_reach -> 'g' grate -> ',' -> 'c' log_chock chute", []
        fuse_tiles = {pt for pt in box_pts if bmap.get(*pt) == ch_fuse}
        if fuse_tiles & pre_reach:
            return False, "creek_sluice_ford ',' fuse leaks into pre_reach", []
        seen_f = set(grate_entry_fuse)
        qf = deque(sorted(grate_entry_fuse))
        for _ in range(len(fuse_tiles) + 2):
            if not qf:
                break
            cf = qf.popleft()
            for nf in adj4(cf):
                if nf in fuse_tiles and nf not in seen_f:
                    seen_f.add(nf)
                    qf.append(nf)
        if not any(nb in seen_f for nb in adj4(rope_pt)):
            return False, "creek_sluice_ford ',' fuse fails to reach '&' hoist_rope", []
        if not ({"bomb", "fire"} <= kit):
            return False, "kit requires both 'bomb' and 'fire' for creek_sluice_ford", []
        return True, "ok", span + [lcell(+2, 0)]

    if kind == "wind_vane_lift_bridge":
        span = [lcell(-1, 0), lcell(0, 0), lcell(+1, 0)]
        if not all(bmap.get(*pt) == ch_draw for pt in span):
            return False, "missing 3-tile 'N' lift-bridge span", []
        if not all(bmap.get(*lcell(al, pp)) == ch_pit for al in (-1, 0, 1) for pp in (-1, 1)):
            return False, "lift-bridge span not flanked by 3-tile '^' chasm", []
        vanes = [pt for pt in box_pts if bmap.get(*pt) == ch_vane and pt not in pre_reach]
        ropes = [pt for pt in box_pts if bmap.get(*pt) == ch_rope and pt not in pre_reach]
        if not vanes or not ropes:
            return False, "wind_vane_lift_bridge missing far-lip 'Y' wind_vane or '&' hoist_rope", []
        vane_pt, rope_pt = vanes[0], ropes[0]
        vsx, vsy = vane_pt[0] - 4 * dx_in, vane_pt[1] - 4 * dy_in
        rsx, rsy = rope_pt[0] - 4 * dx_in, rope_pt[1] - 4 * dy_in
        vane_line_ok = (vsx, vsy) in pre_reach and all(
            bmap.get(vsx + dx_in * s, vsy + dy_in * s) == ch_pit for s in (1, 2, 3)
        )
        rope_line_ok = (rsx, rsy) in pre_reach and bmap.get(rsx, rsy) == ch_fuse and all(
            bmap.get(rsx + dx_in * s, rsy + dy_in * s) == ch_pit for s in (1, 2, 3)
        )
        if not (vane_line_ok and rope_line_ok):
            return False, "obstructed 3-tile '^' gust/ember line to 'Y' wind_vane or '&' hoist_rope", []
        if "wind" not in kit:
            return False, "kit lacks 'wind' to actuate 'Y' wind_vane / blow ember across 3-tile chasm", []
        return True, "ok", span + [lcell(+2, 0)]

    return False, f"unknown toybox_entry kind {kind!r}", []


def bfs_reachable_for_kit(
    bmap: BiomeMap,
    vocab: TileVocab,
    start: tuple[int, int] | set[tuple[int, int]],
    kit: set[str],
    blocked: set[tuple[int, int]] | None = None,
    apply_wardens: bool = True,
    use_tunnels: bool = True,
    skip_entry_id: str | None = None,
) -> set[tuple[int, int]]:
    """Bounded continuous surface reachability BFS implementing the complete movement, tunnel & Warden model:

      1. Standard 4-way movement onto walkable & kit-unlocked tiles (`fire` -> `B`, `bomb` -> `%`,
         `ice` -> `~`/`1..4`, `cloak:*` -> tunic gates), plus vignette `G` gates & inside-barred `i` latches.
      2. Full `1-3` row `S / E / W` one-way cliff ledge hops (`TECHNICAL.md` §3.2; `N` is never hoppable).
      3. `wind`: horizontal blast-jump across `1-2` consecutive `^` pit tiles ONLY (NEVER climbs cliffs!).
      4. Environmental `updraft_vent` (`V`) & `spring_pad` (`J`): standing on `V` or `J` vaults Sneak
         upward (`low -> high`) across an adjacent `0..2` `F` face stack + rim lip onto the terrace above.
      5. `spikes` (`!`): `Self-Cryo` (`ice`) slides up to `6` `!` tiles ONLY when launched from `;`
         shallow-water frost or an environmental `V` updraft/gust vent; otherwise `rock` crosses
         `1-2` `!` tiles (single active Rock block + step/roll) and empty-handed `B = Roll` crosses
         `1` `!` tile (unless disabled by `cloak:gale`).
      6. `mousehole` (`m`): always usable empty-handed (`0` items!), tunneling through `m` and `0..3`
         contiguous cliff tiles onto the walkable terrace beyond.
      7. `1:1` Underworld `UW-*` tunnels (`use_tunnels=True`): both intra-biome portal pairs and
         cross-biome passages entering from the neighboring Ring Road (`external_from_ring_road`),
         plus conservative fallback entry at any unmodeled `cave` marker.
      8. Overworld Wardens (`TECHNICAL.md` §5): two-band sight & shoo-back (`compute_warden_shoo_tiles`).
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
    contraption_span_chars = {vocab.ch("gate"), vocab.ch("drawbridge_up"), vocab.ch("ram_barricade")}
    ch_latch = vocab.ch("oneway_latch")
    env_lift_chars = {vocab.ch("updraft_vent"), vocab.ch("spring_pad")}

    raw_starts: set[tuple[int, int]] = {start} if isinstance(start, tuple) else set(start)

    # Pre-index 1:1 Underworld stealth & cross-biome tunnels enabled for `kit`
    tunnel_adj: dict[tuple[int, int], list[tuple[int, int]]] = {}
    external_tunnel_entries: set[tuple[int, int]] = set()
    if use_tunnels:
        modeled_caves: set[tuple[int, int]] = set()
        for tun in bmap.underworld_tunnels:
            reqs = set(tun.get("required_items", []))
            if tun.get("required_item"):
                reqs.add(tun["required_item"])
            u1 = bmap.to_local(int(tun["to"][0]), int(tun["to"][1]))
            modeled_caves.add(u1)
            if tun.get("external_from_ring_road", False):
                if reqs <= kit:
                    external_tunnel_entries.add(u1)
            else:
                u0 = bmap.to_local(int(tun["from"][0]), int(tun["from"][1]))
                modeled_caves.add(u0)
                if reqs <= kit:
                    tunnel_adj.setdefault(u0, []).append(u1)
                    if tun.get("bidirectional", True):
                        tunnel_adj.setdefault(u1, []).append(u0)
        # Defense-in-depth: any unmodeled `cave` mouth is conservatively treated as an open 0-item entry!
        for cm in bmap.markers:
            if cm.kind == "cave" and (cm.x, cm.y) not in modeled_caves:
                external_tunnel_entries.add((cm.x, cm.y))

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
    all_cliff_tunnel = vocab.cliff_lip_and_cap_chars | {
        ch_face,
        vocab.ch("rock_wall"),
        vocab.ch("ridge_crest"),
        vocab.ch("canopy_solid"),
        vocab.ch("cracked"),
    }

    valid_starts = {
        pt for pt in raw_starts if bmap.in_bounds(*pt) and pt not in (blocked or set())
    }
    if not valid_starts:
        return set()

    if use_tunnels and external_tunnel_entries:
        for ext_pt in external_tunnel_entries:
            if bmap.in_bounds(*ext_pt) and ext_pt not in eff_blocked and bmap.grid[ext_pt[1]][ext_pt[0]] in walkable:
                valid_starts.add(ext_pt)

    seen: set[tuple[int, int]] = set(valid_starts)
    q: deque[tuple[int, int]] = deque(sorted(valid_starts))
    opened_entry_ids: set[str] = set()
    dynamically_unlocked_spans: set[tuple[int, int]] = set()

    def try_enqueue(tx: int, ty: int) -> None:
        if bmap.in_bounds(tx, ty) and (tx, ty) not in eff_blocked and (tx, ty) not in seen:
            if bmap.grid[ty][tx] in walkable or (tx, ty) in dynamically_unlocked_spans:
                seen.add((tx, ty))
                q.append((tx, ty))

    max_waves = len(bmap.toybox_entries) + 2
    max_iters_per_wave = bmap.w * bmap.h + 1
    for _wave in range(max_waves):
        for _ in range(max_iters_per_wave):
            if not q:
                break
            x, y = q.popleft()

            # Directed one-way Spool Zip-Line (`z` -> Ring Road landing pad)
            if (x, y) in bmap.zipline_edges:
                zx_dst, zy_dst = bmap.zipline_edges[(x, y)]
                try_enqueue(zx_dst, zy_dst)

            # 1:1 Underworld stealth bypass tunnels (`u` <-> `u`)
            if (x, y) in tunnel_adj:
                for ux_dst, uy_dst in tunnel_adj[(x, y)]:
                    try_enqueue(ux_dst, uy_dst)

            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if not bmap.in_bounds(nx, ny) or (nx, ny) in eff_blocked:
                    continue
                nch = bmap.grid[ny][nx]

                # 1. Direct walkable / kit-broken / physically-solved toybox span step
                if nch in walkable or (nx, ny) in dynamically_unlocked_spans:
                    if (nx, ny) not in seen:
                        seen.add((nx, ny))
                        q.append((nx, ny))
                    continue

                # 1b. Small Nook Courtyard `G` gate (e.g. Twin Nook T08<->T15 & Borrow-the-Ray courtyard)
                if nch in contraption_span_chars and (nx, ny) in bmap.solved_gate_unlocks:
                    if any(req_set <= kit for req_set in bmap.solved_gate_unlocks[(nx, ny)]):
                        if (nx, ny) not in seen:
                            seen.add((nx, ny))
                            q.append((nx, ny))
                        continue

                # 1c. Directed Inside-Barred Shortcut Latch (`i`: kicks open `inside -> outside` ONLY!)
                if nch == ch_latch and bmap.oneway_latches.get((nx, ny)) == (dx, dy):
                    try_enqueue(x + dx * 2, y + dy * 2)
                    continue

                # 2. Full `1-N` row `S / E / W` one-way cliff ledge hop (`mechanics.json`)
                is_drop_lip = (
                    (dy == 1 and nch in s_lips)
                    or (dx == -1 and nch in w_lips)
                    or (dx == 1 and nch in e_lips)
                )
                if is_drop_lip:
                    f_cnt = 0
                    for step in range(2, MECHANICS.ledge_hop_max_face_rows + 3):
                        fx, fy = x + dx * step, y + dy * step
                        if bmap.in_bounds(fx, fy) and bmap.grid[fy][fx] == ch_face:
                            f_cnt += 1
                        else:
                            break
                    if f_cnt <= MECHANICS.ledge_hop_max_face_rows:
                        lx_land = x + dx * (2 + f_cnt)
                        ly_land = y + dy * (2 + f_cnt)
                        try_enqueue(lx_land, ly_land)

                # 3. `Wind Bomb`: cardinal pit jump ONLY (never climbs up cliffs; `mechanics.json`)
                if has_wind and nch == ch_pit:
                    for pit_cnt in range(
                        MECHANICS.wind_blast_jump_min_pits,
                        MECHANICS.wind_blast_jump_max_pits + 1,
                    ):
                        jump_len = pit_cnt + 1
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
                        for f_cnt in range(1, MECHANICS.vault_max_face_rows + 1):
                            lip_x, lip_y = x + dx * (1 + f_cnt), y + dy * (1 + f_cnt)
                            all_face = all(
                                bmap.in_bounds(x + dx * s, y + dy * s)
                                and (x + dx * s, y + dy * s) not in eff_blocked
                                and bmap.grid[y + dy * s][x + dx * s] == ch_face
                                for s in range(1, 1 + f_cnt)
                            )
                            if all_face and bmap.in_bounds(lip_x, lip_y) and (lip_x, lip_y) not in eff_blocked and bmap.grid[lip_y][lip_x] in opp_lips:
                                try_enqueue(x + dx * (2 + f_cnt), y + dy * (2 + f_cnt))

                # 5. Bounded spike crossing (`!`) from `mechanics.json`:
                if nch == ch_spike:
                    cryo_launch_chars = {vocab.ch(tid) for tid in MECHANICS.ice_self_cryo_launch_tile_ids}
                    cryo_slide = has_ice and cur_ch in cryo_launch_chars
                    if cryo_slide:
                        max_spikes = MECHANICS.ice_self_cryo_max_spike_tiles
                    else:
                        max_spikes = max(
                            MECHANICS.rock_spike_plug_tiles if has_rock else 0,
                            MECHANICS.roll_max_gap_tiles if can_roll else 0,
                        )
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

                # 6. Empty-handed Mousehole (`m`) tunnel (`0` items required!)
                if nch == ch_mouse:
                    for step in range(2, MECHANICS.mousehole_max_tunnel_steps + 1):
                        tx, ty = x + dx * step, y + dy * step
                        if not bmap.in_bounds(tx, ty) or (tx, ty) in eff_blocked:
                            break
                        tch = bmap.grid[ty][tx]
                        if tch in all_cliff_tunnel or tch == ch_mouse:
                            continue
                        try_enqueue(tx, ty)
                        break
        else:
            raise RuntimeError(f"bfs_reachable_for_kit exceeded max_iters={max_iters_per_wave}")

        # Evaluate unopened Toybox Entry Contraptions purely on actual tile & Warden geometry (`0` metadata trust!)
        newly_opened = False
        for tbe in bmap.toybox_entries:
            eid = tbe["id"]
            if eid in opened_entry_ids or eid == skip_entry_id:
                continue
            ok_chain, _reason, unlocked_locs = evaluate_toybox_entry_on_tiles(bmap, vocab, tbe, seen, kit)
            if ok_chain:
                opened_entry_ids.add(eid)
                for uloc in unlocked_locs:
                    if uloc not in eff_blocked:
                        dynamically_unlocked_spans.add(uloc)
                        try_enqueue(uloc[0], uloc[1])
                newly_opened = True
        if not newly_opened:
            break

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

    # Parse §2.5 Underworld surface entrance coordinates STRICTLY from Column 3 of the `0..6` Underworld table rows
    # (never from Column 4 prose and never counting Cave Nook `T45`)!
    uw_entrances: set[tuple[str, int, int]] = set()
    uw_row_re = re.compile(r"^\|\s*\*\*([0-6])\.\s*[^|]+\|\s*[^|]+\|\s*([^|]+)\|", re.MULTILINE)
    uw_passages_seen: set[str] = set()
    for rm in uw_row_re.finditer(text):
        pid = f"UW-{rm.group(1)}"
        uw_passages_seen.add(pid)
        col3 = rm.group(2)
        col3 = re.sub(r"\*\(.*?\)\*", "", col3)
        col3 = re.sub(r"→\s*\*\*Cave Nook[^↔|]*", "", col3)
        for cm in re.finditer(r"`\((\d+),\s*(\d+)\)`", col3):
            uw_entrances.add((pid, int(cm.group(1)), int(cm.group(2))))

    return {
        "nooks": nooks,
        "lookouts": lookouts,
        "dams": dams,
        "uw_passages_seen": uw_passages_seen,
        "uw_entrances": uw_entrances,
    }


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
            if sn["biome"] == bmap.biome_id and sn["kind"] != "bomb":
                ab = sn.get("allowed_bombs")
                if not ab or not isinstance(ab, list) or len(ab) >= len(ALL_7_BOMBS):
                    errors.append(
                        f"[Check 2] Trial Nook {mk.id} must declare a restricted Doorway Bomb Crest ('allowed_bombs' < 7) in estate_skeleton.json!"
                    )
                    parity_mismatches += 1

    # Verify §2.5 Underworld surface entrances in `estate_skeleton.json` match `OVERWORLD.md` (bidirectional, never skipped!)
    # AND verify every `cave` marker on `bmap` is explicitly modeled in `bmap.underworld_tunnels`!
    doc_uw_set: set[tuple[str, int, int]] = ow_doc["uw_entrances"]
    if len(ow_doc["uw_passages_seen"]) != 7 or len(doc_uw_set) != 21:
        errors.append(
            f"[Check 2] Failed to parse all 7 Underworld passages / 21 surface entrances from OVERWORLD.md §2.5 "
            f"(got {len(ow_doc['uw_passages_seen'])} passages, {len(doc_uw_set)} entrances)!"
        )
        parity_mismatches += 1

    cave_pts_on_map = {(m.wx, m.wy) for m in bmap.markers if m.kind == "cave"}
    skel_uw_set: set[tuple[str, int, int]] = set()
    for uwe in estate_skeleton.get("underworld_entrances", []):
        u_triple = (uwe["passage"], int(uwe["x"]), int(uwe["y"]))
        skel_uw_set.add(u_triple)
        if u_triple not in doc_uw_set:
            errors.append(f"[Check 2] Underworld entrance {uwe['id']} {u_triple} missing from OVERWORLD.md §2.5!")
            parity_mismatches += 1
        if uwe["biome"] == bmap.biome_id and (int(uwe["x"]), int(uwe["y"])) not in cave_pts_on_map:
            errors.append(f"[Check 2] Biome underworld entrance {uwe['id']} at ({uwe['x']}, {uwe['y']}) missing from BiomeMap!")
            parity_mismatches += 1
    for missing_in_skel in sorted(doc_uw_set - skel_uw_set):
        errors.append(f"[Check 2] OVERWORLD.md §2.5 entrance {missing_in_skel} missing from estate_skeleton.json!")
        parity_mismatches += 1

    modeled_tunnel_pts_world: set[tuple[int, int]] = set()
    for tun in bmap.underworld_tunnels:
        modeled_tunnel_pts_world.add((int(tun["to"][0]), int(tun["to"][1])))
        if "from" in tun:
            modeled_tunnel_pts_world.add((int(tun["from"][0]), int(tun["from"][1])))
    for cm in bmap.markers:
        if cm.kind == "cave" and (cm.wx, cm.wy) not in modeled_tunnel_pts_world:
            errors.append(
                f"[Check 2] Cave mouth '{cm.id}' at ({cm.wx}, {cm.wy}) is NOT modeled in underworld_tunnels (unmodeled back-door risk)!"
            )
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
    sealed_reach = bfs_reachable_for_kit(
        bmap, vocab, lo_pos, FULL_KIT, blocked=bmap.pass_tiles, apply_wardens=False, use_tunnels=False
    )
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
    # CHECK 5: Zero Bare Door Locks, Toybox Entry Contraptions & 0-Item Pocket Isolation
    # ==================================================================
    dom_bomb = bmap.dominant_bomb
    full_walkable_chars = vocab.walkable_chars_for_kit(FULL_KIT) | {
        vocab.ch("gate"),
        vocab.ch("drawbridge_up"),
        vocab.ch("ram_barricade"),
    }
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

    dam_markers = [m for m in bmap.markers if m.kind == "dam"]
    for dm in dam_markers:
        if (dm.x, dm.y) not in reach_full:
            errors.append(f"[Check 5] Headwater Dam {dm.id} unreachable with full kit!")
        if (dm.x, dm.y) in reach_no_dom:
            errors.append(f"[Check 5] Headwater Dam {dm.id} is reachable WITHOUT dominant bomb '{dom_bomb}'!")

    # Ban bare `1`-tile `B`/`%` perimeter doors on pockets & verify physical multi-prop Toybox Entries!
    toybox_sig_chars = {
        vocab.ch(tid)
        for tid in (
            "brass_bell",
            "berry_bush",
            "water_tap",
            "hoist_rope",
            "drawbridge_up",
            "ram_barricade",
            "reset_post",
            "log_chock",
            "fallen_log",
            "wood_crate",
            "brazier",
            "heavy_switch",
            "wind_vane",
            "mag_rail",
            "grate",
            "low_fence",
            "raft_dock",
        )
    }
    bare_door_pockets = 0
    entry_kinds_seen: set[str] = set()
    pocket_results: list[dict[str, Any]] = []
    for pocket in bmap.gated_pockets:
        pid = pocket["id"]
        req = pocket.get("required_item", "")
        is_tunic_pocket = req.startswith("cloak:")
        pwx, pwy = pocket["probe_world"]
        plx, ply = bmap.to_local(pwx, pwy)
        min_int = int(pocket.get("min_interior_tiles", 60))

        # Check (a): NO bare `bramble` (`B`) or `cracked` (`%`) perimeter gates on non-Tunic pockets!
        raw_gates = pocket.get("gates", [])
        tb_entries = pocket.get("toybox_entries", [])
        if not is_tunic_pocket:
            if any(g.get("tile") in ("bramble", "cracked", "pit", "deep_water") for g in raw_gates) or not tb_entries:
                bare_door_pockets += 1
                errors.append(
                    f"[Check 5] Pocket '{pid}' uses bare 1-step door gate(s) or lacks a multi-prop 'toybox_entries' contraption!"
                )
            for tbe in tb_entries:
                entry_kinds_seen.add(tbe["kind"])
                egx, egy = bmap.to_local(int(tbe["at"][0]), int(tbe["at"][1]))
                distinct_props_in_box = {
                    bmap.get(egx + dx, egy + dy)
                    for dy in range(-4, 5)
                    for dx in range(-4, 5)
                    if bmap.in_bounds(egx + dx, egy + dy) and bmap.get(egx + dx, egy + dy) in toybox_sig_chars
                }
                if len(distinct_props_in_box) < 4:
                    errors.append(
                        f"[Check 5] Toybox entry '{tbe['id']}' ({tbe['kind']}) at {tbe['at']} has only {len(distinct_props_in_box)} prop types (< 4 required)!"
                    )

        raw_interior = bmap.pocket_interiors.get(pid, set())
        walkable_interior = raw_interior & biome_turf

        # Physically verify EVERY individual `toybox_entry` causal chain on `bmap.grid` BEFORE that contraption opens!
        if not is_tunic_pocket:
            for tbe in tb_entries:
                pre_reach_for_entry = bfs_reachable_for_kit(
                    bmap,
                    vocab,
                    lo_pos,
                    FULL_KIT,
                    blocked=walkable_interior,
                    use_tunnels=False,
                    skip_entry_id=tbe["id"],
                )
                ok_chain, chain_reason, _ulocs = evaluate_toybox_entry_on_tiles(
                    bmap, vocab, tbe, pre_reach_for_entry, FULL_KIT
                )
                if not ok_chain:
                    errors.append(
                        f"[Check 5] Toybox entry '{tbe['id']}' ({tbe['kind']}) at {tbe['at']} BROKEN CAUSAL CHAIN: {chain_reason}!"
                    )
        spilled_to_road = bool(raw_interior & road_seen) or (lo_pos in raw_interior)

        # Check (b): Pocket MUST be 100% sealed on 0 items (and Tunic pockets sealed without their Tunic)!
        test_kit = (FULL_KIT - {req}) if is_tunic_pocket else set()
        test_reach = bfs_reachable_for_kit(bmap, vocab, lo_pos, test_kit)
        leaked_pts = test_reach & walkable_interior
        reached_pts = reach_full & walkable_interior
        probe_reached = (plx, ply) in reach_full
        reach_interior_pct = round((100.0 * len(reached_pts)) / max(1, len(walkable_interior)), 1)

        pocket_results.append(
            {
                "id": pid,
                "entry_kinds": [e["kind"] for e in tb_entries] if tb_entries else [f"tunic:{req}"],
                "walkable_interior_tiles": len(walkable_interior),
                "flood_fill_enclosed": not spilled_to_road,
                "leaked_interior_tiles": len(leaked_pts),
                "reachable_interior_pct_with_item": reach_interior_pct,
                "sealed_on_zero_items": (not spilled_to_road) and len(leaked_pts) == 0 and (plx, ply) not in test_reach,
                "reachable_with_full_kit": probe_reached and reach_interior_pct >= 95.0,
            }
        )
        if spilled_to_road:
            errors.append(f"[Check 5] Pocket '{pid}' organic barrier has a gap (flood-fill spilled onto Ring Road / Lookout)!")
        if len(walkable_interior) < min_int:
            errors.append(
                f"[Check 5] Pocket '{pid}' flood-filled interior is only {len(walkable_interior)} tiles (< {min_int} min_interior_tiles)!"
            )
        if leaked_pts or (plx, ply) in test_reach:
            sample = [bmap.to_world(lx, ly) for lx, ly in list(leaked_pts)[:4]]
            errors.append(
                f"[Check 5] Pocket '{pid}' LEAKED {len(leaked_pts)}/{len(walkable_interior)} interior tiles (sample: {sample})!"
            )
        if not probe_reached or reach_interior_pct < 95.0:
            errors.append(
                f"[Check 5] Pocket '{pid}' incomplete with full kit (probe_reached={probe_reached}, interior={reach_interior_pct}%)!"
            )

    min_entry_kinds = int(targets.get("min_toybox_entry_archetypes", 5))
    if len(entry_kinds_seen) < min_entry_kinds:
        errors.append(
            f"[Check 5] Biome uses only {len(entry_kinds_seen)} Toybox Entry archetypes ({sorted(entry_kinds_seen)}) < {min_entry_kinds} target!"
        )
    metrics["bare_door_pockets"] = bare_door_pockets
    metrics["toybox_entry_kinds"] = sorted(entry_kinds_seen)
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

            # Verify initial state is NOT pre-solved!
            if kind == "laser_relay":
                starts_unsolved = any(
                    m.get("initial_slash", m["slash"]) != m["slash"] or not m.get("initial_raised", True)
                    for m in con.get("mirrors", [])
                )
                if not starts_unsolved:
                    errors.append(f"[Check 7] Laser relay '{cid}' is pre-solved (all mirrors start aligned & raised)!")
                for m in con.get("mirrors", []):
                    if m.get("mount") == "pillar_l":
                        if "wire_from" not in m or "crate_start" not in m:
                            errors.append(f"[Check 7] Periscope mirror '{m['id']}' missing 'wire_from' switch or 'crate_start' puzzle!")

            if kind == "cross_border_twin":
                if len(con.get("locked_gates", [])) < 2:
                    errors.append(f"[Check 7] Cross-border twin '{cid}' must have locked 'G' gates on BOTH Twin Nooks!")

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

    for req_kind in ("source", "dam", "y_sluice", "local_sink", "outlet", "raft_dock"):
        if req_kind not in kinds_present:
            errors.append(f"[Check 8] HydrologyGraph missing required node kind '{req_kind}'!")
    if "local" not in branches_present or "trunk" not in branches_present:
        errors.append("[Check 8] HydrologyGraph Y-sluice must define both 'local' and 'trunk' downstream branches!")
    trunk_segs = [s for s in segs if s["branch"] == "trunk"]
    if not any(s.get("initial_tile") == "dry_channel" for s in trunk_segs):
        errors.append("[Check 8] Payoff-first violation: Aqueduct 'trunk' must start as 'dry_channel' before Dam is cleared!")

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
    sight_wardens = [m for m in wardens if m.meta.get("archetype") != "shell_tortoise"]
    road_intrusions = 0
    for wm in sight_wardens:
        rad = int(wm.meta.get("radius", 10))
        for rx, ry in road_seen:
            if (rx - wm.x) ** 2 + (ry - wm.y) ** 2 <= rad * rad:
                road_intrusions += 1
    metrics["warden_ring_road_intrusions"] = road_intrusions
    if road_intrusions > 0:
        errors.append(f"[Check 9] Warden sight cones overlap {road_intrusions} Ring Road tiles (must be 0)!")

    offroad_turf_set = biome_turf - road_seen
    covered_pts: set[tuple[int, int]] = set()
    for wm in sight_wardens:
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

    bead_markers = [m for m in bmap.markers if m.kind == "bead"]
    bead_count = len(bead_markers)
    inferred_bead_bombs: set[str] = set()
    open_ground_beads: list[str] = []
    unreachable_beads: list[str] = []
    zero_walkable_chars = vocab.walkable_chars_for_kit(set())
    for bm in bead_markers:
        if (bm.x, bm.y) not in reach_full:
            unreachable_beads.append(f"{bm.id}@({bm.wx},{bm.wy})")
            continue
        # Local 7x7 micro-puzzle ablation from the Chebyshev-distance-3 perimeter around `(bm.x, bm.y)`,
        # bounded by a Chebyshev-distance-4 fence (`49` tiles max -> <5 ms total across all 16 beads!),
        # independent of any enclosing pocket gate and independent of `bm.meta["required_bomb"]`!
        local_fence = {
            (bm.x + dx, bm.y + dy)
            for dy in range(-4, 5)
            for dx in range(-4, 5)
            if max(abs(dx), abs(dy)) == 4 and bmap.in_bounds(bm.x + dx, bm.y + dy)
        }
        ring_starts = {
            (bm.x + dx, bm.y + dy)
            for dy in range(-3, 4)
            for dx in range(-3, 4)
            if max(abs(dx), abs(dy)) == 3
            and bmap.in_bounds(bm.x + dx, bm.y + dy)
            and (bm.x + dx, bm.y + dy) in reach_full
            and bmap.grid[bm.y + dy][bm.x + dx] in zero_walkable_chars
        }
        local_zero = bfs_reachable_for_kit(
            bmap, vocab, ring_starts, set(), blocked=local_fence, apply_wardens=False, use_tunnels=False
        )
        if (bm.x, bm.y) in local_zero or (bm.x, bm.y) in reach_zero:
            open_ground_beads.append(f"{bm.id}@({bm.wx},{bm.wy})")
            continue
        local_gated_by = [
            b
            for b in sorted(ALL_7_BOMBS)
            if (bm.x, bm.y)
            not in bfs_reachable_for_kit(
                bmap, vocab, ring_starts, FULL_KIT - {b}, blocked=local_fence, apply_wardens=False, use_tunnels=False
            )
        ]
        if not local_gated_by:
            open_ground_beads.append(f"{bm.id}@({bm.wx},{bm.wy})")
            continue
        inferred_bead_bombs.update(local_gated_by)
        declared_b = bm.meta.get("required_bomb")
        if declared_b and declared_b not in local_gated_by:
            errors.append(
                f"[Check 9] Lost Bead {bm.id} at ({bm.wx}, {bm.wy}) declares required_bomb={declared_b!r}, "
                f"but tile ablation requires {local_gated_by}!"
            )

    curio_count = sum(1 for m in bmap.markers if m.kind == "curio")
    metrics["bead_count"] = bead_count
    metrics["bead_bomb_types"] = sorted(inferred_bead_bombs)
    metrics["curio_count"] = curio_count
    exp_beads = int(targets.get("lost_bead_count", 16))
    exp_curios = int(targets.get("curio_count", 3))
    if bead_count != exp_beads:
        errors.append(f"[Check 9] Lost Bead count is {bead_count}, expected {exp_beads}!")
    if unreachable_beads:
        errors.append(f"[Check 9] Lost Beads unreachable with full kit: {unreachable_beads}!")
    if open_ground_beads:
        errors.append(f"[Check 9] Lost Beads lack a blocking bomb micro-puzzle on the tilemap: {open_ground_beads}!")
    if len(inferred_bead_bombs) < 4:
        errors.append(
            f"[Check 9] Tile-ablation-proven Lost Bead micro-puzzles span only {sorted(inferred_bead_bombs)} (< 4 bomb types)!"
        )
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

    # ==================================================================
    # CHECK 10: Toybox Prop Density, Creature-Hardware Roles & Return Shortcuts
    # ==================================================================
    # (a) Toybox Prop Density & Variety across the biome (`1` clear solve per lock, rich physical prop world!)
    counted_prop_ids = (
        "brass_bell",
        "berry_bush",
        "water_tap",
        "hoist_rope",
        "drawbridge_up",
        "ram_barricade",
        "reset_post",
        "log_chock",
        "wood_crate",
        "push_stone",
        "brazier",
        "heavy_switch",
        "floor_switch",
        "crystal_switch",
        "pillar_l",
        "wind_vane",
        "mag_rail",
    )
    prop_char_to_id = {vocab.ch(tid): tid for tid in counted_prop_ids}
    prop_tile_count = 0
    prop_types_present: set[str] = set()
    for ly in range(bmap.h):
        for lx in range(bmap.w):
            if bmap.biome_owner[ly][lx] != bmap.default_owner:
                continue
            ch_p = bmap.grid[ly][lx]
            if ch_p in prop_char_to_id:
                prop_tile_count += 1
                prop_types_present.add(prop_char_to_id[ch_p])

    metrics["toybox_prop_tile_count"] = prop_tile_count
    metrics["toybox_prop_type_count"] = len(prop_types_present)
    metrics["toybox_prop_types"] = sorted(prop_types_present)
    min_prop_tiles = int(targets.get("min_toybox_prop_tiles", 85))
    min_prop_types = int(targets.get("min_toybox_prop_types", 12))
    if prop_tile_count < min_prop_tiles:
        errors.append(f"[Check 10] Toybox prop count is only {prop_tile_count} tiles (< {min_prop_tiles} target; world feels sparse)!")
    if len(prop_types_present) < min_prop_types:
        errors.append(f"[Check 10] Toybox prop variety is only {len(prop_types_present)} types (< {min_prop_types} target)!")

    # (b) Creature-Hardware & Warden Roles (`shell_tortoise` ferries, `gatekeeper_beetle`, `charger_boar`, `dozing_toad`)
    creature_role_wardens = [
        m.id
        for m in wardens
        if m.meta.get("archetype") in ("shell_tortoise", "gatekeeper_beetle", "charger_boar", "dozing_toad")
    ]
    tortoise_ferries = [m.id for m in wardens if m.meta.get("archetype") == "shell_tortoise"]
    metrics["creature_role_warden_count"] = len(creature_role_wardens)
    metrics["tortoise_ferry_count"] = len(tortoise_ferries)
    if len(creature_role_wardens) < 5 or len(tortoise_ferries) < 1:
        errors.append(
            f"[Check 10] Insufficient Creature-Hardware Wardens (role_wardens={len(creature_role_wardens)}, tortoise_ferries={len(tortoise_ferries)})!"
        )

    # (c) Surface Warden chokepoints (apples-to-apples surface comparison with `use_tunnels=False` on both sides):
    reach_full_surface = bfs_reachable_for_kit(bmap, vocab, lo_pos, FULL_KIT, use_tunnels=False) & biome_turf
    all_warden_shoo = compute_warden_shoo_tiles(bmap, vocab, set())
    reach_if_wardens_uncountered = bfs_reachable_for_kit(
        bmap, vocab, lo_pos, FULL_KIT, blocked=all_warden_shoo, apply_wardens=False, use_tunnels=False
    )
    warden_guarded_nooks = [
        m.id for m in own_nooks if (m.x, m.y) in reach_full_surface and (m.x, m.y) not in reach_if_wardens_uncountered
    ]
    metrics["warden_guarded_nooks"] = warden_guarded_nooks
    min_wg_nooks = int(targets.get("min_warden_guarded_nooks", 4))
    if len(warden_guarded_nooks) < min_wg_nooks:
        errors.append(
            f"[Check 10] Only {len(warden_guarded_nooks)} Nooks ({warden_guarded_nooks}) engage a Warden (< {min_wg_nooks} target)!"
        )

    # (b) Outbound Return Shortcuts (`Only 8 Fast-Travel Spools` world-knitting law):
    #     Every deep excursion must have a working 0-item outbound shortcut -> Ring Road that NEVER leaks inbound!
    min_shortcuts = int(targets.get("min_outbound_shortcuts", 7))
    shortcuts_ok = 0
    raw_reach_zero_full = bfs_reachable_for_kit(bmap, vocab, lo_pos, set())
    for sc in bmap.shortcuts:
        sc_id = sc["id"]
        fx, fy = int(sc["from"][0]), int(sc["from"][1])
        floc = bmap.to_local(fx, fy)
        if floc in raw_reach_zero_full:
            errors.append(f"[Check 10] Return shortcut '{sc_id}' at ({fx}, {fy}) LEAKS INBOUND on 0 items!")
            continue
        out_reach = bfs_reachable_for_kit(bmap, vocab, floc, set(), apply_wardens=False)
        if out_reach & road_seen:
            shortcuts_ok += 1
        else:
            errors.append(f"[Check 10] Return shortcut '{sc_id}' from ({fx}, {fy}) fails to reach the Ring Road on 0 items!")
    metrics["outbound_shortcuts_verified"] = shortcuts_ok
    if shortcuts_ok < min_shortcuts:
        errors.append(f"[Check 10] Verified only {shortcuts_ok} outbound shortcuts (< {min_shortcuts} target)!")

    return {
        "ok": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "metrics": metrics,
        "pocket_ablation": pocket_results,
    }
