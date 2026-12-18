# Codex brief P1-A: 3D builder v1 + asset library v1

Read `AGENTS.md` and `packages/plan-schema/README.md` first.

## Goal
Given a PlanJSON, build a **beautiful, correct 3D home** in the browser with no network or LLM calls. This is the heart of Doric Labs.

## Build this
1. **`apps/web/src/three/builder/`**: a pure TypeScript function `buildHome(plan: PlanJSON, options) → THREE.Group` with no React inside.
   - **Walls:** extruded to level height, with real holes cut for every opening at `position_m`, `width_m`, `sill_m` and `height_m`. Corners and T-junctions must meet cleanly (no gaps, no z-fighting). Use mitered joins or a 2D union of wall footprints before extruding.
   - **Floors:** one slab per room polygon (either winding; normalize it). The ceiling is optional and toggled.
   - **Doors:** single, double and sliding, placed in their openings. A door leaf is hinged per `hinge` and `swing_side`; show it ajar about 30° by default.
   - **Windows:** casement, sliding, fixed and ventilator, with frame, glass and sill.
   - **Openings** (`type: "opening"`): just the hole, with a simple frame trim.
   - **Skirting** along the walls inside rooms.
2. **`apps/web/src/three/assets/`**: parametric generators (code, not downloaded models) for each door and window subtype above. Each one takes `width`, `height` and `thickness` and returns a `THREE.Group` with its origin at the bottom-center of the opening.
3. **Materials:** a `StylePreset` type plus 2 presets to start, **Modern** (white walls, light oak floor, black window frames) and **Warm Wood**. Use PBR materials; textures from CC0 sources only, logged in `public/assets/LICENSES.md`.
4. **Types:** `apps/web/src/three/planjson.ts` holds TypeScript types matching `packages/plan-schema/planjson.schema.json` exactly, plus a tiny runtime guard. Don't change the schema.
5. **Dev page as a separate Vite entry:** `apps/web/dev-builder.html` + `apps/web/src/dev/builder-main.tsx`, opened at `http://localhost:5173/dev-builder.html`. Add it to `build.rollupOptions.input` in `vite.config.ts`.
   - It loads `packages/plan-schema/examples/simple-house.json` (import it, or copy it into `apps/web/public/examples/`).
   - It renders the house with orbit controls, a soft sun with shadows, and toggles for ceiling, roof cutaway, style preset and wireframe.
   - **Don't edit `src/main.tsx`, `src/App.tsx`, `src/index.css` or `index.html`.** Another agent is redesigning the site in those files in parallel, on its own branch.

## Quality bar
- The 10 openings in `simple-house.json` appear exactly where the plan puts them, at the right sill heights, and doors swing into the correct rooms.
- No visible gaps at wall corners or T-junctions.
- 60 fps on a laptop. Merge or instance where sensible.
- Strict TypeScript with no `any`. `npm run lint && npm run build` both pass.

## Not in this task
Furniture, roofs, stairs, walkthrough mode, the site and landing design, and API calls.

## Final report
List the files you created or changed, screenshots if you can take them, known issues, and any PlanJSON fields you wished existed.
