# PlanJSON

The API assembles a plan in metres. The browser uses that plan and its local
part catalogs to build the home. Select the draft 2020-12 schema by the exact
`schema_version` string.

| Version | Schema | Fixtures | Status |
| --- | --- | --- | --- |
| `1.0.0` | [planjson.schema.json](planjson.schema.json) | [Simple house](examples/simple-house.json) | Current emitter and viewer |
| `2.0` | [planjson.v2.schema.json](planjson.v2.schema.json) | [Upgraded house](examples/v2/simple-house.json), [G+1 with terrace](examples/v2/g-plus-one.json) | Draft for review |

The v1 fixture directory stays flat so existing v1 tests only see v1 files.
Add the same filename under `examples/v2/` for every new v1 example.

## Coordinates and identity

- Plan x points right and y points down. Map a point to three.js as
  `(x, elevation_m, y)`, with Y up. A polygon lists its vertices once in
  either winding. All floors and the site use the same origin.
- Level, wall, room, opening, stair and structural element IDs share one
  namespace. A printed code such as D1 can repeat. Use IDs for references.
- Each wall, room, opening and stair carries `level_id` in v2. Each level
  requires `id`, a unique `index`, `elevation_m` (floor surface) and `height_m`
  (clear height). Index 0 identifies ground, the only level that can carry
  `plinth_height_m`. A terrace can have no rooms or walls.
- Elevations increase in index order, regardless of array order. When supplied,
  `floor_to_floor_m` must match the rise to the next level within 1 mm.
  For stairs with a known destination, `risers × riser_m` must match the rise
  between the two landings within 1 mm when both measurements are present.
  Each riser is 0.150–0.190 m and each tread is at least 0.250 m.
- Wall thickness straddles the centreline. Missing or null wall height uses
  the clear height. Room outlines follow inner wall faces.
- Measure `position_m` from `wall.start` to the opening centre. Measure
  `sill_m` from the finished floor. For doors, `hinge` identifies the jamb
  nearest the named wall endpoint. Read `swing_side` facing the wall end
  from its start. Right of a wall running along +x is +y.
- Omit unknown optional data. For example, missing `openings[].rooms` means
  the sides are unknown, while `[]` means neither side met a room. Missing
  `meta.north_deg` leaves orientation unknown. Zero means north points up.

## Upgrade from v1

From `services/api`, use the v2 functions explicitly. The v1 emitter and
validator stay on their existing paths.

```python
from pipeline.planjson_v2 import upgrade_v1_to_v2, validate_plan

plan_v2 = upgrade_v1_to_v2(plan_v1)
errors = validate_plan(plan_v2)
```

The upgrade accepts a consistent v1 plan, deep-copies it and preserves IDs,
geometry, array order, provenance, warnings, annotations and `meta.llm_calls`.
It reads no files or clocks. Other versions and missing host walls raise
`ValueError`.

| v1 input | v2 result |
| --- | --- |
| `schema_version` | Set to `"2.0"`. |
| Single level | Keep its elevation and name, default the name to Ground and assign index 0. |
| Multiple levels | Assign indices in ascending elevation order. Use Level N for unnamed upper floors. |
| Slab and height | Default missing slab thickness to 0.15 m. Use the next elevation difference for floor-to-floor height. For the last level, estimate it as clear height plus slab thickness. |
| Opening | Copy the host wall's level ID. Preserve subtype, hinge, swing, sill and centre position. |
| Stair | Keep `level_id` as the origin. Map `u_shaped` to `dog_legged` as a return-flight approximation. Omit `to_level_id` when the destination is unknown. |
| Other additions | Leave absent until measured, derived or supplied. This includes plinth, lintel, connectivity, orientation, entrance, style and findings. |

## v2 field ownership

These are intended interfaces for integration. New sections are optional.
The schema lists the minimum data for each record when supplied. The G+1
fixture shows two stair runs, three level surfaces and two illustrative
findings.

| Field | Producer | Consumer and purpose |
| --- | --- | --- |
| `schema_version` | Assembler or upgrader | API and web select the contract. |
| `source.scale_method` | Scale estimator | Results page distinguishes a feature-based `heuristic` estimate from a fixed default. |
| `levels[].id, name, index` | Floor assembler | Viewer selects and orders floors, with ground at 0. |
| `levels[].elevation_m, height_m, slab_thickness_m` | Floor assembler | Builder places slabs and full-height walls. |
| `levels[].floor_to_floor_m` | Assembler or upgrader | Stair builder and rules use the rise to the next floor surface. |
| `levels[].plinth_height_m` | Ground-floor assembler | Builder places the plinth above local grade. |
| `levels[].lintel_level_m` | Rules or assembler | Builder aligns lintel soffits above the floor. |
| `meta.north_deg` | Orientation editor or plan reader | Vastu checks and compass use degrees clockwise from page up in [0, 360). |
| `entrance_opening_id` | Entrance resolver or editor | The rules engine's entrance helper should accept either a door (`door`) or a plain passage (`opening`) on an exterior wall with `sill_m` zero or omitted. |
| `openings[].level_id` | Wall assignment or upgrader | Builder groups openings with their host wall. |
| `openings[].code` | Text reader | Schedule shows the printed label. |
| `openings[].use, subtype` | Opening classifier | Rules and builder select sizes and parts. Existing window and pocket subtypes remain valid. |
| `openings[].rooms` | Geometry assembler | Rules use up to two distinct same-level room IDs for connectivity. |
| `rooms[].use` | Room classifier or editor | Rules recognise combined uses such as `["wc", "bath"]`. |
| `rooms[].floor_finish` | Finish selector | Builder resolves a floor part in the interiors catalog. |
| `rooms[].adjacent_room_ids` | Geometry assembler | Rules identify shared boundaries, including walls without doors. |
| `stairs[].level_id, to_level_id` | Floor assembler | Builder and route checks follow the stair from its origin `level_id` to the higher destination `to_level_id` when known. |
| `stairs[].type, polygon, up_direction` | Stair reader | Builder positions flights and landings within the footprint. |
| `stairs[].risers, riser_m, tread_m, width_m, handedness` | Stair assembler | Builder and rules use step count, rise, going, clear width and turn viewed from above while ascending. |
| `structure.columns[].id, level_id, position, size` | Structural layout | Builder locates column centres and uses width along x and depth along y. |
| `structure.beams[].id, level_id, start, end, size` | Structural layout | Builder places beams with transverse width and vertical depth. |
| `structure.plinth_beam, lintel_band` | Structural layout | Builder uses common beam sections at the corresponding datums. All sections use `width_m` and `depth_m`. |
| `structure.chajjas[].opening_id, projection_m` | Facade assembler | Builder projects shades from the outer wall face. |
| `roof[].level_id, type, parapet_height_m` | Roof assembler | Builder places one roof per exposed level at its surface elevation. |
| `roof[].mumty` | Stair assembler | Builder encloses the rooftop stair polygon. |
| `roof[].water_tank.position, capacity_l` | Roof layout | Builder places the tank by centre and capacity in litres. |
| `site.plot, setbacks.{front_m,rear_m,left_m,right_m}` | Site reader or editor | Site builder and rules use the boundary and clearances, facing the plot from the front. |
| `site.compound_wall.height_m` | Site layout | Builder follows the plot perimeter at the specified height above grade. |
| `site.compound_wall.gates[].width_m, type, edge_index, position_m` | Site layout | Builder places a gate by centre distance along the edge starting at the zero-based vertex index. The last edge wraps to vertex 0. |
| `site.parking, planting[]` | Site layout | Builder draws one parking polygon and a polygon per planting bed. |
| `style.preset` | Style selector | Viewer chooses modern, classic or regular parts. |
| `style.parts` | Editor | Builder resolves explicit element ID to part ID overrides against `apps/web/src/three/parts/catalog-*.json`. |
| `kitchen_runs[].wall_id, start_m, end_m, platform_height_m` | Kitchen layout | Builder draws the worktop above the floor between offsets measured from the wall start. |
| `findings[].rule_id, tier, severity, message` | Rules engine | Results page groups checks by `integrity`, `bye_law`, `structural`, `practice` or `vastu` and displays severity and message. |
| `findings[].element_ids` | Rules engine | Viewer highlights affected elements. An empty list applies to the whole plan. |
| `findings[].source_section, profile, code_edition, clause` | Rules engine | Results page cites the source using the fields of `Finding.to_json()`. Include `clause` even when its value is null. |

## Validation

Run `python -m pytest -q tests/test_planjson_v2.py` from `services/api`.
The tests validate the schema, all v2 fixtures and every upgrade against its
twin. `validate_plan` returns an empty list on success. It checks shape before
IDs, references, level relationships, wall and opening geometry, gate placement
and kitchen intervals. Catalog lookup belongs to the browser. Rules findings
remain separate from contract errors so a plan can describe a design issue.

For a contract change, bump the version, update the fixtures and coordinate
the rollout with both producers and consumers.
