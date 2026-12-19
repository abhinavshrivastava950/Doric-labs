"""Aggregate all v1 cases. Never silently evaluate a subset."""
from __future__ import annotations

import hashlib
import json
from collections import Counter

from tools.eval.metrics import CLASSES, TYPES, score, summarize
from tools.synth.indian_plan import V1


def evaluate(cases):
    counts, failures = Counter(), {}
    fingerprint = hashlib.sha256()
    for seed, (truth, plan) in zip(V1, cases, strict=True):
        if truth["seed"] != seed:
            raise ValueError(f"Expected seed {seed}, got {truth['seed']}")
        if not truth.get("image_sha256"):
            raise ValueError(f"Missing rendered image digest for seed {seed}")
        # Ignore trigonometric rounding in rotated coordinates across platforms.
        canonical = json.loads(json.dumps(truth), parse_float=lambda s: round(float(s), 6))
        fingerprint.update(json.dumps(canonical, sort_keys=True).encode())
        if "error" in plan:
            failures[str(seed)] = plan["error"]
        counts.update(score(truth, plan))
    return {"dataset": "indian-v1", "truth_sha256": fingerprint.hexdigest(),
            **summarize(counts), "failures": failures}


def markdown(result):
    m, n = result["metrics"], result["support"]
    lines = [
        "# Indian plan benchmark v1",
        "",
        f"{n['plans']} plans, including 20 phone photos. Local OCR and mock VLM.",
        f"Successful parses {m['parse_success']:.1%}. Failed parses count as misses.",
        "",
        "| Detection | Precision | Recall | F1 |",
        "| --- | ---: | ---: | ---: |",
    ]
    for key in ("wall", "room", *TYPES):
        values = [f"{m[key + '_' + stat]:.2%}" for stat in ("precision", "recall", "f1")]
        lines.append(f"| {key.title()} | " + " | ".join(values) + " |")
    swing = f"{m['swing_accuracy']:.2%}" if n["swing_total"] else "N/A"
    lines += [
        "",
        f"- Wall position error averages {1000*m['wall_position_error_m']:.1f} mm "
        f"over {n['wall_hit']:.1f} of {n['wall_truth']:.1f} m of centerline.",
        f"- Matched {n['room_hit']} of {n['room_truth']} rooms. Mean absolute area error is "
        f"{m['room_area_error']:.2%} and name accuracy is {m['room_name_accuracy']:.2%} on matches.",
        f"- Swing accuracy is {swing} across {n['swing_total']} matched hinged doors.",
        f"- Mean absolute scale error is {m['scale_error']:.2%}.",
        f"- {m['rooms_reachable']:.2%} of expected rooms are reachable from the entrance. "
        f"{n['connected']} plans ({m['plans_connected']:.2%}) have full connectivity.",
        "",
        "## Opening confusion counts",
        "",
        "Rows show truth and columns show predictions. None marks misses or extra predictions.",
        "",
        "| Truth | " + " | ".join(CLASSES) + " |",
        "| --- |" + " ---: |" * len(CLASSES),
    ]
    for key, row in result["confusion"].items():
        lines.append(f"| {key} | " + " | ".join(str(row[k]) for k in CLASSES) + " |")
    if result["failures"]:
        lines += ["", "## Failed seeds", ""]
        lines.extend(f"- Seed {seed} failed with {message}" for seed, message in result["failures"].items())
    return "\n".join(lines) + "\n"


def write_report(out, result, name="results"):
    out.mkdir(exist_ok=True, parents=True)
    (out / f"{name}.json").write_text(json.dumps(result, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    (out / f"{name}.md").write_text(markdown(result), encoding="utf-8")
