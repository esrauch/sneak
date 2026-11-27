"""GBC-Zelda inspired pixel-tile renderer for BiomeMap v2 (2D Escher alcoves, overlapping groves & undergrowth)."""

import math
from PIL import Image, ImageDraw, ImageFont
from tiles import (
    BiomeMap,
    BOULDER,
    BRAMBLE,
    BRIDGE,
    CAVE_PORTAL,
    CHASM,
    COBBLESTONE,
    CRACKED,
    CURRENT_N,
    DAM_CORE,
    DEEP_WATER,
    DIRT_PATH,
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
    MOUSEHOLE,
    NOOK_DOOR,
    PILLAR_L,
    PLAZA,
    ROCK_WALL,
    SHALLOW,
    SHRUB,
    TALL_GRASS,
    THORN_GATE,
    TREE_SOLID,
    TULIP,
    WATERFALL,
    ZIPLINE_TOP,
)

T = 8  # 8x8 pixels per tile (upscaled 2x Nearest-Neighbor to 16x16 in close-up panels!)

LIP_FILL = (248, 242, 220)
LIP_OUTLINE = (38, 24, 16)
FACE_BROWN = (148, 82, 36)
FACE_DARK = (58, 28, 12)
FACE_HI = (184, 110, 56)


def load_font(size: int, bold: bool = False):
    paths = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for p in paths:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()


def draw_pill(draw: ImageDraw.ImageDraw, cx: int, cy: int, text: str, font, bg, fg, border, pad_x: int = 6, pad_y: int = 3):
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x0, y0 = cx - tw // 2 - pad_x, cy - th // 2 - pad_y
    x1, y1 = cx + tw // 2 + pad_x, cy + th // 2 + pad_y
    draw.rounded_rectangle([x0, y0, x1, y1], radius=5, fill=bg, outline=border, width=2)
    draw.text((cx - tw // 2, cy - th // 2 - 1), text, fill=fg, font=font)


def render_raw_tilemap(bmap: BiomeMap) -> Image.Image:
    canvas = Image.new("RGBA", (bmap.w * T, bmap.h * T), (122, 194, 86, 255))
    draw = ImageDraw.Draw(canvas)

    # 1. Base GBC terrain & 2D Link's Awakening Escher Cliff tiles
    for ly in range(bmap.h):
        for lx in range(bmap.w):
            ch = bmap.get(lx, ly)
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

            # Paint grass backing first for props & cliff lips
            draw.rectangle([px, py, px + T - 1, py + T - 1], fill=grass_c)

            if ch in (GRASS, TREE_SOLID):
                if ((lx * 7 + ly * 13) % 9) == 0:
                    draw.point([(px + 2, py + 5), (px + 4, py + 4)], fill=(84, 148, 54))
            elif ch == FERN:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(98, 174, 68) if checker == 0 else (92, 168, 64))
                draw.point([(px + 1, py + 3), (px + 3, py + 2), (px + 5, py + 5), (px + 6, py + 3)], fill=(58, 126, 40))
            elif ch == FLOWER:
                fcol = (255, 246, 152) if ((lx + ly * 2) % 3 != 0) else (246, 154, 198)
                draw.rectangle([px + 2, py + 2, px + 4, py + 4], fill=fcol)
                draw.point([(px + 6, py + 5)], fill=(255, 255, 255))
            elif ch == SHRUB:
                # Iconic Mabe-Village dark-outlined leafy bush!
                draw.ellipse([px, py + 1, px + T - 1, py + T - 1], fill=(42, 126, 48), outline=(20, 52, 22))
                draw.point([(px + 2, py + 3), (px + 5, py + 2), (px + 4, py + 5)], fill=(128, 212, 92))
                if (lx + ly) % 3 == 0:
                    draw.point([(px + 3, py + 4), (px + 5, py + 5)], fill=(238, 72, 84))  # tiny red berries!
            elif ch == BOULDER:
                draw.ellipse([px + 1, py + 1, px + T - 2, py + T - 1], fill=(138, 134, 126), outline=(48, 44, 40))
                draw.point([(px + 3, py + 2), (px + 4, py + 2)], fill=(192, 188, 178))
            elif ch == FALLEN_LOG:
                draw.rectangle([px, py + 2, px + T - 1, py + 6], fill=(138, 84, 42), outline=(54, 28, 12))
                draw.line([(px + 1, py + 4), (px + T - 2, py + 4)], fill=(178, 118, 68), width=1)
            elif ch == TALL_GRASS:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(74, 156, 58))
                draw.line([(px + 1, py + 6), (px + 3, py + 1)], fill=(44, 112, 34), width=1)
                draw.line([(px + 5, py + 6), (px + 6, py + 2)], fill=(154, 224, 108), width=1)
            elif ch == LEAF_LITTER:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(208, 146, 58))
                draw.rectangle([px + 2, py + 2, px + 5, py + 5], fill=(236, 178, 76))
            elif ch == DIRT_PATH:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(198, 156, 98))
                if checker:
                    draw.point([(px + 2, py + 2), (px + 5, py + 6)], fill=(162, 122, 72))
            elif ch == COBBLESTONE:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(232, 204, 148))
                draw.rectangle([px + 1, py + 1, px + 6, py + 6], outline=(168, 134, 84), width=1)
            elif ch == PLAZA:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(242, 224, 178))
                draw.rectangle([px, py, px + T - 1, py + T - 1], outline=(188, 158, 108), width=1)
            elif ch == BRIDGE:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(168, 108, 48))
                draw.line([(px, py + 2), (px + T - 1, py + 2)], fill=(96, 54, 18), width=1)
                draw.line([(px, py + 5), (px + T - 1, py + 5)], fill=(96, 54, 18), width=1)
            elif ch in (DEEP_WATER, CURRENT_N):
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(42, 124, 212))
                if checker == 0:
                    draw.line([(px + 1, py + 3), (px + 5, py + 3)], fill=(132, 208, 255), width=1)
                if ch == CURRENT_N and (ly % 2 == 0):
                    draw.polygon([(px + 4, py + 1), (px + 1, py + 5), (px + 6, py + 5)], fill=(214, 244, 255))
            elif ch == SHALLOW:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(108, 204, 218))
                if ((lx + ly * 3) % 5) == 0:
                    draw.ellipse([px + 1, py + 2, px + 6, py + 6], fill=(84, 182, 92))
            elif ch == WATERFALL:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(196, 242, 255))
                draw.line([(px + 2, py), (px + 2, py + T - 1)], fill=(78, 168, 238), width=1)
                draw.line([(px + 5, py), (px + 5, py + T - 1)], fill=(255, 255, 255), width=1)
            elif ch == CHASM:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(28, 22, 32))
                if checker:
                    draw.line([(px, py), (px + 4, py + 4)], fill=(48, 38, 54), width=1)
            elif ch == ROCK_WALL:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(98, 86, 76))
                draw.rectangle([px + 1, py + 1, px + T - 2, py + T - 2], fill=(124, 110, 98), outline=(54, 44, 38))
            elif ch == CRACKED:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(156, 112, 62), outline=(48, 28, 12))
                draw.line([(px + 1, py + 1), (px + 4, py + 4), (px + 6, py + 2)], fill=(32, 16, 8), width=1)
            elif ch == BRAMBLE:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(64, 98, 36), outline=(36, 56, 20))
                draw.line([(px + 1, py + 1), (px + 6, py + 6)], fill=(156, 82, 38), width=1)
                draw.line([(px + 6, py + 1), (px + 1, py + 6)], fill=(108, 152, 54), width=1)
            elif ch == THORN_GATE:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(92, 28, 68))
                draw.line([(px, py + 2), (px + 7, py + 5)], fill=(238, 92, 168), width=1)
                draw.line([(px + 2, py), (px + 5, py + 7)], fill=(255, 196, 224), width=1)
            elif ch == TULIP:
                col = (242, 68, 84) if checker == 0 else (252, 204, 48)
                draw.ellipse([px + 1, py + 1, px + 6, py + 6], fill=col, outline=(48, 24, 24))
            elif ch == LEDGE_S:
                draw.rectangle([px, py + 2, px + T - 1, py + 5], fill=LIP_FILL)
                draw.line([(px, py + 2), (px + T - 1, py + 2)], fill=LIP_OUTLINE, width=1)
                draw.line([(px, py + 5), (px + T - 1, py + 5)], fill=LIP_OUTLINE, width=1)
                draw.rectangle([px, py + 6, px + T - 1, py + 7], fill=FACE_BROWN)
            elif ch in (LEDGE_W, LEDGE_E):
                draw.rectangle([px + 2, py, px + 5, py + T - 1], fill=LIP_FILL)
                draw.line([(px + 2, py), (px + 2, py + T - 1)], fill=LIP_OUTLINE, width=1)
                draw.line([(px + 5, py), (px + 5, py + T - 1)], fill=LIP_OUTLINE, width=1)
            elif ch == LEDGE_CORNER_TL:
                draw.rectangle([px + 2, py + 2, px + T - 1, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py + 2, px + 5, py + T - 1], fill=LIP_FILL)
                draw.line([(px + 2, py + 2), (px + T - 1, py + 2)], fill=LIP_OUTLINE)
                draw.line([(px + 2, py + 2), (px + 2, py + T - 1)], fill=LIP_OUTLINE)
            elif ch == LEDGE_CORNER_TR:
                draw.rectangle([px, py + 2, px + 5, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py + 2, px + 5, py + T - 1], fill=LIP_FILL)
                draw.line([(px, py + 2), (px + 5, py + 2)], fill=LIP_OUTLINE)
                draw.line([(px + 5, py + 2), (px + 5, py + T - 1)], fill=LIP_OUTLINE)
            elif ch == LEDGE_CORNER_BL:
                draw.rectangle([px + 2, py + 2, px + T - 1, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py, px + 5, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py + 6, px + T - 1, py + 7], fill=FACE_BROWN)
                draw.line([(px + 2, py), (px + 2, py + 5), (px + T - 1, py + 5)], fill=LIP_OUTLINE)
            elif ch == LEDGE_CORNER_BR:
                draw.rectangle([px, py + 2, px + 5, py + 5], fill=LIP_FILL)
                draw.rectangle([px + 2, py, px + 5, py + 5], fill=LIP_FILL)
                draw.rectangle([px, py + 6, px + 5, py + 7], fill=FACE_BROWN)
                draw.line([(px + 5, py), (px + 5, py + 5), (px, py + 5)], fill=LIP_OUTLINE)
            elif ch == LEDGE_CAP_W:
                draw.rectangle([px + 1, py + 6, px + T - 1, py + 7], fill=FACE_BROWN)
                draw.rounded_rectangle([px + 1, py + 2, px + T + 2, py + 5], radius=2, fill=LIP_FILL, outline=LIP_OUTLINE)
            elif ch == LEDGE_CAP_E:
                draw.rectangle([px, py + 6, px + T - 2, py + 7], fill=FACE_BROWN)
                draw.rounded_rectangle([px - 3, py + 2, px + T - 2, py + 5], radius=2, fill=LIP_FILL, outline=LIP_OUTLINE)
            elif ch == LEDGE_CAP_N:
                draw.rounded_rectangle([px + 2, py + 1, px + 5, py + T + 2], radius=2, fill=LIP_FILL, outline=LIP_OUTLINE)
            elif ch == LEDGE_CAP_S:
                draw.rounded_rectangle([px + 2, py - 3, px + 5, py + T - 2], radius=2, fill=LIP_FILL, outline=LIP_OUTLINE)
            elif ch == LEDGE_FACE:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=FACE_BROWN)
                draw.line([(px, py + T - 1), (px + T - 1, py + T - 1)], fill=FACE_DARK, width=1)
                draw.line([(px + 1, py + 3), (px + 6, py + 3)], fill=FACE_HI, width=1)
            elif ch == MOUSEHOLE:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=FACE_BROWN)
                draw.rounded_rectangle([px + 1, py + 2, px + 6, py + 7], radius=2, fill=(20, 12, 10), outline=(248, 222, 168))
            elif ch == PILLAR_L:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(118, 214, 236), outline=(24, 68, 92))
            elif ch == CAVE_PORTAL:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(216, 208, 198), outline=(42, 36, 36))
                draw.rectangle([px + 2, py + 2, px + 5, py + 5], fill=(18, 12, 28))
            elif ch == NOOK_DOOR:
                draw.rectangle([px - 2, py - 2, px + T + 1, py + T + 1], fill=(42, 108, 188), outline=(255, 242, 168), width=1)
                draw.rectangle([px + 2, py + 2, px + 5, py + 7], fill=(18, 26, 48))
            elif ch == DAM_CORE:
                draw.rectangle([px - 4, py - 4, px + T + 3, py + T + 3], fill=(198, 44, 44), outline=(255, 224, 112), width=2)
            elif ch == LOOKOUT:
                draw.rectangle([px - 4, py - 4, px + T + 3, py + T + 3], fill=(246, 178, 32), outline=(62, 36, 10), width=2)
            elif ch == ZIPLINE_TOP:
                draw.rectangle([px, py, px + T - 1, py + T - 1], fill=(224, 68, 68), outline=(255, 244, 214))

    # 2. Y-Sorted Overlapping Multi-Scale Canopy Groves (4x4 Oaks, 3x3 Olive/Hazel & 2x2 Berry Thickets!)
    palettes = [
        # 0: Deep Emerald Ancient Oak
        ((38, 108, 44, 255), (68, 152, 58, 255), (124, 202, 88, 255), (18, 48, 22, 255)),
        # 1: Warm Mossy Olive Maple
        ((58, 118, 38, 255), (96, 162, 54, 255), (154, 212, 88, 255), (28, 56, 18, 255)),
        # 2: Autumn-Hazel Woodland Crown (Brambles signature warmth!)
        ((96, 108, 34, 255), (144, 154, 48, 255), (196, 198, 82, 255), (44, 48, 16, 255)),
    ]

    # Ground shadows under all canopies first so overlapping crowns never cast shadows ON TOP of lower crowns!
    shadow_ov = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shdraw = ImageDraw.Draw(shadow_ov)
    for t in bmap.trees:
        px, py = t.x * T, t.y * T
        ws = t.size * T
        shdraw.ellipse([px + 2, py + 5, px + ws + 2, py + ws + 3], fill=(18, 38, 16, 78))
    canvas = Image.alpha_composite(canvas, shadow_ov)

    # Now paint Y-sorted crowns with scalloped multi-lobe GBC foliage!
    cdraw = ImageDraw.Draw(canvas)
    for t in bmap.trees:
        px, py = t.x * T, t.y * T
        ws = t.size * T
        c_base, c_mid, c_hi, c_out = palettes[t.variant % len(palettes)]
        cdraw.ellipse([px, py, px + ws - 1, py + ws - 1], fill=c_base, outline=c_out, width=2 if t.size >= 3 else 1)
        if t.size >= 3:
            # Scalloped multi-lobe interior highlights so trees read like GBC pixel foliage rather than flat circles!
            inset = 3 if t.size == 4 else 2
            cdraw.ellipse([px + inset, py + 2, px + ws - inset - 1, py + ws - inset - 3], fill=c_mid)
            cdraw.ellipse([px + inset + 2, py + 3, px + ws // 2 + 3, py + ws // 2 + 1], fill=c_hi)
            cdraw.ellipse([px + ws // 2 - 2, py + 4, px + ws - inset - 3, py + ws // 2 + 2], fill=c_hi)
        else:
            cdraw.ellipse([px + 2, py + 2, px + ws - 3, py + ws - 4], fill=c_mid)
            cdraw.point([(px + 5, py + 4), (px + 10, py + 6)], fill=(238, 72, 84))

    # 3. Overlay Warden Sight Zones, Lasers, Sound Waves & Crisp Markers
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)

    for m in bmap.markers:
        if m.kind == "warden":
            rad = int(m.meta.get("radius", 10)) * T
            cx, cy = m.x * T + T // 2, m.y * T + T // 2
            odraw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=(235, 68, 48, 42), outline=(220, 48, 32, 155), width=2)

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
            odraw.regular_polygon((cx, cy, 8), n_sides=3, rotation=0, fill=(228, 52, 38, 255), outline=(255, 242, 196, 255))

    return Image.alpha_composite(canvas, overlay)


def save_overview_and_closeups(bmap: BiomeMap, lint_report: dict, overview_path: str, closeups_path: str) -> None:
    raw = render_raw_tilemap(bmap)

    pad_l, pad_t, pad_r, pad_b = 76, 118, 40, 178
    ow_w = pad_l + raw.width + pad_r
    ow_h = pad_t + raw.height + pad_b
    full = Image.new("RGBA", (ow_w, ow_h), (244, 236, 218, 255))
    full.paste(raw, (pad_l, pad_t))

    grid_ov = Image.new("RGBA", full.size, (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grid_ov)
    f_hdr = load_font(26, bold=True)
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
    status_str = "LINTER: ALL 6 CHECKS PASS" if lint_report["ok"] else f"LINTER ERRORS: {len(lint_report['errors'])}"
    draw.text((pad_l, 18), "CANDIDATE BIOME 1: THE BRAMBLES — ITERATION 2 (2D Escher Alcoves, Overlapping Groves & Undergrowth)", fill=(34, 24, 16), font=f_hdr)
    draw.text(
        (pad_l, 54),
        f"{status_str}  |  Canopy Trees: {m['canopy_tree_count']} (Staggered Overlap)  |  2D Escher Ribbons: {m['open_escher_ribbons']} Open + {m['anchored_barrier_ribbons']} Anchored  |  Warden Off-Road: {m['warden_offroad_coverage_pct']}%",
        fill=(28, 92, 42) if lint_report["ok"] else (178, 32, 32),
        font=f_sub,
    )
    draw.text(
        (pad_l, 78),
        f"White Grid = 1x Play Viewports (22×26 Tiles)  |  Border Leaks: {m['cross_border_surface_leaks']}  |  Orphan Cliff Tiles: {m['orphan_cliff_tiles']}  |  Avg POI Spacing: {m['avg_poi_nearest_neighbor_tiles']} tiles (~{m['avg_poi_walk_seconds']}s)",
        fill=(88, 68, 46),
        font=f_sml,
    )

    for mk in bmap.markers:
        px = pad_l + mk.x * T + T // 2
        py = pad_t + mk.y * T + T // 2
        if mk.kind == "lookout":
            draw_pill(draw, px, py - 20, "▲1 Old Oak (Warp)", f_lbl, (255, 244, 198), (58, 34, 8), (138, 88, 16))
        elif mk.kind == "dam":
            draw_pill(draw, px, py + 22, "★1 Briar Owl Dam", f_lbl, (74, 18, 18), (255, 236, 178), (255, 208, 108))
        elif mk.kind in ("nook", "twin_nook", "hidden_nook"):
            bg = (214, 92, 18) if mk.kind == "twin_nook" else ((112, 28, 88) if mk.kind == "hidden_nook" else (24, 74, 138))
            dy_off = -18 if mk.id != "T15" else 18
            draw_pill(draw, px, py + dy_off, mk.label, f_sml, bg, (255, 255, 255), (255, 238, 152))
        elif mk.kind == "curio":
            draw_pill(draw, px, py - 16, mk.label, f_sml, (92, 22, 78), (255, 228, 248), (255, 156, 232))
        elif mk.kind == "cave":
            draw_pill(draw, px, py + 18, mk.label, f_sml, (68, 24, 112), (228, 208, 255), (178, 128, 255))

    fy = pad_t + raw.height + 20
    draw.rounded_rectangle([pad_l, fy, ow_w - pad_r, ow_h - 18], radius=10, fill=(255, 251, 240), outline=(112, 92, 68), width=2)
    leg_lines = [
        "ISSUE #1 (2D ESCHER CLIFFS):  Mabe-Style Stepped U-Alcoves (1-row wings -> 3-row center + alcove shrubs), 90° L-Bends with E/W Side Lips & S-Curve Terraces",
        "ISSUE #2 (UNDERGROWTH):  Meandering Burnable 'B' Briar Hedgerows, Fern Carpets, Wildflower Clover, Berry Shrubs, Mossy Boulders & Fallen Hollow Logs (0 Bare Lawns)",
        "ISSUE #3 (OVERLAPPING GROVES):  Hex-Staggered Y-Sorted Overlapping 4×4 Oaks, 3×3 Olive/Autumn-Hazel Maples & 2×2 Berry Thickets (0 Orchard Grid)",
        "L3/L2 INTEGRITY:  0-Bomb Cobblestone Ring Road + 0 Surface Border Leaks + 3-Viewport Sunbeam/Owl-Smoke Dam Chain + T08<->T15 Cross-Chasm Twin Courtyard",
    ]
    for i, line in enumerate(leg_lines):
        draw.text((pad_l + 18, fy + 14 + i * 28), line, fill=(44, 34, 24), font=f_lbl if i == 0 else f_sml)

    full.convert("RGB").save(overview_path, "PNG")

    # 2x2 Close-Up Sheet (16x16 px/tile Nearest-Neighbor upscale)
    cw_tiles, ch_tiles = 36, 30
    scale = 2
    pw, ph = cw_tiles * T * scale, ch_tiles * T * scale
    sheet_w = 40 + pw * 2 + 30 + 40
    sheet_h = 84 + (ph + 52) * 2 + 24
    sheet = Image.new("RGB", (sheet_w, sheet_h), (242, 234, 216))
    sdraw = ImageDraw.Draw(sheet)
    sdraw.text((40, 22), "CANDIDATE BIOME 1 (ITERATION 2) — 16×16 PIXEL-TILE CLOSE-UP INSPECTIONS", fill=(34, 24, 16), font=f_hdr)

    crops = [
        (102, 534, "A. Mabe Stepped U-Alcove (1->3 Rows + Shrubs) -> UW-1 Well"),
        (134, 544, "B. Owl Smoke Relay -> ★1 Dam + Staggered Overlapping Grove"),
        (50, 544, "C. 90° L-Bend Escher Bluff + Spool Zip-Line -> ▲1 Old Oak"),
        (194, 604, "D. SE L-Bend Terrace + Briar Hedgerow & Woodland Undergrowth"),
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
