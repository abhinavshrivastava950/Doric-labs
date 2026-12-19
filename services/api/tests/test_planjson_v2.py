"""Contract, migration and cross-reference tests for the opt-in v2 schema."""

import json
from copy import deepcopy
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

from pipeline.planjson_v2 import SCHEMA_PATH, upgrade_v1_to_v2, validate_plan

EXAMPLES = SCHEMA_PATH.parent / "examples"
V2 = EXAMPLES / "v2"


def read(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture
def house():
    return read(V2 / "g-plus-one.json")


def test_schema():
    Draft202012Validator.check_schema(read(SCHEMA_PATH))


@pytest.mark.parametrize("path", sorted(V2.glob("*.json")), ids=lambda p: p.name)
def test_v2_example(path):
    assert validate_plan(read(path)) == []


@pytest.mark.parametrize("path", sorted(EXAMPLES.glob("*.json")), ids=lambda p: p.name)
def test_upgrade_matches_twin_without_mutating_input(path):
    plan = read(path)
    original = deepcopy(plan)
    upgraded = upgrade_v1_to_v2(plan)
    assert upgraded == read(V2 / path.name)
    assert validate_plan(upgraded) == []
    assert upgrade_v1_to_v2(plan) == upgraded
    upgraded["meta"]["warnings"] = ["edited"]
    upgraded["walls"].clear()
    assert plan == original


def test_upgrade_defaults_and_legacy_stair():
    plan = read(EXAMPLES / "simple-house.json")
    plan["levels"] = [{"id": "L0", "elevation_m": 0, "height_m": 2.8}]
    plan["stairs"] = [{
        "id": "s", "level_id": "L0", "type": "u_shaped", "polygon": plan["rooms"][0]["polygon"],
    }]
    upgraded = upgrade_v1_to_v2(plan)
    assert validate_plan(upgraded) == []
    assert upgraded["levels"] == [{
        "id": "L0", "index": 0, "name": "Ground", "elevation_m": 0, "height_m": 2.8,
        "slab_thickness_m": 0.15, "floor_to_floor_m": 2.95,
    }]
    assert upgraded["stairs"][0]["type"] == "dog_legged"
    assert upgraded["stairs"][0]["level_id"] == "L0"
    assert "from_level_id" not in upgraded["stairs"][0]
    assert "to_level_id" not in upgraded["stairs"][0]
    assert "entrance_opening_id" not in upgraded
    assert "north_deg" not in upgraded["meta"]


def test_upgrade_uses_wall_level_and_preserves_order():
    plan = read(EXAMPLES / "simple-house.json")
    plan["levels"].insert(0, {"id": "up", "elevation_m": 3.1, "height_m": 2.9})
    plan["walls"][0]["level_id"] = "up"
    upgraded = upgrade_v1_to_v2(plan)
    assert validate_plan(upgraded) == []
    assert [lv["index"] for lv in upgraded["levels"]] == [1, 0]
    assert upgraded["levels"][1]["floor_to_floor_m"] == 3.1
    assert upgraded["openings"][0]["level_id"] == "up"


def test_upgrade_rejects_wrong_version_and_missing_wall(house):
    with pytest.raises(ValueError, match="1.0.0"):
        upgrade_v1_to_v2(house)
    plan = read(EXAMPLES / "simple-house.json")
    plan["openings"][0]["wall_id"] = "missing"
    with pytest.raises(ValueError, match="wall_id"):
        upgrade_v1_to_v2(plan)


def test_g_plus_one(house):
    assert [lv["name"] for lv in house["levels"]] == ["Ground", "First", "Terrace"]
    assert len(house["findings"]) == 2
    assert house["roof"][0]["mumty"] and house["site"]["compound_wall"]["gates"]
    assert [(s["level_id"], s["to_level_id"]) for s in house["stairs"]] == [("L0", "L1"), ("L1", "L2")]
    elevations = {level["id"]: level["elevation_m"] for level in house["levels"]}
    for stair in house["stairs"]:
        rise = elevations[stair["to_level_id"]] - elevations[stair["level_id"]]
        assert stair["type"] == "dog_legged"
        assert stair["risers"] * stair["riser_m"] == pytest.approx(rise)
    assert house["findings"][0]["tier"] == "bye_law"


def test_stair_limits_and_rounded_rise_with_unordered_levels(house):
    ground, first, terrace = house["levels"]
    ground["floor_to_floor_m"] = 3.04
    first["elevation_m"] = ground["elevation_m"] + ground["floor_to_floor_m"]
    terrace["elevation_m"] = first["elevation_m"] + first["floor_to_floor_m"]
    house["levels"].reverse()
    house["stairs"][0]["riser_m"] = 0.190
    house["stairs"][1].update(risers=20, riser_m=0.150)
    assert validate_plan(house) == []
    house["stairs"][1].update(risers=18, riser_m=0.166667)
    assert validate_plan(house) == []


def test_exterior_passage_can_be_entrance(house):
    entry = house["openings"][0]
    entry.update(type="opening", subtype="arch")
    for key in ("hinge", "swing_side", "sill_m"):
        del entry[key]
    assert validate_plan(house) == []
    entry["sill_m"] = 0.1
    assert any("entrance_opening_id" in error for error in validate_plan(house))


def test_finding_clause_required_even_when_null(house):
    finding = house["findings"][1]
    assert finding["clause"] is None
    assert validate_plan(house) == []
    del finding["clause"]
    assert any("clause" in error for error in validate_plan(house))


def test_level_index_required(house):
    del house["levels"][1]["index"]
    assert any("index" in error for error in validate_plan(house))


def test_level_order_without_floor_to_floor_measurements(house):
    del house["levels"][0]["floor_to_floor_m"]
    del house["levels"][1]["floor_to_floor_m"]
    assert validate_plan(house) == []
    house["levels"][1]["index"] = 3
    assert any("elevation_m must increase" in error for error in validate_plan(house))


def test_gate_on_closing_edge(house):
    gate = house["site"]["compound_wall"]["gates"][0]
    gate["edge_index"] = 3.0
    assert validate_plan(house) == []
    del gate["position_m"]
    assert any("position_m" in error for error in validate_plan(house))


def test_opening_requires_its_level(house):
    del house["openings"][0]["level_id"]
    assert any("level_id" in error for error in validate_plan(house))


@pytest.mark.parametrize("path,value", [
    ("schema_version", "1.0.0"),
    ("levels", []),
    ("levels.0.floor_to_floor_m", 0),
    ("levels.0.plinth_height_m", -1),
    ("meta.north_deg", 360),
    ("source.scale_method", "unverified"),
    ("openings.0.rooms", ["living", "bath0", "kitchen"]),
    ("openings.0.rooms", ["living", "living"]),
    ("openings.0.use", "garage"),
    ("rooms.0.use", ["wc", "wc"]),
    ("stairs.0.from_level_id", "L0"),
    ("stairs.0.risers", 1.5),
    ("stairs.0.riser_m", 0.149),
    ("stairs.0.riser_m", 0.191),
    ("stairs.0.tread_m", 0.249),
    ("stairs.0.handedness", "left"),
    ("structure.columns.0.size.depth_m", -1),
    ("structure.beams.0.typo", True),
    ("roof.0.water_tank.capacity_l", 0),
    ("site.compound_wall.gates.0.width_m", -2),
    ("site.planting.0", []),
    ("style.preset", "unknown"),
    ("style.parts.entry", ""),
    ("findings.0.tier", "bye-law"),
    ("findings.0.tier", "advice"),
    ("findings.0.severity", "fatal"),
])
def test_invalid_shape(house, path, value):
    replace(house, path, value)
    assert not Draft202012Validator(read(SCHEMA_PATH)).is_valid(house)
    assert validate_plan(house)


@pytest.mark.parametrize("path,value,reason", [
    ("levels.1.index", 0, "duplicate index"),
    ("levels.0.floor_to_floor_m", 4, "floor_to_floor_m"),
    ("levels.1.elevation_m", 3.5, "floor_to_floor_m"),
    ("levels.1.plinth_height_m", 0.45, "ground floor"),
    ("walls.0.level_id", "unknown", "unknown level_id"),
    ("rooms.0.level_id", "unknown", "unknown level_id"),
    ("rooms.0.adjacent_room_ids", ["living"], "adjacent_room_ids"),
    ("rooms.0.adjacent_room_ids", ["bedroom"], "adjacent_room_ids"),
    ("openings.0.level_id", "L1", "differs from wall"),
    ("openings.0.rooms", ["bedroom"], "invalid rooms"),
    ("openings.0.wall_id", "unknown", "unknown wall_id"),
    ("openings.0.position_m", 99, "outside wall"),
    ("entrance_opening_id", "frontWindow0", "entrance_opening_id"),
    ("entrance_opening_id", "bathDoor0", "entrance_opening_id"),
    ("openings.0.sill_m", 0.1, "entrance_opening_id"),
    ("stairs.0.risers", 14, "risers"),
    ("stairs.0.to_level_id", "L2", "risers"),
    ("stairs.0.level_id", "missing", "unknown level_id"),
    ("stairs.0.to_level_id", "L0", "higher"),
    ("stairs.1.to_level_id", "L0", "higher"),
    ("stairs.0.to_level_id", "missing", "unknown to_level_id"),
    ("structure.columns.0.id", "entry", "duplicate id"),
    ("structure.beams.0.level_id", "missing", "unknown level_id"),
    ("structure.chajjas.0.opening_id", "missing", "unknown opening_id"),
    ("roof.0.level_id", "missing", "unknown level_id"),
    ("site.compound_wall.gates.0.edge_index", 4, "unknown plot edge"),
    ("site.compound_wall.gates.0.position_m", 0, "exceeds plot edge"),
    ("kitchen_runs.0.wall_id", "missing", "unknown wall_id"),
    ("kitchen_runs.0.end_m", 2, "invalid interval"),
    ("kitchen_runs.0.end_m", 9, "invalid interval"),
    ("style.parts.missing", "door.main.solid.modern", "unknown element"),
    ("findings.0.element_ids", ["missing"], "unknown element"),
])
def test_invalid_relationship(house, path, value, reason):
    replace(house, path, value)
    assert any(reason in error for error in validate_plan(house))


def replace(plan, path, value):
    *parents, field = path.split(".")
    for key in parents:
        plan = plan[int(key) if isinstance(plan, list) else key]
    plan[int(field) if isinstance(plan, list) else field] = value
