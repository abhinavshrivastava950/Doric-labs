"""Offline geometry checks. Run pytest -s tests/test_symbols.py to see metrics."""
import json
import math
from pathlib import Path
from types import SimpleNamespace

import cv2
import numpy as np
import pytest

from models.parsing import Point2D, WallSegment
from pipeline.ocr import TextItem, classify
from pipeline.symbols import _skew, detect_symbols

ROOT = Path(__file__).resolve().parents[3]
SAMPLES = ROOT / "samples" / "plans"


def _assert_positions(found, expected, tolerance=5):
    assert len(found) == len(expected)
    for kind, center in expected:
        match = min(found, key=lambda s: math.dist(s.center_px, center))
        assert match.center_px == pytest.approx(center, abs=tolerance)
        assert match.type == kind
        found.remove(match)


def test_face_hinges_and_inset_glazing():
    image = cv2.imread(str(SAMPLES / "floor_plan_2.png"))
    found = detect_symbols(image)
    # The entry has a partial arc on an unbroken wall, without a leaf.
    doors = [(407, 235), (452, 285), (576, 327)]
    windows = [(185, 78), (83, 175), (530, 78), (728, 160), (83, 370), (728, 360)]
    assert all(s.subtype == "single" for s in found if s.type == "door")
    _assert_positions(found, [("door", p) for p in doors] + [("window", p) for p in windows])


@pytest.mark.parametrize("variant", ["original", "photo", "shadow", "crop3", "crop6"])
def test_indian_sample(variant):
    name = "indian_2bhk_30x40"
    truth = json.loads((SAMPLES / f"{name}.truth.json").read_text())
    image = cv2.imread(str(SAMPLES / f"{name}.png"), cv2.IMREAD_GRAYSCALE)
    h, w = image.shape
    origin = np.zeros(2)
    if variant.startswith("crop"):
        # Keep half a foot around the walls before rotating without expansion.
        image = image[135:-135, 135:-135]
        origin[:] = 135
        h, w = image.shape
    angle = {"photo": 3, "crop3": 3, "crop6": 6}.get(variant, 0)
    transform = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1)
    if variant == "photo":
        image = cv2.imread(str(SAMPLES / f"{name}_photo.jpg"), cv2.IMREAD_GRAYSCALE)
        transform[:, 2] += [(image.shape[1] - w) / 2, (image.shape[0] - h) / 2]
    elif variant == "shadow":
        image = (image * np.linspace(0.45, 0.95, w)).astype(np.uint8)
    elif angle:
        image = cv2.warpAffine(image, transform, (w, h), borderValue=255)
    _assert_positions(detect_symbols(image), [
        (op["type"], transform @ [*(op["center_px"] - origin), 1]) for op in truth["openings"]
    ])


@pytest.mark.parametrize("photo, target", [(False, 0.95), (True, 0.85)])
def test_synthetic_accuracy(monkeypatch, photo, target):
    monkeypatch.syspath_prepend(str(ROOT))
    from tools.synth.indian_plan import render_case

    kinds = ["door", "window", "ventilator"]
    confusion = np.zeros((3, 3), dtype=int)
    actual, predicted = np.zeros((2, 3), dtype=int)
    swings = []
    for seed in (0, 1, 2, 3, 7, 43, 44):
        image, truth = render_case(seed, photo=photo)
        found = detect_symbols(np.asarray(image.convert("L")))
        for symbol in found:
            predicted[kinds.index(symbol.type)] += 1
            assert 0 < symbol.confidence <= 1

        for opening in truth["openings"]:
            row = kinds.index(opening["type"])
            actual[row] += 1
            center = opening["center_px"]
            width = opening["width_m"] * truth["pixels_per_meter"]
            match = min(found, key=lambda s: math.dist(s.center_px, center), default=None)
            if match is None or math.dist(match.center_px, center) > 0.1 * width:
                continue
            found.remove(match)
            confusion[row, kinds.index(match.type)] += 1
            assert match.width_px == pytest.approx(width, rel=0.08)
            if opening["type"] == "door":
                assert match.subtype == opening["subtype"]
                if opening["swing_side"] is None:
                    continue
                side, hinge = opening["swing_side"], opening["hinge"]
                wall = truth["wall_segments"][opening["wall_index"]]
                direction = np.subtract(wall["end_px"], wall["start_px"])
                if np.dot(direction, np.subtract(match.gap.end_px, match.gap.start_px)) < 0:
                    side = "right" if side == "left" else "left"
                    if hinge:
                        hinge = "end" if hinge == "start" else "start"
                swings.append(match.swing_side == side)
                assert match.hinge == hinge

    tp = np.diag(confusion)
    precision = tp / np.maximum(predicted, 1)
    recall = tp / actual
    f1 = 2 * tp / (actual + predicted)
    print("photo", photo, kinds, "actual rows, predicted columns", confusion.tolist(),
          "precision", precision, "recall", recall, "F1", f1, "swing", sum(swings), "/", len(swings))
    assert np.all(f1 >= target)
    assert np.mean(swings) >= target


def _drawing():
    image = np.full((300, 220), 255, np.uint8)
    image[140:161, :50] = image[140:161, 171:] = 0
    return image


def _code(text, x, y):
    box = np.array([[x - 8, y - 7], [x + 8, y - 7], [x + 8, y + 7], [x - 8, y + 7]])
    return classify(TextItem(text, box, 0.95))


def _filled(reverse=False, transform=None):
    def point(x):
        p = [x, 150] if transform is None else transform @ [x, 150, 1]
        return Point2D(x=p[0], y=p[1])

    a, b = point(0), point(220)
    wall = WallSegment(id="w", start=b if reverse else a, end=a if reverse else b,
                       thickness_px=20, length_m=2.2)
    gap = SimpleNamespace(wall_id="w", center=point(110), width_px=120)
    return SimpleNamespace(walls=[wall], gaps=[gap])


@pytest.mark.parametrize("reverse", [False, True])
def test_hinge_and_rotation_relative_to_wall(reverse):
    image = _drawing()
    cv2.line(image, (170, 150), (170, 30), 0, 2)
    cv2.ellipse(image, (170, 150), (120, 120), 0, 180, 270, 0)
    filled = _filled(reverse)
    filled.gaps.insert(0, SimpleNamespace(wall_id="missing"))
    door, = detect_symbols(image, [_code("D-1", 104, 173)], filled=filled)
    assert (door.type, door.subtype, door.code) == ("door", "single", "D1")
    assert door.hinge_px == (170, 150)
    assert door.wall_id == "w"
    assert door.hinge == ("start" if reverse else "end")
    assert door.swing_direction == "clockwise"
    assert door.swing_side == ("right" if reverse else "left")


@pytest.mark.parametrize("radius", [96, 120, 156])
def test_frame_hinge_and_threshold_lines(radius):
    image = np.pad(_drawing(), ((0, 30), (0, 0)), constant_values=255)
    cv2.rectangle(image, (50, 140), (170, 160), 0)
    cv2.line(image, (44, 160), (44, 160 + radius), 0, 2)
    cv2.ellipse(image, (44, 160), (radius, radius), 0, 0, 90, 0)
    door, = detect_symbols(image, filled=_filled())
    assert (door.type, door.subtype, door.hinge, door.swing_side) == ("door", "single", "start", "right")
    assert door.hinge_px == pytest.approx((44, 160), abs=3)


def test_door_code_outside_arc_and_override_on_ambiguous_panels():
    image = _drawing()
    cv2.rectangle(image, (50, 140), (170, 160), 0)
    door, = detect_symbols(image, [_code("D1", 110, 173)])
    assert (door.type, door.code, door.hinge_px) == ("door", "D1", None)
    cv2.line(image, (50, 150), (50, 270), 0, 2)
    cv2.ellipse(image, (50, 150), (120, 120), 0, 0, 90, 0)
    door, = detect_symbols(image, [_code("D1", 110, 280)])
    assert (door.type, door.subtype, door.code) == ("door", "single", "D1")


@pytest.mark.parametrize("reverse", [True, False])
@pytest.mark.parametrize("subtype", ["double", "sliding"])
def test_noisy_doors_on_supplied_wall(reverse, subtype):
    image = _drawing()
    if subtype == "double":
        for x, angle in [(50, 0), (170, 90)]:
            cv2.line(image, (x, 150), (x, 210), 0, 2)
            cv2.ellipse(image, (x, 150), (60, 60), 0, angle, angle + 90, 0)
    else:
        cv2.line(image, (50, 145), (118, 145), 0, 2)
        cv2.line(image, (102, 155), (170, 155), 0, 2)
    transform = cv2.getRotationMatrix2D((110, 150), 6, 1)
    tilted = cv2.warpAffine(image, transform, (220, 300), borderValue=255)
    noise = np.random.default_rng(17).normal(0, 8, image.shape)
    photo = np.clip(cv2.GaussianBlur(tilted, (5, 5), 1) + noise, 0, 255).astype(np.uint8)
    door, = detect_symbols(photo, filled=_filled(reverse, transform))
    assert (door.wall_id, door.type, door.subtype) == ("w", "door", subtype)
    assert door.gap.start_px == pytest.approx(transform @ [170 if reverse else 50, 150, 1])
    if subtype == "double":
        assert door.hinge_px == pytest.approx(door.gap.start_px, abs=2)
        assert door.swing_side == ("left" if reverse else "right")
        assert door.swing_direction == ("counterclockwise" if reverse else "clockwise")
    else:
        assert door.hinge_px is door.swing_side is door.swing_direction is None


def test_dominant_wall_outweighs_short_diagonals(monkeypatch):
    lines = np.array([[[0, 5, 400, 5]], [[0, 15, 40, 55]], [[0, 70, 40, 110]]])
    monkeypatch.setattr(cv2, "HoughLinesP", lambda *args, **kwargs: lines)
    assert _skew(np.zeros((200, 410), np.uint8)) == 0


def test_double_door():
    image = _drawing()
    for x, angle in [(50, 0), (170, 90)]:
        cv2.line(image, (x, 150), (x, 210), 0, 2)
        cv2.ellipse(image, (x, 150), (60, 60), 0, angle, angle + 90, 0)
    door, = detect_symbols(image)
    assert (door.type, door.subtype) == ("door", "double")
    assert door.hinge_px == pytest.approx((50, 150), abs=2)
    assert door.gap.end_px == pytest.approx((170, 150), abs=2)
    assert (door.swing_side, door.swing_direction) == ("right", "clockwise")


@pytest.mark.parametrize("half_spacing", [1, 5])
def test_staggered_sliding_panels(half_spacing):
    image = _drawing()
    cv2.line(image, (50, 150 - half_spacing), (118, 150 - half_spacing), 0, 2)
    cv2.line(image, (102, 150 + half_spacing), (170, 150 + half_spacing), 0, 2)
    door, = detect_symbols(image, [_code("SD", 100, 126)])
    assert (door.type, door.subtype, door.code) == ("door", "sliding", "SD")
    assert door.hinge_px is door.swing_direction is door.swing_side is None


def test_thin_solid_wall_preserves_separate_glazing_strokes():
    image = np.full((180, 220), 255, np.uint8)
    image[86:95, :50] = image[86:95, 171:] = 0
    for y in (85, 95):
        cv2.line(image, (50, y), (170, y), 0)
    window, = detect_symbols(image)
    assert window.type == "window"
    assert window.center_px == pytest.approx((110, 90), abs=1)
    assert window.width_px == pytest.approx(120, abs=2)


def test_box_code_and_scale_disambiguate_small_glazing():
    image = _drawing()
    cv2.rectangle(image, (50, 140), (170, 160), 0)
    assert detect_symbols(image)[0].type == "window"
    assert detect_symbols(image, pixels_per_meter=200)[0].type == "ventilator"
    vent, = detect_symbols(image, [_code("V", 105, 130), _code("W2", 210, 250)])
    assert (vent.type, vent.code) == ("ventilator", "V")
    window, = detect_symbols(image, [_code("W1", 115, 173)], pixels_per_meter=200)
    assert (window.type, window.code) == ("window", "W1")


def test_one_code_goes_only_to_the_nearest_gap():
    image = np.full((220, 240), 255, np.uint8)
    for y in (80, 140):
        image[y - 10:y + 11, :60] = image[y - 10:y + 11, 181:] = 0
        cv2.rectangle(image, (60, y - 10), (180, y + 10), 0)
    symbols = detect_symbols(image, [_code("W2", 120, 119)])
    assert [s.code for s in sorted(symbols, key=lambda s: s.center_px[1])] == [None, "W2"]


@pytest.mark.parametrize("background", [0, 255])
def test_blank_image(background):
    assert not detect_symbols(np.full((200, 300), background, np.uint8))


@pytest.mark.parametrize("stroke", ["empty", "arc", "leaf", "line"])
def test_incomplete_symbols_and_text_alone_are_insufficient(stroke):
    image = _drawing()
    if stroke == "arc":
        cv2.ellipse(image, (50, 150), (120, 120), 0, 0, 90, 0)
    elif stroke == "leaf":
        cv2.line(image, (50, 150), (50, 270), 0, 2)
    elif stroke == "line":
        cv2.line(image, (50, 150), (170, 150), 0)
    assert not detect_symbols(image, [_code("D", 110, 126)])
