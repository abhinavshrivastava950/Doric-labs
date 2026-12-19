"""Compare PlanJSON to synthetic truth in the input image's coordinate frame."""
from __future__ import annotations

import math
from collections import Counter
from itertools import combinations

import networkx as nx
import numpy as np
from shapely.geometry import Point, Polygon

TYPES = ("door", "window", "ventilator")
CLASSES = TYPES + ("opening", "none")
WALL_TOLERANCE_M = 0.15
OPENING_TOLERANCE_M = 0.35
MIN_ALIGNMENT = math.cos(math.radians(10))


def _axis(start, end):
    start = np.asarray(start)
    delta = np.asarray(end) - start
    length = float(np.linalg.norm(delta))
    return start, delta / length, length


def _right(direction):
    return np.array([-direction[1], direction[0]])


def _wall_counts(expected, predicted):
    """Project onto each truth axis. Credit coincident spans only once, nearest first."""
    counts = Counter(wall_truth=sum(w[2] for w in expected), wall_pred=sum(w[2] for w in predicted))
    for origin, axis, length in expected:
        spans = []
        for start, direction, size in predicted:
            alignment = float(axis @ direction)
            if abs(alignment) < MIN_ALIGNMENT:
                continue
            offset = start - origin
            a = float(axis @ offset)
            b = a + alignment * size
            lo, hi = max(0, min(a, b)), min(length, max(a, b))
            if lo >= hi:
                continue
            normal = _right(axis)
            slope = float(normal @ direction) / alignment
            intercept = float(normal @ offset) - a * slope
            if abs(slope) > 1e-9:
                left, right = sorted(((-WALL_TOLERANCE_M - intercept) / slope,
                                      (WALL_TOLERANCE_M - intercept) / slope))
                lo, hi = max(lo, left), min(hi, right)
            elif abs(intercept) > WALL_TOLERANCE_M:
                continue
            if lo < hi:
                spans.append((lo, hi, slope, intercept))
        edges = {x for span in spans for x in span[:2]}
        # The nearest absolute offset is linear between zeros and |f| = |g| crossings.
        for lo, hi, slope, intercept in spans:
            if slope and lo < -intercept / slope < hi:
                edges.add(-intercept / slope)
        for (lo, hi, m, c), (other_lo, other_hi, n, d) in combinations(spans, 2):
            for sign in (-1, 1):
                if m != sign * n:
                    x = (sign * d - c) / (m - sign * n)
                    if max(lo, other_lo) < x < min(hi, other_hi):
                        edges.add(x)
        edges = sorted(edges)
        for a, b in zip(edges, edges[1:]):
            mid = (a + b) / 2
            errors = [abs(m * mid + c) for lo, hi, m, c in spans if lo <= mid <= hi]
            if errors:
                counts["wall_hit"] += b - a
                counts["wall_offset"] += min(errors) * (b - a)
    return counts


def _matching(costs):
    """Maximum cardinality, then minimum total cost, independent of class labels."""
    graph = nx.Graph()
    for i, j, cost in costs:
        graph.add_edge((0, i), (1, j), weight=-cost)
    result = {}
    for a, b in nx.max_weight_matching(graph, maxcardinality=True):
        (_, i), (_, j) = sorted((a, b))
        result[i] = j
    return result


def _name(text):
    return "".join(text.upper().split())


def _rooms(counts, truth, rooms, pixels_per_meter, ratio):
    actual = [Polygon([(p["x"] * ratio, p["y"] * ratio) for p in r["polygon"]]) for r in rooms]
    costs = []
    for i, label in enumerate(truth):
        expected = Polygon(np.asarray(label["polygon_px"]) / pixels_per_meter)
        for j, poly in enumerate(actual):
            overlap = poly.intersection(expected).area
            iou = overlap / (poly.area + expected.area - overlap)
            if iou >= 0.5:
                costs.append((i, j, 1 - iou))
    matches = _matching(costs)
    counts.update(room_truth=len(truth), room_pred=len(rooms), room_hit=len(matches))
    for i, j in matches.items():
        room = rooms[j]
        counts["names"] += "name" in room and _name(truth[i]["name"]) == _name(room["name"])
        area = room["area_m2"] if "area_m2" in room else actual[j].area / ratio**2
        counts["area_error"] += abs(area / truth[i]["area_m2"] - 1)
    return actual, matches


def _swing(label, op, alignment):
    if label["subtype"] == "sliding":
        return None
    side, hinge = label["swing_side"], label["hinge"]
    if alignment < 0:
        side = "left" if side == "right" else "right"
        hinge = "start" if hinge == "end" else "end"
    return (op.get("swing_side") == side and op.get("subtype") != "sliding"
            and (label["subtype"] == "double" or op.get("hinge") == hinge))


def _connectivity(counts, polygons, rooms, doors, entrance):
    """Follow predicted doors from the detected entrance through detected rooms."""
    graph = nx.Graph()
    start = None
    for j, (center, direction) in doors.items():
        normal = _right(direction)
        neighbors = []
        for sign in (-1, 1):
            probe = Point(center + sign * 0.4 * normal)
            neighbors.append(next((k for k, p in enumerate(polygons) if p.covers(probe)), None))
        if j == entrance and neighbors.count(None) == 1:
            start = next(k for k in neighbors if k is not None)
        if None not in neighbors:
            graph.add_edge(*neighbors)
    if start is None:
        return
    graph.add_node(start)
    reachable = nx.node_connected_component(graph, start)
    found = len(reachable.intersection(rooms.values()))
    counts["reachable"] = found
    counts["connected"] = int(found == counts["room_truth"] and len(reachable) == len(polygons))


def score(truth, plan):
    """One case's sufficient statistics. A failed parse misses every object."""
    ppm = truth["pixels_per_meter"]
    ratio = plan.get("source", {}).get("pixels_per_meter", 0) / ppm

    def project(p):
        return np.array([p["x"], p["y"]]) * ratio

    axes = [_axis(np.asarray(w["start_px"]) / ppm, np.asarray(w["end_px"]) / ppm)
            for w in truth["wall_segments"]]
    predicted = {w["id"]: _axis(project(w["start"]), project(w["end"])) for w in plan.get("walls", [])}
    counts = _wall_counts(axes, predicted.values())
    counts.update(plans=1, scale_error=abs(ratio - 1), failed=int("error" in plan))
    polygons, rooms = _rooms(counts, truth["rooms"], plan.get("rooms", []), ppm, ratio)

    labels = truth["openings"]
    openings = plan.get("openings", [])
    positions, doors, kinds = [], {}, []
    for j, op in enumerate(openings):
        start, direction, _ = predicted[op["wall_id"]]
        center = start + direction * op["position_m"] * ratio
        positions.append((center, direction))
        vent = op["type"] == "window" and op.get("subtype") == "ventilator"
        kinds.append("ventilator" if vent else op["type"])
        if op["type"] == "door":
            doors[j] = (center, direction)
    costs = []
    for i, label in enumerate(labels):
        target = np.asarray(label["center_px"]) / ppm
        axis = axes[label["wall_index"]][1]
        for j, (center, direction) in enumerate(positions):
            distance = math.dist(center, target)
            if distance <= OPENING_TOLERANCE_M and abs(axis @ direction) >= MIN_ALIGNMENT:
                costs.append((i, j, distance))
    matches = _matching(costs)
    for i, label in enumerate(labels):
        kind = label["type"]
        if i not in matches:
            counts[kind, "none"] += 1
            continue
        j = matches[i]
        counts[kind, kinds[j]] += 1
        if kind == kinds[j] == "door":
            alignment = axes[label["wall_index"]][1] @ positions[j][1]
            correct = _swing(label, openings[j], alignment)
            if correct is not None:
                counts["swing_total"] += 1
                counts["swing_hit"] += int(correct)
    for j in set(range(len(openings))) - set(matches.values()):
        counts["none", kinds[j]] += 1
    expected = Counter(label["type"] for label in labels)
    for kind in CLASSES[:-1]:
        assert sum(counts[kind, k] for k in CLASSES) == expected[kind], kind
    _connectivity(counts, polygons, rooms, doors, matches.get(truth["entrance"]["opening_index"]))
    return counts


def _rate(numerator, denominator):
    return round(numerator / denominator, 6) if denominator else 0.0


def summarize(counts):
    metrics = {}

    def detection(kind, hits, actual, expected):
        metrics[f"{kind}_precision"] = _rate(hits, actual)
        metrics[f"{kind}_recall"] = _rate(hits, expected)
        metrics[f"{kind}_f1"] = _rate(2 * hits, actual + expected)

    for key in ("wall", "room"):
        detection(key, counts[key + "_hit"], counts[key + "_pred"], counts[key + "_truth"])
    for kind in TYPES:
        detection(kind, counts[kind, kind], sum(counts[k, kind] for k in CLASSES),
                  sum(counts[kind, k] for k in CLASSES))
    metrics.update(
        wall_position_error_m=_rate(counts["wall_offset"], counts["wall_hit"]),
        room_area_error=_rate(counts["area_error"], counts["room_hit"]),
        room_name_accuracy=_rate(counts["names"], counts["room_hit"]),
        swing_accuracy=_rate(counts["swing_hit"], counts["swing_total"]),
        scale_error=_rate(counts["scale_error"], counts["plans"]),
        rooms_reachable=_rate(counts["reachable"], counts["room_truth"]),
        plans_connected=_rate(counts["connected"], counts["plans"]),
        parse_success=_rate(counts["plans"] - counts["failed"], counts["plans"]),
    )
    return {
        "metrics": metrics,
        "support": {k: round(counts[k], 3) for k in ("plans", "wall_truth", "wall_hit", "room_truth",
                                                   "room_hit", "swing_total", "connected", "failed")},
        "confusion": {k: {p: counts[k, p] for p in CLASSES} for k in CLASSES},
    }
