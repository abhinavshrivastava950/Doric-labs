"""
GPT-6 Luna: reads and understands a floor plan (and later, assembles).

One interface, two backends:
  - "codex" (development): runs `codex exec -m gpt-6-luna` on a ChatGPT/Codex
    account. Codex adds its own agent instructions to every call, so its
    input tokens overstate what the API will use; we record both.
  - "api" (production, later): the OpenAI Responses API with an API key.

Every call is metered (tokens, cached tokens, seconds) and appended to a
usage ledger so cost per plan is always known.

Luna gets the plan image plus what local OCR read (with exact pixel
positions), and must answer in a strict JSON schema. Positions in the answer
are approximate; exact geometry still comes from CV/OCR.
"""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Optional

ROOM_TYPES = ["living", "bedroom", "kitchen", "dining", "bathroom", "toilet", "hall", "hallway", "foyer", "study",
              "pooja", "staircase", "balcony", "closet", "utility", "laundry", "garage", "great_room", "other"]

UNDERSTANDING_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["units", "plan_is_to_scale", "rooms", "openings", "entrance", "stairs", "north_arrow", "notes"],
    "properties": {
        "units": {"type": "string", "enum": ["ft-in", "mm", "m", "mixed", "unknown"]},
        "plan_is_to_scale": {"type": ["boolean", "null"]},
        "rooms": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["name", "type", "size_text", "label_ocr_index"],
            "properties": {
                "name": {"type": "string"},
                "type": {"type": "string", "enum": ROOM_TYPES},
                "size_text": {"type": ["string", "null"]},
                "label_ocr_index": {"type": ["integer", "null"]},
            }}},
        "openings": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["type", "code", "between", "has_swing_arc", "code_ocr_index", "approx_x", "approx_y"],
            "properties": {
                "type": {"type": "string", "enum": ["door", "window", "ventilator", "opening"]},
                "code": {"type": ["string", "null"]},
                "between": {"type": "array", "items": {"type": "string"}, "minItems": 2, "maxItems": 2},
                "has_swing_arc": {"type": "boolean"},
                "code_ocr_index": {"type": ["integer", "null"]},
                "approx_x": {"type": "number"},
                "approx_y": {"type": "number"},
            }}},
        "entrance": {"type": "object", "additionalProperties": False, "required": ["room", "opening_code"],
                     "properties": {"room": {"type": ["string", "null"]}, "opening_code": {"type": ["string", "null"]}}},
        "stairs": {"type": "array", "items": {
            "type": "object", "additionalProperties": False, "required": ["room", "type"],
            "properties": {"room": {"type": "string"},
                           "type": {"type": "string", "enum": ["straight", "dog_legged", "l_shaped", "u_shaped", "spiral", "unknown"]}}}},
        "north_arrow": {"type": "object", "additionalProperties": False, "required": ["present", "points"],
                        "properties": {"present": {"type": "boolean"},
                                       "points": {"type": ["string", "null"], "enum": ["up", "down", "left", "right", None]}}},
        "notes": {"type": "array", "items": {"type": "string"}},
    },
}

PROMPT = """You are an Indian architect reading a 2D house floor plan image ({width} x {height} px).
Indian conventions: walls are solid black (9" external, 4.5" internal); a DOOR is shown by a swing arc
(quarter circle) and leaf line, often coded D, D1, D2; a WINDOW is a thin double/triple-line box inside a
wall, coded W, W1; a VENTILATOR is a small window, usually in toilets/kitchens, coded V; an OPENING is a
gap in a wall with no arc and no window symbol. Room names and sizes (feet-inches like 12'0"X11'0") are
written inside rooms.

Local OCR already read this text (index, kind, text, centre x,y in px):
{ocr}

Task: describe the plan exactly as drawn. Do not invent anything that is not on the drawing.
- rooms: every room, with its name as written, its type, its written size and the OCR index of its label.
- openings: EVERY door, window, ventilator and plain opening. For each give its type, its code (or null),
  the two spaces it connects in `between` using room names exactly as in `rooms` (use "outside" for the
  exterior), whether a swing arc is drawn, the OCR index of its code (or null), and its approximate centre
  in px. Find doors by their swing arcs even when no code is written.
- entrance: the room the main entrance door opens into, and that door's code.
- stairs, north_arrow (where it points on the page), units, and whether the plan looks drawn to scale.
- notes: short notes on anything ambiguous.
"""


@dataclass
class LunaUsage:
    backend: str
    model: str
    seconds: float
    input_tokens: int = 0
    cached_input_tokens: int = 0
    output_tokens: int = 0
    reasoning_output_tokens: int = 0
    codex_overhead_tokens: int = 0     # Codex's own instructions; not paid via the API
    api_equivalent_input_tokens: int = 0
    ok: bool = True
    error: Optional[str] = None
    meta: dict = field(default_factory=dict)


def _ledger_path() -> Path:
    default = Path(__file__).resolve().parents[1] / "cache" / "llm_usage.jsonl"
    return Path(os.getenv("LUNA_LEDGER", default))


def _record(usage: LunaUsage) -> None:
    path = _ledger_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "a", encoding="utf-8") as f:
        f.write(json.dumps({"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), **asdict(usage)}) + "\n")


# Codex adds its own agent instructions to every call: 11,861 input tokens for a 6-word text-only
# prompt (measured 2026-12-19, codex-cli 0.177.3, gpt-6-luna). The API will not charge these.
DEFAULT_CODEX_OVERHEAD = int(os.getenv("LUNA_CODEX_OVERHEAD", "11850"))


def _run_codex(prompt: str, image: Optional[str], schema: dict, model: str, effort: str) -> tuple[Optional[dict], LunaUsage]:
    codex_home = os.getenv("LUNA_CODEX_HOME", os.path.expanduser("~/.codex-deskyield-2"))
    workdir = Path(tempfile.mkdtemp(prefix="luna-"))  # empty: Codex must not read the repo's AGENTS.md
    schema_file, last = workdir / "schema.json", workdir / "last.json"
    schema_file.write_text(json.dumps(schema), encoding="utf-8")
    cmd = ["codex", "exec", "-m", model, "-s", "read-only", "-c", 'approval_policy="never"',
           "-c", f'model_reasoning_effort="{effort}"', "-C", str(workdir), "--skip-git-repo-check",
           "--ephemeral", "--json", "--output-schema", str(schema_file), "-o", str(last)]
    if image:
        cmd += ["-i", str(image)]
    cmd.append("-")
    env = dict(os.environ, CODEX_HOME=codex_home)
    t0 = time.perf_counter()
    proc = subprocess.run(cmd, input=prompt, capture_output=True, text=True, encoding="utf-8",
                          env=env, timeout=int(os.getenv("LUNA_TIMEOUT", "600")), shell=os.name == "nt")
    usage = LunaUsage(backend="codex", model=model, seconds=round(time.perf_counter() - t0, 1), meta={"effort": effort})
    for line in proc.stdout.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if event.get("type") == "turn.completed" and event.get("usage"):
            u = event["usage"]
            usage.input_tokens += u.get("input_tokens", 0)
            usage.cached_input_tokens += u.get("cached_input_tokens", 0)
            usage.output_tokens += u.get("output_tokens", 0)
            usage.reasoning_output_tokens += u.get("reasoning_output_tokens", 0)
        if event.get("type") in ("error", "turn.failed"):
            usage.ok, usage.error = False, json.dumps(event)[:500]
    usage.codex_overhead_tokens = DEFAULT_CODEX_OVERHEAD
    usage.api_equivalent_input_tokens = max(0, usage.input_tokens - DEFAULT_CODEX_OVERHEAD)
    answer = None
    if last.exists():
        try:
            answer = json.loads(last.read_text(encoding="utf-8"))
        except ValueError as e:
            usage.ok, usage.error = False, f"bad JSON from model: {e}"
    elif usage.ok:
        usage.ok, usage.error = False, (proc.stderr or "no answer")[-500:]
    return answer, usage


def understand_plan(image_path: str, texts: list, image_size: tuple[int, int],
                    effort: Optional[str] = None) -> tuple[Optional[dict], LunaUsage]:
    """Ask GPT-6 Luna to read the plan. Returns (understanding or None, usage)."""
    backend = os.getenv("LUNA_BACKEND", "codex")
    model = os.getenv("LUNA_MODEL", "gpt-6-luna")
    effort = effort or os.getenv("LUNA_EFFORT", "medium")
    ocr_lines = "\n".join(
        f"{i}\t{t.kind}\t{t.text.strip()}\t{round(t.center[0])},{round(t.center[1])}" for i, t in enumerate(texts)
    ) or "(no text found)"
    prompt = PROMPT.format(width=image_size[0], height=image_size[1], ocr=ocr_lines)
    if backend == "codex":
        answer, usage = _run_codex(prompt, image_path, UNDERSTANDING_SCHEMA, model, effort)
    elif backend == "off":
        return None, LunaUsage(backend="off", model=model, seconds=0, ok=False, error="LUNA_BACKEND=off")
    else:
        raise NotImplementedError("The OpenAI API backend is added at the end (needs an API key).")
    usage.meta.update({"task": "understand_plan", "image": Path(image_path).name})
    _record(usage)
    return answer, usage


# ── Second look: rules find gaps, Luna re-checks only those ─────────────────

REVIEW_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["added_openings", "confirmed_plan_flaws"],
    "properties": {
        "added_openings": UNDERSTANDING_SCHEMA["properties"]["openings"],
        "confirmed_plan_flaws": {"type": "array", "items": {"type": "string"}},
    },
}

REVIEW_PROMPT = """You read this Indian floor plan before. Your reading has these problems:
{issues}

Your previous list of openings (type, code, between):
{openings}

Look at the image again, closely, only for these problems. Doors are drawn as a swing arc (quarter
circle) plus a leaf line; a plain gap in a wall with no arc is an "opening".
- If you missed a door or opening, add it to `added_openings` (same fields as before; use the exact room
  names: {rooms}; "outside" for the exterior).
- If the drawing itself really has no door there (a flaw in the plan), say so in `confirmed_plan_flaws`
  instead. Never invent a door that is not drawn.
"""


def integrity_issues(understanding: dict) -> list[str]:
    """Problems a real house plan should not have; each triggers a targeted second look."""
    rooms = [r["name"] for r in understanding["rooms"]]
    passages = [o for o in understanding["openings"] if o["type"] in ("door", "opening")]
    graph: dict[str, set[str]] = {}
    for o in passages:
        a, b = o["between"]
        graph.setdefault(a, set()).add(b)
        graph.setdefault(b, set()).add(a)
    issues = []
    if not any("outside" in o["between"] for o in passages):
        entrance = understanding.get("entrance", {}).get("room")
        issues.append(f"No door or opening connects the house to the outside"
                      f"{f' (the entrance should be into {entrance})' if entrance else ''}.")
    seen, todo = {"outside"}, ["outside"]
    while todo:
        for nxt in graph.get(todo.pop(), ()):
            if nxt not in seen:
                seen.add(nxt)
                todo.append(nxt)
    for room in rooms:
        if room not in graph:
            issues.append(f"{room} has no door or opening at all.")
        elif room not in seen:
            issues.append(f"{room} cannot be reached from the entrance.")
    return issues


def review_understanding(image_path: str, understanding: dict,
                         effort: Optional[str] = None) -> tuple[dict, Optional[LunaUsage], list[str]]:
    """Run integrity checks; if any fail, ask Luna one targeted follow-up.

    Returns (updated understanding, usage of the follow-up or None, remaining issues).
    """
    issues = integrity_issues(understanding)
    if not issues:
        return understanding, None, []
    model = os.getenv("LUNA_MODEL", "gpt-6-luna")
    effort = effort or os.getenv("LUNA_EFFORT", "medium")
    prompt = REVIEW_PROMPT.format(
        issues="\n".join(f"- {i}" for i in issues),
        openings="\n".join(f"- {o['type']} {o['code']} {o['between']}" for o in understanding["openings"]),
        rooms=", ".join(r["name"] for r in understanding["rooms"]),
    )
    answer, usage = _run_codex(prompt, image_path, REVIEW_SCHEMA, model, effort)
    usage.meta.update({"task": "review_understanding", "image": Path(image_path).name, "issues": issues})
    _record(usage)
    if not answer:
        return understanding, usage, issues
    updated = dict(understanding)
    updated["openings"] = understanding["openings"] + answer["added_openings"]
    updated["notes"] = understanding.get("notes", []) + [f"plan flaw: {f}" for f in answer["confirmed_plan_flaws"]]
    updated["plan_flaws"] = answer["confirmed_plan_flaws"]
    return updated, usage, integrity_issues(updated)
