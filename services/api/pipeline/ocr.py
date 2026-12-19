"""
Read the text on a floor plan and classify it.

Indian plans carry most of their information as text: room names, room sizes
in feet-inches (12'0"X11'0"), and door/window/ventilator codes (D, D1, W, V).
RapidOCR (PP-OCR models on ONNX Runtime) won our floor-plan benchmark: 97% of
labels including rotated dimensions and phone photos, on CPU, no model
download at runtime. OCR gives exact pixel positions; interpretation that
needs judgement is left to later stages.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Optional

import numpy as np

FT = 0.3048
INCH = 0.0254

# Normalise the characters OCR returns for feet, inches and "by".
_TRANSLATE = str.maketrans({"’": "'", "‘": "'", "´": "'", "`": "'", "′": "'", "”": '"', "“": '"', "″": '"',
                            "×": "x", "X": "x", "*": "x", "—": "-", "–": "-"})

ROOM_WORDS = {
    "bed room": "bedroom", "bedroom": "bedroom", "master bed": "bedroom", "bed": "bedroom", "guest": "bedroom",
    "kids": "bedroom", "children": "bedroom",
    "living": "living", "drawing": "living", "lounge": "living", "family": "living", "hall": "hall",
    "dining": "dining", "kitchen": "kitchen", "pantry": "kitchen",
    "toilet": "toilet", "wc": "toilet", "w.c": "toilet", "bath": "bathroom", "wash room": "bathroom",
    "washroom": "bathroom", "common toilet": "toilet", "attached toilet": "toilet",
    "pooja": "pooja", "puja": "pooja", "mandir": "pooja", "prayer": "pooja",
    "store": "closet", "storage": "closet", "dress": "closet", "wardrobe": "closet",
    "utility": "utility", "wash area": "utility", "wash": "utility", "laundry": "laundry",
    "stair": "staircase", "staircase": "staircase",
    "balcony": "balcony", "sit out": "balcony", "sitout": "balcony", "verandah": "balcony", "veranda": "balcony",
    "terrace": "balcony", "porch": "foyer", "foyer": "foyer", "entry": "foyer", "entrance": "foyer",
    "lobby": "hallway", "passage": "hallway", "corridor": "hallway",
    "parking": "garage", "car parking": "garage", "garage": "garage", "study": "study", "office": "study",
}

_CODE = re.compile(r"^(D|W|V|WV|W/V|SD|FD|MD|KW)\s*-?\s*(\d{0,2})$")
_FT_IN = r"(\d{1,3})\s*'\s*-?\s*(\d{1,2}(?:\.\d+)?)?\s*\"?"
_SIZE_FT = re.compile(rf"^{_FT_IN}\s*x\s*{_FT_IN}$")
_SIZE_MM = re.compile(r"^(\d{3,5})\s*x\s*(\d{3,5})$")
_SIZE_M = re.compile(r"^(\d{1,2}(?:\.\d{1,3})?)\s*m?\s*x\s*(\d{1,2}(?:\.\d{1,3})?)\s*m$")
_LEN_FT = re.compile(rf"^{_FT_IN}$")


@dataclass
class TextItem:
    text: str
    box: np.ndarray            # 4 x 2 corner points, image pixels
    confidence: float
    kind: str = "other"         # room_name | size | dimension | code | other
    room_type: Optional[str] = None
    size_m: Optional[tuple[float, float]] = None   # for kind == size
    length_m: Optional[float] = None               # for kind == dimension
    code: Optional[str] = None                     # for kind == code, e.g. "D1"
    extra: dict = field(default_factory=dict)

    @property
    def center(self) -> tuple[float, float]:
        return float(self.box[:, 0].mean()), float(self.box[:, 1].mean())

    @property
    def height(self) -> float:
        """Text height in pixels (short side of the box)."""
        a = np.linalg.norm(self.box[1] - self.box[0])
        b = np.linalg.norm(self.box[2] - self.box[1])
        return float(min(a, b))


def _feet(ft: str, inch: Optional[str]) -> float:
    return int(ft) * FT + (float(inch) if inch else 0.0) * INCH


def parse_size(text: str) -> Optional[tuple[float, float]]:
    """'12'0"X11'0"', '12'-6" x 10'', '3600x3000', '3.6 x 3.0m' -> (a_m, b_m)."""
    s = re.sub(r"\s+", " ", text.translate(_TRANSLATE).lower().strip())
    if m := _SIZE_FT.match(s):
        return _feet(m.group(1), m.group(2)), _feet(m.group(3), m.group(4))
    if m := _SIZE_MM.match(s.replace(" ", "")):
        a, b = int(m.group(1)) / 1000, int(m.group(2)) / 1000
        return (a, b) if 0.6 <= a <= 30 and 0.6 <= b <= 30 else None
    if m := _SIZE_M.match(s.replace(" ", "")):
        return float(m.group(1)), float(m.group(2))
    return None


_REPAIRS = (
    # 7"8" -> 7'8": two quoted numbers in a row are feet then inches
    (re.compile(r'''(?<![\d'])(\d{1,2})"(\d{1,2})"'''), r'''\1'\2"'''),
    # 75"x11'5" -> 7'5"x11'5": a 2-digit inch value beside a feet-inch partner lost its apostrophe
    (re.compile(r'''(?<![\d'])(\d)(\d)"(?=\s*x\s*\d{1,3}')'''), r'''\1'\2"'''),
    (re.compile(r'''(?<=x)\s*(\d)(\d)"$'''), r'''\1'\2"'''),
)


def parse_size_tolerant(text: str) -> tuple[Optional[tuple[float, float]], bool]:
    """parse_size, then common OCR misreads of feet/inch marks. Returns (size, repaired)."""
    if size := parse_size(text):
        return size, False
    s = text.translate(_TRANSLATE).lower()
    for pattern, replacement in _REPAIRS:
        s = pattern.sub(replacement, s)
        if size := parse_size(s):
            return size, True
    return None, False


def classify(item: TextItem) -> TextItem:
    raw = item.text.strip()
    s = raw.translate(_TRANSLATE)
    upper = re.sub(r"\s+", "", s.upper())
    if m := _CODE.match(upper):
        item.kind, item.code = "code", m.group(1) + m.group(2)
        return item
    size, repaired = parse_size_tolerant(s)
    if size:
        item.kind, item.size_m = "size", size
        if repaired:  # read through an OCR misread: lower confidence, flagged for cross-checking
            item.extra["repaired"] = True
            item.confidence *= 0.8
        return item
    if m := _LEN_FT.match(re.sub(r"\s+", "", s.lower())):
        item.kind, item.length_m = "dimension", _feet(m.group(1), m.group(2))
        return item
    words = re.sub(r"[^a-z/. ]", " ", s.lower())
    words = re.sub(r"\s+", " ", words).strip()
    for key in sorted(ROOM_WORDS, key=len, reverse=True):
        if re.search(rf"(^|\s){re.escape(key)}(\s|$|\d)", words):
            item.kind, item.room_type = "room_name", ROOM_WORDS[key]
            return item
    return item


@lru_cache(maxsize=1)
def _engine():
    import logging
    from rapidocr import RapidOCR
    logging.getLogger("RapidOCR").setLevel(logging.WARNING)
    return RapidOCR()


def read_text(image: np.ndarray, min_confidence: float = 0.5) -> list[TextItem]:
    """OCR a BGR/gray image; returns classified text items with pixel boxes."""
    result = _engine()(image)
    if result is None or result.txts is None:
        return []
    items = []
    for box, text, score in zip(result.boxes, result.txts, result.scores):
        if not text or score < min_confidence:
            continue
        items.append(classify(TextItem(text=text, box=np.asarray(box, dtype=float), confidence=float(score))))
    return items


def merge_room_labels(items: list[TextItem]) -> list[TextItem]:
    """Attach a size line written just below (or above) a room name to that name."""
    names = [t for t in items if t.kind == "room_name"]
    sizes = [t for t in items if t.kind == "size"]
    for name in names:
        nx, ny = name.center
        best = None
        for size in sizes:
            sx, sy = size.center
            if abs(sx - nx) < 3 * name.height + 40 and 0 < abs(sy - ny) < 3 * name.height + 10:
                d = abs(sy - ny) + abs(sx - nx)
                if best is None or d < best[0]:
                    best = (d, size)
        if best:
            name.size_m = best[1].size_m
            name.extra["size_text"] = best[1].text
    return items
