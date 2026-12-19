"""Opening candidates from filled wall gaps and thin drafting strokes.

All coordinates refer to the input image (x right, y down). Left/right are
relative to start_px -> end_px, as in PlanJSON. With no supplied gaps the
positive dominant image axis defines that direction. Rotation is measured
from closed to open, looking down on the drawing.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import TYPE_CHECKING, Iterable, Literal, NamedTuple

import cv2
import numpy as np

from pipeline.ocr import TextItem

if TYPE_CHECKING:
    from pipeline.walls_filled import FilledWalls

Point = tuple[float, float]
DOOR_CODES = ("D", "MD", "FD", "SD")


@dataclass(frozen=True)
class Gap:
    start_px: Point
    end_px: Point
    thickness_px: float
    wall_id: str | None = None
    panel_offset_px: float = 0.0
    clipped: bool = False


@dataclass
class Symbol:
    """For double doors hinge_px and rotation describe the start leaf.

    The other leaf hinges near gap.end_px and rotates in the opposite direction.
    A ventilator is a high-level window, with no inferred numeric sill height.
    """

    type: Literal["door", "window", "ventilator"]
    center_px: Point
    width_px: float
    confidence: float
    gap: Gap
    subtype: Literal["single", "double", "sliding"] | None = None
    hinge_px: Point | None = None
    swing_side: Literal["left", "right"] | None = None
    swing_direction: Literal["clockwise", "counterclockwise"] | None = None
    code: str | None = None

    @property
    def wall_id(self) -> str | None:
        return self.gap.wall_id

    @property
    def hinge(self) -> Literal["start", "end"] | None:
        if self.subtype != "single" or self.hinge_px is None:
            return None
        return ("start" if math.dist(self.hinge_px, self.gap.start_px)
                < math.dist(self.hinge_px, self.gap.end_px) else "end")


def _wall_gaps(filled: FilledWalls) -> Iterable[Gap]:
    walls = {wall.id: wall for wall in filled.walls}
    for gap in filled.gaps:
        wall = walls.get(gap.wall_id)
        if wall is None:
            continue
        dx, dy = wall.end.x - wall.start.x, wall.end.y - wall.start.y
        length = math.hypot(dx, dy)
        if not length or gap.width_px <= 0:
            continue
        scale = gap.width_px / (2 * length)
        x, y = gap.center.x, gap.center.y
        yield Gap((x - dx * scale, y - dy * scale), (x + dx * scale, y + dy * scale),
                  wall.thickness_px, wall.id)


def _skew(mask: np.ndarray) -> float:
    length = max(30, max(mask.shape) // 14)
    lines = cv2.HoughLinesP(cv2.Canny(mask, 50, 150), 1, np.pi / 720, length // 2,
                            minLineLength=length, maxLineGap=4)
    if lines is None or lines.size == 0:
        return 0.0
    x, y, u, v = lines.reshape(-1, 4).T
    angles = (np.degrees(np.arctan2(v - y, u - x)) + 45) % 90 - 45
    order = np.argsort(angles)
    weights = np.hypot(v - y, u - x)[order].cumsum()
    return float(angles[order[np.searchsorted(weights, weights[-1] / 2)]])


Span = tuple[int, int, float, float]


class _Candidate(NamedTuple):
    """Opening along a deskewed wall, before mapping back to image pixels."""

    left: float
    right: float
    axis: float
    depth: float
    offset: float = 0
    clipped: bool = False


def _spans(plane: np.ndarray, background: np.ndarray, thickness: int, solid: bool) -> list[Span]:
    # Average across the wall to suppress one-pixel glazing strokes. An
    # opening longer than the thickest wall separates perpendicular branches.
    mask = (cv2.blur(plane, (1, 3)) < background).astype(np.uint8)
    length = max(11, thickness + 2) | 1
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((1, 3), np.uint8))
    runs = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((1, length), np.uint8))
    if solid:
        runs = cv2.morphologyEx(runs, cv2.MORPH_OPEN, np.ones((5, 1), np.uint8))
    _, labels, stats, _ = cv2.connectedComponentsWithStats(runs)
    spans = []
    faces = []
    for i, (x, y, width, height, _) in enumerate(stats[1:], 1):
        if width < max(height, length):
            continue
        # Short returns near corners must not shift the axis of the long wall.
        region = labels[y:y + height, x:x + width] == i
        rows = np.flatnonzero(region.sum(axis=1) > 0.5 * width)
        if len(rows):
            mid = y + (rows[0] + rows[-1]) / 2
            depth = rows[-1] - rows[0] + 1
            if depth >= 5:
                spans.append((x, x + width, mid, depth))
            else:
                faces.append((x, x + width, mid, depth))

    # Outlined walls have two long faces with corresponding jambs. Never
    # fill the space between unrelated parallel strokes on a solid plan.
    if not solid:
        for i, (x, end, y, depth) in enumerate(faces):
            for a, b, other, d in faces[i + 1:]:
                distance = abs(other - y)
                if 4 <= distance <= 20 and abs(a - x) <= 5 and abs(b - end) <= 5:
                    spans.append((max(x, a), min(end, b), (y + other) / 2,
                                  distance + (depth + d) / 2))
    return sorted(spans)


def _inset_windows(mask: np.ndarray, spans: list[Span]) -> Iterable[_Candidate]:
    """Two enclosed panes sharing a mullion along a continuous wall."""
    panes = []
    for contour in cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0]:
        x, y, w, h = cv2.boundingRect(contour)
        if h >= 5 and w >= 2 * h and cv2.contourArea(contour) >= 0.8 * w * h:
            panes.append((x, x + w, y + (h - 1) / 2, h))
    for x, end, y, h in panes:
        for a, b, other, depth in panes:
            if abs(a - end) > 3 or abs(other - y) > 1 or abs(depth - h) > 2:
                continue
            for start, stop, mid, t in spans:
                if start <= x and b <= stop and abs(mid - y) <= 1.6 * t and 0.6 * t <= h <= 1.4 * t:
                    yield _Candidate(x - 0.5, b - 0.5, mid, t, offset=y - mid)
                    break


def _cropped_frames(plane: np.ndarray, spans: list[Span], inverse: np.ndarray,
                    extent: int, vertical: bool) -> Iterable[_Candidate]:
    """Trace the inner frame when the crop has removed the far jamb."""
    for start, end, axis, depth in spans:
        for edge, step in ((start, -1), (end, 1)):
            point = (axis, edge, 1) if vertical else (edge, axis, 1)
            cross = inverse[0 if vertical else 1] @ point
            if min(cross, extent - cross) > 0.6 * depth:
                continue
            inward = 1 if cross < extent / 2 else -1
            face = round(axis + inward * depth / 2)
            inner = round(axis + inward * depth / 4)
            cols = edge + step * np.arange(3, round(24 * depth))
            cols = cols[(cols >= 0) & (cols < plane.shape[1])]
            if not (2 <= face < plane.shape[0] - 2 and 0 <= inner < plane.shape[0]):
                continue
            line = plane[face - 2:face + 3, cols].min(axis=0)
            visible = line.astype(int) + 40 < plane[inner, cols]
            stops = np.flatnonzero(~visible)
            if len(stops) and stops[0] > 2 * depth:
                other = cols[stops[0]]
                yield _Candidate(min(edge, other) - 0.5, max(edge, other) - 0.5, axis, depth, clipped=True)


def _find_gaps(gray: np.ndarray) -> Iterable[Gap]:
    """Standalone fallback for rectilinear plans. Pair adjacent wall runs."""
    h, w = gray.shape
    mask = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C,
                                 cv2.THRESH_BINARY_INV, 65, 30)
    if not cv2.countNonZero(mask):
        return
    rotation = cv2.getRotationMatrix2D((0, 0), _skew(mask), 1)
    corners = np.array([[0, 0], [w, 0], [0, h], [w, h]]) @ rotation[:, :2].T
    rotation[:, 2] = -corners.min(axis=0)
    size = tuple(np.ceil(np.ptp(corners, axis=0)).astype(int))
    aligned = cv2.warpAffine(gray, rotation, size, borderValue=255)
    inverse = cv2.invertAffineTransform(rotation)
    background = cv2.convertScaleAbs(cv2.blur(aligned, (65, 65)), alpha=0.65)
    mask = (aligned < background).astype(np.uint8)
    radius = cv2.distanceTransform(mask, cv2.DIST_C, 3).max()
    span = round(min(2 * radius, min(w, h) * 0.1))
    # Blur can fill the spaces in hatching. Require a dark wall core in
    # the original pixels before treating a plan as solid.
    core = (aligned < cv2.convertScaleAbs(background, alpha=0.65)).astype(np.uint8)
    solid = any(cv2.countNonZero(cv2.erode(core, np.ones(shape, np.uint8)))
                for shape in ((5, 25), (25, 5)))
    frames = cv2.adaptiveThreshold(aligned, 255, cv2.ADAPTIVE_THRESH_MEAN_C,
                                   cv2.THRESH_BINARY_INV, 65, 30) if solid else None
    for vertical, plane in enumerate((aligned, aligned.T)):
        spans = _spans(plane, background.T if vertical else background, span, solid)
        candidates = []
        if frames is not None:
            candidates.extend(_inset_windows(frames.T if vertical else frames, spans))
        for i, (_, stop, mid, t) in enumerate(spans):
            for start, _, other, thickness in spans[i + 1:]:
                if start - stop > 24 * t:
                    break
                if abs(mid - other) > 0.35 * t or abs(t - thickness) > 0.4 * t:
                    continue
                if start - stop >= 1.4 * t:
                    cross = (mid + other) / 2
                    candidates.append(_Candidate(stop - 0.5, start - 0.5, cross, (t + thickness) / 2))
                break
        for frame in _cropped_frames(plane, spans, inverse, w if vertical else h, vertical):
            if not any(abs(c.left - frame.left) < c.depth and abs(c.axis - frame.axis) < c.depth
                       for c in candidates):
                candidates.append(frame)
        for candidate in candidates:
            points = [(candidate.left, candidate.axis), (candidate.right, candidate.axis)]
            if vertical:
                points = [(y, x) for x, y in points]
            a, b = cv2.transform(np.array([points]), inverse)[0].tolist()
            offset = -candidate.offset if vertical else candidate.offset
            yield Gap(tuple(a), tuple(b), float(candidate.depth),
                      panel_offset_px=float(offset), clipped=candidate.clipped)


def _strokes(gray: np.ndarray, gap: Gap, width: float) -> tuple[np.ndarray, np.ndarray]:
    """Sample the gap with its right side down and a margin for jamb errors."""
    x, y = gap.start_px
    dx, dy = np.subtract(gap.end_px, gap.start_px) / width
    r = round(width)
    padding = math.ceil(0.42 * width)
    reach = math.ceil(1.3 * width + gap.thickness_px / 2)
    to_image = np.array([[dx, -dy, x + reach * dy - padding * dx],
                         [dy, dx, y - reach * dx - padding * dy]])
    patch = cv2.warpAffine(gray, to_image, (r + 1 + 2 * padding, 2 * reach + 1),
                           flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=255)
    # Blurred one-pixel arcs can be much lighter than the filled walls.
    ink = cv2.adaptiveThreshold(patch, 255, cv2.ADAPTIVE_THRESH_MEAN_C,
                                cv2.THRESH_BINARY_INV, 15, 20)
    return ink, to_image


def _swing(ink: np.ndarray, to_image: np.ndarray, gap: Gap, center: Point, width: float) -> Symbol | None:
    """Require independent support for both leaf and arc, on the same side."""
    r = round(width)
    padding, mid = (ink.shape[1] - r - 1) // 2, ink.shape[0] // 2
    tolerance = max(1, round(0.022 * width))
    near = cv2.dilate(ink, np.ones((2 * tolerance + 1,) * 2, np.uint8)) > 0
    theta = np.linspace(0.18, math.pi / 2 - 0.15, 48)
    face = gap.thickness_px / 2
    offsets = np.rint([0, -face / 2, face / 2, -face, face]).astype(int)[:, None, None]
    lengths = np.linspace(0.8, 1.3, 21)[:, None]

    def support(side: int, end: bool, length: float) -> tuple[float, Point]:
        jamb = padding + (r if end else 0)
        margin = round(0.1 * length)
        columns = np.arange(jamb - margin, jamb + margin + 1)
        # Sample past the wall face to exclude the jamb lines of boxed vents.
        distances = np.linspace(max(face + 2, 0.3 * length), 0.75 * length, 24)
        rows = mid + side * np.rint(distances).astype(int)
        leaf = ink[rows[:, None], columns].mean(axis=0)
        if leaf.max() < 0.55 * 255:
            return 0.0, gap.start_px
        x = columns[np.argmax(leaf - abs(columns - jamb))]
        radii = lengths * length
        y = mid + offsets
        arc_x = x + (-1 if end else 1) * np.rint(radii * np.cos(theta)).astype(int)
        arc_y = y + side * np.rint(radii * np.sin(theta)).astype(int)
        leaf_y = y + side * np.rint(radii * np.linspace(0.25, 0.95, 32)).astype(int)
        # Prefer radii passing directly through ink to near misses on the
        # dilated arc, especially when locating a hinge on the wall face.
        arc = 0.8 * near[arc_y, arc_x].mean(axis=2) + 0.2 * ink[arc_y, arc_x].mean(axis=2) / 255
        scores = np.minimum(arc, near[leaf_y, x].mean(axis=2))
        best = np.argmax(scores.max(axis=1))
        hinge = to_image @ [x, y[best, 0, 0], 1]
        return float(scores[best].max()), (float(hinge[0]), float(hinge[1]))

    best = None
    for side in (-1, 1):
        first, hinge = support(side, False, width / 2)
        second = support(side, True, width / 2)[0] if first >= 0.70 else 0
        for end, paired, (score, pivot) in [(False, False, support(side, False, width)),
                                           (True, False, support(side, True, width)),
                                           (False, True, (min(first, second), hinge))]:
            if score < 0.70 or (best is not None and score <= best.confidence):
                continue
            best = Symbol("door", center, width, score, gap,
                          subtype="double" if paired else "single",
                          hinge_px=pivot,
                          swing_side="right" if side > 0 else "left",
                          swing_direction="clockwise" if (side > 0) != end else "counterclockwise")
    return best


def _panels(ink: np.ndarray, gap: Gap, center: Point, width: float,
            pixels_per_meter: float | None) -> Symbol | None:
    r = round(width)
    padding = (ink.shape[1] - r - 1) // 2
    mid = ink.shape[0] // 2 + round(gap.panel_offset_px)
    half = min(r, math.ceil(0.6 * gap.thickness_px) + 2)
    strip = ink[mid - half:mid + half + 1, padding:-padding] > 0
    # A slider has staggered tracks. Glazing lines cross both ends of the gap.
    left = strip[:, round(r * 0.08):round(r * 0.42)].mean(axis=1)
    right = strip[:, round(r * 0.58):round(r * 0.92)].mean(axis=1)
    through = np.minimum(left, right)
    rows = np.flatnonzero(through >= 0.70)
    # A clipped frame can leave only part of the centre stroke visible.
    partial = np.flatnonzero(strip.mean(axis=1) >= 0.15)
    clipped = gap.clipped and len(rows) and len(partial) and np.ptp(partial) >= 0.4 * gap.thickness_px
    if np.any(np.diff(rows) >= 2) or clipped:
        short = width <= (0.80 * pixels_per_meter if pixels_per_meter else 3.4 * gap.thickness_px)
        return Symbol("ventilator" if short else "window", center, width,
                      float(through[rows].mean()) * (0.8 if short else 0.95), gap)
    first, last = int(np.argmax(left - right)), int(np.argmax(right - left))
    support = min(left[first] - right[first], right[last] - left[last])
    if support >= 0.65 and abs(first - last) >= 2:
        return Symbol("door", center, width, float(support), gap, subtype="sliding")
    return None


def _join_codes(symbols: list[Symbol], texts: Iterable[TextItem]) -> None:
    codes = [t for t in texts if t.kind == "code" and t.code]
    pairs = []
    for i, symbol in enumerate(symbols):
        for j, item in enumerate(codes):
            distance = math.dist(symbol.center_px, item.center)
            reach = 1.2 if item.code and item.code.startswith(DOOR_CODES) else 0.65
            if distance <= max(reach * symbol.width_px, 3 * item.height):
                pairs.append((distance, i, j))
    used = set()
    for _, i, j in sorted(pairs):
        symbol = symbols[i]
        if symbol.code or j in used:
            continue
        used.add(j)
        symbol.code = codes[j].code
        # A small window and a ventilator may have identical linework.
        if symbol.type != "door" and symbol.code:
            if symbol.code.startswith("V"):
                symbol.type = "ventilator"
            elif symbol.code.startswith(("W", "KW")):
                symbol.type = "window"
            elif symbol.code.startswith(DOOR_CODES):
                symbol.type = "door"


def detect_symbols(image: np.ndarray, texts: Iterable[TextItem] = (), *,
                   filled: FilledWalls | None = None,
                   pixels_per_meter: float | None = None) -> list[Symbol]:
    """Read an 8-bit grayscale or BGR drawing. No OCR is run here.

    Supply extract_filled_walls(image) to retain wall IDs and orientation,
    or omit it to infer gaps from the image. Confidence measures stroke
    support and is not a calibrated probability. Swing detection assumes
    leaves drawn open at 90 degrees. Orphaned wall IDs are skipped.
    """
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image
    symbols = []
    gaps = _find_gaps(gray) if filled is None else _wall_gaps(filled)
    for gap in gaps:
        width = math.dist(gap.start_px, gap.end_px)
        if width < 12 or width > math.hypot(*gray.shape) or gap.thickness_px <= 0:
            continue
        center = tuple((a + b) / 2 for a, b in zip(gap.start_px, gap.end_px))
        ink, to_image = _strokes(gray, gap, width)
        symbol = _swing(ink, to_image, gap, center, width) or _panels(ink, gap, center, width, pixels_per_meter)
        if symbol:
            symbols.append(symbol)
    _join_codes(symbols, texts)
    return symbols
