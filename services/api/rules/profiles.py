"""Jurisdictions can derive from NATIONAL with dataclasses.replace, overriding individual limits."""

from dataclasses import dataclass


RESEARCH = "docs/research/indian-construction-standards.md#"
TIERS = RESEARCH + "three-severity-tiers-separate-law-practice-and-vastu"
ROOMS = RESEARCH + "a-room-minimums-area-minimum-clear-width"
LEVELS = RESEARCH + "b-heights-and-vertical-datums"
LIGHT = RESEARCH + "c-light-and-ventilation"
OPENINGS = RESEARCH + "f-opening-defaults-for-the-parts-library-w--h-mm"
WET_ROOMS = RESEARCH + "nbc-2016-and-the-2016-model-bye-laws-fix-a-compact-codable-core"
HABITABLE = {"living", "bedroom", "study", "dining", "great_room", "hall"}


@dataclass(frozen=True)
class Minimum:
    area_m2: float
    width_m: float
    clause: str


@dataclass(frozen=True)
class Profile:
    name: str
    edition: str
    habitable: Minimum
    second: Minimum
    kitchen: Minimum
    kitchen_dining: Minimum
    bathroom: Minimum
    toilet: Minimum
    combined: Minimum
    garage_m: tuple[float, float]
    window_fraction: float
    kitchen_uplift: float
    ventilator_area_m2: float
    ventilator_side_m: float
    exit_width_m: float
    review_span_m: float
    plinth_m: float
    lintel_m: float
    floor_range_m: tuple[float, float]
    entrance_width_m: tuple[float, float]
    bedroom_door_m: float
    kitchen_door_m: float
    wet_door_m: float
    balcony_widths_m: tuple[float, ...]
    pooja_door_m: tuple[float, float]
    bedroom_windows_m: tuple[tuple[float, float], ...]
    living_windows_m: tuple[tuple[float, float], ...]
    kitchen_window_m: tuple[float, float]
    stair_window_m: tuple[float, float]
    ventilators_m: tuple[tuple[float, float], ...]

    def window_requirement(self, kind: str, area_m2: float) -> float:
        if kind == "kitchen":
            return area_m2 * self.window_fraction * (1 + self.kitchen_uplift)
        return area_m2 * self.window_fraction if kind in HABITABLE else 0.0


NATIONAL = Profile(
    name="national",
    edition="NBC 2016 / MBBL 2016",
    habitable=Minimum(9.5, 2.4, "MBBL 4.3.1.2"),
    second=Minimum(7.5, 2.1, "MBBL 4.3.1.2"),
    kitchen=Minimum(5.0, 1.8, "MBBL 4.4.2"),
    kitchen_dining=Minimum(7.5, 2.1, "MBBL 4.4.2"),
    bathroom=Minimum(1.8, 1.2, "MBBL 4.5.2"),
    toilet=Minimum(1.1, 0.9, "MBBL 4.5.2"),
    combined=Minimum(2.8, 1.2, "MBBL 4.5.2"),
    garage_m=(3.0, 6.0),
    window_fraction=1 / 10,
    kitchen_uplift=0.25,
    ventilator_area_m2=0.3,
    ventilator_side_m=0.3,
    exit_width_m=1.0,
    review_span_m=3.5,  # Table B, short-span 125 mm slab reference
    plinth_m=0.45,
    lintel_m=2.1,
    floor_range_m=(3.0, 3.2),
    entrance_width_m=(1.0, 1.2),
    bedroom_door_m=0.9,
    kitchen_door_m=0.8,
    wet_door_m=0.75,
    balcony_widths_m=(0.9, 1.5, 1.8),
    pooja_door_m=(0.75, 1.98),
    bedroom_windows_m=((1.2, 1.2), (1.5, 1.2)),
    living_windows_m=((1.5, 1.2), (1.8, 1.2)),
    kitchen_window_m=(1.2, 0.9),
    stair_window_m=(1.2, 0.6),
    ventilators_m=((0.6, 0.6), (0.9, 0.45)),
)
