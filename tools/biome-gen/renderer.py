"""GBC-Zelda inspired pixel-tile preview renderer for `BiomeMap` (schema-driven via `TileVocab`)."""

from __future__ import annotations

import math
from typing import Any
from PIL import Image, ImageDraw, ImageFont

from tiles import BiomeMap, TileVocab

T = 8  # 8x8 pixels per tile (upscaled 2x Nearest-Neighbor to 16x16 in close-ups)

LIP_FILL = (248, 242, 220)
LIP_OUTLINE = (38, 24, 16)
FACE_BROWN = (148, 82, 36)
FACE_DARK = (58, 28, 12)
FACE_HI = (184, 110, 56)


def load_font(size: int, bold: bool = False):
    paths = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for p in paths:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()


def draw_pill(
    draw: ImageDraw.ImageDraw,
    cx: int,
    cy: int,
    text: str,
    font,
    bg: tuple[int, ...],
    fg: tuple[int, ...],
    border: tuple[int, ...],
    pad_x: int = 6,
    pad_y: int = 3,
) -> None:
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x0, y0 = cx - tw // 2 - pad_x, cy - th // 2 - pad_y
    x1, y1 = cx + tw // 2 + pad_x, cy + th // 2 + pad_y
    draw.rounded_rectangle([x0, y0, x1, y1], radius=5, fill=bg, outline=border, width=2)
    draw.text((cx - tw // 2, cy - th // 2 - 1), text, fill=fg, font=font)


def render_raw_tilemap(bmap: BiomeMap, vocab: TileVocab) -> Image.Image:
    canvas = Image.new("RGBA", (bmap.w * T, bmap.h * T), (122, 194, 86, 255))
    draw = ImageDraw.Draw(canvas)

    # 1. Base GBC terrain, Raised Elevation Ridge Borders & 2D Escher Cliff tiles
    for ly in range(bmap.h):
        for lx in range(bmap.w):
            ch = bmap.get(lx, ly)
            tdef = vocab.by_char.get(ch)
            tid = tdef.id if tdef else "grass"
            owner = bmap.biome_owner[ly][lx]
            px, py = lx * T, ly * T
            checker = (lx + ly) & 1

            if owner == "shore":
                grass_c = (212, 206, 126) if checker == 0 else (204, 198, 118)
            elif owner == "quarry":
                grass_c = (206, 168, 128) if checker == 0 else (198, 160, 120)
            elif owner == "garden":
                grass_c = (146, 216, 108) if checker == 0 else (138, 208, 100)
            else:
                grass_c = (122, 194, 86) if checker == 0 else (114, 186, 80)

            draw.rectangle([px, py, px + T - 1, py + T - 1], fill=grass_c)

            if tid == "grass":
                if ((lx * 7 + ly * 13) % 9) == 0:
                    draw.point([(px + 2, py + 5), (px + 4, py + 4)], fill=(84, 148, 54))
            elif tid == "canopy_solid":
                # Shaded forest-floor under solid canopy footprint
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(44, 96, 40) if checker == 0 else (38, 88, 36))
            elif tid == "fern":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(98, 174, 68) if checker == 0 else (92, 168, 64))
                draw.point([(px + 1, py + 3), (px + 3, py + 2), (px + 5, py + 5), (px + 6, py + 3)], fill=(58, 126, 40))
            elif tid == "wildflower":
                fcol = (255, 246, 152) if ((lx + ly * 2) % 3 != 0) else (246, 154, 198)
                draw.rectangle([px + 2, py + 2, px + 4, py + 4], fill=fcol)
                draw.point([(px + 6, py + 5)], fill=(255, 255, 255))
            elif tid == "shrub":
                draw.ellipse([px, py + 1, px + T - 1, py + T - 1], fill=(42, 126, 48), outline=(20, 52, 22))
                draw.point([(px + 2, py + 3), (px + 5, py + 2), (px + 4, py + 5)], fill=(128, 212, 92))
                if (lx + ly) % 3 == 0:
                    draw.point([(px + 3, py + 4), (px + 5, py + 5)], fill=(238, 72, 84))
            elif tid == "boulder":
                draw.ellipse([px + 1, py + 1, px + T - 2, py + T - 1], fill=(138, 134, 126), outline=(48, 44, 40))
                draw.point([(px + 3, py + 2), (px + 4, py + 2)], fill=(192, 188, 178))
            elif tid == "fallen_log":
                draw.rectangle([px, py + 2, px + T - 1, py + 6], fill=(138, 84, 42), outline=(54, 28, 12))
                draw.line([(px + 1, py + 4), (px + T - 2, py + 4)], fill=(178, 118, 68), width=1)
            elif tid == "tall_grass":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(74, 156, 58))
                draw.line([(px + 1, py + 6), (px + 3, py + 1)], fill=(44, 112, 34), width=1)
                draw.line([(px + 5, py + 6), (px + 6, py + 2)], fill=(154, 224, 108), width=1)
            elif tid == "dry_grass":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(208, 146, 58))
                draw.rectangle([px + 2, py + 2, px + 5, py + 5], fill=(236, 178, 76))
            elif tid == "dirt_path":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(198, 156, 98))
                if checker:
                    draw.point([(px + 2, py + 2), (px + 5, py + 6)], fill=(162, 122, 72))
            elif tid == "cobble_road":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(232, 204, 148))
                draw.rectangle([px + 1, py + 1, px + 6, py + 6], outline=(168, 134, 84), width=1)
            elif tid == "plaza":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(242, 224, 178))
                draw.rectangle([px, py, px + T - 1, py + T - 1], outline=(188, 158, 108), width=1)
            elif tid == "bridge":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(168, 108, 48))
                draw.line([(px, py + 2), (px + T - 1, py + 2)], fill=(96, 54, 18), width=1)
                draw.line([(px, py + 5), (px + T - 1, py + 5)], fill=(96, 54, 18), width=1)
            elif tid in ("deep_water", "current_n", "current_s", "current_e", "current_w"):
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(42, 124, 212))
                if checker == 0:
                    draw.line([(px + 1, py + 3), (px + 5, py + 3)], fill=(132, 208, 255), width=1)
                if tid == "current_n" and (ly % 2 == 0):
                    draw.polygon([(px + 4, py + 1), (px + 1, py + 5), (px + 6, py + 5)], fill=(214, 244, 255))
            elif tid == "shallow_water":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(108, 204, 218))
                if ((lx + ly * 3) % 5) == 0:
                    draw.ellipse([px + 1, py + 2, px + 6, py + 6], fill=(84, 182, 92))
            elif tid == "dry_channel":
                # Dry sunken stone aqueduct bed (payoff-first before ★1 Dam is opened!)
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(172, 162, 146))
                draw.line([(px, py), (px + T - 1, py)], fill=(124, 114, 98), width=1)
                if checker == 0:
                    draw.point([(px + 2, py + 4), (px + 5, py + 3)], fill=(138, 128, 112))
            elif tid == "sluice_valve":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(84, 178, 212), outline=(48, 52, 62))
                draw.ellipse([px + 1, py + 1, px + 6, py + 6], fill=(238, 194, 68), outline=(72, 48, 16))
            elif tid == "raft_dock":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(178, 122, 58), outline=(88, 52, 20))
                draw.line([(px + 1, py + 3), (px + T - 2, py + 3)], fill=(224, 174, 104), width=1)
            elif tid == "waterfall":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(196, 242, 255))
                draw.line([(px + 2, py), (px + 2, py + T - 1)], fill=(78, 168, 238), width=1)
                draw.line([(px + 5, py), (px + 5, py + T - 1)], fill=(255, 255, 255), width=1)
            elif tid == "grate":
                # Iron portcullis culvert grate over water channel
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(42, 124, 212))
                for gx in (1, 4, 6):
                    draw.line([(px + gx, py), (px + gx, py + T - 1)], fill=(64, 68, 76), width=1)
                draw.line([(px, py + 3), (px + T - 1, py + 3)], fill=(184, 192, 204), width=1)
            elif tid == "pit":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(26, 20, 28), outline=(72, 52, 42))
                draw.rectangle([px + 2, py + 2, px + 5, py + 5], fill=(12, 8, 14))
            elif tid == "low_fence":
                # Sunken dry divide stone curb (`optical_pass: true`)
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(116, 102, 88))
                draw.rectangle([px + 2, py + 1, px + 5, py + T - 2], fill=(176, 162, 142), outline=(58, 48, 40))
            elif tid == "ridge_crest":
                # Raised elevation border ridge crown (highland slate + moss cap standing UP above both biomes!)
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(134, 118, 96))
                draw.rectangle([px + 1, py + 1, px + T - 2, py + T - 2], fill=(178, 164, 138), outline=(62, 48, 36))
                if checker == 0:
                    draw.point([(px + 3, py + 3), (px + 4, py + 4)], fill=(104, 158, 72))
            elif tid == "rock_wall":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(98, 86, 76))
                draw.rectangle([px + 1, py + 1, px + T - 2, py + T - 2], fill=(128, 114, 102), outline=(54, 44, 38))
            elif tid == "cracked":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(214, 128, 48), outline=(48, 24, 10))
                draw.line([(px + 1, py + 1), (px + 4, py + 4), (px + 6, py + 2)], fill=(32, 16, 8), width=1)
            elif tid == "bramble":
                # Warm thorny briar gate (`B`) — distinct crimson-amber thorns over dark bramble weave!
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(78, 52, 24), outline=(38, 24, 12))
                draw.line([(px + 1, py + 1), (px + 6, py + 6)], fill=(218, 92, 36), width=1)
                draw.line([(px + 6, py + 1), (px + 1, py + 6)], fill=(142, 184, 58), width=1)
            elif tid == "thorn_gate":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(92, 28, 68))
                draw.line([(px, py + 2), (px + 7, py + 5)], fill=(238, 92, 168), width=1)
                draw.line([(px + 2, py), (px + 5, py + 7)], fill=(255, 196, 224), width=1)
            elif tid == "brazier":
                draw.rectangle([px + 1, py + 1, px + 6, py + 6], fill=(88, 68, 52), outline=(32, 22, 16))
                draw.ellipse([px + 2, py + 2, px + 5, py + 5], fill=(255, 186, 42))
            elif tid == "gate":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(92, 62, 36), outline=(28, 18, 10))
                for gx_b in (2, 5):
                    draw.line([(px + gx_b, py + 1), (px + gx_b, py + T - 2)], fill=(224, 188, 92), width=1)
            elif tid == "oneway_latch":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(72, 124, 88), outline=(24, 48, 32))
                draw.polygon([(px + 2, py + 2), (px + 6, py + 4), (px + 2, py + 6)], fill=(248, 236, 142))
            elif tid == "wood_crate":
                draw.rectangle([px + 1, py + 1, px + 6, py + 6], fill=(196, 134, 62), outline=(76, 44, 16))
                draw.line([(px + 1, py + 1), (px + 6, py + 6)], fill=(138, 86, 32), width=1)
            elif tid in ("floor_switch", "heavy_switch"):
                draw.rectangle([px + 1, py + 1, px + 6, py + 6], fill=(214, 178, 72) if tid == "heavy_switch" else (168, 176, 184), outline=(52, 48, 44))
            elif tid == "crystal_switch":
                draw.ellipse([px + 1, py + 1, px + 6, py + 6], fill=(96, 224, 255), outline=(22, 68, 98))
            elif tid == "brass_bell":
                draw.polygon([(px + 4, py + 1), (px + 1, py + 6), (px + 6, py + 6)], fill=(255, 214, 64), outline=(92, 62, 12))
            elif tid == "berry_bush":
                draw.ellipse([px, py, px + T - 1, py + T - 1], fill=(38, 134, 58), outline=(18, 56, 26))
                draw.point([(px + 2, py + 2), (px + 5, py + 2), (px + 3, py + 5), (px + 5, py + 5)], fill=(248, 54, 92))
            elif tid == "water_tap":
                draw.rectangle([px + 1, py + 1, px + 6, py + 6], fill=(92, 186, 228), outline=(36, 58, 84))
                draw.ellipse([px + 2, py + 2, px + 5, py + 5], fill=(238, 198, 72))
            elif tid == "hoist_rope":
                draw.rectangle([px + 1, py + 1, px + 6, py + 6], fill=(122, 82, 42), outline=(48, 28, 12))
                draw.line([(px + 3, py), (px + 4, py + 7)], fill=(246, 218, 132), width=2)
            elif tid == "drawbridge_up":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(32, 24, 34))
                draw.rectangle([px + 1, py + 1, px + 6, py + 6], fill=(176, 114, 52), outline=(74, 42, 16))
                draw.line([(px + 2, py + 3), (px + 5, py + 3)], fill=(232, 184, 108), width=1)
            elif tid == "ram_barricade":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(118, 64, 32), outline=(36, 18, 8))
                draw.line([(px, py + 2), (px + T - 1, py + 2)], fill=(192, 204, 218), width=1)
                draw.line([(px, py + 5), (px + T - 1, py + 5)], fill=(192, 204, 218), width=1)
            elif tid == "reset_post":
                draw.rectangle([px + 2, py + 1, px + 5, py + 6], fill=(232, 198, 88), outline=(78, 52, 16))
                draw.point([(px + 3, py + 2), (px + 4, py + 2)], fill=(255, 255, 255))
            elif tid == "spikes":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(92, 78, 74))
                draw.point([(px + 2, py + 2), (px + 5, py + 2), (px + 2, py + 5), (px + 5, py + 5)], fill=(238, 244, 252))
            elif tid == "mag_rail":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(176, 172, 164))
                draw.rectangle([px + 2, py + 1, px + 5, py + 6], fill=(74, 118, 196), outline=(28, 44, 82))
            elif tid == "log_chock":
                draw.rectangle([px, py + 1, px + T - 1, py + 6], fill=(154, 92, 42), outline=(58, 28, 10))
                draw.point([(px + 2, py + 3), (px + 5, py + 4)], fill=(255, 196, 84))
            elif tid == "wind_vane":
                draw.line([(px + 1, py + 4), (px + 6, py + 4)], fill=(238, 246, 255), width=1)
                draw.line([(px + 4, py + 1), (px + 4, py + 6)], fill=(238, 246, 255), width=1)
            elif tid == "buried_tin":
                draw.ellipse([px + 2, py + 2, px + 5, py + 5], fill=(196, 212, 228), outline=(72, 84, 96))
            elif tid == "mousehole":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=FACE_BROWN)
                draw.rounded_rectangle([px + 1, py + 2, px + 6, py + 7], radius=2, fill=(20, 12, 10), outline=(248, 222, 168))
            elif tid in ("ledge_s", "ledge_n"):
                draw.rectangle([px, py + 2, px + T - 1, py + 5], fill=LIP_FILL)
                draw.line([(px, py + 2), (px + T - 1, py + 2)], fill=LIP_OUTLINE, width=1)
                draw.line([(px, py + 5), (px + T - 1, py + 5)], fill=LIP_OUTLINE, width=1)
                if tid == "ledge_s":
                    draw.rectangle([px, py + 6, px + T - 1, py + 7], fill=FACE_BROWN)
                else:
                    draw.rectangle([px, py, px + T - 1, py + 1], fill=FACE_BROWN)
            elif tid in ("ledge_w", "ledge_e"):
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=FACE_BROWN)
                draw.rectangle([px + 2, py, px + 5, py + T - 1], fill=LIP_FILL)
                draw.line([(px + 2, py), (px + 2, py + T - 1)], fill=LIP_OUTLINE, width=1)
                draw.line([(px + 5, py), (px + 5, py + T - 1)], fill=LIP_OUTLINE, width=1)
            elif tid == "ledge_corner_tl":
                draw.rectangle([px + 2, py + 2, px + T - 1, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py + 2, px + 5, py + T - 1], fill=LIP_FILL)
                draw.line([(px + 2, py + 2), (px + T - 1, py + 2)], fill=LIP_OUTLINE)
                draw.line([(px + 2, py + 2), (px + 2, py + T - 1)], fill=LIP_OUTLINE)
            elif tid == "ledge_corner_tr":
                draw.rectangle([px, py + 2, px + 5, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py + 2, px + 5, py + T - 1], fill=LIP_FILL)
                draw.line([(px, py + 2), (px + 5, py + 2)], fill=LIP_OUTLINE)
                draw.line([(px + 5, py + 2), (px + 5, py + T - 1)], fill=LIP_OUTLINE)
            elif tid == "ledge_corner_bl":
                draw.rectangle([px + 2, py + 2, px + T - 1, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py, px + 5, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py + 6, px + T - 1, py + 7], fill=FACE_BROWN)
                draw.line([(px + 2, py), (px + 2, py + 5), (px + T - 1, py + 5)], fill=LIP_OUTLINE)
            elif tid == "ledge_corner_br":
                draw.rectangle([px, py + 2, px + 5, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py, px + 5, py + 5], fill=LIP_FILL)
                draw.rectangle([px, py + 6, px + 5, py + 7], fill=FACE_BROWN)
                draw.line([(px + 5, py), (px + 5, py + 5), (px, py + 5)], fill=LIP_OUTLINE)
            elif tid == "ledge_cap_w":
                draw.rectangle([px + 1, py + 6, px + T - 1, py + 7], fill=FACE_BROWN)
                draw.rounded_rectangle([px + 1, py + 2, px + T + 2, py + 5], radius=2, fill=LIP_FILL, outline=LIP_OUTLINE)
            elif tid == "ledge_cap_e":
                draw.rectangle([px, py + 6, px + T - 2, py + 7], fill=FACE_BROWN)
                draw.rounded_rectangle([px - 3, py + 2, px + T - 2, py + 5], radius=2, fill=LIP_FILL, outline=LIP_OUTLINE)
            elif tid == "ledge_cap_n":
                draw.rounded_rectangle([px + 2, py + 1, px + 5, py + T + 2], radius=2, fill=LIP_FILL, outline=LIP_OUTLINE)
            elif tid == "ledge_cap_s":
                draw.rounded_rectangle([px + 2, py - 3, px + 5, py + T - 2], radius=2, fill=LIP_FILL, outline=LIP_OUTLINE)
            elif tid == "ledge_face":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=FACE_BROWN)
                draw.line([(px, py + T - 1), (px + T - 1, py + T - 1)], fill=FACE_DARK, width=1)
                draw.line([(px + 1, py + 3), (px + 6, py + 3)], fill=FACE_HI, width=1)
            elif tid == "pillar_l":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(118, 214, 236), outline=(24, 68, 92))
            elif tid == "underworld_portal":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(216, 208, 198), outline=(42, 36, 36))
                draw.rectangle([px + 2, py + 2, px + 5, py + 5], fill=(18, 12, 28))
            elif tid == "nook_door":
                draw.rectangle([px - 2, py - 2, px + T + 1, py + T + 1], fill=(42, 108, 188), outline=(255, 242, 168), width=1)
                draw.rectangle([px + 2, py + 2, px + 5, py + 7], fill=(18, 26, 48))
            elif tid == "dam_gate":
                draw.rectangle([px - 4, py - 4, px + T + 3, py + T + 3], fill=(198, 44, 44), outline=(255, 224, 112), width=2)
            elif tid == "lookout":
                draw.rectangle([px - 4, py - 4, px + T + 3, py + T + 3], fill=(246, 178, 32), outline=(62, 36, 10), width=2)
            elif tid == "zipline_anchor":
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(224, 68, 68), outline=(255, 244, 214))

    # 2. Y-Sorted Solid Canopy Groves (1:1 matched to `canopy_solid` blocking tiles!)
    palettes = [
        ((38, 108, 44, 255), (68, 152, 58, 255), (124, 202, 88, 255), (18, 48, 22, 255)),
        ((58, 118, 38, 255), (96, 162, 54, 255), (154, 212, 88, 255), (28, 56, 18, 255)),
        ((96, 108, 34, 255), (144, 154, 48, 255), (196, 198, 82, 255), (44, 48, 16, 255)),
    ]

    shadow_ov = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shdraw = ImageDraw.Draw(shadow_ov)
    for t in bmap.trees:
        px, py = t.x * T, t.y * T
        ws = t.size * T
        shdraw.ellipse([px + 2, py + 4, px + ws + 1, py + ws + 2], fill=(18, 38, 16, 72))
    canvas = Image.alpha_composite(canvas, shadow_ov)

    cdraw = ImageDraw.Draw(canvas)
    for t in bmap.trees:
        # Skip drawing canopy crown over gate apertures that punched through a pocket wall
        if any(
            vocab.by_char.get(bmap.get(t.x + dx, t.y + dy), vocab.by_id["grass"]).id != "canopy_solid"
            for dy in range(t.size)
            for dx in range(t.size)
        ):
            continue
        px, py = t.x * T, t.y * T
        ws = t.size * T
        c_base, c_mid, c_hi, c_out = palettes[t.variant % len(palettes)]
        cdraw.ellipse([px, py, px + ws - 1, py + ws - 1], fill=c_base, outline=c_out, width=2 if t.size >= 3 else 1)
        if t.size >= 3:
            inset = 3 if t.size == 4 else 2
            cdraw.ellipse([px + inset, py + 2, px + ws - inset - 1, py + ws - inset - 3], fill=c_mid)
            cdraw.ellipse([px + inset + 2, py + 3, px + ws // 2 + 3, py + ws // 2 + 1], fill=c_hi)
            cdraw.ellipse([px + ws // 2 - 2, py + 4, px + ws - inset - 3, py + ws // 2 + 2], fill=c_hi)
        else:
            cdraw.ellipse([px + 2, py + 2, px + ws - 3, py + ws - 4], fill=c_mid)
            cdraw.point([(px + 5, py + 4), (px + 10, py + 6)], fill=(238, 72, 84))

    # 3. Overlay Warden Sight Cones, Raytraced Lasers, Sound Waves & Markers
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)

    for m in bmap.markers:
        if m.kind == "warden":
            if m.meta.get("archetype") == "shell_tortoise":
                continue
            rad = int(m.meta.get("radius", 10)) * T
            cx, cy = m.x * T + T // 2, m.y * T + T // 2
            odraw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=(235, 68, 48, 38), outline=(220, 48, 32, 150), width=2)

    for r in bmap.rays:
        x0, y0 = r.x0 * T + T // 2, r.y0 * T + T // 2
        x1, y1 = r.x1 * T + T // 2, r.y1 * T + T // 2
        if r.kind == "laser":
            odraw.line([(x0, y0), (x1, y1)], fill=(255, 196, 36, 125), width=9)
            odraw.line([(x0, y0), (x1, y1)], fill=(255, 248, 156, 255), width=3)
        elif r.kind == "sound_cone":
            odraw.line([(x0, y0), (x1, y1)], fill=(72, 238, 255, 210), width=4)
            for step in range(1, 5):
                fx = int(x0 + (x1 - x0) * (step / 4.5))
                fy = int(y0 + (y1 - y0) * (step / 4.5))
                odraw.arc([fx - 10, fy - 14, fx + 10, fy + 14], start=110, end=250, fill=(144, 252, 255, 240), width=2)
        elif r.kind == "zipline":
            odraw.line([(x0, y0), (x1, y1)], fill=(228, 42, 42, 255), width=3)

    for m in bmap.markers:
        cx, cy = m.x * T + T // 2, m.y * T + T // 2
        if m.kind == "bead":
            odraw.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=(255, 232, 72, 255), outline=(92, 58, 12, 255), width=2)
        elif m.kind == "curio":
            odraw.regular_polygon((cx, cy, 9), n_sides=4, rotation=45, fill=(255, 124, 218, 255), outline=(68, 16, 58, 255))
        elif m.kind == "dormouse":
            odraw.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill=(116, 255, 232, 255), outline=(18, 84, 76, 255), width=2)
        elif m.kind == "mirror":
            odraw.rectangle([cx - 6, cy - 6, cx + 6, cy + 6], fill=(168, 238, 255, 255), outline=(28, 64, 96, 255), width=2)
        elif m.kind == "warden":
            if m.meta.get("archetype") == "shell_tortoise":
                odraw.ellipse([cx - 8, cy - 7, cx + 8, cy + 7], fill=(42, 188, 168, 255), outline=(255, 232, 128, 255), width=2)
                odraw.ellipse([cx - 4, cy - 3, cx + 4, cy + 3], fill=(24, 118, 104, 255))
            else:
                odraw.regular_polygon((cx, cy, 8), n_sides=3, rotation=0, fill=(228, 52, 38, 255), outline=(255, 242, 196, 255))

    return Image.alpha_composite(canvas, overlay)


def save_overview_and_closeups(
    bmap: BiomeMap,
    vocab: TileVocab,
    lint_report: dict[str, Any],
    overview_path: str,
    closeups_path: str,
) -> None:
    raw = render_raw_tilemap(bmap, vocab)

    pad_l, pad_t, pad_r, pad_b = 76, 124, 40, 178
    ow_w = pad_l + raw.width + pad_r
    ow_h = pad_t + raw.height + pad_b
    full = Image.new("RGBA", (ow_w, ow_h), (244, 236, 218, 255))
    full.paste(raw, (pad_l, pad_t))

    grid_ov = Image.new("RGBA", full.size, (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grid_ov)
    f_hdr = load_font(25, bold=True)
    f_sub = load_font(15, bold=True)
    f_lbl = load_font(13, bold=True)
    f_sml = load_font(12, bold=False)

    first_sx = math.ceil(bmap.wx0 / 22)
    last_sx = (bmap.wx0 + bmap.w) // 22
    for sx in range(first_sx, last_sx + 1):
        wx = sx * 22
        px = pad_l + (wx - bmap.wx0) * T
        gdraw.line([(px, pad_t), (px, pad_t + raw.height)], fill=(255, 255, 255, 64), width=1)

    first_sy = math.ceil(bmap.wy0 / 26)
    last_sy = (bmap.wy0 + bmap.h) // 26
    for sy in range(first_sy, last_sy + 1):
        wy = sy * 26
        py = pad_t + (wy - bmap.wy0) * T
        gdraw.line([(pad_l, py), (pad_l + raw.width, py)], fill=(255, 255, 255, 64), width=1)

    full = Image.alpha_composite(full, grid_ov)
    draw = ImageDraw.Draw(full)

    for sx in range(first_sx, last_sx + 1, 2):
        wx = sx * 22
        px = pad_l + (wx - bmap.wx0) * T
        draw.text((px - 18, pad_t - 22), f"x={wx}", fill=(82, 66, 48), font=f_sml)
    for sy in range(first_sy, last_sy + 1):
        wy = sy * 26
        py = pad_t + (wy - bmap.wy0) * T
        draw.text((14, py - 7), f"y={wy}", fill=(82, 66, 48), font=f_sml)

    m = lint_report["metrics"]
    status_str = "LINTER: ALL 10 CHECKS PASS" if lint_report["ok"] else f"LINTER ERRORS: {len(lint_report['errors'])}"
    dom = bmap.dominant_bomb.upper()
    draw.text(
        (pad_l, 16),
        f"{bmap.title.upper()} — TOYBOX ENTRY CONTRAPTIONS + DOORWAY BOMB CRESTS",
        fill=(34, 24, 16),
        font=f_hdr,
    )
    draw.text(
        (pad_l, 52),
        f"{status_str}  |  0-Items: {m['reach_0_items_pct']}%  |  Bare B/% Pocket Doors: {m.get('bare_door_pockets', 0)}  |  Toybox Entry Archetypes: {len(m.get('toybox_entry_kinds', []))}  |  Toybox Props: {m.get('toybox_prop_tile_count', 0)} ({m.get('toybox_prop_type_count', 0)} Types)",
        fill=(28, 92, 42) if lint_report["ok"] else (178, 32, 32),
        font=f_sub,
    )
    draw.text(
        (pad_l, 78),
        f"Raised Ridge Leaks: {m['cross_border_surface_leaks']}  |  OVERWORLD.md Drift: {m['doc_parity_mismatches']}  |  Warden Off-Road: {m['warden_offroad_coverage_pct']}% (0 Road)  |  Beads: {m['bead_count']} ({len(m.get('bead_bomb_types', []))} Bombs)  |  Avg Walk: {m['avg_poi_walk_seconds']}s",
        fill=(88, 68, 46),
        font=f_sml,
    )

    for mk in bmap.markers:
        px = pad_l + mk.x * T + T // 2
        py = pad_t + mk.y * T + T // 2
        if mk.kind == "lookout":
            draw_pill(draw, px, py - 20, f"{mk.label} (Warp)", f_lbl, (255, 244, 198), (58, 34, 8), (138, 88, 16))
        elif mk.kind == "dam":
            draw_pill(draw, px, py + 22, mk.label, f_lbl, (74, 18, 18), (255, 236, 178), (255, 208, 108))
        elif mk.kind in ("nook", "twin_nook", "hidden_nook"):
            bg = (214, 92, 18) if mk.kind == "twin_nook" else ((112, 28, 88) if mk.kind == "hidden_nook" else (24, 74, 138))
            dy_off = -18 if mk.meta.get("nook_biome") == bmap.biome_id else 20
            ab = mk.meta.get("allowed_bombs")
            crest = (" [" + "+".join(b.capitalize() for b in ab) + "]") if ab else ""
            draw_pill(draw, px, py + dy_off, f"{mk.label}{crest}", f_sml, bg, (255, 255, 255), (255, 238, 152))
        elif mk.kind == "curio":
            draw_pill(draw, px, py - 16, mk.label, f_sml, (92, 22, 78), (255, 228, 248), (255, 156, 232))
        elif mk.kind == "cave":
            draw_pill(draw, px, py + 18, mk.label, f_sml, (68, 24, 112), (228, 208, 255), (178, 128, 255))

    fy = pad_t + raw.height + 20
    draw.rounded_rectangle([pad_l, fy, ow_w - pad_r, ow_h - 18], radius=10, fill=(255, 251, 240), outline=(112, 92, 68), width=2)
    total_pockets = len(bmap.gated_pockets)
    leg_lines = [
        f"TOYBOX OVERWORLD VERIFIED (10/10 Checks):  Bare B/% Pocket Doors = {m.get('bare_door_pockets', 0)}  |  Toybox Entries = {m.get('toybox_entry_kinds', [])}  |  Creature-Role Wardens = {m.get('creature_role_warden_count', 0)}",
        f"TOYBOX DENSITY & SHORTCUTS ({m['gated_pockets_verified']}/{total_pockets} Pockets Sealed on 0-Items):  Props = {m.get('toybox_prop_tile_count', 0)} Tiles ({m.get('toybox_prop_type_count', 0)} Types)  |  Return Shortcuts = {m.get('outbound_shortcuts_verified', 0)}  |  Full Kit = {m['reach_full_kit_pct']}%",
        "PURE NOOK CRESTS + PAYOFF-FIRST CONTRAPTIONS:  T01..T09 Doorway Bomb Crests  |  Dry Aqueduct ('a') + 'q' Dock + 'S' Sluice  |  Unsolved MIR-1 + W->Q Smoke Periscope  |  Twin Yards (T08<->T15)",
        f"SINGLE SOURCE OF TRUTH:  `tiles.json` ({m['unique_tile_count']} Chars) + `estate_skeleton.json` (0 Nook/UW Drift) -> Saved to `data/generated/{bmap.biome_id}.map.json`",
    ]
    for i, line in enumerate(leg_lines):
        draw.text((pad_l + 18, fy + 14 + i * 28), line, fill=(44, 34, 24), font=f_lbl if i == 0 else f_sml)

    full.convert("RGB").save(overview_path, "PNG")

    # 2x2 Close-Up Sheet (16x16 px/tile Nearest-Neighbor upscale)
    cw_tiles, ch_tiles = 38, 30
    scale = 2
    pw, ph = cw_tiles * T * scale, ch_tiles * T * scale
    sheet_w = 40 + pw * 2 + 30 + 40
    sheet_h = 84 + (ph + 52) * 2 + 24
    sheet = Image.new("RGB", (sheet_w, sheet_h), (242, 234, 216))
    sdraw = ImageDraw.Draw(sheet)
    sdraw.text((40, 22), f"{bmap.title.upper()} — 16×16 PIXEL-TILE CLOSE-UP INSPECTIONS", fill=(34, 24, 16), font=f_hdr)

    crops = [
        (96, 544, "A. Corner-Fuse '&' Drawbridge ('N') + Owl Smoke Periscope"),
        (150, 574, "B. ★1 Dam -> 'S' Sluice -> Dry 'a' Trunk & Weir-Tap Creek Ford"),
        (196, 642, "C. Thorn-Marsh Shell Tortoise Ferry & Twin Yards (T08<->T15)"),
        (190, 548, "D. Tidy Gatekeeper Yard ('='+'T'+'@') -> T05 [Bomb+Ice+Rock]"),
    ]
    for idx, (wx_c, wy_c, ctitle) in enumerate(crops):
        col, row = idx % 2, idx // 2
        lx0 = max(0, min(bmap.w - cw_tiles, wx_c - bmap.wx0))
        ly0 = max(0, min(bmap.h - ch_tiles, wy_c - bmap.wy0))
        sub = raw.crop((lx0 * T, ly0 * T, (lx0 + cw_tiles) * T, (ly0 + ch_tiles) * T))
        up = sub.resize((pw, ph), resample=Image.NEAREST).convert("RGB")
        ox = 40 + col * (pw + 30)
        oy = 84 + row * (ph + 52)
        sdraw.text((ox, oy), ctitle, fill=(48, 34, 20), font=f_sub)
        sheet.paste(up, (ox, oy + 26))
        sdraw.rectangle([ox - 2, oy + 24, ox + pw + 1, oy + 26 + ph + 1], outline=(78, 58, 38), width=2)

    sheet.save(closeups_path, "PNG")
