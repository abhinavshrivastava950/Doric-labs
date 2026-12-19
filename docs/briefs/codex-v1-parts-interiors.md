# Codex brief v1-B: Indian parts library, finishes and interiors

Read these first, in order:
1. `AGENTS.md`
2. `docs/roadmap/v1-professional-indian-3d.md`
3. `docs/research/indian-construction-standards.md`, especially rules tables **A, B, H**, *Finishes*, the **Parts-library catalog outline** and *₹10,000 buys a coordinated drawing set*

## Goal
Make the interiors and materials look like a **real Indian home**, not an American one. The current builder defaults to oak floors and wooden frames, which the founder rightly called US-style. Indian homes use vitrified tile, marble, granite or kota stone floors, putty-and-emulsion walls, a granite kitchen platform, POP ceilings, and Indian furniture. All of it is built once, offline, as **prebuilt parametric parts and material presets**. A later assembler only picks from them.

## Build (each in **modern**, **classic** and **regular/economy** styles)
1. **Floor materials** as procedural PBR (generated in code; CC0 textures only if needed and logged):
   - Vitrified tiles: 600×600, 800×800 and 600×1200, with visible 2–3 mm joints and correct tile scale.
   - Italian/Indian marble with inlay borders (classic), granite, kota stone, anti-skid bathroom tile.
   - Wooden or laminate flooring: bedrooms only, and only as an option.
2. **Wall finishes:** putty + emulsion in a curated Indian palette, texture paint for exteriors, bathroom wall tiles to **2.1 m** (dado), kitchen dado **600–750 mm above the counter**, skirting.
3. **Ceilings:** plain plaster, plus a **POP/gypsum false ceiling** with a peripheral drop of 75–150 mm and cove lighting slots.
4. **Kitchen:**
   - **Granite platform at ~850 mm, 600 mm deep, 18–20 mm top.**
   - Modular base and wall cabinets, with a 530–610 mm gap between counter and overhead cabinet.
   - Layouts: straight, L, U and parallel. Sink, hob and chimney.
5. **Bathroom fittings:** wall-hung or floor WC, Indian WC (economy), basin with mirror, shower area with slope, geyser, towel rail.
6. **Furniture sets by room type**, using the Indian sizes in table H:
   - **Bedroom:** queen bed 1500×1950 or king 1800×1950, side tables, wardrobe 600 deep, dressing unit.
   - **Living:** sofa set or diwan, centre table, TV unit.
   - **Dining:** for 4 or 6 (900×1800).
   - **Pooja unit:** wall or floor, 290–510 deep.
   - **Study** table.
   - **Everywhere:** ceiling fans, curtains, indoor plants and rugs.
   - Each set respects the clearances in the research: 900 mm walkways, 600–750 mm beside beds.
7. **Material/style presets** that replace the current Modern / Warm Wood oak defaults:
   - `indian-modern`: grey/white vitrified, white walls, black aluminium frames, minimal furniture.
   - `indian-classic`: marble with inlay, cream walls, teak doors, carved accents.
   - `indian-regular`: budget vitrified, pastel emulsion, simple flush doors and basic furniture.

## How to build them
- **Location:** `apps/web/src/three/parts/interiors/` (one module per family), `apps/web/src/three/parts/catalog-interiors.json`, and `apps/web/src/three/presets/` for the three style presets.
- **Each part** is a TypeScript generator `(params, materials) → THREE.Group`, with its origin documented (floor-centre of its footprint, back against the wall, +x along the wall).
- **Catalog entries:** `id` (e.g. `furniture.bed.queen.modern`), `family`, `style`, `roomTypes` (from PlanJSON room types), footprint, clearance zone, parameter schema with default/min/max, and the source row in the research.
- **Geometry and textures from code.** No downloaded models. Any CC0 texture goes in `public/assets/LICENSES.md`.
- **Performance:** instancing, shared materials, and a texture budget (prefer procedural/canvas textures and KTX2 where useful).
- **Review page:** `apps/web/dev-interiors.html` + `src/dev/interiors-main.tsx`. It shows every material swatch, every furniture set in every style, and one **sample furnished room per room type**.
- **Tests:** in `apps/web/tests/parts-interiors.test.mjs`, check furniture sizes and clearances against the research tables (bed sizes, wardrobe depth, platform height 810–910).

## Don't touch
- `src/three/parts/structure/`, `catalog-structure.json` and `dev-parts.html`: another agent works there in parallel.
- `services/`, `packages/`, `src/main.tsx`, `src/App.tsx`, site pages.
- `src/three/builder/` and `materials.ts` may only change additively (e.g. exporting the new presets); explain any change.

## Finish
- `npm run lint && npm run build` and your tests pass.
- **Do not git commit.** Leave the changes in the worktree; Claude reviews and commits them.
- Final report: files, screenshots (save to `C:\doriclabs-wt\_logs\v1-interiors-shots`), what's unfinished, and any PlanJSON fields you need (for Phase C v2).
