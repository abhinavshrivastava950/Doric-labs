# Doric Labs: rules for coding agents

Doric Labs turns a **2D home plan into a high-quality 3D home** in the browser. Read `README.md` for the layout.

## The contract
`packages/plan-schema/planjson.schema.json` (**PlanJSON v1**) is the only interface between plan parsing (`services/api`) and the 3D side (`apps/web`).
- 3D code reads PlanJSON and nothing else from the backend. Build and test against `packages/plan-schema/examples/*.json`.
- Never change the schema on your own. If you need a field, say so in your final report.
- Coordinates: meters, plan `(x, y)` with y down the page, mapping to three.js `(x, elevation, y)` with Y up. Openings use `position_m`, measured from `wall.start` to the opening's center.

## Who owns what
- **Codex:** `apps/web/**`, covering the site design, the 3D builder (PlanJSON → scene), the viewer, and the parametric asset library in `apps/web/src/three/` and `apps/web/public/assets/`.
- **Claude:** `services/api/**`, `packages/**`, CI, deployment and auth. Don't edit these unless the task says so.

## Non-negotiable rules
- **Licenses:** only use things a commercial product may use. Textures and HDRIs must be **CC0** (Poly Haven, ambientCG). Never use AGPL libraries or models (e.g. Ultralytics), and never use CubiCasa5K data or weights (CC BY-NC). Write every third-party asset and its license into `apps/web/public/assets/LICENSES.md`.
- **Generate assets with code** (parametric Three.js, or Blender Python checked into the repo) rather than with opaque binaries of unknown origin.
- **No LLM or network calls** in the 3D pipeline at runtime. Everything runs in the browser from PlanJSON and local assets.
- **Performance:** keep 60 fps on a mid-range laptop for a typical house. Use instancing for repeated assets, merge static geometry, and use Draco or KTX2 where it helps.
- **Strict TypeScript:** no `any` in new code. The legacy files listed in `apps/web/eslint.config.js` are being replaced; take them off that list when you rewrite them.
- **Brand:** Doric Labs is premium, architectural and minimal (think the Doric column: proportion, restraint). No neon gradients or generic "AI startup" look.

## Before you finish any task
```bash
cd apps/web && npm run lint && npm run build
```
Both must pass. In your final report, list the files you changed, what you couldn't finish, and any PlanJSON fields you wished existed.
