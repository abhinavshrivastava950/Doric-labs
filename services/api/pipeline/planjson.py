"""
Convert pipeline output (ParseResult + GeometryResult) into PlanJSON v1.

PlanJSON is the contract with the 3D builder (packages/plan-schema). The
pipeline works in image pixels and its detections are noisy, so this module
also repairs what the builder cannot handle: it converts to meters, decides
which walls are exterior from the rooms on each side, snaps openings onto
their walls so they always fit, and picks a sensible door swing. Every plan
it returns is validated against the schema and the consistency rules.
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Optional

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

from models.geometry import GeometryResult
from models.parsing import Opening, ParseResult, WallSegment

SCHEMA_VERSION = "1.0.0"
PIPELINE_VERSION = "0.5.0"
SCHEMA_PATH = Path(__file__).resolve().parents[3] / "packages" / "plan-schema" / "planjson.schema.json"

LEVEL_ID = "L0"
LEVEL_HEIGHT_M = 2.8
SLAB_THICKNESS_M = 0.15
DOOR_HEIGHT_M = 2.1
WINDOW_HEIGHT_M = 1.2
WINDOW_SILL_M = 0.9
LINTEL_M = 2.1               # Indian practice: door heads, window heads and ventilators align at 2.1 m
VENTILATOR_HEIGHT_M = 0.45   # common 600 x 450 mm bath/kitchen ventilator
MIN_WALL_LENGTH_M = 0.05
MIN_OPENING_WIDTH_M = 0.3
OPENING_END_MARGIN_M = 0.05   # keep openings this far from wall ends
SNAP_DISTANCE_M = 0.6         # an orphan opening must be this close to a wall

ROOM_TYPES = {
    "living", "bedroom", "kitchen", "dining", "bathroom", "toilet", "hall", "hallway", "foyer", "study",
    "pooja", "staircase", "balcony", "closet", "utility", "laundry", "garage", "great_room", "other",
}
# Rooms a door normally swings away from (circulation and shared spaces).
CIRCULATION = {"hallway", "hall", "foyer", "living", "great_room", "dining", "staircase", "other"}

SCALE_METHODS = {
    "scale_bar": "dimension_text",
    "vlm_estimate": "dimension_text",
    "vlm_cv_fusion": "room_dimensions",
    "door_width": "door_width",
    "user_override": "user",
    "default": "default",
}


def _pt(x: float, y: float) -> dict:
    return {"x": round(x, 4), "y": round(y, 4)}


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class _Wall:
    """A wall in meters, plus the geometry helpers the converter needs."""

    def __init__(self, seg: WallSegment, ppm: float, flagged_exterior: bool, partition: bool):
        self.id = seg.id
        self.x0, self.y0 = seg.start.x / ppm, seg.start.y / ppm
        self.x1, self.y1 = seg.end.x / ppm, seg.end.y / ppm
        self.length = math.hypot(self.x1 - self.x0, self.y1 - self.y0)
        self.thickness = seg.thickness_m if seg.thickness_m and seg.thickness_m > 0 else 0.15
        self.flagged_exterior = flagged_exterior
        self.partition = partition
        self.kind = "interior"

    @property
    def unit(self) -> tuple[float, float]:
        return ((self.x1 - self.x0) / self.length, (self.y1 - self.y0) / self.length)

    @property
    def right(self) -> tuple[float, float]:
        # With y pointing down the page, "right" of a wall running in +x is +y.
        ux, uy = self.unit
        return (-uy, ux)

    def at(self, along: float, side: float = 0.0) -> tuple[float, float]:
        ux, uy = self.unit
        rx, ry = self.right
        return (self.x0 + ux * along + rx * side, self.y0 + uy * along + ry * side)

    def project(self, x: float, y: float) -> tuple[float, float]:
        """Distance along the wall of the closest point, and the distance to it."""
        ux, uy = self.unit
        t = (x - self.x0) * ux + (y - self.y0) * uy
        t_clamped = min(max(t, 0.0), self.length)
        px, py = self.x0 + ux * t_clamped, self.y0 + uy * t_clamped
        return t, math.hypot(x - px, y - py)


def _room_at(rooms: list[tuple[str, Polygon]], x: float, y: float) -> Optional[str]:
    p = Point(x, y)
    for room_type, poly in rooms:
        if poly.contains(p):
            return room_type
    return None


FOOTPRINT_CLOSING_M = 1.0   # bridges gaps between detected room outlines and walls


def _footprint(rooms: list[tuple[str, Polygon]]):
    """The building's floor area: all rooms merged, with gaps up to ~2 m closed."""
    if not rooms:
        return None
    merged = unary_union([poly for _, poly in rooms])
    return merged.buffer(FOOTPRINT_CLOSING_M, join_style=2).buffer(-FOOTPRINT_CLOSING_M, join_style=2)


def _wall_kind(wall: _Wall, footprint) -> str:
    """Exterior if one side of the wall is outside the building footprint."""
    if footprint is None or footprint.is_empty:
        return "exterior" if wall.flagged_exterior else "interior"
    probe = wall.thickness / 2 + 0.3
    for side in (probe, -probe):
        inside = sum(footprint.contains(Point(*wall.at(wall.length * f, side))) for f in (0.25, 0.5, 0.75))
        if inside < 2:
            return "exterior"
    return "partition" if wall.partition else "interior"


def _door_swing(wall: _Wall, along: float, rooms: list[tuple[str, Polygon]]) -> str:
    probe = wall.thickness / 2 + 0.45
    right = _room_at(rooms, *wall.at(along, probe))
    left = _room_at(rooms, *wall.at(along, -probe))
    if right and not left:
        return "right"      # exterior door: swing into the house
    if left and not right:
        return "left"
    if right and left and (left in CIRCULATION) != (right in CIRCULATION):
        return "left" if right in CIRCULATION else "right"  # into the private room
    return "right"


def build_planjson(
    parse_result: ParseResult,
    geometry_result: Optional[GeometryResult],
    plan_id: str,
    name: Optional[str] = None,
    llm_calls: int = 0,
    texts: Optional[list] = None,
) -> dict:
    """Build a PlanJSON v1 dict. Call `validate_plan` on the result before trusting it."""
    warnings: list[str] = []
    ppm = parse_result.scale.pixels_per_meter
    if not ppm or ppm <= 0:
        ppm = 50.0
        warnings.append("No usable scale; assumed 50 px per meter.")
    if parse_result.scale.method == "default":
        warnings.append("Scale was guessed. Set one known length to correct the model's size.")

    # Rooms
    rooms_out, room_polys = [], []
    for room in parse_result.rooms:
        coords = [(v.x / ppm, v.y / ppm) for v in room.vertices]
        if len(coords) < 3:
            continue
        poly = Polygon(coords)
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.is_empty or poly.area < 0.5 or poly.geom_type != "Polygon":
            warnings.append(f"Dropped room '{room.label}': its outline could not be read.")
            continue
        room_type = room.room_type if room.room_type in ROOM_TYPES else "other"
        ring = list(poly.exterior.coords)[:-1]
        rooms_out.append({
            "id": room.id, "level_id": LEVEL_ID, "name": room.label, "type": room_type,
            "polygon": [_pt(x, y) for x, y in ring], "area_m2": round(poly.area, 2),
        })
        room_polys.append((room_type, poly))

    # Walls
    if geometry_result and geometry_result.classified_walls:
        sources = [(cw.wall, cw.classification == "partition") for cw in geometry_result.classified_walls]
    else:
        sources = [(w, False) for w in parse_result.walls]
    walls: list[_Wall] = []
    seen_ids: set[str] = set()
    for seg, partition in sources:
        wall = _Wall(seg, ppm, seg.is_exterior, partition)
        if wall.length < MIN_WALL_LENGTH_M or wall.id in seen_ids:
            continue
        seen_ids.add(wall.id)
        walls.append(wall)
    footprint = _footprint(room_polys)
    for wall in walls:
        wall.kind = _wall_kind(wall, footprint)
    walls_by_id = {w.id: w for w in walls}

    # Openings
    openings_out = []
    for op in parse_result.openings:
        built = _place_opening(op, walls_by_id, walls, ppm, room_polys)
        if isinstance(built, str):
            warnings.append(built)
        else:
            openings_out.append(built)

    image_w, image_h = parse_result.image_dims
    return {
        "schema_version": SCHEMA_VERSION,
        "id": plan_id,
        **({"name": name} if name else {}),
        "units": "m",
        "source": {
            "image_width_px": int(image_w),
            "image_height_px": int(image_h),
            "pixels_per_meter": round(float(ppm), 4),
            "scale_method": SCALE_METHODS.get(parse_result.scale.method, "default"),
            "scale_confidence": round(min(max(float(parse_result.scale.confidence), 0.0), 1.0), 3),
        },
        "levels": [{
            "id": LEVEL_ID, "name": "Ground floor", "elevation_m": 0.0,
            "height_m": LEVEL_HEIGHT_M, "slab_thickness_m": SLAB_THICKNESS_M,
        }],
        "walls": [{
            "id": w.id, "level_id": LEVEL_ID, "start": _pt(w.x0, w.y0), "end": _pt(w.x1, w.y1),
            "thickness_m": round(w.thickness, 3), "height_m": None, "kind": w.kind,
        } for w in walls],
        "openings": openings_out,
        "rooms": rooms_out,
        "stairs": [],
        "annotations": _annotations(texts, ppm) if texts else [
            {"text": r["name"], "position": _pt(*_centroid(poly)), "kind": "room_name"}
            for r, (_, poly) in zip(rooms_out, room_polys) if r.get("name")
        ],
        "meta": {
            "created_at": _now(),
            "pipeline_version": PIPELINE_VERSION,
            "llm_calls": int(llm_calls),
            "warnings": warnings,
        },
    }


def _annotations(texts: list, ppm: float) -> list[dict]:
    kinds = {"room_name": "room_name", "size": "dimension", "dimension": "dimension"}
    out = []
    for t in texts:
        x, y = t.center
        out.append({"text": t.text.strip(), "position": _pt(x / ppm, y / ppm), "kind": kinds.get(t.kind, "other")})
    return out


def _centroid(poly: Polygon) -> tuple[float, float]:
    c = poly.representative_point()
    return (c.x, c.y)


def _place_opening(op: Opening, walls_by_id: dict[str, _Wall], walls: list[_Wall], ppm: float,
                   rooms: list[tuple[str, Polygon]]) -> dict | str:
    """Return a PlanJSON opening, or a warning string explaining why it was dropped."""
    x, y = op.position.x / ppm, op.position.y / ppm
    wall = walls_by_id.get(op.parent_wall_id or "")
    if wall is None:
        best = min(walls, key=lambda w: w.project(x, y)[1], default=None)
        if best is None or best.project(x, y)[1] > best.thickness / 2 + SNAP_DISTANCE_M:
            return f"Dropped {op.type} {op.id}: no wall near it."
        wall = best

    width = float(op.width_m)
    if not math.isfinite(width) or width < MIN_OPENING_WIDTH_M:
        return f"Dropped {op.type} {op.id}: width {width:.2f} m is too small."
    usable = wall.length - 2 * OPENING_END_MARGIN_M
    if usable < MIN_OPENING_WIDTH_M:
        return f"Dropped {op.type} {op.id}: wall {wall.id} is too short."
    width = min(width, usable)

    along, _ = wall.project(x, y)
    half = width / 2
    along = min(max(along, OPENING_END_MARGIN_M + half), wall.length - OPENING_END_MARGIN_M - half)

    out = {
        "id": op.id, "wall_id": wall.id, "type": op.type,
        "position_m": round(along, 4), "width_m": round(width, 3),
    }
    if op.type == "door":
        out.update({
            "subtype": "double" if width >= 1.2 else "single",
            "height_m": DOOR_HEIGHT_M, "sill_m": 0.0, "hinge": "start",
            "swing_side": _door_swing(wall, along, rooms),
        })
    elif (op.code or "").upper().startswith("V"):
        out.update({"subtype": "ventilator", "height_m": VENTILATOR_HEIGHT_M,
                    "sill_m": round(LINTEL_M - VENTILATOR_HEIGHT_M, 3)})
    else:
        out.update({"subtype": "casement", "height_m": WINDOW_HEIGHT_M, "sill_m": WINDOW_SILL_M})
    return out


# ── Validation ────────────────────────────────────────────

@lru_cache(maxsize=1)
def _validator():
    from jsonschema import Draft202012Validator
    return Draft202012Validator(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))


def check_plan_consistency(plan: dict) -> list[str]:
    """Rules JSON Schema cannot express. Returns a list of problems (empty = OK)."""
    problems = []
    levels = {lv["id"] for lv in plan["levels"]}
    walls = {w["id"]: w for w in plan["walls"]}

    ids = [x["id"] for key in ("levels", "walls", "openings", "rooms", "stairs") for x in plan.get(key, [])]
    dupes = {i for i in ids if ids.count(i) > 1}
    if dupes:
        problems.append(f"duplicate ids: {sorted(dupes)}")

    for key in ("walls", "rooms", "stairs"):
        for item in plan.get(key, []):
            if item["level_id"] not in levels:
                problems.append(f"{key} {item['id']}: unknown level_id {item['level_id']}")

    for w in plan["walls"]:
        if math.dist((w["start"]["x"], w["start"]["y"]), (w["end"]["x"], w["end"]["y"])) <= 0:
            problems.append(f"wall {w['id']}: zero length")

    for op in plan["openings"]:
        wall = walls.get(op["wall_id"])
        if wall is None:
            problems.append(f"opening {op['id']}: unknown wall_id {op['wall_id']}")
            continue
        length = math.dist((wall["start"]["x"], wall["start"]["y"]), (wall["end"]["x"], wall["end"]["y"]))
        lo, hi = op["position_m"] - op["width_m"] / 2, op["position_m"] + op["width_m"] / 2
        if lo < -1e-6 or hi > length + 1e-6:
            problems.append(f"opening {op['id']}: spans {lo:.2f}-{hi:.2f} m outside wall length {length:.2f} m")
        level_h = next(lv["height_m"] for lv in plan["levels"] if lv["id"] == wall["level_id"])
        if op.get("sill_m", 0) + op["height_m"] > (wall.get("height_m") or level_h) + 1e-6:
            problems.append(f"opening {op['id']}: taller than its wall")
    return problems


def validate_plan(plan: dict) -> list[str]:
    """Schema errors plus consistency problems. Empty list means the plan is valid."""
    errors = [f"{'/'.join(map(str, e.path)) or '(root)'}: {e.message}" for e in _validator().iter_errors(plan)]
    return errors or check_plan_consistency(plan)
