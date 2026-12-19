"""Deterministic Indian working drawings and pixel-aligned ground truth."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import random
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FT_M = 0.3048
EXT_T, INT_T = 0.75, 0.375
PHOTO_ANGLE = 3.0
V1 = range(100)


def feet_inches(ft: float) -> str:
    inches = round(ft * 12)
    return f"{inches // 12}'{inches % 12}\""


@lru_cache
def _font(size):
    # Pillow's bundled TrueType font keeps Windows and CI drawings alike.
    return ImageFont.load_default(size=size)


def _layout(seed, rng):
    bhk = seed % 4 + 1
    plot = rng.choice({
        1: [(20, 30), (22, 32), (24, 35)],
        2: [(28, 40), (30, 40), (32, 45)],
        3: [(30, 45), (33, 50), (35, 50)],
        4: [(35, 55), (38, 56), (40, 60)],
    }[bhk])
    w, h = plot[0] - 2, plot[1] - 4
    walls = [(0, 0, w, 0), (w, 0, w, h), (0, h, w, h), (0, 0, 0, h)]
    rooms, openings = [], []

    def wall(*line):
        walls.append(line)
        return len(walls) - 1

    def door(index, pos, side, subtype="single", code="D1"):
        width = {"sliding": 4, "double": 5}.get(subtype, {"D": 3.5, "D2": 2.5}.get(code, 3))
        hinge = rng.choice(["start", "end"]) if subtype == "single" else None
        openings.append((index, pos, width, "door", code, subtype, hinge, side if subtype != "sliding" else None))

    def window(index, pos, vent=False):
        width = 2 if vent else rng.choice([4, 5])
        kind = "ventilator" if vent else "window"
        code = "V" if vent else "W1" if width == 5 else "W"
        openings.append((index, pos, width, kind, code, "ventilator" if vent else "casement", None, None))

    split = round(w * rng.uniform(.54, .61), 1)
    door(0, split * .45, "right", rng.choice(["single", "single", "double"]), "D")
    if bhk == 1:
        bed = round(h * .58, 1)
        bath = bed - 4.8
        rear = bath + 7
        rooms.extend([("living", 0, 0, split, bed), ("bedroom", 0, bed, split, h),
                      ("kitchen", split, 0, w, bath), ("toilet", split, bath, w, rear),
                      ("study", split, rear, w, h)])
        spine = wall(split, 0, split, h)
        door(spine, bath - 2.4, "left")
        door(spine, bath + 2, "left", code="D2")
        door(spine, rear + 2.2, "left")
        door(wall(0, bed, split, bed), split * .55, "right")
        wall(split, bath, w, bath)
        wall(split, rear, w, rear)
        window(3, bed / 2)
        window(2, split / 2)
        window(1, bath / 2)
        window(1, (bath + rear) / 2, True)
        window(1, (rear + h) / 2)
    else:
        left = round(w * rng.uniform(.34, .38), 1)
        right = round(w * rng.uniform(.62, .66), 1)
        front = rng.randint(10, 13)
        rooms.extend([("living", 0, 0, right, front), ("kitchen", right, 0, w, front),
                      ("hall", left, front, right, h)])
        subtype = rng.choice(["single", "sliding", "double"])
        door(wall(0, front, w, front), (left + right) / 2, "right",
             subtype, "SD" if subtype == "sliding" else "D1")
        east = wall(right, 0, right, h)
        west = wall(left, front, left, h)
        door(east, 2.6, "left")
        window(3, front / 2)
        window(1, front / 2)
        window(2, (left + right) / 2)
        for x0, x1, parent, outside, side, kinds in (
            (0, left, west, 3, "right", {2: ["bedroom", "staircase"], 3: ["bedroom"] * 2,
                                         4: ["bedroom", "staircase", "bedroom"]}[bhk]),
            (right, w, east, 1, "left", ["bedroom", "toilet"] + (["bedroom"] if bhk == 4 else [])),
        ):
            y = front
            extra = rng.randint(7, 9) if "toilet" in kinds else 10 if "staircase" in kinds else 0
            depth = (h - front - extra) / kinds.count("bedroom")
            for kind in kinds:
                end = y + (depth if kind == "bedroom" else extra)
                rooms.append((kind, x0, y, x1, end))
                if end < h:
                    wall(x0, end, x1, end)
                mid = (y + end) / 2
                door(parent, end - 2.3, side, code="D2" if kind == "toilet" else "D1")
                window(outside, mid, kind == "toilet")
                y = end
    return bhk, plot, w, h, walls, rooms, openings


def _draw_wall(d, a, b, radius, style):
    x, y = a
    u, v = b
    left, top = round(min(x, u) - radius), round(min(y, v) - radius)
    right, bottom = round(max(x, u) + radius), round(max(y, v) + radius)
    if style == "filled":
        d.rectangle((left, top, right, bottom), fill="black")
        return
    d.rectangle((left, top, right, bottom), outline="black", width=2)
    if style == "hatched":
        for k in range(left + top, right + bottom, 6):
            start = max(left, k - bottom), min(bottom, k - left)
            end = min(right, k - top), max(top, k - right)
            d.line([start, end], fill="black")


def _symbol(d, center, unit, radius, half, kind, code, subtype, hinge, side, index):
    ux, uy = unit

    def p(along, across):
        return (center[0] + ux * along - uy * across, center[1] + uy * along + ux * across)

    def box(start, end):
        return tuple(min(a, b) for a, b in zip(start, end)) + tuple(max(a, b) for a, b in zip(start, end))

    gap = box(p(-half, -radius - 1), p(half, radius + 1))
    d.rectangle(gap, fill="white")
    if kind != "door":
        d.rectangle(gap, outline="black")
        d.line([p(-half, 0), p(half, 0)], fill="black")
    elif subtype == "sliding":
        for sign in [-1, 1]:
            d.rectangle(box(p(sign * half, 0), p(-sign * 4, sign * 4)), outline="black")
    else:
        sign = 1 if side == "right" else -1
        length = half if subtype == "double" else 2 * half
        for jamb in ([-1, 1] if subtype == "double" else [-1 if hinge == "start" else 1]):
            d.line([p(jamb * half, 0), p(jamb * half, sign * length)], fill="black", width=2)
            angles = [math.pi * i / 48 for i in range(25)]
            d.line([p(jamb * (half - length * math.cos(a)), sign * length * math.sin(a)) for a in angles], fill="black")
    offset = radius + (12 if ux else 16)
    positive = side == "left" if kind == "door" else index in (2, 3)
    d.text(p(0, offset if positive else -offset), code, fill="black", font=_font(14), anchor="mm")


def draw(seed: int = 7, margin_ft: float = 5):
    rng = random.Random(seed)
    bhk, plot, w, h, walls, rooms, openings = _layout(seed, rng)
    turns = (seed // 4) % 4
    facing = ("north", "east", "south", "west")[turns]
    style = ("double-line", "filled", "hatched")[seed % 3]
    units = "mm" if (seed // 16 + seed) % 2 else "ft-in"
    s = rng.choice([18, 20, 22, 24])
    width, height = (h, w) if turns % 2 else (w, h)
    img = Image.new("RGB", (round((width + 2 * margin_ft) * s), round((height + 2 * margin_ft + 2) * s)), "white")
    d = ImageDraw.Draw(img)

    def point(x, y):
        a, b = ((x, y), (h - y, x), (w - x, h - y), (y, w - x))[turns]
        return [round((a + margin_ft) * s, 4), round((b + margin_ft) * s, 4)]

    def dim(feet):
        return feet_inches(feet) if units == "ft-in" else str(round(feet * FT_M * 1000))

    segments = []
    for i, (x, y, u, v) in enumerate(walls):
        thickness = EXT_T if i < 4 else INT_T
        a, b = point(x, y), point(u, v)
        _draw_wall(d, a, b, thickness * s / 2, style)
        segments.append(dict(start_px=a, end_px=b, thickness_m=thickness * FT_M, kind="exterior" if i < 4 else "interior"))

    labels = []
    for i, (kind, x, y, u, v) in enumerate(rooms):
        x += (INT_T if x else EXT_T) / 2
        y += (INT_T if y else EXT_T) / 2
        u -= (INT_T if u < w else EXT_T) / 2
        v -= (INT_T if v < h else EXT_T) / 2
        poly = [point(x, y), point(u, y), point(u, v), point(x, v)]
        a, b = abs(poly[2][0] - poly[0][0]) / s, abs(poly[2][1] - poly[0][1]) / s
        name = "BED ROOM" if kind == "bedroom" else kind.upper()
        size = f"{dim(a)}X{dim(b)}"
        # Reserve the door sweep, stair flight and jamb codes before fitting type.
        if kind == "kitchen":
            if bhk == 1:
                v -= 4
            else:
                y += 4
        if kind == "bedroom":
            if bhk == 1:
                y += 3.2
            else:
                v -= 3.8
        if kind in ("toilet", "study"):
            x += 3
        if kind == "hall":
            x += 1.5
            u -= 1.5
        if kind == "living":
            y += 2
        if kind == "staircase":
            for j in range(11):
                d.line([point(x + .6, y + .6 + j * .8), point(x + 3.6, y + .6 + j * .8)], fill="black")
            d.line([point(x + 2.1, y + 8.6), point(x + 2.1, y + .6)], fill="black", width=2)
            d.polygon([point(x + 2.1, y + .6), point(x + 1.8, y + 1.3), point(x + 2.4, y + 1.3)], fill="black")
            x += 3.6
            v -= 3.8
        cx, cy = point((x + u) / 2, (y + v) / 2)
        a_space = v - y if turns % 2 else u - x
        for text, dy, pt in [(name, -11, 17), (size, 11, 15)]:
            while pt > 9 and d.textlength(text, font=_font(pt)) > a_space * s - 12:
                pt -= 1
            d.text((cx, cy + dy), text, fill="black", font=_font(pt), anchor="mm")
        labels.append(dict(id=f"r{i}", type=kind, name=name, size_text=size, polygon_px=poly,
                           clear_size_m=[round(a * FT_M, 3), round(b * FT_M, 3)], area_m2=a * b * FT_M**2))

    def room_at(x, y):
        for i, (_, l, t, r, bottom) in enumerate(rooms):
            if l < x < r and t < y < bottom:
                return labels[i]["name"], labels[i]["id"]
        return "outside", "outside"

    symbols = []
    for index, pos, wd, kind, code, subtype, hinge, side in openings:
        x, y, u, v = walls[index]
        cx, cy = (pos, y) if y == v else (x, pos)
        nx, ny = (0, 1) if y == v else (-1, 0)
        adjacent = [room_at(cx - nx, cy - ny), room_at(cx + nx, cy + ny)]
        center = point(cx, cy)
        wall = segments[index]
        unit = [int(math.copysign(1, b - a)) if b != a else 0 for a, b in zip(wall["start_px"], wall["end_px"])]
        _symbol(d, center, unit, wall["thickness_m"] * s / FT_M / 2, wd * s / 2, kind, code, subtype, hinge, side, index)
        symbols.append(dict(type=kind, code=code, subtype=subtype, hinge=hinge, swing_side=side,
                            wall_index=index, width_m=wd * FT_M, center_px=center,
                            between=sorted(n for n, _ in adjacent), room_ids=[i for _, i in adjacent]))

    m = margin_ft * s
    d.line((m, m - 2*s, m + width*s, m - 2*s), fill="black")
    d.text((img.width / 2, m - 2*s - 12), dim(width), font=_font(16), fill="black", anchor="mm")
    rot = Image.new("L", (160, 28))
    ImageDraw.Draw(rot).text((80, 14), dim(height), font=_font(16), fill=255, anchor="mm")
    img.paste("black", (round(m - 2*s - 14), round(m + height*s/2 - 80)), rot.transpose(Image.Transpose.ROTATE_90))
    d.text((img.width / 2, img.height - s), f"GROUND FLOOR PLAN  {bhk} BHK", font=_font(19), fill="black", anchor="mm")
    d.text((img.width - 32, 22), "N", font=_font(18), fill="black", anchor="mm")
    d.polygon([(img.width - 32, 34), (img.width - 40, 60), (img.width - 32, 54), (img.width - 24, 60)], fill="black")
    return img, {
        "seed": seed, "plot_ft": list(plot), "bhk": bhk, "facing": facing, "style": style, "photo": False,
        "pixels_per_meter": s / FT_M, "units": units, "rooms": labels, "openings": symbols,
        "entrance": {"room": "LIVING", "opening_code": "D", "opening_index": 0},
        "north_arrow": {"present": True, "points": "up", "tilt_deg": 0},
        "walls": {"exterior": 4, "interior": len(walls) - 4}, "wall_segments": segments,
    }


def as_photo(img: Image.Image) -> Image.Image:
    """Phone tilt, blur, uneven illumination and deterministic sensor noise."""
    import numpy as np

    img = img.rotate(PHOTO_ANGLE, expand=True, fillcolor=(235, 233, 225), resample=Image.Resampling.BICUBIC)
    img = img.filter(ImageFilter.GaussianBlur(1.0))
    shade = Image.linear_gradient("L").resize(img.size).point(lambda v: 205 + v // 5)
    pixels = np.array(Image.composite(img, Image.new("RGB", img.size, (205, 200, 190)), shade))
    rng = np.random.default_rng(img.size)
    flat = pixels.reshape(-1, 3)
    idx = rng.integers(len(flat), size=len(flat) // 40)
    flat[idx] = np.clip(flat[idx].astype(np.int16) + rng.integers(-35, 36, (len(idx), 1)), 0, 255)
    return Image.fromarray(pixels)


def render_case(seed: int, photo: bool | None = None):
    img, truth = draw(seed)
    if photo is None:
        photo = seed % 5 == 0
    if photo:
        img = _photo_with_labels(img, truth)
    digest = hashlib.sha256(f"{img.mode}:{img.width}x{img.height}:".encode())
    digest.update(img.tobytes())
    truth["image_sha256"] = digest.hexdigest()
    return img, truth


def _photo_with_labels(img, truth):
    damaged = as_photo(img)
    angle = math.radians(PHOTO_ANGLE)

    def rotate(p):
        x, y = p[0] - img.width / 2, p[1] - img.height / 2
        return [damaged.width / 2 + x * math.cos(angle) + y * math.sin(angle),
                damaged.height / 2 - x * math.sin(angle) + y * math.cos(angle)]

    for wall in truth["wall_segments"]:
        for key in ("start_px", "end_px"):
            wall[key] = rotate(wall[key])
    for room in truth["rooms"]:
        room["polygon_px"] = list(map(rotate, room["polygon_px"]))
    for op in truth["openings"]:
        op["center_px"] = rotate(op["center_px"])
    truth["photo"] = True
    truth["north_arrow"]["tilt_deg"] = PHOTO_ANGLE
    return damaged


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--seed", type=int, default=7)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--photo", action="store_true", help="Also export the photo variant")
    options.add_argument("--v1", action="store_true", help="Export all 100 benchmark cases")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for seed in V1 if args.v1 else [args.seed]:
        for photo in ([None] if args.v1 else [False, True] if args.photo else [False]):
            image, truth = render_case(seed, photo)
            stem = f"plan_{seed:03d}" + ("_photo" if truth["photo"] else "")
            image.save(args.out / f"{stem}.png")
            (args.out / f"{stem}.truth.json").write_text(json.dumps(truth, indent=2), encoding="utf-8")
