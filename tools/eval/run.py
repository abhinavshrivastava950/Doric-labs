"""Evaluate the API's offline PlanJSON path on the fixed synthetic set."""
from __future__ import annotations

import argparse
import contextlib
import io
import os
import sys
import time
import traceback
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "services/api"))

from tools.synth.indian_plan import V1, render_case


def _offline(event, args):
    if event in ("socket.connect", "socket.getaddrinfo", "socket.sendto"):
        raise RuntimeError(f"Network disabled during evaluation: {event}")


def _init_worker():
    sys.addaudithook(_offline)
    os.environ["MOCK_MODE"] = "true"
    os.environ["OPENBLAS_NUM_THREADS"] = "1"
    import cv2
    from rapidocr import RapidOCR
    from pipeline import ocr

    # Parallelize over plans instead of running a CPU thread pool per model.
    cv2.setNumThreads(1)
    reader = RapidOCR(params={
        "EngineConfig.onnxruntime.intra_op_num_threads": 1,
        "EngineConfig.onnxruntime.inter_op_num_threads": 1,
        "Global.log_level": "warning",
    })
    ocr._engine = lambda: reader


def predict(image, seed):
    import cv2
    import numpy as np
    from pipeline import CVParser, GeometryAnalyzer, VLMParser, fuse_parsers, preprocess_image
    from pipeline.ocr import merge_room_labels, read_text
    from pipeline.planjson import build_planjson
    from pipeline.vlm_parser import MOCK_MODE

    if not MOCK_MODE:
        raise RuntimeError("VLM must be in mock mode")
    bgr = cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2BGR)
    _, binary, _ = preprocess_image(bgr)
    texts = merge_room_labels(read_text(bgr))
    vlm = VLMParser().parse(bgr)
    cv = CVParser().parse(bgr, binary)
    parsed = fuse_parsers(vlm, cv, image.size, texts=texts)
    geometry = GeometryAnalyzer().analyze(parsed)
    return build_planjson(parsed, geometry, plan_id=f"v1-{seed:03d}", texts=texts)


def _failure_identity(exc):
    frames = [frame for frame, _ in traceback.walk_tb(exc.__traceback__)]
    # Pydantic raises inside its validator. Identify the pipeline call that supplied the input.
    frame = next((f for f in reversed(frames) if f.f_globals["__name__"].startswith("pipeline.")), frames[-1])
    return f"{type(exc).__name__} at {frame.f_globals['__name__']}:{frame.f_code.co_name}"


def _case(seed):
    from pipeline.planjson import validate_plan
    from pydantic import ValidationError

    image, truth = render_case(seed)
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            prediction = predict(image, seed)
    except ZeroDivisionError as exc:
        return truth, {"error": _failure_identity(exc)}
    except ValidationError as exc:
        # Legacy CV emits longest_wall when no door gaps are found.
        if exc.title != "ScaleReference" or exc.errors()[0].get("input") != "longest_wall":
            raise
        return truth, {"error": _failure_identity(exc)}
    if errors := validate_plan(prediction):
        raise ValueError(f"Invalid PlanJSON for seed {seed}: {errors[:3]}")
    return truth, prediction


def main():
    from tools.eval.report import evaluate, markdown, write_report

    parser = argparse.ArgumentParser(description=__doc__)
    output = parser.add_mutually_exclusive_group()
    output.add_argument("--out", type=Path, default=Path("reports/eval"))
    output.add_argument("--update-baseline", action="store_true",
                        help="Replace tools/eval/baseline.json and baseline.md after a complete run")
    parser.add_argument("--workers", type=int, default=min(os.cpu_count() or 1, 4))
    args = parser.parse_args()
    start = time.monotonic()

    def cases(pool):
        for i, case in enumerate(pool.map(_case, V1), 1):
            if i == 1 or i % 10 == 0:
                print(f"{i}/{len(V1)} in {time.monotonic() - start:.1f}s", flush=True)
            yield case

    with ProcessPoolExecutor(args.workers, initializer=_init_worker) as pool:
        result = evaluate(cases(pool))
    if args.update_baseline:
        write_report(Path(__file__).resolve().parent, result, "baseline")
    else:
        write_report(args.out, result)
    print(markdown(result))


if __name__ == "__main__":
    main()
