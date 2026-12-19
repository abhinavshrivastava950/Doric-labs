"""Fail on regressions, partial runs, changed truth or missing metrics."""
import argparse
import json
import math
from pathlib import Path

LOWER = {"wall_position_error_m", "room_area_error", "scale_error"}
RELATIVE_TOLERANCE = 0.005


def regressions(baseline, result):
    for key in ("dataset", "truth_sha256"):
        if baseline[key] != result.get(key):
            return [f"{key} changed, review the benchmark set"]
    if baseline["support"]["plans"] != result["support"]["plans"]:
        return ["Incomplete benchmark"]
    problems = []
    for seed, failure in result["failures"].items():
        previous = baseline["failures"].get(seed)
        if previous is None:
            problems.append(f"New pipeline failure on seed {seed}: {failure}")
        elif previous != failure:
            problems.append(f"Changed pipeline failure on seed {seed}: {previous} -> {failure}")
    for key, before in baseline["metrics"].items():
        after = result["metrics"].get(key)
        if (type(after) not in (int, float) or not math.isfinite(after) or after < 0
                or (key not in LOWER and after > 1)):
            problems.append(f"Missing or invalid metric {key}")
            continue
        if key not in LOWER and before > 0 and after == 0:
            problems.append(f"{key} dropped from {before:.6f} to zero")
            continue
        tolerance = before * RELATIVE_TOLERANCE
        loss = after - before if key in LOWER else before - after
        if loss > tolerance + 1e-12:
            problems.append(f"{key} regressed from {before:.6f} to {after:.6f} (tolerance {tolerance})")
    return problems


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("result", type=Path)
    parser.add_argument("--baseline", type=Path, required=True, help="Reference report to compare against")
    args = parser.parse_args()
    baseline = json.loads(args.baseline.read_text(encoding="utf-8"))
    result = json.loads(args.result.read_text(encoding="utf-8"))
    errors = regressions(baseline, result)
    if errors:
        raise SystemExit("\n".join(errors))
    print(f"Passed {len(baseline['metrics'])} metrics on {result['support']['plans']} plans.")
