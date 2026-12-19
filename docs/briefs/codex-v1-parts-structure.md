# Codex brief v1-A: Indian parts library, structure and openings

Read these first, in order:
1. `AGENTS.md`
2. `docs/roadmap/v1-professional-indian-3d.md`
3. `docs/research/indian-construction-standards.md`, especially *Brick walls, 230 mm RCC…*, rules tables **B, D, E, F, G**, *Market-standard parts often fail the code* and the **Parts-library catalog outline**

## Goal
Build the **prebuilt, parametric parts** that make a 3D model look like a real **Indian** house, built the Indian way: plastered brick and an RCC frame, not American timber. This is done once, offline. At runtime an assembler (built later) only *picks and parameterises* these parts; it never creates geometry itself. Quality bar: what an Indian client gets from a ₹10,000+ architect package.

## Families to build (each in **modern**, **classic** and **regular/economy** styles)
1. **Wall build-up:** 230 mm external and 115 mm partition walls with plaster faces, a plinth band (450–600 mm) and a DPC line. Expose material slots for the finishes job (inner/outer plaster colour, texture paint).
2. **RCC frame elements:** column (230×230, 230×300, 300×300; flush in 230 walls, 70 mm proud when 300), beam (230×300 to 230×450, with drop below the slab), plinth beam, lintel band at 2100 mm, **chajja/sunshade** (projection ≤ 750 mm by code; thickness and drip edge), **parapet** (1.0–1.2 m, with coping), mumty (stair cabin) with its door.
3. **Doors with chaukhat (frame):**
   - Chaukhat 100×62 for the main door, 75×62 internal; RCC/WPC frames for bathrooms.
   - Shutters: main (solid or panelled, 1000–1200×2100), flush internal (900×2100), PVC/WPC bathroom (750×2100, code minimum), sliding balcony, MS safety grill door.
   - Hinge side and swing are parameters (PlanJSON `hinge` and `swing_side`). Handles at 1050 mm.
4. **Windows:** casement and 2/3-track sliding (aluminium/uPVC/wood) at standard sizes (1200×1200, 1500×1200, 1800×1200, 1200×900 kitchen). The head is always at the **2100 mm lintel line**, so the sill follows from the height. Add **MS grill patterns** (square bar grid, geometric, jali, horizontal minimal, scroll) with bar gap ≤ 100 mm and an optional openable panel.
5. **Ventilators:** louvred or fixed glass at **code-compliant** sizes (≥ 0.3 m²: 600×600 or 900×450; *not* 600×450), set at the lintel line.
6. **Stairs:** dog-legged (two flights plus a mid landing), straight, L-shaped. Parameters: floor-to-floor height, width ≥ 1.0 m, riser ≤ 190 mm, tread ≥ 250 mm, ≤ 12 risers per flight, waist slab 150 mm. Railings in MS, SS with glass, or wood, with handrail height and baluster gap ≤ 100 mm.
7. **Balcony and terrace railings:** MS, SS + glass, concrete balusters (classic).
8. **Main gate and compound wall:** swing/sliding gate (clear width 3.0–3.6 m for one car), pedestrian gate (0.9–1.1 m), compound wall 1.5 m with optional grille top (≤ 2.4 m overall), pillars with caps.

## How to build them
- **Location:** `apps/web/src/three/parts/structure/` (one module per family) and `apps/web/src/three/parts/catalog-structure.json`.
- **Each part** is a TypeScript generator: `(params, materials) → THREE.Group`, with a documented origin:
  - Openings: bottom-centre of the opening, with +x along the wall.
  - Columns: base centre.
  - Stairs: the start of the first flight.
- **Each catalog entry** has: `id` (e.g. `door.main.panelled.classic`), `family`, `style`, parameter schema (default/min/max taken from the research tables, with the source row), footprint/clearance, and a one-line description.
- **Geometry only from code.** Use parametric Three.js; Blender Python is allowed if checked in. No downloaded models. Materials are slots (filled by the finishes job), with neutral defaults.
- **Performance:** instancing for repeated members (grill bars, balusters, louvres), merged static geometry, sensible triangle counts.
- **Review page:** `apps/web/dev-parts.html` + `src/dev/parts-main.tsx`. It shows **every part in every style** in a labelled grid with orbit controls. This is the contact sheet for review.
- **Tests:** in `apps/web/tests/parts-structure.test.mjs`, check that each part's default size respects the code limits in the research tables. For example: ventilator area ≥ 0.3 m², stair riser ≤ 190 mm, parapet 1.0–1.2 m, chajja ≤ 750 mm.

## Don't touch
- `src/three/parts/interiors/`, `catalog-interiors.json` and `dev-interiors.html`: the other agent works there in parallel.
- `services/`, `packages/`, `src/main.tsx`, `src/App.tsx`, site pages.
- `src/three/builder/` may only gain small, additive hooks if truly necessary; explain them in your report.

## Finish
- `npm run lint && npm run build` and your tests pass.
- **Do not git commit.** Leave the changes in the worktree; Claude reviews and commits them.
- Final report: files, contact-sheet screenshots (save to `C:\doriclabs-wt\_logs\v1-structure-shots`), what's unfinished, and any PlanJSON fields you need (for Phase C v2).
