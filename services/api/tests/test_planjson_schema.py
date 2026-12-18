"""PlanJSON contract tests: every example validates against the schema and is geometrically consistent."""
import json
import math
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

SCHEMA_DIR = Path(__file__).resolve().parents[3] / "packages" / "plan-schema"
SCHEMA = json.loads((SCHEMA_DIR / "planjson.schema.json").read_text(encoding="utf-8"))
EXAMPLES = sorted((SCHEMA_DIR / "examples").glob("*.json"))


def test_schema_is_valid():
    Draft202012Validator.check_schema(SCHEMA)


def test_examples_exist():
    assert EXAMPLES, "packages/plan-schema/examples/ should contain at least one plan"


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


@pytest.mark.parametrize("path", EXAMPLES, ids=lambda p: p.name)
def test_example_is_valid(path):
    plan = json.loads(path.read_text(encoding="utf-8"))
    errors = [f"{list(e.path)}: {e.message}" for e in Draft202012Validator(SCHEMA).iter_errors(plan)]
    assert not errors, "\n".join(errors)
    assert not check_plan_consistency(plan)
