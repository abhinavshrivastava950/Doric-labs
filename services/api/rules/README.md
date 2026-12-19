# Indian residential plan checks

Pass a validated, single-level PlanJSON v1 dictionary or Pydantic model.
The two functions run offline and leave their input untouched.

```python
from rules import evaluate, snap_to_standards

original = evaluate(plan)
result = snap_to_standards(plan)
remaining = evaluate(result.plan, entrance_id="d_main", vastu=True, north_deg=0)
payload = {"findings": [f.to_json() for f in remaining], **result.to_json()}
```

Use the actual door ID when specifying an entrance. Without it the widest
exterior door adjoining one room is the assumed main entry. The lowest ID
breaks ties. North is clockwise
from page up. Vastu requires both the toggle and a north reference.

## National profile

The following checks implement the supplied [research](../../../docs/research/indian-construction-standards.md)
for the NBC 2016 / MBBL 2016 profile. The research flags uncertainty about the
current edition and local applicability. These checks cannot certify a design.
All sizes are metres, areas are square metres. The source column refers to the
research tables, the wet rooms paragraph and the severity tiers section.

| Rule ID | Tier | Trigger | Source |
|---|---|---|---|
| `unreachable` | integrity | No path from the entrance via doors or floor-level passages | Tiers 0 |
| `wet_kitchen_door` | integrity | Any WC opening directly into a kitchen, or a bath-only door into a kitchen | Wet rooms, MBBL 4.5.4 for WC and Tiers 0–1 |
| `door_sill` | integrity | Door with sill above zero | Tiers 0 |
| `opening_width` | integrity | Opening extends past either end of its wall | Tiers 0 |
| `room_overlap` | integrity | Positive intersection area, including containment | Tiers 0 |
| `room_area` | bye_law | Below 9.5 largest habitable, 7.5 each additional habitable, 5 kitchen, 7.5 kitchen-dining, 1.8 bath, 1.1 WC, 2.8 combined | A, MBBL 4.3.1.2, 4.4.2, 4.5.2 |
| `room_width` | bye_law | Below 2.4, 2.1, 1.8, 2.1, 1.2, 0.9, 1.2 respectively | A, same clauses |
| `garage_size` | bye_law | Private garage lacks 3 × 6 clear | A, MBBL 4.9.2 |
| `window_area` | bye_law | Exterior window area below 10% of habitable area or 12.5% of kitchen area. Doors and fixed windows excluded | C, MBBL 4.30.1 and note 3 |
| `wet_ventilation` | bye_law | Bath or WC lacks a single openable window or ventilator to external air or a shaft with area ≥0.3 and both sides ≥0.3 | C, [MBBL 4.5.3(f)](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf#page=71) |
| `exit_width` | bye_law | Main exit narrower than 1 | F, main door |
| `span_review` | structural | Short clear room span over 3.5 triggers engineer review using the 125 mm slab reference | B, slab row |
| `door_size` | practice | Outside main 1–1.2, bedroom 0.9, kitchen 0.8, wet 0.75, balcony 0.9/1.5/1.8, other internal 0.8/0.9, height 2.1. Pooja 0.75 × 1.98 | F |
| `window_size` | practice | Outside bedroom 1.2/1.5 × 1.2, living 1.5/1.8 × 1.2, kitchen 1.2 × 0.9, stair 1.2 × 0.6 | F |
| `ventilator_size` | practice | Outside 0.6 × 0.6 or 0.9 × 0.45 | F |
| `kitchen_direction` | vastu | Kitchen centroid outside SE and NW sectors about the room envelope centre | Tiers 3 |

### Doric's reading of MBBL 4.2

[MBBL 2016 §4.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf#page=69)
introduces requirements for parts of buildings. The room sizes in
[§4.3.1.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf#page=70)
cover homes with one or two habitable rooms. Doric applies the 9.5 m² and
2.4 m minimums to the largest habitable room by clear floor area, breaking
ties by lowest ID. Each other habitable room needs 7.5 m² and 2.1 m.
Extending the second-room allowance to larger homes is Doric's interpretation.
Living rooms, great rooms, halls and bedrooms count. Dining and study count
only as separate room polygons with their own types. A kitchen labelled
for dining uses the kitchen-dining limits.

### Measurement and scope

- Width and span use the greatest short side of a rectangle that fits inside
  the clear polygon, aligned with its longest wall. For sloping walls the
  engine searches for the largest fitting square. The garage check tests a
  separate 3 × 6 rectangle in both orientations. The geometry helper excludes
  holes, although v1 room polygons carry only an outer ring.
- V1 has no combined bath/WC type. By default a bathroom or toilet label
  must mention both bath or shower and WC or toilet to count as combined.
  Pass the complete set of confirmed IDs as `combined_room_ids` to `evaluate`
  to override label inference. An empty set disables inference.
- A ventilator is a window with subtype `ventilator`. Other windows count
  toward wet-room ventilation unless fixed. An adjoining `other` polygon
  named Shaft, Air Shaft, Vent Shaft or Ventilation Shaft represents an air
  shaft and needs no door. V1 cannot verify shaft exposure, partial opening
  fractions, a separate kitchen store or climate.
- The bath-door check is a product integrity requirement. The national research
  supports the prohibition for WC-containing rooms only. Ordinary internal
  door minimums are legacy or accessibility-specific. No universal beam or
  column spacing is given. The span warning is a screening proxy only.
- The standard schedule uses the common lintel line, without premium tall
  doors. The nearest applicable width/height pair by Euclidean distance that
  fits the host and adjacent openings is chosen. Centres stay fixed, with
  0.05 m clear at each wall end. Narrower openings get first choice. Each
  reserves at least its original width. The engine checks the room's total
  exterior window area before accepting a reduction. Skipped opening or
  level IDs appear in `unsnapped_ids`. Re-evaluate the returned plan to see
  any remaining findings.
- Table B supplies the 0.45 plinth, 2.1 lintel and storey ranges. The profile
  uses their 3.0–3.2 overlap. V1 stores plinth as ground floor elevation and
  clear height as floor spacing less slab thickness. The result carries
  the three datums separately. Changes record only edits to the v1 copy.

Derive a local profile with `dataclasses.replace(NATIONAL, ...)`. Replace
nested `Minimum` values the same way and supply the applicable name, edition
and clause. Pass the profile to both functions.
