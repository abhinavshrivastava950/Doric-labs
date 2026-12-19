"""
Score GPT-6 Luna's plan reading against ground truth, like an ML model.

For each plan: local OCR -> Luna (via Codex for now) -> compare with the
`.truth.json` next to the image (if any). Reports rooms, per-type opening
precision/recall with a confusion matrix, connectivity, entrance, and the
token usage and time of every call.

Usage (from repo root):
  services/api/.venv/Scripts/python -X utf8 tools/luna/eval_understanding.py OUT.json PLAN [PLAN ...] [--effort medium]
"""
from __future__ import annotations

import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "services" / "api"))

import cv2  # noqa: E402

from pipeline.luna import review_understanding, understand_plan  # noqa: E402
from pipeline.ocr import merge_room_labels, read_text  # noqa: E402

TYPES = ["door", "window", "ventilator", "opening", "(missed)"]


def norm(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (name or "").lower())


def reachable(pairs: list[tuple[str, str]], start: str) -> set[str]:
    graph = defaultdict(set)
    for a, b in pairs:
        graph[a].add(b)
        graph[b].add(a)
    seen, todo = {start}, [start]
    while todo:
        for nxt in graph[todo.pop()]:
            if nxt not in seen:
                seen.add(nxt)
                todo.append(nxt)
    return seen


def score(pred: dict, truth: dict) -> dict:
    t_rooms = {norm(r["name"]): r for r in truth["rooms"]}
    p_rooms = {norm(r["name"]): r for r in pred["rooms"]}
    rooms_found = [n for n in t_rooms if n in p_rooms]
    rooms_typed = [n for n in rooms_found if p_rooms[n]["type"] == t_rooms[n]["type"]]

    # Match each true opening to the nearest unused prediction connecting the same two spaces.
    unused = list(range(len(pred["openings"])))
    confusion = Counter()
    matched = []
    for t in truth["openings"]:
        tb = sorted(norm(x) for x in t["between"])
        best = None
        for i in unused:
            p = pred["openings"][i]
            if sorted(norm(x) for x in p["between"]) != tb:
                continue
            d = math.dist(t["center_px"], (p["approx_x"], p["approx_y"]))
            if best is None or d < best[0]:
                best = (d, i)
        if best is None:
            confusion[(t["type"], "(missed)")] += 1
            continue
        unused.remove(best[1])
        p = pred["openings"][best[1]]
        confusion[(t["type"], p["type"])] += 1
        matched.append({"truth": t["code"], "pred_code": p["code"], "type_ok": p["type"] == t["type"],
                        "pos_err_px": round(best[0])})
    false_pos = [pred["openings"][i] for i in unused]

    per_type = {}
    for ty in ["door", "window", "ventilator"]:
        tp = confusion[(ty, ty)]
        fn = sum(v for (a, b), v in confusion.items() if a == ty and b != ty)
        fp = sum(v for (a, b), v in confusion.items() if b == ty and a != ty) + sum(1 for p in false_pos if p["type"] == ty)
        prec = tp / (tp + fp) if tp + fp else 1.0
        rec = tp / (tp + fn) if tp + fn else 1.0
        per_type[ty] = {"precision": round(prec, 3), "recall": round(rec, 3),
                        "f1": round(2 * prec * rec / (prec + rec), 3) if prec + rec else 0.0}

    def pairs(openings):
        return [tuple(sorted(norm(x) for x in o["between"])) for o in openings if o["type"] in ("door", "opening")]

    entrance = norm(truth["entrance"]["room"])
    t_reach = reachable(pairs(truth["openings"]) + [(entrance, "outside")], "outside")
    p_reach = reachable(pairs(pred["openings"]), "outside")
    return {
        "rooms": {"found": f"{len(rooms_found)}/{len(t_rooms)}", "typed_ok": f"{len(rooms_typed)}/{len(t_rooms)}",
                  "extra": sorted(set(p_rooms) - set(t_rooms))},
        "openings": {"matched": f"{len(matched)}/{len(truth['openings'])}", "false_positives": len(false_pos),
                     "codes_ok": sum(m["pred_code"] == m["truth"] for m in matched),
                     "mean_pos_err_px": round(sum(m["pos_err_px"] for m in matched) / max(1, len(matched)))},
        "per_type": per_type,
        "confusion": {f"{a}->{b}": v for (a, b), v in sorted(confusion.items())},
        "connectivity": {"all_rooms_reachable": t_reach <= p_reach,
                         "unreachable": sorted(t_reach - p_reach)},
        "entrance_ok": norm(pred["entrance"]["room"] or "") == entrance,
        "units_ok": pred["units"] == truth.get("units"),
        "north_ok": pred["north_arrow"] == truth.get("north_arrow"),
    }


def main():
    args = sys.argv[1:]
    effort = "medium"
    args = [a for a in args if a != "--review"]
    if "--effort" in args:
        i = args.index("--effort")
        effort = args[i + 1]
        del args[i:i + 2]
    out_path, plans = Path(args[0]), [Path(p) for p in args[1:]]
    results = []
    for plan in plans:
        image = cv2.imread(str(plan))
        texts = merge_room_labels(read_text(image))
        answer, usage = understand_plan(str(plan), texts, (image.shape[1], image.shape[0]), effort=effort)
        review_usage, remaining = None, []
        if answer and "--review" in sys.argv:
            answer, review_usage, remaining = review_understanding(str(plan), answer, effort=effort)
        truth_path = plan.with_name(plan.stem + ".truth.json")
        entry = {"plan": plan.name, "effort": effort, "usage": usage.__dict__, "answer": answer,
                 "review_usage": review_usage.__dict__ if review_usage else None, "remaining_issues": remaining}
        if answer and truth_path.exists():
            entry["score"] = score(answer, json.loads(truth_path.read_text(encoding="utf-8")))
        results.append(entry)
        u = usage
        print(f"\n== {plan.name} (effort {effort}) ok={u.ok} {u.seconds}s | tokens in {u.input_tokens} "
              f"(cached {u.cached_input_tokens}, API-equiv {u.api_equivalent_input_tokens}) out {u.output_tokens} "
              f"(reasoning {u.reasoning_output_tokens})")
        if review_usage:
            r = review_usage
            print(f"   second look: {r.seconds}s | tokens in {r.input_tokens} (API-equiv {r.api_equivalent_input_tokens}) "
                  f"out {r.output_tokens} | issues: {r.meta.get('issues')} | still open: {remaining}")
        elif "--review" in sys.argv:
            print("   second look: not needed (all integrity checks passed)")
        if "score" in entry:
            print(json.dumps(entry["score"], indent=1))
        elif answer:
            print(f"rooms: {[r['name'] for r in answer['rooms']]}")
            print(f"openings: {Counter(o['type'] for o in answer['openings'])}")
            print("between: " + "; ".join(f"{o['type']} {o['code']}: {o['between']}" for o in answer["openings"]))
        else:
            print("error:", u.error)
    out_path.write_text(json.dumps(results, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
