"""Opt-in PlanJSON 2.0 migration and validation. The live emitter remains v1."""

import json
import math
from collections import Counter
from copy import deepcopy
from functools import lru_cache
from itertools import pairwise
from pathlib import Path

from jsonschema import Draft202012Validator

from .planjson import SLAB_THICKNESS_M, check_plan_consistency as check_v1_geometry

SCHEMA_VERSION = "2.0"
SCHEMA_PATH = Path(__file__).resolve().parents[3] / "packages" / "plan-schema" / "planjson.v2.schema.json"
EPS_M = 1e-6
RISE_TOLERANCE_M = 0.001


def upgrade_v1_to_v2(plan: dict) -> dict:
    """Return an independent v2 copy of a consistent PlanJSON 1.0.0 plan."""
    if plan.get("schema_version") != "1.0.0":
        raise ValueError("Expected PlanJSON 1.0.0")

    result = deepcopy(plan)
    result["schema_version"] = SCHEMA_VERSION
    levels = sorted(result["levels"], key=lambda level: level["elevation_m"])
    for index, level in enumerate(levels):
        level["index"] = index
        level.setdefault("name", "Ground" if index == 0 else f"Level {index}")
        slab = level.setdefault("slab_thickness_m", SLAB_THICKNESS_M)
        if index + 1 < len(levels):
            rise = levels[index + 1]["elevation_m"] - level["elevation_m"]
        else:
            rise = level["height_m"] + slab
        level["floor_to_floor_m"] = round(rise, 6)

    wall_levels = {wall["id"]: wall["level_id"] for wall in result["walls"]}
    for opening in result["openings"]:
        if opening["wall_id"] not in wall_levels:
            raise ValueError(f"Unknown wall_id {opening['wall_id']}")
        opening["level_id"] = wall_levels[opening["wall_id"]]
    for stair in result.get("stairs", []):
        if stair["type"] == "u_shaped":
            stair["type"] = "dog_legged"
    return result


@lru_cache(maxsize=1)
def _validator() -> Draft202012Validator:
    return Draft202012Validator(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))


def _length(start: dict, end: dict) -> float:
    return math.hypot(end["x"] - start["x"], end["y"] - start["y"])


def _check_gates(site: dict) -> list[str]:
    problems = []
    plot = site.get("plot", [])
    for gate in site.get("compound_wall", {}).get("gates", []):
        if "edge_index" not in gate:
            continue
        # JSON Schema treats integral floats such as 0.0 as integers.
        edge = int(gate["edge_index"])
        if edge >= len(plot):
            problems.append(f"gate: unknown plot edge {edge}")
            continue
        length = _length(plot[edge], plot[(edge + 1) % len(plot)])
        if min(gate["position_m"], length - gate["position_m"]) + EPS_M < gate["width_m"] / 2:
            problems.append(f"gate exceeds plot edge {edge}")
    return problems


def check_plan_consistency(plan: dict) -> list[str]:
    """Check relationships after shape validation, including the v1 geometry rules."""
    problems = []
    levels = {level["id"]: level for level in plan["levels"]}
    walls = {wall["id"]: wall for wall in plan["walls"]}
    rooms = {room["id"]: room for room in plan["rooms"]}
    openings = {op["id"]: op for op in plan["openings"]}
    structure = plan.get("structure", {})
    members = structure.get("columns", []) + structure.get("beams", [])
    roofs = plan.get("roof", [])
    stairs = plan.get("stairs", [])

    # The v1 opening height check looks up the host wall's level unconditionally.
    for wall in walls.values():
        if wall["level_id"] not in levels:
            problems.append(f"wall {wall['id']}: unknown level_id {wall['level_id']}")
    if problems:
        return problems
    problems.extend(check_v1_geometry(plan))

    elements = set(levels) | set(walls) | set(rooms) | set(openings) | {s["id"] for s in stairs}
    for member in members:
        if "id" in member:
            if member["id"] in elements:
                problems.append(f"duplicate id: {member['id']}")
            elements.add(member["id"])
    for item in [*members, *roofs, *openings.values()]:
        if "level_id" in item and item["level_id"] not in levels:
            problems.append(f"unknown level_id {item['level_id']}")
    for key, items in (("index", levels.values()), ("level_id", roofs)):
        for value, count in Counter(item[key] for item in items if key in item).items():
            if count > 1:
                problems.append(f"duplicate {key}: {value}")
    for level in levels.values():
        if "plinth_height_m" in level and level["index"] != 0:
            problems.append(f"level {level['id']}: plinth_height_m belongs on the ground floor")
        if level.get("floor_to_floor_m", math.inf) < level["height_m"] - EPS_M:
            problems.append(f"level {level['id']}: floor_to_floor_m below clear height")
    for lower, upper in pairwise(sorted(levels.values(), key=lambda level: level["index"])):
        rise = upper["elevation_m"] - lower["elevation_m"]
        if rise <= 0:
            problems.append(f"level {upper['id']}: elevation_m must increase with index")
        elif "floor_to_floor_m" in lower and abs(lower["floor_to_floor_m"] - rise) > RISE_TOLERANCE_M:
            problems.append(f"level {lower['id']}: floor_to_floor_m disagrees with elevation of {upper['id']}")

    for op in openings.values():
        wall = walls.get(op["wall_id"])
        if wall and wall["level_id"] != op["level_id"]:
            problems.append(f"opening {op['id']}: level_id differs from wall")
    for items, key in ((openings.values(), "rooms"), (rooms.values(), "adjacent_room_ids")):
        for item in items:
            for rid in item.get(key, []):
                if rid not in rooms or rid == item["id"] or rooms[rid]["level_id"] != item["level_id"]:
                    problems.append(f"{item['id']}: invalid {key} reference {rid}")
    if "entrance_opening_id" in plan:
        entrance = openings.get(plan["entrance_opening_id"])
        if (not entrance or entrance["type"] not in ("door", "opening")
                or entrance.get("sill_m", 0) != 0
                or walls.get(entrance["wall_id"], {}).get("kind") != "exterior"):
            problems.append("entrance_opening_id must identify a floor-level door or passage on an exterior wall")

    for stair in stairs:
        if "to_level_id" not in stair:
            continue
        origin = stair["level_id"]
        target = stair["to_level_id"]
        if target not in levels:
            problems.append(f"stair {stair['id']}: unknown to_level_id {target}")
            continue
        if origin not in levels:
            continue  # Already reported by check_v1_geometry.
        rise = levels[target]["elevation_m"] - levels[origin]["elevation_m"]
        if rise <= 0:
            problems.append(f"stair {stair['id']}: to_level_id must be higher than the origin")
        elif "risers" in stair and "riser_m" in stair:
            if abs(stair["risers"] * stair["riser_m"] - rise) > RISE_TOLERANCE_M:
                problems.append(f"stair {stair['id']}: risers * riser_m disagrees with level elevations")

    for beam in structure.get("beams", []):
        if beam["start"] == beam["end"]:
            problems.append("beam has zero length")
    for shade in structure.get("chajjas", []):
        if shade["opening_id"] not in openings:
            problems.append(f"chajja: unknown opening_id {shade['opening_id']}")
    for run in plan.get("kitchen_runs", []):
        wall = walls.get(run["wall_id"])
        if not wall:
            problems.append(f"kitchen run: unknown wall_id {run['wall_id']}")
        elif not run["start_m"] < run["end_m"] <= _length(wall["start"], wall["end"]) + EPS_M:
            problems.append(f"kitchen run: invalid interval on {wall['id']}")

    problems.extend(_check_gates(plan.get("site", {})))
    for key in plan.get("style", {}).get("parts", {}):
        if key not in elements:
            problems.append(f"style.parts: unknown element {key}")
    for finding in plan.get("findings", []):
        for key in finding["element_ids"]:
            if key not in elements:
                problems.append(f"finding {finding['rule_id']}: unknown element {key}")
    return problems


def validate_plan(plan: dict) -> list[str]:
    """Return schema errors first, then consistency errors for well-shaped plans."""
    errors = [f"{error.json_path}: {error.message}" for error in _validator().iter_errors(plan)]
    return errors or check_plan_consistency(plan)
