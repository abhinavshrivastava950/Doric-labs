"""
Use the text written on a plan (from pipeline.ocr) to name rooms, find the
true scale and type openings.

Indian plans are often not drawn to scale, but they almost always write each
room's size (12'0"X11'0"). Comparing those written sizes with the traced
room outlines gives the real scale; D/W/V codes beside openings say which
are doors, windows or ventilators.
"""

from __future__ import annotations

import math
import statistics
from typing import Optional

import cv2
import numpy as np

from models.parsing import Opening, Room
from pipeline.ocr import TextItem

DOOR_CODES = ("D", "SD", "FD", "MD")
WINDOW_CODES = ("W", "KW", "WV", "W/V")


def _inside(room: Room, point: tuple[float, float]) -> bool:
    contour = np.array([[v.x, v.y] for v in room.vertices], np.float32)
    return cv2.pointPolygonTest(contour, (float(point[0]), float(point[1])), False) >= 0


def label_rooms_from_text(rooms: list[Room], texts: list[TextItem]) -> int:
    """Name and type each room from room-name text inside it. Returns rooms labelled."""
    names = [t for t in texts if t.kind == "room_name"]
    labelled = 0
    for room in rooms:
        inside = sorted((t for t in names if _inside(room, t.center)), key=lambda t: t.center[1])
        if not inside:
            continue
        room.label = " / ".join(t.text.strip() for t in inside)
        room.room_type = inside[0].room_type or room.room_type
        labelled += 1
    return labelled


def scale_from_room_sizes(rooms: list[Room], texts: list[TextItem]) -> Optional[tuple[float, float, int]]:
    """Pixels per meter from written room sizes vs traced room outlines.

    Returns (ppm, confidence, rooms_used) or None. A room counts only if its
    outline's proportions agree with the written size (within 25%), which
    rejects L-shaped or merged rooms.
    """
    sized = [t for t in texts if t.size_m and t.kind in ("size", "room_name")]
    estimates: list[float] = []
    for room in rooms:
        candidates = [t for t in sized if _inside(room, t.center)]
        if not candidates:
            continue
        a, b = candidates[0].size_m
        xs = [v.x for v in room.vertices]
        ys = [v.y for v in room.vertices]
        bw, bh = max(xs) - min(xs), max(ys) - min(ys)
        if min(a, b, bw, bh) <= 0:
            continue
        best = None
        for wa, hb in ((a, b), (b, a)):
            px, py = bw / wa, bh / hb
            mismatch = abs(math.log(px / py))
            if best is None or mismatch < best[0]:
                best = (mismatch, (px + py) / 2)
        if best and best[0] < math.log(1.25):
            estimates.append(best[1])
    if not estimates:
        return None
    median = statistics.median(estimates)
    agreeing = [e for e in estimates if abs(e / median - 1) <= 0.15]
    if not agreeing:
        # An even number of estimates that disagree: the median lies between them.
        return None
    ppm = sum(agreeing) / len(agreeing)
    confidence = 0.9 if len(agreeing) >= 2 else 0.7
    return ppm, confidence, len(agreeing)


def assign_opening_codes(openings: list[Opening], texts: list[TextItem], ppm: float) -> int:
    """Set each opening's code and type from the nearest D/W/V code. Returns openings coded."""
    codes = [t for t in texts if t.kind == "code" and t.code]
    coded = 0
    for opening in openings:
        ox, oy = opening.position.x, opening.position.y
        best = None
        for code in codes:
            cx, cy = code.center
            d = math.hypot(cx - ox, cy - oy)
            limit = max(1.5 * ppm, 4 * code.height)
            if d <= limit and (best is None or d < best[0]):
                best = (d, code)
        if not best:
            continue
        code = best[1].code
        opening.code = code
        if code.startswith(DOOR_CODES):
            opening.type = "door"
        elif code.startswith(WINDOW_CODES) or code.startswith("V"):
            opening.type = "window"
        coded += 1
    return coded
