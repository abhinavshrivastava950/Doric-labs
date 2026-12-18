# PlanJSON (v1.0.0)

PlanJSON is the **contract** between the two halves of Doric Labs:

- `services/api` reads a 2D plan image and **produces** PlanJSON.
- `apps/web` **consumes** PlanJSON and builds the 3D home from the asset library.

Neither side may depend on the other's internals; they only share this schema.

## Files
- `planjson.schema.json`: JSON Schema (draft 2020-12). The single source of truth.
- `examples/`: valid plans. `simple-house.json` is a hand-made 10 × 8 m two-bedroom house with doors, windows, a ventilator and a wall opening. Build against it.

## Conventions
- **Units:** meters.
- **Plan space:** `x` points right and `y` points down the page, the same as image pixels.
- **3D mapping:** plan `(x, y)` on a level at `elevation_m` becomes three.js `(x, elevation_m, y)`, with Y up.
- **Walls:** line segments `start → end`. `thickness_m` is centered on that line. `height_m: null` means the full level height.
- **Openings:** live in exactly one wall.
  - `position_m` is the distance from `wall.start` to the opening's **center**.
  - `sill_m` is the height of the opening's bottom: 0 for doors.
  - Doors also carry `hinge` (`start` or `end`) and `swing_side` (`left` or `right`), seen from above while facing from `wall.start` to `wall.end`.
- **Rooms:** polygons along the inner wall faces, either winding, not closed.
- **Levels:** v1 has one level. The array exists so multi-floor needs no schema change.
- **`meta.llm_calls`:** how many LLM/VLM calls produced this plan. Target average below 0.3.

## Rules the schema can't express
These are checked in `services/api/tests/test_planjson_schema.py` (`check_plan_consistency`):
- IDs are unique.
- `level_id` and `wall_id` references exist.
- Walls have non-zero length.
- Every opening fits within its wall's length and height.

## Changing the schema
Bump `schema_version`: minor for additive changes, major for breaking ones. Update the examples and tell both sides.
