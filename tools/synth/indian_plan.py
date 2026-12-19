"""
Generate synthetic Indian-style 2D floor plans with exact ground truth.

Drawn the way Indian draftsmen do: 9" (230 mm) external walls, 4.5" (115 mm)
partitions, room names with clear sizes in feet-inches (BED ROOM /
12'0"X11'0"), D/W/V codes beside openings, overall dimensions (one rotated),
title and north arrow. Every plan comes with a JSON of what a perfect reader
should extract, for the evaluation set (docs: evaluation of 2D to 3D).

Usage: python tools/synth/indian_plan.py OUT_DIR [--photo]
Our own drawings, so they are free to use for testing and training.
"""
from __future__ import annotations

import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

PX_PER_FT = 30
FT_M = 0.3048
EXT_T, INT_T = 0.75, 0.375          # wall thickness in feet (9" and 4.5")
FONTS = ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
FONTS_B = ["C:/Windows/Fonts/arialbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]


def _font(paths, size):
    for p in paths:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    raise SystemExit("No TrueType font found (Arial or DejaVu Sans)")


def feet_inches(ft: float) -> str:
    inches = round(ft * 12)
    return f"{inches // 12}'{inches % 12}\""


# A 40' x 30' 2BHK on a 30x40 plot. Coordinates are wall centre-lines in feet.
ROOMS = [  # name, type, x0, y0, x1, y1 (centre-lines)
    ("LIVING", "living", 0, 0, 20, 13),
    ("BED ROOM", "bedroom", 0, 13, 20, 26),
    ("KITCHEN", "kitchen", 20, 0, 36, 14),
    ("TOILET", "toilet", 20, 14, 28, 26),
    ("POOJA", "pooja", 28, 14, 36, 26),
]
WALLS = [  # x0, y0, x1, y1, thickness_ft
    (0, 0, 36, 0, EXT_T), (36, 0, 36, 26, EXT_T), (36, 26, 0, 26, EXT_T), (0, 26, 0, 0, EXT_T),
    (0, 13, 20, 13, INT_T), (20, 0, 20, 26, INT_T), (20, 14, 36, 14, INT_T), (28, 14, 28, 26, INT_T),
]
OPENINGS = [  # code, wall index, centre (x, y) in feet, width ft, type
    ("D", 0, (8, 0), 3.5, "door"),          # main door, living, top wall
    ("D1", 4, (14, 13), 3.0, "door"),        # living -> bed room
    ("D1", 5, (20, 7), 3.0, "door"),         # living -> kitchen
    ("D2", 6, (24, 14), 2.5, "door"),        # kitchen -> toilet
    ("D2", 6, (32, 14), 2.5, "door"),        # kitchen -> pooja
    ("W1", 3, (0, 6.5), 5.0, "window"),      # living, left wall
    ("W1", 3, (0, 19.5), 5.0, "window"),     # bed room, left wall
    ("W", 1, (36, 7), 4.0, "window"),        # kitchen, right wall
    ("W", 2, (10, 26), 4.0, "window"),       # bed room, bottom wall
    ("V", 2, (24, 26), 2.0, "ventilator"),   # toilet, bottom wall
]


def draw(seed: int = 7, margin_ft: float = 5):
    random.seed(seed)
    s = PX_PER_FT
    ox, oy = margin_ft * s, margin_ft * s
    W, H = int((36 + 2 * margin_ft) * s), int((26 + 2 * margin_ft + 2) * s)
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    P = lambda x, y: (ox + x * s, oy + y * s)  # noqa: E731

    for x0, y0, x1, y1, t in WALLS:
        (a, b), (c, e) = P(x0, y0), P(x1, y1)
        h = t * s / 2
        d.rectangle([min(a, c) - h, min(b, e) - h, max(a, c) + h, max(b, e) + h], fill="black")

    f_code, f_name, f_size = _font(FONTS, 16), _font(FONTS_B, 20), _font(FONTS, 17)
    for code, wi, (cx, cy), width, kind in OPENINGS:
        x0, y0, x1, y1, t = WALLS[wi]
        horizontal = y0 == y1
        cxp, cyp = P(cx, cy)
        half, ht = width * s / 2, t * s / 2 + 1
        box = ([cxp - half, cyp - ht, cxp + half, cyp + ht] if horizontal else [cxp - ht, cyp - half, cxp + ht, cyp + half])
        d.rectangle(box, fill="white")
        if kind != "door":  # window/ventilator symbol: outline + centre line
            d.rectangle(box, outline="black", width=1)
            if horizontal:
                d.line([box[0], cyp, box[2], cyp], fill="black", width=1)
            else:
                d.line([cxp, box[1], cxp, box[3]], fill="black", width=1)
        else:  # door leaf and swing arc
            r = width * s
            if horizontal:
                d.line([box[0], cyp, box[0], cyp + r], fill="black", width=2)
                d.arc([box[0] - r, cyp - r, box[0] + r, cyp + r], 0, 90, fill="black")
            else:
                d.line([cxp, box[1], cxp + r, box[1]], fill="black", width=2)
                d.arc([cxp - r, box[1] - r, cxp + r, box[1] + r], 0, 90, fill="black")
        tx, ty = (cxp + half * 0.2, cyp - 22) if horizontal else (cxp + 24, cyp + half * 0.2)
        d.text((tx, ty), code, fill="black", font=f_code, anchor="mm")

    truth_rooms = []
    for name, kind, x0, y0, x1, y1 in ROOMS:
        clear_w = (x1 - x0) - INT_T / 2 * 2 if x0 > 0 and x1 < 36 else (x1 - x0) - (EXT_T + INT_T) / 2
        clear_h = (y1 - y0) - INT_T / 2 * 2 if y0 > 0 and y1 < 26 else (y1 - y0) - (EXT_T + INT_T) / 2
        size = f"{feet_inches(clear_w)}X{feet_inches(clear_h)}"
        cx, cy = P((x0 + x1) / 2, (y0 + y1) / 2)
        d.text((cx, cy - 14), name, fill="black", font=f_name, anchor="mm")
        d.text((cx, cy + 14), size, fill="black", font=f_size, anchor="mm")
        truth_rooms.append({"name": name, "type": kind, "clear_size_m": [round(clear_w * FT_M, 3), round(clear_h * FT_M, 3)],
                            "size_text": size})

    # Overall dimensions: top (horizontal) and left (rotated)
    (a, b), (c, _) = P(0, -2.2), P(36, -2.2)
    d.line([a, b, c, b], fill="black", width=1)
    d.text(((a + c) / 2, b - 14), "36'-0\"", fill="black", font=f_size, anchor="mm")
    rot = Image.new("RGBA", (200, 40), (255, 255, 255, 0))
    ImageDraw.Draw(rot).text((100, 20), "26'-0\"", fill="black", font=f_size, anchor="mm")
    rot = rot.rotate(90, expand=True)
    lx, ly = P(-2.6, 13)
    img.paste(rot, (int(lx - 20), int(ly - 100)), rot)
    d.text((W / 2, H - 0.8 * s), "GROUND FLOOR PLAN", fill="black", font=_font(FONTS_B, 24), anchor="mm")
    d.text((W - 1.5 * s, 1.5 * s), "N", fill="black", font=_font(FONTS_B, 22), anchor="mm")

    def room_at(x, y):
        for name, _, x0, y0, x1, y1 in ROOMS:
            if x0 < x < x1 and y0 < y < y1:
                return name
        return "outside"

    openings = []
    for code, wi, (cx, cy), wd, kind in OPENINGS:
        x0, y0, x1, y1, _ = WALLS[wi]
        a, b = ((cx, cy - 1), (cx, cy + 1)) if y0 == y1 else ((cx - 1, cy), (cx + 1, cy))
        openings.append({"code": code, "type": kind, "width_m": round(wd * FT_M, 3),
                         "between": sorted([room_at(*a), room_at(*b)]),
                         "center_px": [round(v) for v in P(cx, cy)]})
    truth = {
        "pixels_per_meter": round(PX_PER_FT / FT_M, 3),
        "units": "ft-in",
        "rooms": truth_rooms,
        "openings": openings,
        "entrance": {"room": "LIVING", "opening_code": "D"},
        "north_arrow": {"present": True, "points": "up"},
        "walls": {"exterior": 4, "interior": 4},
    }
    return img, truth


def as_photo(img: Image.Image) -> Image.Image:
    """A phone photo of a printed plan: tilt, blur, uneven light, sensor noise."""
    img = img.rotate(3.0, expand=True, fillcolor=(235, 233, 225), resample=Image.BICUBIC)
    img = img.filter(ImageFilter.GaussianBlur(1.0))
    w, h = img.size
    shade = Image.linear_gradient("L").resize((w, h)).point(lambda v: 205 + v // 5)
    img = Image.composite(img, Image.new("RGB", (w, h), (205, 200, 190)), shade)
    px = img.load()
    for _ in range(w * h // 40):
        x, y = random.randrange(w), random.randrange(h)
        v = random.randint(-35, 35)
        r, g, b = px[x, y]
        px[x, y] = (max(0, min(255, r + v)), max(0, min(255, g + v)), max(0, min(255, b + v)))
    return img


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    plan, truth = draw()
    plan.save(out / "indian_2bhk_30x40.png")
    (out / "indian_2bhk_30x40.truth.json").write_text(json.dumps(truth, indent=1), encoding="utf-8")
    if "--photo" in sys.argv:
        as_photo(plan).save(out / "indian_2bhk_30x40_photo.jpg", quality=82)
        (out / "indian_2bhk_30x40_photo.truth.json").write_text(json.dumps(truth, indent=1), encoding="utf-8")
    print("written to", out)
