"""
Rooms from the wall layout, with no AI.

Detecting rooms from raw image contours breaks on door gaps, door-swing arcs,
text and furniture. Instead we redraw only the detected walls on a clean
canvas, bridge door gaps by extending wall ends until they meet another wall
(bridges are used for segmentation only, never as real walls), flood-fill the
outside, and take every enclosed space as a room.
"""

from __future__ import annotations

import math

import cv2
import numpy as np

from models.parsing import Point2D, Room, WallSegment

MIN_ROOM_M2 = 1.5
MAX_DOOR_GAP_M = 2.0


def _seg_distance(px: float, py: float, w: WallSegment) -> float:
    ax, ay, bx, by = w.start.x, w.start.y, w.end.x, w.end.y
    dx, dy = bx - ax, by - ay
    length2 = dx * dx + dy * dy
    if length2 == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length2))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def drop_isolated_walls(walls: list[WallSegment]) -> list[WallSegment]:
    """Remove segments that touch no other wall at either end: scale bars,
    dimension lines and text underlines rather than walls."""
    if len(walls) < 3:
        return walls
    typical = float(np.median([w.thickness_px for w in walls])) or 6.0
    kept = []
    for w in walls:
        tol = max(1.5 * typical, w.thickness_px) + 2
        others = [o for o in walls if o is not w]
        touches = any(
            _seg_distance(p.x, p.y, o) <= tol + o.thickness_px / 2
            for p in (w.start, w.end) for o in others
        )
        if touches:
            kept.append(w)
    return kept


def drop_shadow_walls(walls: list[WallSegment]) -> list[WallSegment]:
    """Remove segments running alongside a longer wall: window symbols and
    double outlines drawn next to a wall, not walls of their own."""
    def length(w: WallSegment) -> float:
        return math.hypot(w.end.x - w.start.x, w.end.y - w.start.y)

    def angle(w: WallSegment) -> float:
        return math.atan2(w.end.y - w.start.y, w.end.x - w.start.x) % math.pi

    kept = []
    for w in walls:
        lw = length(w)
        shadow = False
        for o in walls:
            if o is w or length(o) <= lw:
                continue
            diff = abs(angle(w) - angle(o))
            if min(diff, math.pi - diff) > math.radians(5):
                continue
            gap = (_seg_distance(w.start.x, w.start.y, o) + _seg_distance(w.end.x, w.end.y, o)) / 2
            limit = 1.5 * (w.thickness_px + o.thickness_px)
            if gap > limit:
                continue
            # How much of w lies alongside o (both ends project inside o's span)?
            ox, oy = o.end.x - o.start.x, o.end.y - o.start.y
            lo2 = ox * ox + oy * oy
            ts = [((p.x - o.start.x) * ox + (p.y - o.start.y) * oy) / lo2 for p in (w.start, w.end)]
            overlap = (min(max(ts), 1) - max(min(ts), 0)) * math.sqrt(lo2)
            if overlap >= 0.8 * lw:
                shadow = True
                break
        if not shadow:
            kept.append(w)
    return kept


def rooms_from_walls(walls: list[WallSegment], image_dims: tuple[int, int], ppm: float) -> list[Room]:
    width, height = int(image_dims[0]), int(image_dims[1])
    if not walls or width <= 0 or height <= 0 or ppm <= 0:
        return []
    typical = float(np.median([w.thickness_px for w in walls])) or 6.0

    # 1. Real walls only.
    walls_only = np.zeros((height, width), np.uint8)
    for w in walls:
        cv2.line(walls_only, (round(w.start.x), round(w.start.y)), (round(w.end.x), round(w.end.y)),
                 255, max(3, round(w.thickness_px)))

    # 2. Bridge door gaps: extend each wall end along its direction until it meets another wall.
    barrier = walls_only.copy()
    max_gap = int(max(MAX_DOOR_GAP_M * ppm, 10 * typical))
    for w in walls:
        dx, dy = w.end.x - w.start.x, w.end.y - w.start.y
        length = math.hypot(dx, dy)
        if length == 0:
            continue
        ux, uy = dx / length, dy / length
        for (px, py), (sx, sy) in (((w.end.x, w.end.y), (ux, uy)), ((w.start.x, w.start.y), (-ux, -uy))):
            for step in range(int(w.thickness_px) + 3, max_gap):
                qx, qy = round(px + sx * step), round(py + sy * step)
                if not (0 <= qx < width and 0 <= qy < height):
                    break
                if walls_only[qy, qx]:
                    cv2.line(barrier, (round(px), round(py)), (qx, qy), 255, max(3, round(w.thickness_px)))
                    break
    barrier = cv2.dilate(barrier, np.ones((3, 3), np.uint8))

    # 3. Flood-fill the outside from a padded border; what stays free is indoors.
    free = np.where(barrier > 0, 0, 255).astype(np.uint8)
    padded = cv2.copyMakeBorder(free, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=255)
    mask = np.zeros((height + 4, width + 4), np.uint8)
    cv2.floodFill(padded, mask, (0, 0), 0)
    inside = padded[1:-1, 1:-1]

    # 4. Each enclosed component is a room.
    count, labels, stats, centroids = cv2.connectedComponentsWithStats(inside, connectivity=4)
    min_px = MIN_ROOM_M2 * ppm * ppm
    rooms: list[Room] = []
    for i in range(1, count):
        area_px = stats[i, cv2.CC_STAT_AREA]
        if area_px < min_px:
            continue
        component = np.where(labels == i, 255, 0).astype(np.uint8)
        contours, _ = cv2.findContours(component, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not contours:
            continue
        contour = max(contours, key=cv2.contourArea)
        approx = cv2.approxPolyDP(contour, max(2.0, 0.004 * cv2.arcLength(contour, True)), True)
        if len(approx) < 3:
            continue
        rooms.append(Room(
            id="",
            label="",
            vertices=[Point2D(x=float(p[0][0]), y=float(p[0][1])) for p in approx],
            area_m2=round(area_px / (ppm * ppm), 2),
            room_type="other",
            centroid=Point2D(x=float(centroids[i][0]), y=float(centroids[i][1])),
        ))

    # Stable numbering: top to bottom, then left to right.
    rooms.sort(key=lambda r: (round(r.centroid.y / max(1.0, 2 * ppm)), r.centroid.x))
    for n, room in enumerate(rooms):
        room.id = f"room_{n:03d}"
        room.label = f"Room {n + 1}"
    return rooms


def label_rooms(rooms: list[Room], named: list[Room]) -> None:
    """Copy names and types from `named` rooms whose centroid falls inside a room."""
    for room in rooms:
        contour = np.array([[v.x, v.y] for v in room.vertices], np.float32)
        for candidate in named:
            c = candidate.centroid
            if c and cv2.pointPolygonTest(contour, (float(c.x), float(c.y)), False) >= 0:
                room.label = candidate.label
                room.room_type = candidate.room_type
                break
