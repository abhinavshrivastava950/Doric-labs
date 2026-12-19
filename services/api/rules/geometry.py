"""PlanJSON v1 wall-centre coordinates and clear room polygons."""

import math
from dataclasses import dataclass
from itertools import pairwise

from pydantic import BaseModel
from shapely.affinity import rotate
from shapely.geometry import LineString, MultiPoint, Point, Polygon

EPS = 1e-6  # same fit tolerance as pipeline.planjson.check_plan_consistency
Plan = dict | BaseModel


def plan_dict(plan: Plan) -> dict:
    data = plan.model_dump(mode="json", by_alias=True, exclude_none=True) if isinstance(plan, BaseModel) else plan
    if data["schema_version"] != "1.0.0" or len(data["levels"]) != 1:
        raise ValueError("Expected a single-level PlanJSON v1 plan")
    return data


def xy(point: dict) -> tuple[float, float]:
    return point["x"], point["y"]


def room_shapes(data: dict) -> dict[str, Polygon]:
    shapes = {}
    for room in data["rooms"]:
        poly = Polygon([xy(p) for p in room["polygon"]])
        if not poly.is_valid:
            raise ValueError(f"Invalid polygon for room {room['id']}")
        shapes[room["id"]] = poly
    return shapes


def _align(poly: Polygon) -> Polygon:
    edges = list(poly.exterior.coords)
    a, b = max(zip(edges, edges[1:]), key=lambda edge: math.dist(*edge))
    angle = math.atan2(b[1] - a[1], b[0] - a[0])
    return rotate(poly, -angle, origin=a, use_radians=True)


def _fits(aligned: Polygon, width: float, height: float) -> bool:
    """Exclude centres where the rectangle would intersect any boundary segment."""
    centres = aligned
    dx, dy = width / 2, height / 2
    for ring in (aligned.exterior, *aligned.interiors):
        for a, b in pairwise(ring.coords):
            swept = MultiPoint([(x + i, y + j) for x, y in (a, b)
                                for i in (-dx, dx) for j in (-dy, dy)]).convex_hull
            centres = centres.difference(swept)
            if centres.is_empty:
                return False
    return centres.area > 0


def fits_rectangle(poly: Polygon, width: float, length: float) -> bool:
    """Allow exact fits at the wall faces in either orientation."""
    aligned = _align(poly)
    return (_fits(aligned, width - EPS, length - EPS)
            or _fits(aligned, length - EPS, width - EPS))


def clear_rectangle(poly: Polygon) -> tuple[float, float]:
    """Maximize the short side in the longest wall's axes. Oblique rooms return a square."""
    aligned = _align(poly)
    rings = [list(r.coords) for r in (aligned.exterior, *aligned.interiors)]
    left, bottom, right, top = aligned.bounds
    if any(min(abs(x - u), abs(y - v)) > EPS
           for coords in rings for (x, y), (u, v) in zip(coords, coords[1:])):
        # A square fits iff some rectangle with that short side fits.
        low, high = 0.0, min(right - left, top - bottom)
        while high - low > EPS / 2:
            side = (low + high) / 2
            if side == low or side == high:
                break
            if _fits(aligned, side, side):
                low = side
            else:
                high = side
        return low, low
    if not aligned.interiors and (aligned.equals(aligned.envelope) or len(rings[0]) == 5):
        return tuple(sorted((right - left, top - bottom)))

    # Intersect occupied intervals across strips between successive vertex heights.
    ys = sorted({round(y, 6) for coords in rings for _, y in coords})
    strips = []
    for y0, y1 in zip(ys, ys[1:]):
        mid = (y0 + y1) / 2
        section = aligned.intersection(LineString([(left, mid), (right, mid)]))
        parts = section.geoms if hasattr(section, "geoms") else [section]
        strips.append([(s.bounds[0], s.bounds[2]) for s in parts if s.length > EPS])

    best = (0.0, 0.0)
    for start in range(len(strips)):
        runs = [(left, right)]
        for end in range(start, len(strips)):
            runs = [(max(l, x), min(r, u)) for l, r in runs for x, u in strips[end]
                    if min(r, u) > max(l, x) + EPS]
            if not runs:
                break
            width = max(r - l for l, r in runs)
            height = ys[end + 1] - ys[start]
            candidate = tuple(sorted((width, height)))
            best = max(best, candidate)
    return best


@dataclass(frozen=True)
class Opening:
    item: dict
    wall: dict
    length: float
    rooms: tuple[str, ...]

    @property
    def ids(self) -> tuple[str, ...]:
        return (self.item["id"], self.wall["id"], *self.rooms)

    @property
    def passage(self) -> bool:
        return self.item["type"] in ("door", "opening") and self.item.get("sill_m", 0) == 0

    @property
    def openable_window(self) -> bool:
        return self.item["type"] == "window" and self.item.get("subtype") != "fixed"

    @property
    def exterior_window(self) -> bool:
        return self.openable_window and self.wall["kind"] == "exterior"


def openings(data: dict, shapes: dict[str, Polygon]) -> list[Opening]:
    walls = {wall["id"]: wall for wall in data["walls"]}
    result = []
    for item in data["openings"]:
        wall = walls[item["wall_id"]]
        (x, y), (u, v) = xy(wall["start"]), xy(wall["end"])
        length = math.hypot(u - x, v - y)
        dx, dy = (u - x) / length, (v - y) / length
        cx, cy = x + dx * item["position_m"], y + dy * item["position_m"]
        sides = []
        for sign in (-1, 1):
            # Probe half a wall thickness past the face to tolerate rounded outlines.
            offset = sign * wall["thickness_m"]
            face = Point(cx - dy * offset, cy + dx * offset)
            room = next((rid for rid, poly in shapes.items() if poly.covers(face)), None)
            if room is not None and room not in sides:
                sides.append(room)
        result.append(Opening(item, wall, length, tuple(sides)))
    return result


def entrance(links: list[Opening], entrance_id: str | None) -> Opening | None:
    """Use the widest exterior door when v1 cannot distinguish main and service entries."""
    doors = [op for op in links if op.passage and op.item["type"] == "door"
             and op.wall["kind"] == "exterior" and len(op.rooms) == 1]
    if entrance_id is not None:
        for op in doors:
            if op.item["id"] == entrance_id:
                return op
        raise ValueError(f"{entrance_id} is not an exterior entrance to a room")
    return min(doors, key=lambda op: (-op.item["width_m"], op.item["id"]), default=None)
