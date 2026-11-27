"""Seeded L3 -> L2 -> L1 Continuous Biome Generator (v2: 2D Escher Alcoves, Overlapping Groves & Undergrowth)."""

import math
import random
from tiles import (
    BiomeMap,
    BOULDER,
    BRAMBLE,
    BRIDGE,
    CanopyTree,
    CAVE_PORTAL,
    CHASM,
    COBBLESTONE,
    CRACKED,
    CURRENT_N,
    DAM_CORE,
    DEEP_WATER,
    DIRT_PATH,
    EscherRibbonRecord,
    FALLEN_LOG,
    FERN,
    FLOWER,
    GRASS,
    LEAF_LITTER,
    LEDGE_CAP_E,
    LEDGE_CAP_N,
    LEDGE_CAP_S,
    LEDGE_CAP_W,
    LEDGE_CORNER_BL,
    LEDGE_CORNER_BR,
    LEDGE_CORNER_TL,
    LEDGE_CORNER_TR,
    LEDGE_E,
    LEDGE_FACE,
    LEDGE_S,
    LEDGE_W,
    LOOKOUT,
    Marker,
    MOUSEHOLE,
    NOOK_DOOR,
    PILLAR_L,
    PLAZA,
    RaySegment,
    ROCK_WALL,
    SHALLOW,
    SHRUB,
    TALL_GRASS,
    THORN_GATE,
    TREE_SOLID,
    TULIP,
    WALKABLE_GROUND,
    WATERFALL,
    ZIPLINE_TOP,
)


def value_noise_2d(x: float, y: float, seed: int) -> float:
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)

    def h(gx: int, gy: int) -> float:
        n = (gx * 374761393 + gy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0

    v00, v10 = h(ix, iy), h(ix + 1, iy)
    v01, v11 = h(ix, iy + 1), h(ix + 1, iy + 1)
    a = v00 + (v10 - v00) * ux
    b = v01 + (v11 - v01) * ux
    return a + (b - a) * uy


def fbm2(x: float, y: float, seed: int, octaves: int = 3) -> float:
    val, amp, freq, norm = 0.0, 0.5, 1.0, 0.0
    for i in range(octaves):
        val += amp * value_noise_2d(x * freq, y * freq, seed + i * 97)
        norm += amp
        amp *= 0.5
        freq *= 2.0
    return val / norm


def catmull_rom_tiles(pts: list[tuple[float, float]], subdiv: int = 24) -> list[tuple[float, float]]:
    n = len(pts)
    out: list[tuple[float, float]] = []
    for i in range(n - 1):
        p0 = pts[max(0, i - 1)]
        p1 = pts[i]
        p2 = pts[min(n - 1, i + 1)]
        p3 = pts[min(n - 1, i + 2)]
        for s in range(subdiv):
            t = s / subdiv
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            out.append((x, y))
    out.append(pts[-1])
    return out


class BramblesBiomeGenerator:
    """Generates Candidate Biome 1 ('1. The Brambles' — Iteration 2)."""

    def __init__(self, seed: int = 20261126, forest_density: float = 0.62):
        self.seed = seed
        self.rng = random.Random(seed)
        self.forest_density = forest_density
        self.wx0 = 0
        self.wy0 = 446
        self.w = 275
        self.h = 283
        self.protected = [[False for _ in range(self.w)] for _ in range(self.h)]

    def protect_disc(self, lx: int, ly: int, r: int) -> None:
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if dx * dx + dy * dy <= r * r:
                    nx, ny = lx + dx, ly + dy
                    if 0 <= nx < self.w and 0 <= ny < self.h:
                        self.protected[ny][nx] = True

    def protect_rect(self, x0: int, y0: int, x1: int, y1: int, pad: int = 0) -> None:
        for y in range(max(0, y0 - pad), min(self.h, y1 + pad + 1)):
            for x in range(max(0, x0 - pad), min(self.w, x1 + pad + 1)):
                self.protected[y][x] = True

    def paint_disc(self, bmap: BiomeMap, lx: int, ly: int, r: float, ch: str, protect_r: int = 0) -> None:
        ir = int(math.ceil(r))
        for dy in range(-ir, ir + 1):
            for dx in range(-ir, ir + 1):
                if dx * dx + dy * dy <= r * r:
                    nx, ny = lx + dx, ly + dy
                    if bmap.in_bounds(nx, ny):
                        bmap.set(nx, ny, ch)
        if protect_r > 0:
            self.protect_disc(lx, ly, protect_r)

    def build(self) -> BiomeMap:
        grid = [[GRASS for _ in range(self.w)] for _ in range(self.h)]
        owner = [["brambles" for _ in range(self.w)] for _ in range(self.h)]
        bmap = BiomeMap(
            biome_id="the-brambles",
            title="1. THE BRAMBLES (Iteration 2 — 2D Escher Alcoves, Overlapping Groves & Undergrowth)",
            wx0=self.wx0,
            wy0=self.wy0,
            w=self.w,
            h=self.h,
            grid=grid,
            biome_owner=owner,
        )

        self._pass1_l3_skeleton_and_borders(bmap)
        self._pass2_l2_contraptions_and_corridors(bmap)
        self._pass3_l1_escher_cliffs_groves_and_undergrowth(bmap)
        return bmap

    # ------------------------------------------------------------------
    # PASS 1: L3 SKELETON, SEALED BORDERS, RING ROAD & HYDROLOGY
    # ------------------------------------------------------------------
    def _pass1_l3_skeleton_and_borders(self, bmap: BiomeMap) -> None:
        for ly in range(self.h):
            for lx in range(self.w):
                wx, wy = bmap.to_world(lx, ly)
                n_jit = (fbm2(wx * 0.08, wy * 0.08, self.seed + 11) - 0.5) * 3.2

                if wx >= 168 and wy <= 502:
                    if wx >= 176 and wy <= 494:
                        bmap.biome_owner[ly][lx] = "garden"
                        bmap.set(lx, ly, ROCK_WALL if (wx == 176 or wy == 494) else GRASS)
                    elif wx in (168, 169) or wy in (501, 502):
                        bmap.biome_owner[ly][lx] = "border"
                        bmap.set(lx, ly, ROCK_WALL)
                    else:
                        bmap.biome_owner[ly][lx] = "border"
                        bmap.set(lx, ly, DEEP_WATER)
                    self.protected[ly][lx] = True
                    continue

                if wy < 450:
                    bmap.biome_owner[ly][lx] = "quarry"
                elif wx > 245:
                    bmap.biome_owner[ly][lx] = "shore"

                if wx < 168 and abs(wy - 451.5 + n_jit * 0.6) <= 3.2:
                    bmap.biome_owner[ly][lx] = "border"
                    bmap.set(lx, ly, CHASM if abs(wy - 451.5) <= 1.8 else ROCK_WALL)
                    self.protected[ly][lx] = True

                if wy >= 502 and 239 <= wx <= 244:
                    bmap.biome_owner[ly][lx] = "border"
                    bmap.set(lx, ly, CHASM)
                    self.protected[ly][lx] = True
                elif wy >= 502 and abs(wx - 241.5 + n_jit * 0.5) <= 4.0 and (wy < 660 or wy > 684):
                    if wx < 239 or wx > 244:
                        bmap.set(lx, ly, ROCK_WALL)
                        self.protected[ly][lx] = True

                if wx <= 4 + int(n_jit * 0.6) or wy >= 723 + int(n_jit * 0.5):
                    bmap.biome_owner[ly][lx] = "border"
                    bmap.set(lx, ly, CHASM if (wx <= 2 or wy >= 725) else ROCK_WALL)
                    self.protected[ly][lx] = True

        # Stream 1 (Briar Brook)
        for wy in range(574, 591):
            for wx in range(148, 161):
                lx, ly = bmap.to_local(wx, wy)
                if math.hypot(wx - 154, wy - 581) <= 6.2:
                    bmap.set(lx, ly, DEEP_WATER if math.hypot(wx - 154, wy - 581) <= 4.2 else SHALLOW)
                    self.protected[ly][lx] = True
        for wx in range(153, 156):
            lx, ly = bmap.to_local(wx, 589)
            bmap.set(lx, ly, WATERFALL)
            self.protected[ly][lx] = True

        for wx in range(154, 230):
            for wy in range(593, 596):
                lx, ly = bmap.to_local(wx, wy)
                bmap.set(lx, ly, CURRENT_N if wx >= 227 else DEEP_WATER)
                self.protected[ly][lx] = True
            for wy in (592, 596):
                lx, ly = bmap.to_local(wx, wy)
                bmap.set(lx, ly, SHALLOW)
                self.protected[ly][lx] = True

        for wy in range(502, 596):
            for wx in range(227, 230):
                lx, ly = bmap.to_local(wx, wy)
                bmap.set(lx, ly, CURRENT_N)
                self.protected[ly][lx] = True
            for wx in (226, 230):
                lx, ly = bmap.to_local(wx, wy)
                if bmap.get(lx, ly) == GRASS:
                    bmap.set(lx, ly, SHALLOW)
                self.protected[ly][lx] = True

        for wy in range(596, 613):
            for wx in range(169, 181):
                lx, ly = bmap.to_local(wx, wy)
                d = math.hypot(wx - 175, wy - 605)
                if d <= 6.5:
                    bmap.set(lx, ly, SHALLOW if d > 3.5 else DEEP_WATER)
                    self.protected[ly][lx] = True

        # Ring Road & SW Feeder
        ring_ctrl_world = [
            (99, 446),
            (97, 452),
            (90, 476),
            (74, 514),
            (90, 562),
            (102, 614),
            (142, 636),
            (186, 632),
            (242, 638),
            (272, 634),
        ]
        sw_feeder_world = [
            (186, 492),
            (186, 498),
            (191, 548),
            (189, 594),
            (186, 632),
        ]
        shore_spur_world = [
            (264, 635),
            (262, 654),
            (258, 672),
        ]

        for pts, rad in ((ring_ctrl_world, 2.2), (sw_feeder_world, 1.8)):
            for wx, wy in catmull_rom_tiles(pts, subdiv=28):
                lx, ly = bmap.to_local(int(round(wx)), int(round(wy)))
                self.paint_disc(bmap, lx, ly, rad, COBBLESTONE, protect_r=4)

        for wx, wy in catmull_rom_tiles(shore_spur_world, subdiv=16):
            lx, ly = bmap.to_local(int(round(wx)), int(round(wy)))
            self.paint_disc(bmap, lx, ly, 1.4, DIRT_PATH, protect_r=3)

        # Re-seal borders outside exact bridge boxes
        for wx in range(0, 168):
            for wy in range(449, 454):
                if not (95 <= wx <= 99):
                    lx, ly = bmap.to_local(wx, wy)
                    bmap.biome_owner[ly][lx] = "border"
                    bmap.set(lx, ly, CHASM if 450 <= wy <= 452 else ROCK_WALL)

        for wy in range(502, 728):
            for wx in range(239, 245):
                if not (636 <= wy <= 640):
                    lx, ly = bmap.to_local(wx, wy)
                    bmap.biome_owner[ly][lx] = "border"
                    bmap.set(lx, ly, CHASM)

        for wy in range(447, 457):
            for wx in range(95, 100):
                lx, ly = bmap.to_local(wx, wy)
                bmap.set(lx, ly, BRIDGE if 449 <= wy <= 454 else COBBLESTONE)
                if 448 <= wy <= 455:
                    bmap.pass_tiles.add((lx, ly))

        for wy in range(493, 504):
            for wx in range(184, 189):
                lx, ly = bmap.to_local(wx, wy)
                bmap.set(lx, ly, BRIDGE)
                bmap.pass_tiles.add((lx, ly))

        for wy in range(636, 641):
            for wx in range(238, 246):
                lx, ly = bmap.to_local(wx, wy)
                bmap.set(lx, ly, BRIDGE)
                bmap.pass_tiles.add((lx, ly))

        for wy in range(592, 597):
            for wx in range(187, 192):
                lx, ly = bmap.to_local(wx, wy)
                bmap.set(lx, ly, BRIDGE)

        lk_lx, lk_ly = bmap.to_local(90, 562)
        self.paint_disc(bmap, lk_lx, lk_ly, 5.0, PLAZA, protect_r=7)
        bmap.set(lk_lx, lk_ly, LOOKOUT)
        bmap.markers.append(Marker("lookout", "▲1", lk_lx, lk_ly, "▲1 The Old Oak (Roadside Warp)", {"world": (90, 562)}))

    # ------------------------------------------------------------------
    # PASS 2: L2 MULTI-VIEWPORT CONTRAPTIONS, NOOKS & ORGANIC FOOTPATHS
    # ------------------------------------------------------------------
    def _route_footpath(self, bmap: BiomeMap, start_w: tuple[int, int], goal_w: tuple[int, int]) -> None:
        ax, ay = start_w
        bx, by = goal_w
        dist = math.hypot(bx - ax, by - ay)
        if dist < 2.0:
            return
        nx_perp, ny_perp = -(by - ay) / dist, (bx - ax) / dist
        sway1 = (fbm2(ax * 0.07, ay * 0.07, self.seed + 311) - 0.5) * min(11.0, dist * 0.26)
        sway2 = (fbm2(bx * 0.07, by * 0.07, self.seed + 419) - 0.5) * min(11.0, dist * 0.26)
        m1 = (ax + (bx - ax) * 0.33 + nx_perp * sway1, ay + (by - ay) * 0.33 + ny_perp * sway1)
        m2 = (ax + (bx - ax) * 0.67 + nx_perp * sway2, ay + (by - ay) * 0.67 + ny_perp * sway2)

        for wx, wy in catmull_rom_tiles([(ax, ay), m1, m2, (bx, by)], subdiv=18):
            lx, ly = bmap.to_local(int(round(wx)), int(round(wy)))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    px, py = lx + dx, ly + dy
                    if abs(dx) + abs(dy) <= 1 and bmap.in_bounds(px, py):
                        if bmap.biome_owner[py][px] == "brambles" and bmap.get(px, py) in WALKABLE_GROUND:
                            bmap.set(px, py, DIRT_PATH)
                        self.protected[py][px] = True

    def _stamp_nook_courtyard(self, bmap: BiomeMap, nid: str, wx: int, wy: int, kind: str, label: str) -> tuple[int, int]:
        lx, ly = bmap.to_local(wx, wy)
        self.paint_disc(bmap, lx, ly, 3.4, PLAZA if kind == "twin_nook" else DIRT_PATH, protect_r=5)
        for dx in (-1, 0, 1):
            if bmap.in_bounds(lx + dx, ly - 1):
                bmap.set(lx + dx, ly - 1, ROCK_WALL)
        bmap.set(lx, ly, NOOK_DOOR)
        bmap.markers.append(Marker(kind, nid, lx, ly, label, {"world": (wx, wy)}))
        return lx, ly

    def _pass2_l2_contraptions_and_corridors(self, bmap: BiomeMap) -> None:
        # CONTRAPTION M1: Canopy Sunbeam Mirror & Owl Smoke Relay -> ★1 Briar Owl Dam
        s0x, s0y = bmap.to_local(128, 516)
        m1x, m1y = bmap.to_local(128, 554)
        m2x, m2y = bmap.to_local(154, 554)
        damx, damy = bmap.to_local(154, 594)

        self.paint_disc(bmap, s0x, s0y, 3.4, PLAZA, protect_r=5)
        self.paint_disc(bmap, m1x, m1y, 3.4, PLAZA, protect_r=5)
        self.paint_disc(bmap, m2x, m2y, 5.5, GRASS, protect_r=7)
        self.paint_disc(bmap, damx, damy, 4.4, PLAZA, protect_r=6)

        self.protect_rect(s0x - 2, s0y, s0x + 2, m1y, pad=1)
        self.protect_rect(m1x, m1y - 2, m2x, m1y + 2, pad=1)
        self.protect_rect(m2x - 2, m2y, m2x + 2, damy, pad=1)

        for dx in (-1, 0, 1):
            bmap.set(s0x + dx, bmap.to_local(128, 534)[1], BRAMBLE)
        for wx in range(136, 151):
            for wy in range(556, 559):
                bmap.set(*bmap.to_local(wx, wy), LEAF_LITTER)
        for wx in range(134, 146):
            for wy in range(548, 551):
                bmap.set(*bmap.to_local(wx, wy), TALL_GRASS)

        bmap.set(m2x, m2y, PILLAR_L)
        bmap.set(damx, damy, DAM_CORE)

        bmap.markers.append(Marker("laser_src", "SUN-1", s0x, s0y, "Sun-Aperture Ruin"))
        bmap.markers.append(Marker("mirror", "MIR-1", m1x, m1y, "90° Turntable Mirror"))
        bmap.markers.append(Marker("mirror", "PER-L", m2x, m2y, "L-Pillar Mirror Periscope"))
        bmap.markers.append(Marker("warden", "W-OWL1", bmap.to_local(143, 551)[0], bmap.to_local(143, 551)[1], "Perched Briar Owl", {"radius": 10}))
        bmap.markers.append(Marker("dam", "★1", damx, damy, "★1 Briar Owl Dam (+1 Button)", {"world": (154, 594)}))

        bmap.rays.append(RaySegment("laser", s0x, s0y, m1x, m1y, "Sunbeam Leg 1"))
        bmap.rays.append(RaySegment("laser", m1x, m1y, m2x, m2y, "Sunbeam Leg 2"))
        bmap.rays.append(RaySegment("laser", m2x, m2y, damx, damy, "Sunbeam Leg 3"))

        # CONTRAPTION M2: Felled-Cedar Ravine & Spring Creek + Kick-Down Zip-Line to ▲1
        creek_pts = [(48, 510), (44, 528), (48, 558), (44, 586), (42, 602)]
        for wx, wy in catmull_rom_tiles(creek_pts, subdiv=20):
            lx, ly = bmap.to_local(int(round(wx)), int(round(wy)))
            self.paint_disc(bmap, lx, ly, 1.5, SHALLOW, protect_r=3)
        bmap.set(*bmap.to_local(48, 512), CRACKED)

        zx0, zy0 = bmap.to_local(68, 562)
        zx1, zy1 = bmap.to_local(85, 562)
        bmap.set(zx0, zy0, ZIPLINE_TOP)
        self.protect_rect(zx0, zy0 - 1, zx1, zy0 + 1, pad=1)
        bmap.rays.append(RaySegment("zipline", zx0, zy0, zx1, zy1, "Spool Zip-Line"))

        # CONTRAPTION M3: Cross-Border Twin Courtyard T08 (229,672) <-> T15 (255,672)
        self._stamp_nook_courtyard(bmap, "T08", 229, 672, "twin_nook", "T08 Ember Downwind (Twin)")
        self._stamp_nook_courtyard(bmap, "T15", 255, 672, "twin_nook", "T15 Lock Out Keeper (Shore Twin)")
        self.protect_rect(bmap.to_local(224, 665)[0], bmap.to_local(224, 665)[1], bmap.to_local(260, 679)[0], bmap.to_local(260, 679)[1], pad=1)
        tm_lx, tm_ly = bmap.to_local(234, 669)
        t15_rope_x, t15_rope_y = bmap.to_local(252, 669)
        bmap.markers.append(Marker("mirror", "TWIN-MIR", tm_lx, tm_ly, "Twin Sunbeam Mirror"))
        bmap.rays.append(RaySegment("laser", tm_lx, tm_ly, t15_rope_x, t15_rope_y, "Brambles Laser -> T15"))
        horn_x, horn_y = bmap.to_local(250, 675)
        t08_gate_x, t08_gate_y = bmap.to_local(232, 675)
        bmap.markers.append(Marker("horn", "TWIN-HORN", horn_x, horn_y, "Shore Decoy Horn"))
        bmap.rays.append(RaySegment("sound_cone", horn_x, horn_y, t08_gate_x, t08_gate_y, "Shore Decoy -> T08"))

        # Remaining 8 Brambles Nooks
        for nid, wx, wy, kind, label in [
            ("T01", 166, 540, "nook", "T01 Twin Fuse Race"),
            ("T02", 108, 536, "nook", "T02 The Firebreak"),
            ("T03", 36, 526, "nook", "T03 Drop the Weight"),
            ("T04", 42, 596, "nook", "T04 Melt in Order"),
            ("T05", 212, 562, "nook", "T05 Borrow the Ray"),
            ("T06", 38, 668, "nook", "T06 Tulip Maze & Perch"),
            ("T07", 118, 672, "nook", "T07 Dormouse Pilgrimage"),
            ("T09", 154, 706, "hidden_nook", "T09 Canopy Maze [Cloak Gate]"),
        ]:
            self._stamp_nook_courtyard(bmap, nid, wx, wy, kind, label)

        # T06 Prize Tulip Labyrinth (*)
        t06x, t06y = bmap.to_local(38, 668)
        self.protect_rect(t06x - 8, t06y - 7, t06x + 8, t06y + 7, pad=2)
        for dy in range(-6, 7):
            for dx in range(-7, 8):
                if max(abs(dx), abs(dy)) in (4, 5, 6):
                    bmap.set(t06x + dx, t06y + dy, TULIP)
        for wx, wy in [
            (46, 668), (45, 668), (44, 668), (43, 668),
            (43, 667), (43, 666), (43, 665), (42, 665), (41, 665),
            (41, 666), (41, 667), (41, 668), (40, 668), (39, 668),
        ]:
            bmap.set(*bmap.to_local(wx, wy), DIRT_PATH)

        # T09 Organic Canopy Thorn Labyrinth (Y = Bramble-Stitch Cloak Hard Gate — backed by irregular double-row grove!)
        bx0, by0 = bmap.to_local(132, 686)
        bx1, by1 = bmap.to_local(176, 723)
        self.protect_rect(bx0 - 3, by0 - 3, bx1 + 3, by1, pad=1)
        for y in range(by0, by1):
            for x in range(bx0, bx1 + 1):
                wx, wy = bmap.to_world(x, y)
                edge_jit = int((fbm2(wx * 0.18, wy * 0.18, self.seed + 55) - 0.5) * 3.0)
                if (x <= bx0 + 2 + edge_jit) or (x >= bx1 - 2 + edge_jit) or (y <= by0 + 1):
                    bmap.set(x, y, TREE_SOLID)
                elif bmap.get(x, y) not in (CHASM, ROCK_WALL, NOOK_DOOR, DIRT_PATH):
                    bmap.set(x, y, FERN if ((x + y) % 3 == 0) else GRASS)

        for ring_offset in (0, -3):
            for wx in range(129, 177, 3):
                if not (149 <= wx <= 157):
                    wy_j = 684 + ring_offset + int(round((fbm2(wx * 0.22, 684 * 0.22, self.seed + 71) - 0.5) * 3.2))
                    bmap.trees.append(CanopyTree(*bmap.to_local(wx, wy_j), size=4 if ring_offset == 0 else 3, variant=(wx // 3) % 3))
            for wy in range(686, 719, 3):
                jx_l = int(round((fbm2(130 * 0.2, wy * 0.2, self.seed + 83) - 0.5) * 3.4))
                jx_r = int(round((fbm2(173 * 0.2, wy * 0.2, self.seed + 97) - 0.5) * 3.4))
                bmap.trees.append(CanopyTree(*bmap.to_local(130 + ring_offset + jx_l, wy), size=4 if ring_offset == 0 else 3, variant=(wy // 3) % 3))
                bmap.trees.append(CanopyTree(*bmap.to_local(173 - ring_offset + jx_r, wy), size=4 if ring_offset == 0 else 3, variant=(wy // 3 + 1) % 3))
        for wx in range(138, 170, 3):
            if wx not in (141, 144, 162, 165):
                wy_m1 = 693 + (wx % 2)
                bmap.trees.append(CanopyTree(*bmap.to_local(wx, wy_m1), size=3, variant=1))
                for dy in range(1, 3):
                    for dx in range(1, 3):
                        bmap.set(*bmap.to_local(wx + dx, wy_m1 + dy), TREE_SOLID)
            if wx not in (150, 153, 156):
                wy_m2 = 700 + ((wx + 1) % 2)
                bmap.trees.append(CanopyTree(*bmap.to_local(wx, wy_m2), size=3, variant=2))
                for dy in range(1, 3):
                    for dx in range(1, 3):
                        bmap.set(*bmap.to_local(wx + dx, wy_m2 + dy), TREE_SOLID)
        for wx in (152, 153, 154, 155):
            for wy in (684, 685, 686, 687, 688):
                bmap.set(*bmap.to_local(wx, wy), THORN_GATE)

        # 1:1 Underworld Portals: UW-1 Well at (118, 549) right at base of Mabe 3-Row Alcove Cliff!
        for cid, wx, wy, clab in [
            ("UW-1", 118, 549, "UW-1 Well (3-Row Mabe Drop!)"),
            ("UW-4", 118, 464, "UW-4 Quarry Mine Stair"),
        ]:
            clx, cly = bmap.to_local(wx, wy)
            self.paint_disc(bmap, clx, cly, 2.2, DIRT_PATH, protect_r=5)
            bmap.set(clx, cly, CAVE_PORTAL)
            bmap.markers.append(Marker("cave", cid, clx, cly, clab, {"world": (wx, wy)}))

        # Organic winding woodland trails
        for a, b in [
            ((74, 514), (48, 512)),
            ((48, 512), (36, 526)),
            ((90, 562), (108, 536)),
            ((108, 536), (128, 516)),
            ((94, 468), (118, 464)),
            ((190, 542), (166, 540)),
            ((166, 540), (154, 554)),
            ((190, 562), (212, 562)),
            ((188, 602), (154, 594)),
            ((90, 562), (46, 596)),
            ((102, 614), (46, 668)),
            ((134, 634), (118, 672)),
            ((154, 636), (154, 684)),
            ((196, 634), (229, 672)),
        ]:
            self._route_footpath(bmap, a, b)

    # ------------------------------------------------------------------
    # PASS 3: 2D ESCHER ALCOVE CLIFFS, OVERLAPPING GROVES & UNDERGROWTH
    # ------------------------------------------------------------------
    def _stamp_2d_cliff_ribbon(
        self,
        bmap: BiomeMap,
        rid: str,
        archetype: str,
        waypoints: list[tuple[int, int, int]],
        mode: str = "open_escher",
        side_drop_dir: str = "W",
        alcove_shrubs: list[tuple[int, int]] | None = None,
        lip_gap_wx: int | None = None,
    ) -> None:
        """
        Compile a general 2D orthogonal polyline [(wx, wy, face_rows), ...] into connected
        Link's Awakening cliff lips, 90° corners, rounded end-caps, and 1..3-row brown face stacks!
        """
        # Expand segments into unit tile steps [(lx, ly, face_rows), ...]
        pts: list[tuple[int, int, int]] = []
        for i in range(len(waypoints) - 1):
            wx0, wy0, f0 = waypoints[i]
            wx1, wy1, f1 = waypoints[i + 1]
            x0, y0 = bmap.to_local(wx0, wy0)
            x1, y1 = bmap.to_local(wx1, wy1)
            steps = max(abs(x1 - x0), abs(y1 - y0))
            if steps == 0:
                continue
            dx = (x1 - x0) // steps
            dy = (y1 - y0) // steps
            for s in range(steps):
                pts.append((x0 + dx * s, y0 + dy * s, f0))
        lx_end, ly_end = bmap.to_local(waypoints[-1][0], waypoints[-1][1])
        pts.append((lx_end, ly_end, waypoints[-1][2]))

        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        max_f = max(p[2] for p in pts)
        self.protect_rect(min(xs) - 2, min(ys) - 2, max(xs) + 2, max(ys) + max_f + 2, pad=1)

        # Clear walkable flat ground right around open end-caps so Escher walk-arounds stay unblocked!
        if mode == "open_escher":
            for ex, ey, _ in (pts[0], pts[-1]):
                for oy in range(-2, max_f + 2):
                    for ox in range(-2, 3):
                        if bmap.in_bounds(ex + ox, ey + oy) and bmap.get(ex + ox, ey + oy) not in (COBBLESTONE, DIRT_PATH, PLAZA, CAVE_PORTAL):
                            bmap.set(ex + ox, ey + oy, GRASS)

        lip_coords = {(p[0], p[1]) for p in pts}

        # Paint stacked brown cliff faces first (so upper/later lip tiles cleanly sit on top!)
        for idx, (x, y, frows) in enumerate(pts):
            if mode == "anchored_barrier" and idx in (0, len(pts) - 1):
                for r in range(0, frows + 1):
                    bmap.set(x, y + r, ROCK_WALL)
                continue
            for r in range(1, frows + 1):
                if (x, y + r) not in lip_coords and bmap.get(x, y + r) != CAVE_PORTAL:
                    bmap.set(x, y + r, LEDGE_FACE)

        # Paint connected 2D white cliff lip tiles (caps, corners, horizontal LEDGE_S, vertical LEDGE_E/W)
        n = len(pts)
        for idx, (x, y, _frows) in enumerate(pts):
            if mode == "anchored_barrier" and idx in (0, n - 1):
                bmap.set(x, y, ROCK_WALL)
                continue

            if idx == 0:
                nx, ny, _ = pts[1]
                ddx, ddy = nx - x, ny - y
                if mode == "open_escher":
                    if ddx > 0:
                        bmap.set(x, y, LEDGE_CAP_W)
                    elif ddx < 0:
                        bmap.set(x, y, LEDGE_CAP_E)
                    elif ddy > 0:
                        bmap.set(x, y, LEDGE_CAP_N)
                    else:
                        bmap.set(x, y, LEDGE_CAP_S)
                continue

            if idx == n - 1:
                px, py, _ = pts[n - 2]
                ddx, ddy = x - px, y - py
                if mode == "open_escher":
                    if ddx > 0:
                        bmap.set(x, y, LEDGE_CAP_E)
                    elif ddx < 0:
                        bmap.set(x, y, LEDGE_CAP_W)
                    elif ddy > 0:
                        bmap.set(x, y, LEDGE_CAP_S)
                    else:
                        bmap.set(x, y, LEDGE_CAP_N)
                continue

            px, py, _ = pts[idx - 1]
            nx, ny, _ = pts[idx + 1]
            dirs = {(px - x, py - y), (nx - x, ny - y)}
            if dirs == {(-1, 0), (1, 0)}:
                bmap.set(x, y, LEDGE_S)
            elif dirs == {(0, -1), (0, 1)}:
                bmap.set(x, y, LEDGE_W if side_drop_dir == "W" else LEDGE_E)
            elif dirs == {(1, 0), (0, 1)}:
                bmap.set(x, y, LEDGE_CORNER_TL)
            elif dirs == {(-1, 0), (0, 1)}:
                bmap.set(x, y, LEDGE_CORNER_TR)
            elif dirs == {(1, 0), (0, -1)}:
                bmap.set(x, y, LEDGE_CORNER_BL)
            elif dirs == {(-1, 0), (0, -1)}:
                bmap.set(x, y, LEDGE_CORNER_BR)
            else:
                bmap.set(x, y, LEDGE_S)

        # Optional Mabe-Village 1-tile lip gap (continuous 3-row brown face below, rounded lip caps flanking the drop slot!)
        if lip_gap_wx is not None:
            glx = lip_gap_wx - bmap.wx0
            for x, y, frows in pts:
                if x == glx and frows >= 2:
                    bmap.set(x, y, GRASS)
                    if bmap.in_bounds(x - 1, y):
                        bmap.set(x - 1, y, LEDGE_CAP_E)
                    if bmap.in_bounds(x + 1, y):
                        bmap.set(x + 1, y, LEDGE_CAP_W)
                    break

        # Nestle Mabe-Village style woodland shrubs inside U-alcoves!
        for swx, swy in (alcove_shrubs or []):
            slx, sly = bmap.to_local(swx, swy)
            if bmap.in_bounds(slx, sly) and (slx, sly) not in lip_coords:
                bmap.set(slx, sly, SHRUB)

        bmap.ribbons.append(EscherRibbonRecord(rid, archetype, mode, max_f))

    def _stamp_briar_hedgerow(self, bmap: BiomeMap, ctrl_world: list[tuple[float, float]]) -> None:
        """Stamp an organic 2-tile meandering burnable Bramble hedgerow with occasional shrub tips."""
        pts = catmull_rom_tiles(ctrl_world, subdiv=16)
        for idx, (wx, wy) in enumerate(pts):
            lx, ly = bmap.to_local(int(round(wx)), int(round(wy)))
            # Leave a tiny natural mouse gap mid-hedgerow so glades breathe while rewarding Fire shortcuts!
            if idx in (len(pts) // 2, len(pts) // 2 + 1):
                continue
            for dy in (0, 1):
                for dx in (0, 1):
                    nx, ny = lx + dx, ly + dy
                    if bmap.in_bounds(nx, ny) and not self.protected[ny][nx] and bmap.biome_owner[ny][nx] == "brambles":
                        if bmap.get(nx, ny) in WALKABLE_GROUND:
                            bmap.set(nx, ny, SHRUB if (idx in (0, len(pts) - 1)) else BRAMBLE)

    def _pass3_l1_escher_cliffs_groves_and_undergrowth(self, bmap: BiomeMap) -> None:
        # --------------------------------------------------------------
        # 1. ISSUE #1 FIX: RICH 2D LINK'S AWAKENING ESCHER CLIFF SHAPES!
        # --------------------------------------------------------------
        # E1: True Mabe-Village Stepped U-Alcove above UW-1 Well (118, 549) — continuous 3-row brown face + 1-tile lip gap!
        self._stamp_2d_cliff_ribbon(
            bmap,
            "ESC-MABE-WELL",
            "mabe_alcove",
            [(109, 543, 1), (113, 543, 1), (113, 545, 3), (123, 545, 3), (123, 543, 1), (126, 543, 1)],
            mode="open_escher",
            alcove_shrubs=[(115, 543), (117, 543), (119, 543), (121, 543)],
            lip_gap_wx=118,
        )

        # E2: L-Bend Escher Bluff (Panel C: vertical W-lip turning 90° East into a 2-row bluff above the Spool Zip-Line!)
        self._stamp_2d_cliff_ribbon(
            bmap,
            "ESC-LBEND-WEST",
            "l_bend_escher",
            [(55, 548, 0), (55, 557, 2), (69, 557, 2)],
            mode="open_escher",
            side_drop_dir="W",
            alcove_shrubs=[(58, 555), (61, 555)],
        )

        # E3: Stepped S-Curve Hillside Terrace along North Quarry Trail
        self._stamp_2d_cliff_ribbon(
            bmap,
            "ESC-STEP-NORTH",
            "stepped_s_curve",
            [(133, 494, 1), (142, 494, 1), (142, 497, 2), (154, 497, 2)],
            mode="open_escher",
            alcove_shrubs=[(145, 495), (148, 495)],
        )

        # E4: South Fern Bluff Mabe-Style Protruding Terrace (1-row -> 3-row -> 2-row)
        self._stamp_2d_cliff_ribbon(
            bmap,
            "ESC-ALCOVE-FERN",
            "mabe_alcove",
            [(54, 646, 1), (59, 646, 1), (59, 648, 3), (69, 648, 3), (69, 646, 2), (76, 646, 2)],
            mode="open_escher",
            alcove_shrubs=[(62, 646), (65, 646)],
        )

        # E5: Southeast L-Bend Mirror Terrace (horizontal 2-row lip turning North into an E-facing vertical lip!)
        self._stamp_2d_cliff_ribbon(
            bmap,
            "ESC-LBEND-SE",
            "l_bend_escher",
            [(199, 616, 2), (215, 616, 2), (215, 608, 0)],
            mode="open_escher",
            side_drop_dir="E",
            alcove_shrubs=[(204, 614), (208, 614)],
        )

        # E6: Southwest Ravine Stepped Escher Ledge near T03/T04
        self._stamp_2d_cliff_ribbon(
            bmap,
            "ESC-STEP-SW",
            "stepped_s_curve",
            [(16, 566, 2), (25, 566, 2), (25, 569, 2), (34, 569, 2)],
            mode="open_escher",
        )

        # A1: Stepped Anchored Barrier Cliff north of T05 with an 'm' Cliff Mousehole!
        self._stamp_2d_cliff_ribbon(
            bmap,
            "ANC-T05",
            "anchored_alcove",
            [(203, 547, 2), (210, 547, 2), (210, 549, 2), (221, 549, 2)],
            mode="anchored_barrier",
        )
        bmap.set(*bmap.to_local(215, 550), MOUSEHOLE)

        # --------------------------------------------------------------
        # 2. PUNCTUATED IMMORTAL WARDENS (~20% Off-Road, 0% on Ring Road)
        # --------------------------------------------------------------
        road_coords = [
            (x, y)
            for y in range(self.h)
            for x in range(self.w)
            if bmap.get(x, y) in (COBBLESTONE, BRIDGE, LOOKOUT) and bmap.biome_owner[y][x] == "brambles"
        ]
        warden_specs = [
            ("W-GATE1", 214, 574, "Gatekeeper Beetle (T05 Yard)", 16),
            ("W-GARD1", 38, 654, "Fussy Gardener Beetle (Tulips)", 18),
            ("W-CROW1", 118, 668, "Perched Briar Crow (T07 Trail)", 16),
            ("W-TOAD1", 168, 610, "Dozing Hollow Toad (Y-Sluice)", 14),
            ("W-BOAR1", 38, 542, "Clockwork Briar Boar (Ravine)", 18),
            ("W-BOAR2", 34, 594, "Hollow-Log Charger (T04)", 18),
            ("W-OWL2", 154, 520, "Canopy Watcher Owl (North Glade)", 18),
            ("W-OWL3", 142, 480, "Mine-Seam Perched Owl", 17),
            ("W-CROW2", 78, 682, "South Fern Watcher Crow", 18),
            ("W-BEET2", 218, 678, "Twin-Latch Gatekeeper Beetle", 16),
            ("W-TOAD2", 32, 486, "Silver-Thimble Badger", 18),
        ]
        for wid, wx, wy, wlab, target_r in warden_specs:
            lx, ly = bmap.to_local(wx, wy)
            min_road_d = min(math.hypot(lx - rx, ly - ry) for rx, ry in road_coords)
            rad = max(6, min(target_r, int(math.floor(min_road_d - 1.5))))
            self.protect_disc(lx, ly, 3)
            bmap.markers.append(Marker("warden", wid, lx, ly, wlab, {"radius": rad, "world": (wx, wy)}))
            for _ in range(22):
                ang = self.rng.uniform(0, math.tau)
                dist = self.rng.uniform(3.5, rad - 1.0)
                gx, gy = int(round(lx + math.cos(ang) * dist)), int(round(ly + math.sin(ang) * dist))
                if bmap.in_bounds(gx, gy) and bmap.get(gx, gy) in WALKABLE_GROUND and not self.protected[gy][gx]:
                    bmap.set(gx, gy, TALL_GRASS)

        # Curios, Golden Dormice & Squeak Gags
        for cid, wx, wy, clab in [
            ("CUR-1", 24, 482, "Curio: Grandma's Silver Thimble"),
            ("CUR-2", 162, 474, "Curio: Brass Pocketwatch"),
            ("CUR-3", 82, 704, "Curio: Tortoiseshell Spectacles"),
        ]:
            self._route_footpath(bmap, (74, 514) if wx < 60 else ((94, 468) if wy < 500 else (102, 614)), (wx, wy))
            lx, ly = bmap.to_local(wx, wy)
            self.paint_disc(bmap, lx, ly, 2.8, PLAZA, protect_r=4)
            bmap.markers.append(Marker("curio", cid, lx, ly, clab, {"world": (wx, wy)}))

        for did, wx, wy, dlab in [
            ("DOR-1", 138, 650, "Golden Dormouse (-> T09 Hint)"),
            ("DOR-2", 62, 622, "Golden Dormouse (-> T06 Hint)"),
        ]:
            lx, ly = bmap.to_local(wx, wy)
            self.protect_disc(lx, ly, 3)
            bmap.markers.append(Marker("dormouse", did, lx, ly, dlab, {"world": (wx, wy)}))

        for gid, wx, wy, glab in [
            ("GAG-1", 104, 496, "Squeak Gag: Charred Dummy"),
            ("GAG-2", 180, 586, "Squeak Gag: Jammed Fork"),
            ("GAG-3", 78, 586, "Squeak Gag: Chalk Owl Doodle"),
            ("GAG-4", 204, 650, "Squeak Gag: Spilled Button Tin"),
        ]:
            lx, ly = bmap.to_local(wx, wy)
            self.protect_disc(lx, ly, 2)
            bmap.markers.append(Marker("gag", gid, lx, ly, glab, {"world": (wx, wy)}))

        # --------------------------------------------------------------
        # 3. ISSUE #2 FIX (PART A): MEANDERING BURNABLE BRIAR HEDGEROWS (B)
        #    Partitions former big open lawns into cozy Fire-Dominant glades!
        # --------------------------------------------------------------
        hedgerows = [
            [(162, 648), (176, 658), (192, 652), (206, 660)],   # SE lawn partition 1
            [(164, 672), (182, 678), (198, 670)],               # SE lawn partition 2
            [(56, 522), (66, 532), (62, 544)],                  # NW glade partition
            [(64, 578), (74, 592), (66, 606)],                  # West-central glade partition
            [(104, 576), (118, 584), (132, 578)],               # Central glade south of UW-1
            [(88, 652), (100, 662), (94, 676)],                 # South glade partition
            [(198, 516), (212, 526), (220, 518)],               # NE Aqueduct glade partition
        ]
        for h_pts in hedgerows:
            self._stamp_briar_hedgerow(bmap, h_pts)

        # Reserve 16 Lost Bead glades before packing overlapping forest canopies
        bead_types = [
            "Pebble Ring [Rock]",
            "Unlit Lamp [Fire]",
            "Jammed Vane [Wind]",
            "Tin Bottlecap [Magnet]",
            "Lily Gap [Ice]",
            "Acorn Stump [Bomb]",
        ]
        existing_pts = [(m.x, m.y) for m in bmap.markers if bmap.biome_owner[m.y][m.x] == "brambles"]
        bead_count = 0
        for _attempt in range(3500):
            if bead_count >= 16:
                break
            lx = self.rng.randint(12, 230)
            ly = self.rng.randint(14, self.h - 14)
            if bmap.biome_owner[ly][lx] != "brambles":
                continue
            if bmap.get(lx, ly) not in WALKABLE_GROUND or self.protected[ly][lx]:
                continue
            if any(math.hypot(lx - px, ly - py) < 23.0 for px, py in existing_pts):
                continue
            if any(bmap.in_bounds(lx + dx, ly + dy) and bmap.get(lx + dx, ly + dy) == COBBLESTONE for dy in range(-6, 7) for dx in range(-6, 7)):
                continue
            btype = bead_types[bead_count % len(bead_types)]
            bid = f"B{bead_count + 1:02d}"
            self.paint_disc(bmap, lx, ly, 2.2, GRASS, protect_r=3)
            bmap.markers.append(Marker("bead", bid, lx, ly, btype, {"world": bmap.to_world(lx, ly)}))
            existing_pts.append((lx, ly))
            bead_count += 1

        # --------------------------------------------------------------
        # 4. ISSUE #3 FIX: STAGGERED OVERLAPPING CANOPY FORESTS (ZERO ORCHARD GRID!)
        #    3-tile hexagonal stagger + jitter + mixed 4x4 Oaks, 3x3 Hazel/Olive & 2x2 Berry Thickets!
        # --------------------------------------------------------------
        trunk_taken = [[False for _ in range(self.w)] for _ in range(self.h)]
        for t in bmap.trees:
            for dy in range(t.size):
                for dx in range(t.size):
                    if bmap.in_bounds(t.x + dx, t.y + dy):
                        trunk_taken[t.y + dy][t.x + dx] = True

        candidates: list[tuple[float, int, int, int, int]] = []
        row_idx = 0
        for gy in range(6, self.h - 8, 3):
            hex_shift = 2 if (row_idx & 1) else 0
            row_idx += 1
            for gx in range(6 + hex_shift, self.w - 8, 3):
                lx = gx + self.rng.choice((-1, 0, 0, 1))
                ly = gy + self.rng.choice((-1, 0, 0, 1))
                if not bmap.in_bounds(lx + 4, ly + 4):
                    continue
                owner = bmap.biome_owner[ly][lx]
                if owner not in ("brambles", "shore"):
                    continue
                wx, wy = bmap.to_world(lx, ly)
                # Multi-frequency woodland density mask (macro groves + smaller copses inside clearings!)
                macro = fbm2(wx * 0.042, wy * 0.042, self.seed + 707, octaves=3)
                copse = fbm2(wx * 0.11, wy * 0.11, self.seed + 919, octaves=2)
                score = 0.72 * macro + 0.28 * copse + self.rng.uniform(-0.04, 0.04)

                thresh = (1.0 - self.forest_density) if owner == "brambles" else 0.62
                if score > thresh:
                    # Deep grove interior -> 4x4 Ancient Oak; mid-grove -> 3x3 Maple/Rowan; fringe -> 2x2 Berry Thicket!
                    excess = score - thresh
                    if excess > 0.11:
                        tsize = 4
                    elif excess > 0.04:
                        tsize = 3
                    else:
                        tsize = 2
                    variant = 0 if (fbm2(wx * 0.09, wy * 0.09, self.seed + 123) < 0.56) else (1 if self.rng.random() < 0.62 else 2)
                    candidates.append((score, lx, ly, tsize, variant))

        candidates.sort(reverse=True)
        max_trees = 2400
        placed = 0
        for _, lx, ly, tsize, variant in candidates:
            if placed >= max_trees:
                break
            # Check full crown doesn't intrude on protected roads/lasers/courtyards, while allowing 1-tile canopy overlap with neighbor trees!
            can_place = True
            for dy in range(tsize):
                for dx in range(tsize):
                    nx, ny = lx + dx, ly + dy
                    if not bmap.in_bounds(nx, ny) or self.protected[ny][nx]:
                        can_place = False
                        break
                    if bmap.get(nx, ny) not in (GRASS, FERN, FLOWER, TREE_SOLID):
                        can_place = False
                        break
                if not can_place:
                    break
            if not can_place:
                continue

            # Inner trunk core must not collide with another tree's trunk core (allows lush 1-tile canopy overlap!)
            c0 = 1 if tsize >= 3 else 0
            c1 = (tsize - 1) if tsize >= 4 else (2 if tsize == 3 else 2)
            if any(trunk_taken[ly + dy][lx + dx] for dy in range(c0, c1) for dx in range(c0, c1)):
                continue

            for dy in range(c0, c1):
                for dx in range(c0, c1):
                    trunk_taken[ly + dy][lx + dx] = True
                    bmap.set(lx + dx, ly + dy, TREE_SOLID)
            bmap.trees.append(CanopyTree(lx, ly, tsize, variant))
            placed += 1

        # Y-sort all trees top-to-bottom so overlapping canopies layer with authentic 2D depth!
        bmap.trees.sort(key=lambda t: (t.y + t.size, t.x))

        # --------------------------------------------------------------
        # 5. ISSUE #2 FIX (PART B): WOODLAND GROUND TEXTURE & MICRO-PROPS
        #    Ferns, Wildflower Clover, Fringe Shrubs, Mossy Boulders & Fallen Hollow Logs!
        # --------------------------------------------------------------
        for ly in range(6, self.h - 6):
            for lx in range(6, self.w - 6):
                if bmap.get(lx, ly) != GRASS:
                    continue
                owner = bmap.biome_owner[ly][lx]
                if owner not in ("brambles", "shore"):
                    continue
                wx, wy = bmap.to_world(lx, ly)
                g_noise = fbm2(wx * 0.13, wy * 0.13, self.seed + 555, octaves=2)
                f_noise = fbm2(wx * 0.17, wy * 0.17, self.seed + 888, octaves=2)

                if g_noise > 0.60:
                    bmap.set(lx, ly, FERN)
                elif f_noise > 0.66:
                    bmap.set(lx, ly, FLOWER)

                # Scatter occasional 1x1 shrubs, mossy boulders & 2-tile fallen logs on unprotected glade edges!
                if not self.protected[ly][lx] and owner == "brambles":
                    r_roll = self.rng.random()
                    if r_roll < 0.022:
                        bmap.set(lx, ly, SHRUB)
                    elif r_roll < 0.029:
                        bmap.set(lx, ly, BOULDER)
                    elif r_roll < 0.034 and bmap.in_bounds(lx + 1, ly) and bmap.get(lx + 1, ly) in WALKABLE_GROUND and not self.protected[ly][lx + 1]:
                        bmap.set(lx, ly, FALLEN_LOG)
                        bmap.set(lx + 1, ly, FALLEN_LOG)
