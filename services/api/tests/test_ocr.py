"""OCR: reading Indian plan text, parsing sizes, and using it for scale."""
import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from models.parsing import Point2D, Room
from pipeline.ocr import TextItem, classify, merge_room_labels, parse_size, parse_size_tolerant, read_text
from pipeline.plan_text import label_rooms_from_text, scale_from_room_sizes

PLANS = Path(__file__).resolve().parents[3] / "samples" / "plans"
FT = 0.3048


@pytest.mark.parametrize("text, expected", [
    ("12'0\"X11'0\"", (12 * FT, 11 * FT)),
    ("12'-6\" x 10'", (12.5 * FT, 10 * FT)),
    ("19'5\"X12'5\"", (19 * FT + 5 * 0.0254, 12 * FT + 5 * 0.0254)),
    ("3600x3000", (3.6, 3.0)),
    ("3.6 x 3.0m", (3.6, 3.0)),
    ("7\"8\"X11'5\"", (7 * FT + 8 * 0.0254, 11 * FT + 5 * 0.0254)),   # OCR misread of 7'8"
    ("75\"X11'5\"", (7 * FT + 5 * 0.0254, 11 * FT + 5 * 0.0254)),      # OCR misread of 7'5"
    ("LIVING", None),
    ("D1", None),
])
def test_parse_size(text, expected):
    got = parse_size_tolerant(text)[0]
    if expected is None:
        assert got is None
    else:
        assert got == pytest.approx(expected, abs=0.005)


@pytest.mark.parametrize("text, kind, extra", [
    ("BED ROOM", "room_name", "bedroom"),
    ("TOILET", "room_name", "toilet"),
    ("POOJA", "room_name", "pooja"),
    ("SIT OUT", "room_name", "balcony"),
    ("D1", "code", "D1"),
    ("W", "code", "W"),
    ("V", "code", "V"),
    ("30'-0\"", "dimension", None),
    ("GROUND FLOOR PLAN", "other", None),
])
def test_classify(text, kind, extra):
    item = classify(TextItem(text=text, box=np.zeros((4, 2)), confidence=1.0))
    assert item.kind == kind
    if kind == "room_name":
        assert item.room_type == extra
    if kind == "code":
        assert item.code == extra


# Thresholds are the bar for the single primary reader; the cross-check reader and
# GPT-6 Luna are expected to close the gap on photos.
@pytest.mark.parametrize("name, min_sizes, min_codes", [
    ("indian_2bhk_30x40.png", 5, 1.0),
    ("indian_2bhk_30x40_photo.jpg", 5, 0.8),
])
def test_reads_indian_plan_text(name, min_sizes, min_codes):
    truth = json.loads((PLANS / name.rsplit(".", 1)[0]).with_suffix(".truth.json").read_text())
    items = merge_room_labels(read_text(cv2.imread(str(PLANS / name))))
    names = {i.room_type for i in items if i.kind == "room_name"}
    assert names >= {r["type"] for r in truth["rooms"]}
    sized = [i for i in items if i.kind == "room_name" and i.size_m]
    assert len(sized) >= min_sizes
    codes = [i.code for i in items if i.kind == "code"]
    assert len(codes) >= min_codes * len(truth["openings"])


def test_scale_from_written_sizes():
    """Two rooms drawn at 100 px/m with matching written sizes give 100 px/m."""
    def room(x0, y0, w_m, h_m):
        ppm = 100
        x1, y1 = x0 + w_m * ppm, y0 + h_m * ppm
        return Room(id="r", label="", area_m2=0, vertices=[Point2D(x=x0, y=y0), Point2D(x=x1, y=y0),
                                                          Point2D(x=x1, y=y1), Point2D(x=x0, y=y1)])

    def label(x, y, name, size):
        t = classify(TextItem(text=name, box=np.array([[x - 20, y - 8], [x + 20, y - 8], [x + 20, y + 8], [x - 20, y + 8]]),
                              confidence=1))
        t.size_m = parse_size(size)
        return t

    rooms = [room(0, 0, 3.66, 3.35), room(400, 0, 3.05, 2.44)]
    texts = [label(183, 167, "BED ROOM", "12'0\"X11'0\""), label(552, 122, "KITCHEN", "10'0\"X8'0\"")]
    ppm, confidence, used = scale_from_room_sizes(rooms, texts)
    assert ppm == pytest.approx(100, rel=0.01)
    assert used == 2 and confidence == 0.9
    assert label_rooms_from_text(rooms, texts) == 2
    assert rooms[0].room_type == "bedroom" and rooms[1].label == "KITCHEN"


@pytest.mark.xfail(strict=True, reason="Solid (filled) 9-inch walls are read as two edge lines by the legacy "
                                       "CV parser; the filled-wall extractor is the next build phase.")
def test_indian_plan_end_to_end():
    from tests.test_pipeline_planjson import parse
    from pipeline.planjson import build_planjson

    path = PLANS / "indian_2bhk_30x40.png"
    truth = json.loads(path.with_suffix(".truth.json").read_text())
    texts = merge_room_labels(read_text(cv2.imread(str(path))))
    parse_result, geometry = parse(path, texts=texts)
    plan = build_planjson(parse_result, geometry, plan_id="t", texts=texts)
    assert abs(plan["source"]["pixels_per_meter"] / truth["pixels_per_meter"] - 1) < 0.05
    assert {r["type"] for r in plan["rooms"]} >= {r["type"] for r in truth["rooms"]}
