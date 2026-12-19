"""Geometry, orientation, failure and gate invariants for the offline benchmark."""
import copy
import json
import math
import sys
from collections import Counter
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from tools.eval import report, run
from tools.eval.gate import regressions
from tools.eval.metrics import _axis, _wall_counts, score, summarize
from tools.eval.report import evaluate
from tools.synth import indian_plan
from tools.synth.indian_plan import V1, as_photo, draw, render_case


def _perfect(t):
    ppm = t["pixels_per_meter"]

    def pt(p):
        return {"x": p[0] / ppm, "y": p[1] / ppm}

    walls = [{"id": str(i), "start": pt(w["start_px"]), "end": pt(w["end_px"])}
             for i, w in enumerate(t["wall_segments"])]
    rooms = [{"id": r["id"], "polygon": list(map(pt, r["polygon_px"])), "name": r["name"],
              "area_m2": r["area_m2"]} for r in t["rooms"]]
    openings = []
    for op in t["openings"]:
        index = op["wall_index"]
        start = t["wall_segments"][index]["start_px"]
        openings.append({"wall_id": str(index), "position_m": math.dist(start, op["center_px"]) / ppm,
                         "type": "door" if op["type"] == "door" else "window",
                         "subtype": op["subtype"], "hinge": op["hinge"], "swing_side": op["swing_side"]})
    return {"source": {"pixels_per_meter": ppm}, "walls": walls, "rooms": rooms, "openings": openings}


def test_v1_coverage_and_oracle():
    features = set()
    counts = Counter()
    for seed in V1:
        _, t = render_case(seed)
        assert t["bhk"] == sum(r["type"] == "bedroom" for r in t["rooms"])
        features.update((t["bhk"], t["style"], t["units"], t["facing"], tuple(t["plot_ft"])))
        features.update(op["subtype"] for op in t["openings"])
        features.update(r["type"] for r in t["rooms"])
        counts["photos"] += int(t["photo"])
        counts.update(score(t, _perfect(t)))
    assert features >= {1, 2, 3, 4, "filled", "hatched", "double-line", "north", "east", "south", "west",
                        "ft-in", "mm", (20, 30), (40, 60), "single", "sliding", "double", "ventilator", "staircase"}
    assert len(V1) == 100 and counts["photos"] == 20
    for metric, value in summarize(counts)["metrics"].items():
        assert value == (0 if "error" in metric else 1), metric


def test_repeatable_photo_and_aligned_truth():
    clean, original = draw(10)
    image, rotated = render_case(10, photo=True)
    assert original["style"] == "filled"
    assert image.tobytes() == as_photo(clean).tobytes()
    assert rotated != original and json.loads(json.dumps(rotated)) == rotated
    for wall in rotated["wall_segments"]:
        x, y = map(round, wall["start_px"])
        assert image.crop((x-4, y-4, x+5, y+5)).convert("L").getextrema()[0] < 160


@pytest.mark.parametrize("seed", [1, 5])
def test_render_only_change_invalidates_benchmark(monkeypatch, seed):
    monkeypatch.setattr(report, "V1", [seed])
    _, truth = render_case(seed)
    base = evaluate([(truth, _perfect(truth))])

    def changed_draw(seed):
        image, labels = draw(seed)
        image.paste("black", (0, 0, 10, 10))
        return image, labels

    monkeypatch.setattr(indian_plan, "draw", changed_draw)
    _, changed = render_case(seed)
    result = evaluate([(changed, _perfect(changed))])
    assert changed.pop("image_sha256") != truth.pop("image_sha256")
    assert changed == truth
    assert result["truth_sha256"] != base["truth_sha256"]
    assert regressions(base, result)


def test_reversal_and_wrong_swing():
    _, t = draw(7)
    p = _perfect(t)
    wall = p["walls"][0]
    op = p["openings"][0]
    wall["start"], wall["end"] = wall["end"], wall["start"]
    op["position_m"] = math.dist(tuple(wall["start"].values()), tuple(wall["end"].values())) - op["position_m"]
    op["swing_side"] = "left"
    op["hinge"] = "end" if op["hinge"] == "start" else "start"
    assert summarize(score(t, p))["metrics"]["swing_accuracy"] == 1
    op["swing_side"] = "right"
    assert summarize(score(t, p))["metrics"]["swing_accuracy"] < 1


def test_disconnected_and_confused_openings():
    _, t = draw(7)
    p = _perfect(t)
    p["openings"].pop(0)
    vent = next(o for o in p["openings"] if o["subtype"] == "ventilator")
    vent["subtype"] = "casement"
    p["openings"].append(vent)
    result = summarize(score(t, p))
    assert result["confusion"]["ventilator"]["window"] == 1
    assert result["confusion"]["none"]["window"] == 1
    assert result["confusion"]["door"]["none"] == 1
    assert result["metrics"]["rooms_reachable"] == result["metrics"]["plans_connected"] == 0


@pytest.mark.parametrize("kind", ["opening", "door"])
def test_opening_confusion_preserves_truth_and_requires_window_for_ventilator(kind):
    _, t = draw(7)
    p = _perfect(t)
    p["openings"][0]["type"] = "opening"
    vent = next(o for o in p["openings"] if o["subtype"] == "ventilator")
    vent["type"] = kind
    result = summarize(score(t, p))
    matrix = result["confusion"]
    truth = Counter(op["type"] for op in t["openings"])
    for key in ("door", "window", "ventilator", "opening"):
        assert sum(matrix[key].values()) == truth[key]
    assert matrix["door"]["opening"] == matrix["ventilator"][kind] == 1
    assert result["metrics"]["door_recall"] < 1
    assert result["metrics"]["ventilator_recall"] == 0


def test_missing_room_fields_use_polygon_in_plan_meters():
    _, t = draw(1)
    p = _perfect(t)
    room = p["rooms"][0]
    del room["name"], room["area_m2"]
    p["source"]["pixels_per_meter"] *= 2
    for point in room["polygon"]:
        point["x"] /= 2
        point["y"] /= 2
    p["rooms"] = [room]
    m = summarize(score(t, p))["metrics"]
    assert m["room_precision"] == 1 and m["room_name_accuracy"] == 0
    assert m["room_area_error"] == pytest.approx(.75)


def test_duplicate_wall_area_name_and_scale():
    _, t = draw(1)
    p = _perfect(t)
    p["walls"].append(dict(p["walls"][0], id="extra"))
    p["rooms"][0]["area_m2"] *= 2
    p["rooms"][0]["name"] = "wrong"
    m = summarize(score(t, p))["metrics"]
    assert m["wall_precision"] < 1 == m["wall_recall"]
    assert m["room_area_error"] == pytest.approx(1 / len(p["rooms"]), abs=1e-6)
    assert m["room_name_accuracy"] < 1 == m["room_recall"]
    p["source"]["pixels_per_meter"] *= 1.5
    assert summarize(score(t, p))["metrics"]["scale_error"] == 0.5


def test_wall_split_and_transverse_error():
    _, t = draw(1)
    p = _perfect(t)
    wall = p["walls"][0]
    midpoint = {k: (wall["start"][k] + wall["end"][k]) / 2 for k in ("x", "y")}
    p["walls"].append(dict(wall, id="split", start=midpoint.copy()))
    wall["end"] = midpoint
    assert summarize(score(t, p))["metrics"]["wall_f1"] == 1

    def shift():
        for half in (wall, p["walls"][-1]):
            half["start"]["y"] += .1
            half["end"]["y"] += .1

    shift()
    assert score(t, p)["wall_offset"] == pytest.approx(.1 * (t["plot_ft"][0] - 2) * .3048)
    shift()
    assert summarize(score(t, p))["metrics"]["wall_recall"] < 1


@pytest.mark.parametrize("sign", [-1, 1])
def test_wall_error_splits_at_nearest_line_switch(sign):
    truth = [_axis((0, 0), (2, 0))]
    predicted = [_axis((0, 0), (2, .14)), _axis((0, sign * .14), (2, 0))]
    counts = _wall_counts(truth, predicted)
    assert counts["wall_hit"] == pytest.approx(2)
    assert counts["wall_offset"] / counts["wall_hit"] == pytest.approx(.035)


def test_failure_and_partial_set():
    _, t = render_case(0)
    failed = {"error": "pipeline exception"}
    counts = score(t, failed)
    assert counts["scale_error"] == counts["failed"] == 1
    assert counts["door", "none"] > 0 and counts["room_hit"] == 0
    with pytest.raises(ValueError):
        evaluate([(t, failed)])


def test_gate():
    base = {"metrics": {"wall_position_error_m": .03, "scale_error": .1, "door_f1": .6},
            "dataset": "test", "truth_sha256": "abc", "support": {"plans": 100}, "failures": {}}
    current = copy.deepcopy(base)
    current["metrics"].update(scale_error=.1005, door_f1=.597)
    assert not regressions(base, current)
    current["metrics"].update(wall_position_error_m=.033, scale_error=.106, door_f1=.59)
    assert len(regressions(base, current)) == 3
    del current["metrics"]["door_f1"]
    current["metrics"]["scale_error"] = float("nan")
    current["failures"]["42"] = "parser failed"
    assert len(regressions(base, current)) == 4
    assert regressions(base, dict(base, truth_sha256="different"))


def test_gate_rejects_loss_of_all_doors():
    _, t = draw(7)
    p = _perfect(t)
    p["openings"] = [o for o in p["openings"] if o["type"] != "door"]
    current = dict(summarize(score(t, p)), dataset="test", truth_sha256="abc", failures={})
    base = dict(current, metrics={"door_precision": .003738, "door_recall": .002857, "door_f1": .003239})
    assert len(regressions(base, current)) == 3
    current["metrics"]["door_recall"] = .0028
    assert len(regressions(base, current)) == 3


def test_gate_tracks_exception_origin_by_seed(monkeypatch):
    def old_failure(image, seed):
        raise ZeroDivisionError

    def different_failure(image, seed):
        raise ZeroDivisionError

    monkeypatch.setattr(report, "V1", [1])
    monkeypatch.setattr(run, "predict", old_failure)
    base = evaluate([run._case(1)])
    assert base["failures"]["1"] == f"ZeroDivisionError at {__name__}:old_failure"
    assert not regressions(base, base)
    monkeypatch.setattr(run, "predict", different_failure)
    current = evaluate([run._case(1)])
    assert "Changed pipeline failure on seed 1" in regressions(base, current)[0]
    assert "New pipeline failure on seed 1" in regressions(dict(base, failures={}), current)[0]
    assert not regressions(base, dict(current, failures={}))
