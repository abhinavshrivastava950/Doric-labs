"""Small v1 plans exercising each rule independently of the parser."""

import json
import math
import sys
from copy import deepcopy
from dataclasses import replace
from pathlib import Path

import pytest
from pydantic import RootModel
from shapely.affinity import rotate
from shapely.geometry import Polygon

from pipeline.planjson import validate_plan
from rules import NATIONAL, evaluate, snap_to_standards
from rules.geometry import clear_rectangle

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from tools.synth.indian_plan import render_case


def room(rid, kind, w, h, x=0, y=0, name=""):
    return dict(id=rid, level_id="L", type=kind, name=name, polygon=[
        dict(x=x, y=y), dict(x=x+w, y=y), dict(x=x+w, y=y+h), dict(x=x, y=y+h),
    ])


def wall(wid, x, y, u, v, exterior=True):
    return dict(id=wid, level_id="L", kind="exterior" if exterior else "interior",
                start=dict(x=x, y=y), end=dict(x=u, y=v), thickness_m=0.2)


def op(oid, wid, position, width, kind="door", height=2.1, **extra):
    return dict(id=oid, wall_id=wid, position_m=position, width_m=width,
                height_m=height, type=kind, **extra)


@pytest.fixture
def plan():
    return dict(schema_version="1.0.0", id="house", units="m",
                source=dict(pixels_per_meter=100, scale_method="user", scale_confidence=1),
                meta=dict(created_at="2026-12-19T00:00:00Z", pipeline_version="test"),
                levels=[dict(id="L", elevation_m=0, height_m=2.8)],
                rooms=[room("a", "living", 4, 3), room("b", "bedroom", 4, 3, x=4.2)],
                walls=[wall("front", 8.2, -0.1, 0, -0.1), wall("mid", 4.1, 0, 4.1, 3, False)],
                openings=[op("main", "front", 7, 1), op("inside", "mid", 1.5, 0.9)])


def matches(plan, rule, **options):
    return [f for f in evaluate(plan, **options) if f.rule_id == rule]


def test_reachability_and_entrance(plan):
    assert not validate_plan(plan)
    assert not matches(plan, "unreachable")
    link = plan["openings"][1]
    link["type"] = "opening"
    assert not matches(plan, "unreachable")
    link["sill_m"] = 0.9
    assert matches(plan, "unreachable")[0].element_ids == ("b",)
    link.update(type="window", sill_m=0)
    plan["openings"].append(op("service", "front", 2, 0.8))
    assert matches(plan, "unreachable")[0].element_ids == ("b",)
    assert matches(plan, "unreachable", entrance_id="service")[0].element_ids == ("a",)
    with pytest.raises(ValueError, match="exterior"):
        evaluate(plan, entrance_id="inside")
    plan["openings"] = [link]
    assert len(matches(plan, "unreachable")) == 2


@pytest.mark.parametrize("kind", ["door", "window", "opening"])
@pytest.mark.parametrize("wet,name,clause", [
    ("toilet", "WC", "MBBL 4.5.4"), ("bathroom", "Bath", None),
    ("bathroom", "Bath + WC", "MBBL 4.5.4"),
    ("bathroom", "Shower / Water Closet", "MBBL 4.5.4"),
])
def test_kitchen_door(plan, wet, name, clause, kind):
    plan["rooms"][0]["type"] = "kitchen"
    plan["openings"][1]["type"] = kind
    assert not matches(plan, "wet_kitchen_door")
    plan["rooms"][1].update(type=wet, name=name)
    if clause is None and kind != "door":
        assert not matches(plan, "wet_kitchen_door")
        return
    finding, = matches(plan, "wet_kitchen_door")
    assert finding.tier == "integrity" and finding.severity == "error"
    assert set(finding.element_ids) == {"inside", "mid", "a", "b"}
    assert finding.clause == clause


def test_combined_room_override_for_ambiguous_label(plan):
    plan["rooms"][0]["type"] = "kitchen"
    plan["rooms"][1] = room("b", "bathroom", 1.5, 1.5, x=4.2, name="Attached")
    plan["openings"][1].update(type="window", position_m=0.75)
    assert not matches(plan, "wet_kitchen_door") and not matches(plan, "room_area")
    assert matches(plan, "wet_kitchen_door", combined_room_ids={"b"})[0].clause == "MBBL 4.5.4"
    assert matches(plan, "room_area", combined_room_ids={"b"})[0].element_ids == ("b",)
    with pytest.raises(ValueError, match="combined_room_ids"):
        evaluate(plan, combined_room_ids={"a"})


def test_raised_door_even_with_another_route(plan):
    plan["openings"].append(op("raised", "mid", 0.5, 0.8, sill_m=0.2))
    finding, = matches(plan, "door_sill")
    assert finding.tier == "integrity" and finding.element_ids[:2] == ("raised", "mid")
    assert not matches(plan, "unreachable")
    plan["openings"][-1]["sill_m"] = 0
    assert not matches(plan, "door_sill")


@pytest.mark.parametrize("kind", ["toilet", "bathroom"])
def test_wet_room_ventilation(plan, kind):
    plan["rooms"][1]["type"] = kind
    finding, = matches(plan, "wet_ventilation")
    assert finding.element_ids == ("b",)
    assert (finding.to_json()["tier"], finding.clause) == ("bye_law", "MBBL 4.5.3")
    vent = op("v", "front", 2, 0.6, "window", 0.45, subtype="ventilator")
    plan["openings"].append(vent)
    assert matches(plan, "wet_ventilation")[0].element_ids == ("b", "v")
    vent.update(width_m=1.5, height_m=0.2)
    assert matches(plan, "wet_ventilation")
    vent.update(width_m=1, height_m=0.3)
    assert not matches(plan, "wet_ventilation") and matches(plan, "ventilator_size")
    vent["subtype"] = "casement"
    assert not matches(plan, "wet_ventilation")
    vent["subtype"] = "fixed"
    assert matches(plan, "wet_ventilation")
    vent.update(subtype="ventilator", wall_id="mid")
    assert matches(plan, "wet_ventilation")


def test_explicit_shaft(plan):
    plan["rooms"][0]["type"] = "bathroom"
    plan["rooms"][1].update(type="other", name="Ventilation shaft")
    plan["openings"][1].update(type="window", subtype="ventilator", width_m=0.6, height_m=0.6)
    assert not matches(plan, "wet_ventilation") and not matches(plan, "unreachable")
    plan["rooms"][1]["name"] = "Lift shaft"
    assert matches(plan, "wet_ventilation")


@pytest.mark.parametrize("position", [0.2, 3.0])
def test_overhang_at_either_end(plan, position):
    plan["walls"][1]["end"]["y"] = 3.2
    plan["openings"][1].update(width_m=1, position_m=position)
    assert matches(plan, "opening_width")[0].element_ids[:2] == ("inside", "mid")


def test_touching_containment_and_opening_fit(plan):
    plan["rooms"][1] = room("b", "study", 3, 3, x=4)
    assert not matches(plan, "room_overlap")
    plan["rooms"][1] = room("b", "study", 2, 2, x=1)
    assert matches(plan, "room_overlap")[0].element_ids == ("a", "b")
    plan["openings"][1]["width_m"] = 3
    assert not matches(plan, "opening_width")
    plan["openings"][1]["width_m"] = 3.01
    assert matches(plan, "opening_width")[0].element_ids[:2] == ("inside", "mid")


@pytest.mark.parametrize("kind,name,area,width", [
    ("living", "", 9.5, 2.4), ("bedroom", "", 9.5, 2.4), ("kitchen", "", 5, 1.8),
    ("kitchen", "Kitchen / Dining", 7.5, 2.1), ("bathroom", "", 1.8, 1.2),
    ("toilet", "", 1.1, 0.9), ("bathroom", "Bath + WC", 2.8, 1.2),
    ("toilet", "BATH / W. C.", 2.8, 1.2), ("bathroom", "Shower + toilet", 2.8, 1.2),
])
def test_minimums_ignore_stale_area(plan, kind, name, area, width):
    plan["rooms"] = [room("a", kind, width, area / width, name=name)]
    assert not matches(plan, "room_area") and not matches(plan, "room_width")
    plan["rooms"] = [room("a", kind, width - 0.01, area / width, name=name)]
    plan["rooms"][0]["area_m2"] = 999
    assert matches(plan, "room_area")[0].tier == "bye_law"
    assert matches(plan, "room_width")[0].clause


def test_two_habitable_rooms(plan):
    plan["rooms"][1] = room("b", "study", 2.1, 7.5 / 2.1, x=4.2)
    assert not matches(plan, "room_width") and not matches(plan, "room_area")
    plan["rooms"][1] = room("b", "study", 2.1, 7, x=4.2)
    assert matches(plan, "room_width")[0].element_ids == ("b",)
    plan["rooms"][1] = room("b", "study", 2, 3, x=4.2)
    assert matches(plan, "room_width")[0].clause == "MBBL 4.3.1.2"
    assert matches(plan, "room_area")[0].clause == "MBBL 4.3.1.2"


def test_additional_habitable_rooms(plan):
    plan["rooms"].extend([room("c", "bedroom", 2.9, 3, y=4),
                          room("d", "dining", 2.1, 7.5 / 2.1, x=4, y=4)])
    assert not matches(plan, "room_area") and not matches(plan, "room_width")
    plan["rooms"][3] = room("d", "dining", 2, 3.6, x=4, y=4)
    assert matches(plan, "room_width")[0].element_ids == ("d",)
    assert matches(plan, "room_area")[0].element_ids == ("d",)
    plan["rooms"] = [room("a", "living", 3, 3, name="Living / Dining / Study"),
                     room("b", "bedroom", 2.9, 3, x=4)]
    assert [f.element_ids for f in matches(plan, "room_area")] == [("a",)]


def test_width_inside_l_shape_and_garage(plan):
    plan["rooms"] = [room("a", "living", 4, 4)]
    plan["rooms"][0]["polygon"] = [dict(x=x, y=y) for x, y in
                                   [(0, 0), (0, 4), (2, 4), (2, 2), (4, 2), (4, 0)]]
    assert matches(plan, "room_width")
    assert not matches(plan, "room_area") and not matches(plan, "span_review")
    plan["rooms"] = [room("a", "garage", 6, 3)]
    assert not matches(plan, "garage_size")
    plan["rooms"] = [room("a", "garage", 5.99, 3)]
    assert matches(plan, "garage_size")


def test_window_area_and_kitchen_uplift(plan):
    plan["rooms"] = [room("a", "bedroom", 4, 3)]
    window = op("window", "front", 5.2, 1, "window", 1.2)
    plan["openings"].append(window)
    assert not matches(plan, "window_area")
    window["subtype"] = "fixed"
    assert matches(plan, "window_area")[0].element_ids == ("a",)
    window["subtype"] = "casement"
    window["wall_id"], window["position_m"] = "mid", 1
    assert matches(plan, "window_area")
    window["wall_id"], window["position_m"] = "front", 5.2
    plan["rooms"][0]["type"] = "kitchen"
    assert matches(plan, "window_area")[0].element_ids == ("a", "window")
    plan["openings"].append(op("extra", "front", 4.4, 0.5, "window", 0.6))
    assert not matches(plan, "window_area")


def test_exit_and_profile_override(plan):
    assert not matches(plan, "exit_width")
    plan["openings"][0]["width_m"] = 0.99
    assert matches(plan, "exit_width")[0].tier == "bye_law"
    local = replace(NATIONAL, name="test", exit_width_m=0.99, plinth_m=0.6, window_fraction=0.2)
    assert not matches(plan, "exit_width", profile=local)
    assert matches(plan, "window_area", profile=local)[0].profile == "test"
    assert snap_to_standards(plan, local).plinth_m == 0.6
    assert NATIONAL.plinth_m == 0.45


def test_engineer_review(plan):
    plan["rooms"] = [room("a", "living", 3.5, 6)]
    assert not matches(plan, "span_review")
    plan["rooms"] = [room("a", "living", 3.51, 6)]
    finding, = matches(plan, "span_review")
    assert "for an engineer to verify" in finding.message
    assert (finding.tier, finding.severity) == ("structural", "warning")


def test_vastu_requires_explicit_north(plan):
    plan["rooms"][1]["type"] = "kitchen"
    assert not matches(plan, "kitchen_direction", north_deg=0)
    with pytest.raises(ValueError, match="north_deg"):
        evaluate(plan, vastu=True)
    finding, = matches(plan, "kitchen_direction", vastu=True, north_deg=0)
    assert (finding.tier, finding.severity) == ("vastu", "info")
    for north in (-45, 135):
        assert not matches(plan, "kitchen_direction", vastu=True, north_deg=north)


def test_practice_and_snap_copy(plan):
    plan["openings"][1]["width_m"] = 0.87
    plan["openings"].extend([
        op("w", "front", 2.5, 1.43, "window", 1.15),
        op("v", "front", 0.7, 0.6, "window", 0.45, subtype="ventilator"),
        op("plain", "front", 5, 1.08, "opening"),
    ])
    original = deepcopy(plan)
    model = RootModel[dict](plan)
    findings = evaluate(model)
    assert {f.rule_id for f in findings if f.tier == "practice"} == {
        "door_size", "window_size", "ventilator_size"}
    for f in findings:
        assert f.source_section.startswith("docs/research/indian-construction-standards.md#")
        assert f.code_edition and f.profile == "national"
        assert json.loads(json.dumps(f.to_json())) == f.to_json()
    snapped = snap_to_standards(model)
    assert plan == original and model.root == original
    assert not validate_plan(snapped.plan)
    assert not snapped.unsnapped_ids
    assert json.loads(json.dumps(snapped.to_json())) == snapped.to_json()
    assert [c.to_json() for c in snapped.changes] == snapped.to_json()["changes"]
    assert (snapped.plinth_m, snapped.lintel_m, snapped.floor_to_floor_m) == (0.45, 2.1, 3)
    assert snapped.plan["levels"][0] == dict(id="L", elevation_m=0.45, height_m=2.85)
    _, door, win, vent, plain = snapped.plan["openings"]
    assert door["width_m"] == 0.9 and door["sill_m"] == 0
    assert (win["width_m"], win["height_m"], win["sill_m"]) == (1.5, 1.2, 0.9)
    assert (vent["width_m"], vent["height_m"], vent["sill_m"]) == (0.6, 0.6, 1.5)
    assert plain == original["openings"][-1]
    assert not [f for f in evaluate(snapped.plan) if f.tier == "practice"]
    assert not snap_to_standards(snapped.plan).changes


def test_snap_respects_ends_neighbours_and_height(plan):
    plan["levels"][0].update(height_m=3.4, slab_thickness_m=0.2)
    plan["openings"].extend([op("tight", "front", 0.45, 0.8, "window", 1),
                             op("near", "front", 1.4, 0.8, "window", 1)])
    result = snap_to_standards(plan)
    assert result.unsnapped_ids == ["tight", "near"]
    assert result.floor_to_floor_m == 3.2 and result.plan["levels"][0]["height_m"] == 3
    assert not validate_plan(result.plan)
    plan["openings"].append(op("arch", "front", 4, 1, "opening", 3.1))
    result = snap_to_standards(plan)
    assert "L" in result.unsnapped_ids and not validate_plan(result.plan)


def test_rotated_rectangle_hole_and_widest_clear_space():
    square = Polygon([(0, 0), (4, 0), (4, 4), (0, 4)],
                     holes=[[(1, 1), (3, 1), (3, 3), (1, 3)]])
    assert square.area == 12
    assert clear_rectangle(square) == pytest.approx((1, 4))
    assert clear_rectangle(rotate(square, 27)) == pytest.approx((1, 4))
    long_arm = Polygon([(0, 0), (10, 0), (10, 2), (3, 2), (3, 3), (0, 3)])
    assert clear_rectangle(rotate(long_arm, 31)) == pytest.approx((3, 3))


def test_sloping_rooms_and_garage_fit(plan):
    def sloping(kind, w, h):
        r = room("a", kind, w, h)
        r["polygon"][2]["x"] -= 0.5
        plan["rooms"] = [r]

    sloping("living", 5, 2.3)
    assert matches(plan, "room_width")
    sloping("living", 5, 4)
    assert not matches(plan, "room_width") and matches(plan, "span_review")
    sloping("garage", 6, 3)
    assert matches(plan, "garage_size")
    sloping("garage", 6.5, 3)
    assert not matches(plan, "garage_size")
    # The largest square is 4 x 4 but there is also a 6 x 3 bay.
    plan["rooms"][0]["polygon"] = [dict(x=x, y=y) for x, y in
                                   [(0, 0), (6, 0), (6, 3), (4, 3), (4, 4), (0, 4)]]
    assert not matches(plan, "garage_size")


def test_snap_order_and_simultaneous_expansion(plan):
    plan["rooms"] = [room("a", "bedroom", 5, 3)]
    plan["walls"] = [wall("front", 0, -0.1, 5, -0.1)]
    plan["openings"] = [op("w1", "front", 1, 1.4, "window", 1.2),
                        op("w2", "front", 2.3, 1, "window", 1.2)]
    first = snap_to_standards(plan)
    plan["openings"].reverse()
    second = snap_to_standards(plan)
    assert first.changes == second.changes
    assert first.unsnapped_ids == second.unsnapped_ids == []
    assert first.plan["openings"] == second.plan["openings"][::-1]
    assert [w["width_m"] for w in first.plan["openings"]] == [1.2, 1.2]


def test_equal_width_entry_choice_is_stable(plan):
    plan["openings"].append(op("service", "front", 2, 1))
    first = snap_to_standards(plan)
    plan["openings"].reverse()
    assert first.changes == snap_to_standards(plan).changes


def test_snap_protects_single_and_aggregate_window_area(plan):
    plan["rooms"] = [room("a", "kitchen", 3.2, 3)]
    plan["openings"] = [op("k", "front", 7, 1.2, "window", 1.2)]
    assert not matches(plan, "window_area")
    result = snap_to_standards(plan)
    assert result.unsnapped_ids == ["k"] and not matches(result.plan, "window_area")
    assert result.plan["openings"] == plan["openings"]
    plan["rooms"] = [room("a", "kitchen", 6.4, 3)]
    plan["openings"].append(op("w", "front", 4, 1.2, "window", 1.2))
    result = snap_to_standards(plan)
    assert len(result.unsnapped_ids) == 1 and not matches(result.plan, "window_area")


def test_snap_end_margin(plan):
    plan["openings"] = [op("w", "front", 0.6, 1, "window", 1.2)]
    assert snap_to_standards(plan).unsnapped_ids == ["w"]
    plan["openings"][0]["position_m"] = 0.65
    result = snap_to_standards(plan)
    assert not result.unsnapped_ids and result.plan["openings"][0]["width_m"] == 1.2


def test_simple_house():
    path = ROOT / "packages/plan-schema/examples/simple-house.json"
    house = json.loads(path.read_text(encoding="utf-8"))
    assert not [f for f in evaluate(house) if f.tier == "integrity"]
    assert matches(house, "wet_ventilation")[0].element_ids == ("r_bath", "vent_bath")
    snapped = snap_to_standards(house).plan
    assert not validate_plan(snapped)
    assert not matches(snapped, "wet_ventilation")


@pytest.mark.parametrize("seed", range(20))
def test_synthetic_ground_truth_integrity(plan, seed):
    _, truth = render_case(seed)
    ppm = truth["pixels_per_meter"]

    def point(px):
        return dict(x=px[0] / ppm, y=px[1] / ppm)

    plan["source"]["pixels_per_meter"] = ppm
    plan["rooms"] = [dict(id=r["id"], level_id="L", type=r["type"], name=r["name"],
                          polygon=list(map(point, r["polygon_px"]))) for r in truth["rooms"]]
    plan["walls"] = [dict(id=f"w{i}", level_id="L", kind=w["kind"], thickness_m=w["thickness_m"],
                          start=point(w["start_px"]), end=point(w["end_px"]))
                     for i, w in enumerate(truth["wall_segments"])]
    plan["openings"] = []
    for i, symbol in enumerate(truth["openings"]):
        index = symbol["wall_index"]
        start = truth["wall_segments"][index]["start_px"]
        position = math.dist(start, symbol["center_px"]) / ppm
        height = {"door": 2.1, "window": 1.2, "ventilator": 0.45}[symbol["type"]]
        kind = "door" if symbol["type"] == "door" else "window"
        plan["openings"].append(op(f"o{i}", f"w{index}", position, symbol["width_m"], kind, height,
                                   subtype=symbol["subtype"], sill_m=2.1 - height))
    assert not validate_plan(plan)
    assert not [f for f in evaluate(plan) if f.tier == "integrity"]
