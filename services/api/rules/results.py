"""JSON-ready results kept outside the PlanJSON v1 contract."""

from dataclasses import asdict, dataclass
from typing import Literal


Tier = Literal["integrity", "bye_law", "structural", "practice", "vastu"]


@dataclass(frozen=True)
class Finding:
    rule_id: str
    tier: Tier
    severity: Literal["error", "warning", "info"]
    message: str
    element_ids: tuple[str, ...]
    source_section: str
    profile: str
    code_edition: str
    clause: str | None = None

    def to_json(self) -> dict:
        return {**asdict(self), "element_ids": list(self.element_ids)}


@dataclass(frozen=True)
class Change:
    element_id: str
    field: str
    before_m: float | None
    after_m: float
    source_section: str

    def to_json(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class SnapResult:
    plan: dict
    changes: list[Change]
    plinth_m: float
    lintel_m: float
    floor_to_floor_m: float
    unsnapped_ids: list[str]

    def to_json(self) -> dict:
        return asdict(self)
