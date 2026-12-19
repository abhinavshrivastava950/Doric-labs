"""Findings are independent of snapping. Inspect the original and the result separately."""

import math
import re
from collections import defaultdict
from collections.abc import Collection
from itertools import combinations

from shapely.geometry import GeometryCollection, Point, Polygon

from .geometry import EPS, Opening, Plan, clear_rectangle, entrance, fits_rectangle, openings, plan_dict, room_shapes
from .profiles import HABITABLE, LEVELS, LIGHT, NATIONAL, OPENINGS, ROOMS, TIERS, WET_ROOMS, Minimum, Profile
from .results import Finding, Tier
from .snap import opening_kind, schedule


def _combined_label(label: str) -> bool:
    label = label.lower()
    bath = re.search(r"\b(bath(?:room)?|shower)\b", label)
    wc = re.search(r"\b(w\.?\s*c|toilet|water\s*closet)\b", label)
    return bool(bath and wc)


def _reachable(links: list[Opening], main: Opening | None) -> set[str]:
    neighbours = defaultdict(set)
    for op in links:
        if op.passage and len(op.rooms) == 2:
            left, right = op.rooms
            neighbours[left].add(right)
            neighbours[right].add(left)
    seen = set()
    todo = list(main.rooms) if main else []
    while todo:
        room = todo.pop()
        if room not in seen:
            seen.add(room)
            todo.extend(neighbours[room] - seen)
    return seen


def _minimum(room: dict, primary: str | None, combined: set[str], profile: Profile) -> Minimum | None:
    kind = room["type"]
    label = room.get("name", "").lower()
    if kind in HABITABLE:
        return profile.habitable if room["id"] == primary else profile.second
    if kind == "kitchen":
        return profile.kitchen_dining if re.search(r"\bdining\b", label) else profile.kitchen
    if kind in ("toilet", "bathroom"):
        if room["id"] in combined:
            return profile.combined
        return profile.toilet if kind == "toilet" else profile.bathroom
    return None


def _direction(poly: Polygon, centre: Point, north_deg: float) -> str | None:
    dx, dy = poly.centroid.x - centre.x, poly.centroid.y - centre.y
    if math.hypot(dx, dy) < EPS:
        return None
    bearing = math.degrees(math.atan2(dx, -dy)) - north_deg
    return ("N", "NE", "E", "SE", "S", "SW", "W", "NW")[math.floor((bearing + 22.5) / 45) % 8]


def evaluate(plan: Plan, profile: Profile = NATIONAL, *, entrance_id: str | None = None,
             combined_room_ids: Collection[str] | None = None,
             vastu: bool = False, north_deg: float | None = None) -> list[Finding]:
    """North is clockwise from page up. Vastu requires a user-supplied reference."""
    if vastu and (north_deg is None or not math.isfinite(north_deg)):
        raise ValueError("Provide north_deg to enable Vastu")
    data = plan_dict(plan)
    rooms = {room["id"]: room for room in data["rooms"]}
    wet = {rid for rid, room in rooms.items() if room["type"] in ("toilet", "bathroom")}
    if combined_room_ids is None:
        combined = {rid for rid in wet if _combined_label(rooms[rid].get("name", ""))}
    else:
        combined = set(combined_room_ids)
        if not combined <= wet:
            raise ValueError("combined_room_ids must identify bathrooms or toilets")
    shafts = {rid for rid, room in rooms.items() if room["type"] == "other"
              and re.fullmatch(r"(?:(?:ventilation|air|vent)\s+)?shaft", room.get("name", "").strip(), re.I)}
    shapes = room_shapes(data)
    links = openings(data, shapes)
    main = entrance(links, entrance_id)
    findings = []

    def report(rule: str, tier: Tier, message: str, ids: tuple[str, ...], source: str,
               clause: str | None = None) -> None:
        severity = {"structural": "warning", "practice": "warning", "vastu": "info"}.get(tier, "error")
        findings.append(Finding(rule, tier, severity, message, ids, source, profile.name, profile.edition, clause))

    reachable = _reachable(links, main)
    for rid in rooms:
        if rid not in reachable and rid not in shafts:
            report("unreachable", "integrity", f"{rid} has no route from the entrance.", (rid,), TIERS)
    for a, b in combinations(shapes, 2):
        if shapes[a].intersection(shapes[b]).area > EPS ** 2:
            report("room_overlap", "integrity", f"{a} and {b} overlap.", (a, b), TIERS)

    windows = defaultdict(list)
    vents = defaultdict(list)
    for op in links:
        item = op.item
        width, height = item["width_m"], item["height_m"]
        kind = opening_kind(op)
        start, end = item["position_m"] - width / 2, item["position_m"] + width / 2
        if start < -EPS or end > op.length + EPS:
            report("opening_width", "integrity", f"Opening spans {start:g}–{end:g} m outside a {op.length:g} m wall.",
                   op.ids, TIERS)
        if item["type"] == "door" and item.get("sill_m", 0) > 0:
            report("door_sill", "integrity", "A door must start at floor level.", op.ids, TIERS)
        types = {rooms[r]["type"] for r in op.rooms}
        if "kitchen" in types and wet.intersection(op.rooms):
            wc = "toilet" in types or bool(combined.intersection(op.rooms))
            if wc or item["type"] == "door":
                report("wet_kitchen_door", "integrity", f"Direct {kind} between kitchen and wet room.",
                       op.ids, WET_ROOMS if wc else TIERS, "MBBL 4.5.4" if wc else None)
        if op is main and width + EPS < profile.exit_width_m:
            report("exit_width", "bye_law", f"Main exit {width:g} m needs at least {profile.exit_width_m:g} m.",
                   op.ids, OPENINGS)
        if op.exterior_window:
            for rid in op.rooms:
                windows[rid].append(item)
        if op.exterior_window or (op.openable_window and shafts.intersection(op.rooms)):
            for rid in op.rooms:
                vents[rid].append(item)

        sizes = schedule(op, main, rooms, profile)
        if sizes and math.dist((width, height), sizes[0]) > EPS:
            w, h = sizes[0]
            report(f"{kind}_size", "practice",
                   f"{kind.capitalize()} {width:g} × {height:g} m. Nearest schedule size is {w:g} × {h:g} m.",
                   op.ids, OPENINGS)

    habitable = [rid for rid in rooms if rooms[rid]["type"] in HABITABLE]
    primary = min(habitable, key=lambda rid: (-shapes[rid].area, rid), default=None)
    centre = GeometryCollection(list(shapes.values())).envelope.centroid if vastu else None
    for rid, room in rooms.items():
        kind, poly = room["type"], shapes[rid]
        limit = _minimum(room, primary, combined, profile)
        width, _ = clear_rectangle(poly)
        if limit and poly.area + EPS < limit.area_m2:
            report("room_area", "bye_law", f"{kind} area {poly.area:g} m² is below {limit.area_m2:g} m².",
                   (rid,), ROOMS, limit.clause)
        if limit and width + EPS < limit.width_m:
            report("room_width", "bye_law", f"{kind} width {width:g} m is below {limit.width_m:g} m.",
                   (rid,), ROOMS, limit.clause)
        if kind == "garage" and not fits_rectangle(poly, *profile.garage_m):
            w, h = profile.garage_m
            report("garage_size", "bye_law", f"Private garage needs {w:g} × {h:g} m clear.",
                   (rid,), ROOMS, "MBBL 4.9.2")
        if width > profile.review_span_m + EPS:
            report("span_review", "structural",
                   f"Short room span {width:g} m exceeds the {profile.review_span_m:g} m slab reference. "
                   "Beam and column layout is for an engineer to verify.", (rid,), LEVELS)

        if rid in wet:
            area, side = profile.ventilator_area_m2, profile.ventilator_side_m
            if not any(v["width_m"] * v["height_m"] + EPS >= area
                       and min(v["width_m"], v["height_m"]) + EPS >= side for v in vents[rid]):
                report("wet_ventilation", "bye_law",
                       f"{kind.capitalize()} needs a window or ventilator to open air or a shaft "
                       f"of at least {area:g} m² with both sides at least {side:g} m.",
                       (rid, *(v["id"] for v in vents[rid])), LIGHT, "MBBL 4.5.3")

        required = profile.window_requirement(kind, poly.area)
        if required:
            actual = sum(w["width_m"] * w["height_m"] for w in windows[rid])
            if actual + EPS < required:
                ids = (rid, *(w["id"] for w in windows[rid]))
                report("window_area", "bye_law",
                       f"Exterior window area {actual:g} m² is below {required:g} m².", ids, LIGHT,
                       "MBBL 4.30.1 note 3" if kind == "kitchen" else "MBBL 4.30.1")

        if centre is not None and north_deg is not None and kind == "kitchen":
            direction = _direction(poly, centre, north_deg)
            if direction and direction not in ("SE", "NW"):
                report("kitchen_direction", "vastu",
                       f"Kitchen lies {direction}. Vastu preference is SE, with NW as an alternative.",
                       (rid,), TIERS)
    return findings
