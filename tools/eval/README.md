# Indian plan benchmark v1

Run from the repository root with the API Python environment. The CI job uses
Python 3.13 and installs the existing API requirements with `-c tools/eval/constraints.txt`.
RapidOCR 3.10.1 includes the required ONNX weights. After setup the commands
run locally without API keys, downloads or Luna.

```sh
python tools/eval/run.py
python tools/eval/gate.py reports/eval/results.json --baseline tools/eval/baseline.json
```

The runner prints progress and writes `results.md` and `results.json` under
`reports/eval`. Use `--out DIR` to change the destination or `--workers N` to
limit memory on shared machines. Up to four processes run by default. Each
uses one thread for OpenCV and ONNX. The runner mirrors the API through
PlanJSON validation with mock VLM, including its fallback rooms and scale.
Only the image reaches prediction. Each worker blocks network access.

## Reproduce a case

```sh
python tools/synth/indian_plan.py reports/plans --seed 50 --photo
python tools/synth/indian_plan.py reports/plans --v1
```

Seeds 0 through 99 define the set. Every fifth seed, starting at zero, is
a rotated phone photo. The 100 lossless PNGs and matching truth JSON files
can be regenerated and stay out of Git. Import `render_case(seed)` for the
benchmark pair or `draw(seed)` for the undamaged drawing. Use
`render_case(seed, photo=True)` for photo-aligned labels. Each rendered case
includes `image_sha256` over image mode, dimensions and final pixels. The
dataset fingerprint includes this digest alongside the labels for all 80 clean
drawings and 20 photos. Calling `as_photo(image)` alone only returns the image.

The image origin is top left, x right and y down. Plot dimensions are frontage
and depth in feet before orientation. Wall centerlines in `wall_segments`
continue across openings. Opening `wall_index` identifies that array entry.
Door hinge and swing side follow PlanJSON wall direction. A double door
has two hinges, and a slider has no swing. `room_ids` lists adjacent rooms
on the left then right, using `outside` for the exterior. Rooms use clear
inside-face polygons and areas. The staircase room includes drawn treads.

## Reading the scores

All rates are pooled across the set. Reproject PlanJSON using its own
pixels per meter and measure distances on the image at the true scale.
This isolates localization from the separately measured scale error.

- Wall precision and recall use projected centerline length within 150 mm
  and 10 degrees. Split spans can cover a wall. Overlapping detections earn
  credit once. Position error is mean absolute transverse distance in meters,
  weighted by matched length. Integration splits at span ends, zero crossings
  and every change in the nearest predicted line.
- Match rooms one to one at polygon IoU of at least 0.5. Name accuracy
  ignores case and whitespace. Missing names count as incorrect. Area error
  uses reported square meters or the polygon area in PlanJSON meters if absent.
  Both use matched rooms. Area and scale errors are mean absolute relative errors.
- Match openings one to one within 350 mm and 10 degrees of the wall axis,
  independently of class. Both matchers maximize pair count then minimize
  distance or maximize IoU. Only a window with ventilator subtype counts as
  a ventilator. The confusion matrix includes plain openings, which have no
  ground-truth examples in v1. Swing accuracy requires the correct side and, for singles,
  jamb on matched hinged doors, allowing for reversed wall axes.
- Reachability starts at the detected entrance. Probes 400 mm on either
  side of each predicted door link predicted polygons. The numerator counts
  reachable matched rooms. A fully connected plan must include all expected
  rooms and reach every predicted room.
- Division by zero and rejection of the legacy longest-wall fallback count
  as failed plans with all objects missed and 100% scale error. The report
  identifies each failure by seed, exception type and source module and function.
  Other exceptions and invalid PlanJSON fail the run. Zero denominators yield
  zero in JSON. Check support before interpreting conditional scores.

The gate allows a regression of 0.5% of each baseline metric. A positive
success rate dropping to zero always fails. A new failed seed, changed failure
identity, different dataset fingerprint, incomplete run or missing metric
also fails the check.

CI reads the reference from the PR base branch (main for pushes) and shows
the proposed JSON and Markdown changes as a separate diff in the job summary.
Only when the base has no baseline does CI announce a bootstrap and use the
candidate baseline. Review both files together before accepting a new baseline.
Run `python tools/eval/run.py --update-baseline` at the repository root to
regenerate both baseline files together. The initial baseline measures API
revision `2268475`. These regular synthetic layouts measure regression on
this set only.
