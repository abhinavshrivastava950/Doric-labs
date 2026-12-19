"""The pipeline turns every sample plan into PlanJSON the 3D builder can trust."""
import math
import tempfile

import cv2

from pipeline import CVParser, GeometryAnalyzer, VLMParser, fuse_parsers, preprocess_image
from pipeline.planjson import build_planjson, validate_plan


def parse(path, texts=None):
    image = cv2.imread(str(path))
    debug = tempfile.mkdtemp()
    _, binary, _ = preprocess_image(image, debug_dir=debug, debug_prefix="p")
    vlm = VLMParser(api_key="").parse(image, debug_dir=debug)
    cv_result = CVParser().parse(image, binary, debug_dir=debug)
    h, w = image.shape[:2]
    parse_result = fuse_parsers(vlm, cv_result, (w, h), debug_dir=debug, texts=texts)
    geometry = GeometryAnalyzer().analyze(parse_result, debug_dir=debug)
    return parse_result, geometry


def test_sample_produces_valid_planjson(sample_plan):
    parse_result, geometry = parse(sample_plan)
    plan = build_planjson(parse_result, geometry, plan_id=sample_plan.stem)

    assert validate_plan(plan) == []
    assert plan["walls"] and plan["rooms"]
    assert any(w["kind"] == "exterior" for w in plan["walls"])
    assert plan["meta"]["llm_calls"] == 0

    walls = {w["id"]: w for w in plan["walls"]}
    for op in plan["openings"]:
        # Real-world sizes in meters, not pixels.
        assert 0.3 <= op["width_m"] <= 3.0, op
        wall = walls[op["wall_id"]]
        length = math.dist((wall["start"]["x"], wall["start"]["y"]), (wall["end"]["x"], wall["end"]["y"]))
        assert op["width_m"] / 2 <= op["position_m"] <= length - op["width_m"] / 2


def test_opening_widths_are_converted_to_meters(sample_plan):
    parse_result, _ = parse(sample_plan)
    for op in parse_result.openings:
        assert op.width_m < 5, f"{op.id} width {op.width_m} looks like pixels, not meters"
