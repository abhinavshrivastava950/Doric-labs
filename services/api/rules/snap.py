"""Shared opening schedules for practice checks and non-mutating corrections."""

from copy import deepcopy
from math import dist

from pipeline.planjson import OPENING_END_MARGIN_M

from .geometry import EPS, Opening, Plan, entrance, openings, plan_dict, room_shapes
from .profiles import LEVELS, NATIONAL, OPENINGS, Profile
from .results import Change, SnapResult


def opening_kind(op: Opening) -> str:
    if op.item.get("subtype") == "ventilator":
        return "ventilator"
    return op.item["type"]


def schedule(op: Opening, main: Opening | None, rooms: dict[str, dict],
             profile: Profile) -> list[tuple[float, float]]:
    """Applicable table F sizes in order of increasing W/H distance."""
    types = {rooms[r]["type"] for r in op.rooms}
    kind = opening_kind(op)
    head = profile.lintel_m
    if kind == "ventilator":
        sizes = profile.ventilators_m
    elif kind == "window":
        if "kitchen" in types:
            sizes = (profile.kitchen_window_m,)
        elif "staircase" in types:
            sizes = (profile.stair_window_m,)
        elif "bedroom" in types:
            sizes = profile.bedroom_windows_m
        elif types & {"living", "great_room", "hall"}:
            sizes = profile.living_windows_m
        else:
            sizes = (*profile.bedroom_windows_m, *profile.living_windows_m,
                     profile.kitchen_window_m, profile.stair_window_m)
    elif kind == "door":
        if op is main:
            low, high = profile.entrance_width_m
            width = min(high, max(low, op.item["width_m"]))
            sizes = ((width, head), (low, head))
        elif types & {"toilet", "bathroom"}:
            sizes = ((profile.wet_door_m, head),)
        elif "balcony" in types:
            sizes = tuple((w, head) for w in profile.balcony_widths_m)
        elif "pooja" in types:
            sizes = (profile.pooja_door_m,)
        elif "bedroom" in types:
            sizes = ((profile.bedroom_door_m, head),)
        elif "kitchen" in types:
            sizes = ((profile.kitchen_door_m, head),)
        else:
            sizes = ((profile.kitchen_door_m, head), (profile.bedroom_door_m, head))
    else:
        return []
    current = (op.item["width_m"], op.item["height_m"])
    return sorted(sizes, key=lambda size: dist(current, size))


def snap_to_standards(plan: Plan, profile: Profile = NATIONAL, *,
                      entrance_id: str | None = None) -> SnapResult:
    """Return a v1 copy. Keep centres fixed and disclose openings with no safe fit."""
    original = plan_dict(plan)
    data = deepcopy(original)
    changes = []
    unsnapped = []

    def set_value(item: dict, field: str, value: float, source: str) -> None:
        if field not in item or abs(item[field] - value) > EPS:
            changes.append(Change(item["id"], field, item.get(field), value, source))
            item[field] = value

    level = data["levels"][0]
    slab = level.get("slab_thickness_m", 0.15)  # PlanJSON v1 default
    low, high = profile.floor_range_m
    spacing = min(high, max(low, level["height_m"] + slab))
    set_value(level, "elevation_m", profile.plinth_m, LEVELS)
    clear_height = round(spacing - slab, 6)
    if clear_height <= 0:
        raise ValueError("Slab leaves no clear height within the profile's floor spacing")

    shapes = room_shapes(original)
    links = openings(original, shapes)
    main = entrance(links, entrance_id)
    rooms = {room["id"]: room for room in original["rooms"]}
    targets = {item["id"]: item for item in data["openings"]}
    # Resolve competing expansions consistently, giving narrow openings first choice.
    links.sort(key=lambda op: (op.item["width_m"], op.wall["id"], op.item["position_m"], op.item["id"]))
    reserved = {op.item["id"]: op.item["width_m"] for op in links}
    surplus = {rid: -profile.window_requirement(room["type"], shapes[rid].area)
               for rid, room in rooms.items()}
    for op in links:
        if op.exterior_window:
            for rid in op.rooms:
                surplus[rid] += op.item["width_m"] * op.item["height_m"]

    for op in links:
        item = op.item
        oid = item["id"]
        sizes = schedule(op, main, rooms, profile)
        if not sizes:
            continue
        position = item["position_m"]
        available = min(position, op.length - position) - OPENING_END_MARGIN_M
        for other in links:
            if other is not op and other.wall is op.wall:
                gap = abs(position - other.item["position_m"]) - reserved[other.item["id"]] / 2
                available = min(available, gap)
        for width, height in sizes:
            sill = 0.0 if item["type"] == "door" else round(profile.lintel_m - height, 6)
            if width / 2 > available + EPS or sill < 0:
                continue
            if sill + height > (op.wall.get("height_m") or clear_height) + EPS:
                continue
            if op.exterior_window:
                delta = width * height - item["width_m"] * item["height_m"]
                if delta < 0 and any(surplus[rid] + delta < -EPS for rid in op.rooms):
                    continue
                for rid in op.rooms:
                    surplus[rid] += delta
            reserved[oid] = max(reserved[oid], width)
            set_value(targets[oid], "width_m", width, OPENINGS)
            set_value(targets[oid], "height_m", height, OPENINGS)
            set_value(targets[oid], "sill_m", sill, LEVELS)
            break
        else:
            unsnapped.append(oid)
    full_height = (targets[op.item["id"]] for op in links if not op.wall.get("height_m"))
    if any(item.get("sill_m", 0) + item["height_m"] > clear_height + EPS for item in full_height):
        unsnapped.append(level["id"])
        spacing = level["height_m"] + slab
    else:
        set_value(level, "height_m", clear_height, LEVELS)
    return SnapResult(data, changes, profile.plinth_m, profile.lintel_m, spacing, unsnapped)
