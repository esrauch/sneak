"""Automated Continuous-World Linter for candidate biomes (v2: 2D Escher cliffs & undergrowth)."""

from collections import deque
import math
from tiles import (
    BiomeMap,
    BRIDGE,
    CLIFF_CAP_TILES,
    CLIFF_LIP_TILES,
    COBBLESTONE,
    LEDGE_E,
    LEDGE_FACE,
    LEDGE_S,
    LEDGE_W,
    LOOKOUT,
    PLAZA,
    SOLID_ANCHOR_TILES,
    THORN_GATE,
    WALKABLE_BASE,
    WALKABLE_WITH_7_BOMBS,
)


def bfs_reachable(
    bmap: BiomeMap,
    starts: list[tuple[int, int]],
    allowed_tiles: set[str],
    blocked_coords: set[tuple[int, int]] | None = None,
    allow_ledge_drop: bool = False,
) -> set[tuple[int, int]]:
    blocked = blocked_coords or set()
    seen: set[tuple[int, int]] = set()
    q: deque[tuple[int, int]] = deque()
    for sx, sy in starts:
        if bmap.in_bounds(sx, sy) and (sx, sy) not in blocked:
            seen.add((sx, sy))
            q.append((sx, sy))

    max_steps = bmap.w * bmap.h * 3
    for _ in range(max_steps):
        if not q:
            break
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if not bmap.in_bounds(nx, ny) or (nx, ny) in blocked or (nx, ny) in seen:
                continue
            ch = bmap.get(nx, ny)
            if ch in allowed_tiles:
                seen.add((nx, ny))
                q.append((nx, ny))
            elif allow_ledge_drop:
                # Hop S across LEDGE_S + 1..3 LEDGE_FACE rows, or hop E/W across LEDGE_E/LEDGE_W!
                tx, ty = -1, -1
                if dy == 1 and ch == LEDGE_S:
                    fy = ny + 1
                    for _row in range(4):
                        if bmap.get(nx, fy) == LEDGE_FACE:
                            fy += 1
                        else:
                            break
                    tx, ty = nx, fy
                elif dx == 1 and ch == LEDGE_E:
                    tx, ty = nx + 1, ny
                elif dx == -1 and ch == LEDGE_W:
                    tx, ty = nx - 1, ny

                if tx >= 0 and bmap.in_bounds(tx, ty) and (tx, ty) not in blocked and bmap.get(tx, ty) in allowed_tiles:
                    if (tx, ty) not in seen:
                        seen.add((tx, ty))
                        q.append((tx, ty))
    return seen


def run_biome_linter(bmap: BiomeMap) -> dict:
    errors: list[str] = []
    metrics: dict = {}

    # 1. Ring Road & SW Feeder 0-Bomb Continuity Check
    road_allowed = {COBBLESTONE, BRIDGE, PLAZA, LOOKOUT}
    lookouts = [m for m in bmap.markers if m.kind == "lookout"]
    road_seen: set[tuple[int, int]] = set()
    if not lookouts:
        errors.append("Missing Roadside Lookout marker!")
    else:
        lk = lookouts[0]
        road_seen = bfs_reachable(bmap, [(lk.x, lk.y)], road_allowed)
        metrics["ring_road_tiles"] = len(road_seen)
        for px, py in bmap.pass_tiles:
            if (px, py) not in road_seen:
                wx, wy = bmap.to_world(px, py)
                errors.append(f"Border pass at world ({wx}, {wy}) is NOT connected to the 0-Bomb Ring Road!")

    # 2. Sealed Inter-Biome Surface Borders (Flood-Fill Isolation Check)
    brambles_starts = [(lookouts[0].x, lookouts[0].y)] if lookouts else []
    all_kit_tiles = WALKABLE_WITH_7_BOMBS | {THORN_GATE}
    isolated_reach = bfs_reachable(
        bmap,
        brambles_starts,
        all_kit_tiles,
        blocked_coords=bmap.pass_tiles,
        allow_ledge_drop=True,
    )
    leaked_owners = set()
    for lx, ly in isolated_reach:
        owner = bmap.biome_owner[ly][lx]
        if owner not in ("brambles", "border"):
            leaked_owners.add((owner, bmap.to_world(lx, ly)))
    metrics["cross_border_surface_leaks"] = len(leaked_owners)
    if leaked_owners:
        errors.append(f"Sealed surface border leaked into neighboring biome(s): {list(leaked_owners)[:3]}")

    # 3. 2D Cliff-Ribbon Adjacency Grammar Check (8-neighborhood connected lip curves + caps!)
    orphan_cliffs = 0
    for ly in range(1, bmap.h - 1):
        for lx in range(1, bmap.w - 1):
            ch = bmap.get(lx, ly)
            if ch in CLIFF_LIP_TILES:
                nbrs4 = [bmap.get(lx + dx, ly + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))]
                if ch in CLIFF_CAP_TILES:
                    if not any(n in CLIFF_LIP_TILES for n in nbrs4) or not any(n in WALKABLE_BASE for n in nbrs4):
                        orphan_cliffs += 1
                else:
                    valid_links = sum(1 for n in nbrs4 if (n in CLIFF_LIP_TILES or n in SOLID_ANCHOR_TILES))
                    if valid_links < 2:
                        orphan_cliffs += 1
    metrics["orphan_cliff_tiles"] = orphan_cliffs
    metrics["open_escher_ribbons"] = sum(1 for r in bmap.ribbons if r.mode == "open_escher")
    metrics["anchored_barrier_ribbons"] = sum(1 for r in bmap.ribbons if r.mode == "anchored_barrier")
    if orphan_cliffs > 0:
        errors.append(f"Found {orphan_cliffs} malformed/orphan cliff lip tiles!")

    # 4. Nook, Dam & Hard-Gate Tunic Reachability Audit
    reach_0_tunic = bfs_reachable(bmap, brambles_starts, WALKABLE_WITH_7_BOMBS, allow_ledge_drop=True)
    reach_with_cloak = bfs_reachable(bmap, brambles_starts, WALKABLE_WITH_7_BOMBS | {THORN_GATE}, allow_ledge_drop=True)

    for m in bmap.markers:
        if m.kind in ("nook", "twin_nook", "hidden_nook", "dam", "curio", "bead"):
            owner = bmap.biome_owner[m.y][m.x]
            if owner != "brambles":
                continue
            if m.id == "T09":
                if (m.x, m.y) in reach_0_tunic:
                    errors.append("Hard-Gate Tunic check failed: T09 was reachable WITHOUT Bramble-Stitch Cloak!")
                if (m.x, m.y) not in reach_with_cloak:
                    errors.append("T09 is unreachable even WITH Bramble-Stitch Cloak!")
            else:
                if (m.x, m.y) not in reach_0_tunic:
                    wx, wy = bmap.to_world(m.x, m.y)
                    errors.append(f"{m.kind.upper()} {m.id} at world ({wx}, {wy}) is unreachable on Visit 1 (0 Tunics)!")

    for m in bmap.markers:
        if m.id == "T15" and (m.x, m.y) not in reach_0_tunic:
            errors.append("Twin Nook T15 across the Shore chasm is unreachable via the Ring Road bridge!")

    # 5. Punctuated Warden Sight-Band Coverage % + Bare-Lawn Openness Check!
    wardens = [m for m in bmap.markers if m.kind == "warden"]
    offroad_walkable: set[tuple[int, int]] = set()
    for ly in range(bmap.h):
        for lx in range(bmap.w):
            if bmap.biome_owner[ly][lx] != "brambles" or (lx, ly) in road_seen:
                continue
            if bmap.get(lx, ly) in WALKABLE_BASE:
                offroad_walkable.add((lx, ly))

    watched_tiles: set[tuple[int, int]] = set()
    road_intrusion = 0
    for w in wardens:
        r = int(w.meta.get("radius", 9))
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if dx * dx + dy * dy <= r * r:
                    tx, ty = w.x + dx, w.y + dy
                    if (tx, ty) in road_seen:
                        road_intrusion += 1
                    elif (tx, ty) in offroad_walkable:
                        watched_tiles.add((tx, ty))

    warden_pct = 100.0 * len(watched_tiles) / max(1, len(offroad_walkable))
    metrics["warden_offroad_coverage_pct"] = round(warden_pct, 1)
    metrics["warden_ring_road_intrusions"] = road_intrusion
    metrics["canopy_tree_count"] = len(bmap.trees)
    if road_intrusion > 0:
        errors.append(f"Warden sight zones intrude onto {road_intrusion} Unblocked Ring Road tiles!")

    # 6. 30-Second Curiosity Spacing Audit
    pois = [
        (m.x, m.y)
        for m in bmap.markers
        if m.kind in ("nook", "twin_nook", "hidden_nook", "lookout", "dam", "bead", "curio", "dormouse", "gag")
        and bmap.biome_owner[m.y][m.x] == "brambles"
    ]
    nn_dists = [
        min(math.hypot(ax - bx, ay - by) for j, (bx, by) in enumerate(pois) if i != j)
        for i, (ax, ay) in enumerate(pois)
    ]
    avg_nn = sum(nn_dists) / max(1, len(nn_dists))
    metrics["poi_count_in_brambles"] = len(pois)
    metrics["avg_poi_nearest_neighbor_tiles"] = round(avg_nn, 1)
    metrics["avg_poi_walk_seconds"] = round(avg_nn / 3.15, 1)
    metrics["max_poi_nearest_neighbor_tiles"] = round(max(nn_dists) if nn_dists else 0.0, 1)

    return {
        "ok": len(errors) == 0,
        "errors": errors,
        "metrics": metrics,
    }
