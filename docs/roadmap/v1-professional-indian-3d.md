# Doric Labs v1: professional Indian 3D (plan for approval)

## Why
v0.01 turned a plan into a 3D model, but it doesn't meet the professional standard:
- **Openings were wrong.** Doors went missing, so you couldn't get into some rooms, and windows were drawn as doors.
- **The style was American.** It used oak floors and wooden frames.
- **The scale was guessed.**
- **The UI was still Structura's.**

The target is what an Indian client pays **₹10,000+** for. Per the research (`docs/research/indian-construction-standards.md`), that is a **coordinated set**, not a single render:
- a furnished 2D plan
- a 3D floor plan
- a 3D front elevation in 3–4 style options
- basic working and structural drawings

All of it comes from one model, so 2D and 3D always agree, and it must be accurate to Indian construction.

## Architecture (decided)
| Step | Runs | What it does |
|---|---|---|
| 1. Read | Local, every plan | A **filled-wall extractor** gets solid 9″/4.5″ walls with their true thickness. A **symbol classifier** finds door swing arcs, window triple-lines and ventilator boxes. The **OCR ensemble** is RapidOCR as primary plus docTR (via OnnxTR) as a cross-check. Everything has exact pixel positions. |
| 2. Understand | **GPT-6 Luna** (vision) | Gets the image plus step 1's candidates. Returns a schema-checked *plan understanding*: room names and sizes, each opening's type, code and swing, the entrance, stairs, north arrow, units and scale. Disagreements between readers are resolved here. |
| 3. Rules | Local, deterministic | Indian standards from the report, held as **jurisdiction profiles**: NBC/MBBL as the national default, then Tamil Nadu, Kerala and so on. Normalises sizes and levels (plinth 450, lintel 2100, sills derived, floor-to-floor 3.0–3.2 m, parapet 1.0–1.2 m). Generates the structure (columns at junctions, beams, plinth beam, lintel band, chajjas) and stairs (riser ≤ 190, tread ≥ 250). Produces a **findings report** in five tiers: integrity, bye-law, structural advisory, practice, and Vastu (optional). |
| 4. Assemble | **GPT-6 Luna** | Picks a style pack and a part for every element, from catalog IDs only. Code then builds the 3D from the **prebuilt parts library**, with no free-form geometry from the AI. |
| 5. Present | Browser | A new Doric results experience: 3D floor plan cutaway, 3D elevation with compound wall, gate and planting, a furnished 2D plan, a door/window schedule and a column/beam layout. |

The **parts library** is built **once, offline, by GPT-6.3 Astra through Codex**. Production never calls Astra.

## Parts library v1 (Codex, GPT-6.3 Astra)
- **Styles:** each family comes in **modern / classic / regular (economy)**. Regional packs (Kerala, Chettinad, Rajasthani) come later.
- **Rules for every part:** parametric, code-generated or CC0 only, sized to the report's tables (section F).
- **Families:**
  - Plastered brick walls, inside and outside
  - Columns, beams, plinth beam, lintel band, chajja, parapet, mumty
  - **Doors with chaukhat**: main, flush, panelled, PVC/WPC bathroom, sliding, safety grill
  - **Windows** (casement, 2- and 3-track sliding) with **MS grill patterns**
  - **Ventilators** sized to the code, 0.3 m² minimum
  - **Stairs** (dog-legged, straight, L-shaped) with MS/SS/glass railings
  - Balcony railings
  - Main gate and compound wall
- **Finishes:** vitrified tiles (600/800/600×1200), marble, granite, kota stone, bathroom dado to 2.1 m, kitchen platform at 850 mm, POP ceiling.
- **Furniture:** Indian sets for bedroom, living (sofa/diwan), dining, modular kitchen, pooja unit, bathroom fittings, ceiling fans and curtains.

## Evaluation: measured like an ML model
- **Test set with ground truth:**
  - **Synthetic Indian plans** from `tools/synth/indian_plan.py`, varied by plot size (20×30 to 40×60), BHK, facing, drafting style, units, and phone-photo damage.
  - **Real plans** shared with permission by you or your builder contacts.
- **Metrics:**
  - Walls: precision/recall and position error.
  - Rooms: detection, area error and name accuracy.
  - Openings: **per-type precision/recall**, a door/window/ventilator **confusion matrix**, and swing accuracy.
  - Scale error, **connectivity** (every room reachable from the entrance), and rule-finding accuracy.
- **Targets before "final":**
  - Clean CAD: opening-type F1 ≥ 0.95, scale error < 3%, rooms ≥ 95%, connectivity 100%.
  - Phone photos: F1 ≥ 0.85.
- **CI gate:** a change that lowers any metric is blocked.

## Phases
| Phase | Owner | Delivers | Exit |
|---|---|---|---|
| **A. Accurate reading** | Claude | Filled-wall extractor, symbol classifier, OCR ensemble, eval harness, synthetic test set v1 (50 plans), CI gate, rules engine v1 (NBC/MBBL) with findings | Targets met on the synthetic set |
| **B. Parts library v1** | Codex (Astra), in parallel with A | The families above in 3 styles, a catalog JSON, and a contact sheet of every part | Review against the report's sizes |
| **C. Luna + assembly** | Claude | Luna understanding and assembly calls (schema-checked, cost logged per plan), PlanJSON **v2** (levels, structure, stairs, roof, site, styles, findings), assembler | Same metrics plus a visual review |
| **D. Professional results** | Codex (UI) + Claude | **Remove the Structura results UI.** New viewer, elevation view with 3–4 style options, deliverables (renders, furnished 2D PDF, schedule, structural layout) | Side-by-side review against a ₹10k sample |
| **E. Real-plan beta** | Both | 30–50 real Indian plans measured; fixes; beta on doriclabs.tech | Targets met on real plans |

## Already done (this step)
- **OCR switched to RapidOCR**, the benchmark winner. It reads room names (Indian vocabulary), feet-inch/mm/m sizes including common OCR misreads, D/W/V codes, and **scale from written room sizes**.
- **Synthetic Indian plan generator** with ground truth: 9″ walls, feet-inch sizes, D/W/V codes, plus a phone-photo copy.
- **Known failure:** solid 9″ walls are read as two edge lines by the legacy CV parser. It's tracked as an expected-fail test until Phase A's filled-wall extractor lands.

## Needed from you
1. **OpenAI API key** (platform.openai.com) for GPT-6 Luna in production. The ChatGPT/Codex accounts are for development only.
2. **Which states first?** The default is NBC/MBBL national, then the states you sell in.
3. **Real builder plans** you can share with permission, for the test set.
