# Codify India's house rules before rendering

Indian residential construction runs on a small set of hard numbers, and Doric Labs can encode them. **NBC 2016 Part 3**, copied almost word for word into the **Model Building Bye-Laws (MBBL) 2016**, sets these national minimums:

- **Rooms:** a habitable room is at least 9.5 m² and 2.4 m wide. A kitchen is 5.0 m² × 1.8 m, a bath 1.8 m² × 1.2 m, a WC 1.1 m² × 0.9 m and a combined bath+WC 2.8 m² × 1.2 m.
- **Heights:** habitable rooms and kitchens need 2.75 m clear, baths 2.1 m, and 2.4 m under any beam. The plinth is at least 450 mm.
- **Stairs:** in houses, risers are at most 190 mm, treads at least 250 mm, widths at least 1.0 m, at most 12 risers per flight, and 2.2 m headroom.
- **Openings:** window area, excluding doors, is at least one-tenth of the floor area, and no point in a room may be more than 7.5 m from an opening.
- **Wet rooms:** a WC may never open directly into a kitchen.

([MBBL 2016](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [NBC 2016 Vol 1](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt)).

Around that legal core sits a consistent building practice, also encodable as defaults:

- 230 mm brick external walls and 115 mm partitions.
- RCC columns and beams sized to sit inside a 230 mm wall.
- About 3.0 m floor to floor.
- Every door and window head at about 2.1 m, usually with a chajja (sunshade) above the window.
- A parapet of roughly 1.0–1.2 m, and a dog-legged stair under a mumty (the stair cabin on the roof).

The numbers differ by state: Tamil Nadu, Madhya Pradesh and Kerala each change room, stair and parapet values. So the rules engine needs jurisdiction profiles, not constants.

On the reading side, Indian plans follow IS 962 conventions only loosely. Units are mixed (unlabelled millimetres on professional drawings, feet and inches on consumer plans), and openings are tagged D, W and V (door, window, ventilator). The swing arc is what tells a door from a window. No public Indian floor-plan dataset exists.

The ₹10,000+ benchmark is real, but it buys a coordinated bundle, not a single render. That bundle is a 2D plan, a 3D elevation and structural or working drawings (Houseyog sells a plan plus 3D elevation from ₹8,000 and a full set from ₹21,000) ([Houseyog pricing](https://www.houseyog.com/pricing)). Every failure the user saw in v0.01 is caught by one specific rule in this report: unreachable rooms, a kitchen opening into a bathroom, doors placed where windows belong, and Western timber framing.

## NBC 2016 and the 2016 model bye-laws fix a compact, codable core

The legal baseline for an Indian house is NBC 2016 Part 3, clause 12 ("Requirements of Parts of Buildings"). States and urban local bodies inherit it through the TCPO's Model Building Bye-Laws 2016, which reproduce clause 12 almost exactly as clauses 4.2–4.17. MBBL 4.3.1.2 states it plainly: a sole habitable room must be **at least 9.5 m² with a minimum width of 2.4 m**. Where there are two rooms, the second may be **7.5 m² with 2.1 m width** ([MBBL 2016](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf)).

The kitchen minimum is **5.0 m² × 1.8 m**, falling to 4.5 m² with a separate store and rising to 7.5 m² × 2.1 m if the kitchen doubles as the dining space. The bath is **1.8 m² × 1.2 m**, the WC **1.1 m² × 0.9 m**, the combined bath+WC **2.8 m² × 1.2 m**, the store 3 m² and a private garage 3.0 × 6.0 m ([MBBL 2016](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf)). "Width" in these clauses means the shorter clear internal dimension. A validator should therefore measure it on the room's inscribed rectangle, not its bounding box.

Heights follow the same pattern:

- **Habitable rooms and kitchens:** at least **2.75 m** from floor to slab soffit, with **2.4 m clear under any beam** and 2.4 m to a false ceiling in air-conditioned rooms.
- **Bath and WC:** **2.1 m**.
- **Store and mezzanine:** 2.2 m.
- **Garage:** 2.4 m.
- **Loft:** at most **1.5 m** high, covering no more than 25% of the room below, with 2.2 m headroom underneath.

([MBBL 2016](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf)). The plinth must stand **at least 450 mm above surrounding ground**, and courtyards at least 150 mm ([NBC 2016 Vol 1](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt)).

Three clauses carry most of the "professional logic" the user is asking for.

**Lighting.** MBBL 4.30.1 sets window openings, excluding doors and inclusive of frames, by climate: one-tenth of floor area (hot-dry), one-sixth (warm-humid), one-eighth (intermediate) and one-twelfth (cold). It then sets a **flat floor of one-tenth** for habitable rooms and kitchens regardless of climate. Kitchens need **25% more**, and nothing more than **7.5 m** from an opening counts as lit ([MBBL 2016](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf)).

**Wet rooms.** Every bath and WC needs a wall on external air and a ventilator of at least **0.3 m² with no side under 0.3 m**, opening to the open air or a shaft. MBBL 4.5.4 also says a room containing a WC "shall not open directly into any kitchen or cooking space by a door, window or other opening" ([MBBL 2016](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf)).

**Stairs.** For one- and two-family dwellings (occupancy A-2), stairs need **1.0 m clear width** (0.75 m for two-storey row houses), **tread ≥250 mm, riser ≤190 mm, at most 12 risers per flight, and 2.2 m headroom** ([NBC 2016 Vol 1](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt)).

### State rules move the numbers, sometimes in opposite directions

States relax or tighten these values. Bye-laws in the Delhi lineage split them by plot size.

**Tamil Nadu (TNCDBR 2019)** allows smaller rooms but demands taller guards and permits longer flights:

- Habitable rooms **7.5 m² × 2.4 m**.
- Baths **1.4 m²** and combined bath+WC **2.4 m²**.
- AC rooms need **2.5 m** to the false ceiling.
- Stairs 0.75 m wide for ordinary residences, with up to **15 risers per flight**.
- Parapets **1.2–1.5 m**, against the national 1.0–1.2 m.
- Windows at a flat **one-eighth** of floor area.
- The no-direct-opening rule extends from WCs to plain baths.

([TNCDBR 2019](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf)).

**Madhya Pradesh.** The 1984 Bhumi Vikas Rules allowed 2.6 m habitable heights, capped risers at **170 mm**, set 0.85 m stairs and parapets of at least 1.05 m ([MP BVR 1984](https://architexturez.net/system/files/pdf/Bhopal%20Building%20Bye%20Laws.pdf)). The 2012 Rules replaced them, and the current text could not be opened, so treat the MP values as legacy.

**Kerala.** The KMBR text read sets baths at 1.5 m² with each side at least 1.1 m and a combined toilet at 2.2 m² ([KMBR ch. VI](https://lsgkerala.gov.in/htm/kmbr/kmbr_chapter6.html)).

**Legacy plot-size table.** A table in the MBBL 2004 / Delhi lineage cuts habitable rooms to 7.5 m² × 2.1 m and combined toilets to 1.8 m² on plots up to 50 m² ([advocatetanmoy.com reproduction](https://advocatetanmoy.com/general-building-requirements-india-model-building-bye-laws/)).

**Low-income housing.** NBC Annex C allows a first room of 9.0 m² (2.5 m wide) and a second of 6.5 m², totalling at least 15.5 m². It also allows a 3.3 m² kitchen and 2.6 m ceilings ([NBC 2016 Vol 1](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt)).

A validator hard-coded to NBC would therefore wrongly reject legitimate Chennai or affordable-housing plans. It would also pass Chennai parapets that are too low.

### What the codes do not regulate, and what remains unverified

The statutory texts are silent on several things the user cares about:

- **Circulation.** Nothing says a living room must not be reached through a bedroom.
- **Floor-to-floor height.** NBC Part 3 sets no floor-to-floor norm.
- **Ordinary room doors.** NBC Part 3 sets no door sizes for them. Door minimums survive only in the legacy table (habitable 0.80–0.90 m wide, kitchen, bath and WC 0.75 m) and in the 900 mm clear width of the accessibility annex ([advocatetanmoy.com](https://advocatetanmoy.com/general-building-requirements-india-model-building-bye-laws/); [NBC 2016 Vol 1](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt)).
- **Setbacks and FAR (floor area ratio).** These depend on the local master plan. NBC gives only fallbacks: a 3.0 m average rear open space with no point under 1.8 m, and 3.0 m side spaces for detached buildings ([NBC 2016 Vol 1](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt)).

Several sources could not be verified:

- **Delhi.** The 2016 Unified Building Bye-Laws could not be opened.
- **Bengaluru.** The BBMP values (habitable room 8.0 m², combined toilet 2.0 m²) rest on search snippets only.
- **Code edition.** One practitioner guide says NBC 2016 has been withdrawn and that **SP 7:2026** is now the active National Building Code ([Studio Matrx home doors guide](https://www.studiomatrx.org/guides/home-doors-complete-guide-india-2026)). A Goa fire-services upload titled "sp7_2026_nbcs" suggests that edition exists ([DFES Goa](https://dfes.goa.gov.in/wp-content/uploads/2026/05/sp7_2026_nbcs-212-1480.pdf)).

Every rule should therefore carry a code-edition field and an MBBL clause reference, so it can be re-pointed when new clause numbers are confirmed.

## Brick walls, 230 mm RCC and a 3.0 m storey define the Indian section

The physical Indian house is built around the conventional brick, **230 × 110 × 70 mm**. IS 1077 allows this size alongside the modular 190 × 90 × 90 mm brick ([civilblog IS 1077 summary](https://civilblog.org/2014/04/22/specification-for-common-burnt-clay-building-bricks-is-1077-1992)). External and load-bearing walls are one brick (**230 mm**) and partitions half a brick (**115 mm**) ([HouseYog dimensions](https://www.houseyog.com/blog/house-building-dimensions-india/)). Plaster is about 12 mm inside and 15–20 mm outside ([JK Cement](https://www.jkcement.com/plastering-thickness-for-internal-wall/amp/); [HouseYog plaster guide](https://www.houseyog.com/blog/plaster-thickness-for-walls/)), so a finished external wall models at about 255–260 mm and a partition at about 140 mm. A 70 mm brick plus a 10 mm joint gives an **80 mm course**, a useful unit for snapping sills and lintels and for procedural brick textures.

Alternative wall materials need their own presets:

- **AAC blocks** have a 600 × 200 mm face and come in thicknesses from 75 to 300 mm ([Birla Aerocon](https://www.birlanu.com/aerocon-aac-blocks)).
- **Solid concrete blocks** at 200 mm external and 100 mm internal appear in a filed Bengaluru villa design ([RERA structural design](https://files.verified.realestate/rera/public/storage/upload/hi05Sbg2IJnCTAwbYCTYgX4c9xwSqUkWf6ddzR0d.pdf)).
- **Rubble stone walls** should stay at or below 450 mm on seismic grounds ([DDMA Earthquake Tip 16](https://ddma.delhi.gov.in/sites/default/files/ddma/EQT/eqtip16.pdf)).

### The frame hides inside the wall, until it doesn't

Contractors size RCC members to the wall. Typical columns are **230 × 230 (G), 230 × 300 (G+1), 300 × 300 (G+2) and 300 × 380 (G+3)**, which the source itself describes as site practice, not standards ([HouseYog column guide](https://www.houseyog.com/blog/?p=3180)). Beams are 230 mm wide and 300–450 mm deep. Plinth beams are typically 230 × 300 mm, never less than 230 mm deep, and mandatory between columns in Seismic Zones III–V ([InfraLens plinth beam](https://infralens.in/thumbrules/plinth-beam-depth-thumb-rule)). Slabs are 125 mm minimum and 150 mm typical ([HouseYog dimensions](https://www.houseyog.com/blog/house-building-dimensions-india/)).

The code and practice collide on columns. IS 13920:2016 cl. 7.1 requires a **300 mm minimum column dimension for buildings of more than two storeys in Zones III–V**, and 200 mm otherwise ([InfraLens IS 13920 cl. 7.1](https://infralens.in/code/IS-13920-2016/clause/7-1)). A 230 mm column on a G+2 house in Zone III or above is therefore non-compliant. STAAD.Pro's implementation states the 300 mm minimum with no storey condition at all, so the exact scope is contested ([Bentley STAAD.Pro](https://docs.bentley.com/LiveContent/web/STAAD.Pro%20Help-v20/en/GUID-44F521AB-74DA-4CF2-A319-EDAF45EEE312.html)).

Geometrically, a 230-wide member vanishes under plaster in a 230 wall. A 300 mm column projects 70 mm. No source says which face builders keep flush, so the model should expose this as a parameter. Beams are cast with the slab, so a 230 × 450 beam under a 150 mm slab shows a **300 mm downstand** wherever it spans open space, such as across a living room. This is the "beams in the structure" the user wants to see.

### A reference section that passes the code

From finished floor level (FFL ±0.000) the reference section reads as follows.

**Ground and plinth.**
- Natural ground sits at **−0.450** (−0.600 to −0.900 in high-rainfall or flood areas) ([HouseYog plinth height](https://www.houseyog.com/blog/plinth-height-house/)).
- A 40 mm cement-concrete DPC (damp-proof course) in 1:2:4 sits at plinth top ([BMTPC HBD 12](https://www.bmtpc.org/DataFiles/CMS/file/PDF_Files/HBD_12.pdf)).
- Three 150 mm entrance steps climb the 450 mm plinth.

**Openings.**
- Door heads and lintel soffits sit at **+2.100**, with a lintel band about 150 mm deep.
- Window sills sit at +0.750 to +0.900 ([HouseYog dimensions](https://www.houseyog.com/blog/house-building-dimensions-india/)).

**Storeys.** Typical floor-to-floor height is **3.0–3.3 m** ([HouseYog dimensions](https://www.houseyog.com/blog/house-building-dimensions-india/)). Storey heights of 2.8–3.2 m are documented for Indian RC frames ([World Housing Encyclopedia 52](https://www.world-housing.net/WHEReports/wh100052.pdf)), and a Bengaluru villa uses 3.15 m on the ground floor ([RERA structural design](https://files.verified.realestate/rera/public/storage/upload/hi05Sbg2IJnCTAwbYCTYgX4c9xwSqUkWf6ddzR0d.pdf)).

The arithmetic matters here:

- **3.0 m works.** 3.000 minus a 150 mm slab, about 50 mm of finish and 6 mm of ceiling plaster leaves about **2.79 m clear**, just above the 2.75 m minimum.
- **2.85 m fails.** A 2.85 m slab-to-slab example in one stair guide ([Studio Matrx staircase design](https://www.studiomatrx.org/guides/staircase-design-india)) leaves about 2.65 m. That fails NBC everywhere except under MP's legacy rules and the low-income annex.
- **Beam depth has a ceiling.** In a 3.0 m storey, a 230 × 450 beam leaves about 2.49 m beneath it and passes the 2.4 m under-beam rule. A 230 × 600 beam leaves about 2.34 m and fails.

The generator should therefore never default below 3.0 m floor-to-floor. It should check beam depth against the 2.4 m rule wherever a beam crosses a habitable room.

### Stairs, roofs and the mumty follow from those levels

**Stairs.** A 3.0 m storey at the 190 mm cap needs 16 risers of 187.5 mm. The 12-per-flight limit then forces **two flights**, so a straight single flight between floors fails NBC and MBBL. At the comfortable 150–175 mm range it becomes 18 risers of about 167 mm, in two flights of nine. InfraLens's worked example of the true Indian **dog-legged stair** (two parallel flights with a half landing) fits that profile in a **2.5 × 4.5 m stairwell** with 275 mm treads and 1.1 m flights ([Infralens staircase design](https://infralens.in/knowledge/staircase-design-calculation)).

One terminology trap: a popular guide labels the 2.4 × 2.4 m L-shaped stair "dog-leg" ([Studio Matrx staircase design](https://www.studiomatrx.org/guides/staircase-design-india)). In Indian civil-engineering usage, dog-legged means a U-turn, so the library should name types by geometry.

**Roof.** The urban default is a flat RCC slab with a **1.0–1.2 m parapet**, finished in brickbat coba (a broken-brick screed laid to falls) or china mosaic (broken glazed-tile pieces) ([Studio Matrx flat roof waterproofing](https://www.studiomatrx.org/guides/flat-roof-waterproofing-guide-india)).

**Mumty and tank.** The mumty must give 2.2 m headroom over the top flight. No all-India height or footprint exists for it ([Studio Matrx roof bye-laws](https://www.studiomatrx.org/guides/roof-building-bylaws-india)); Delhi reportedly caps it at about 3 m (snippet-level, [Housing.com Delhi bye-laws](https://housing.com/news/delhi-building-bye-laws-far-ground-coverage-setback-and-more/)). A plastic overhead tank usually sits on a stand. Guidance on its height conflicts sharply: 1.5–2 m above the highest fixture in one source, 5 m in another ([Studio Matrx overhead tanks](https://www.studiomatrx.org/guides/overhead-water-tanks-india); [Gharpedia](https://gharpedia.com/blog/height-of-overhead-water-tank-at-terrace)). It should be a parameter, not a constant.

**Sloped roofs.** These are regional. Mangalore clay tiles (about 2–3 kg per tile) are typically laid near 45° across coastal Karnataka, Goa, Kerala and the Konkan ([Wikipedia: Mangalore tiles](https://en.wikipedia.org/wiki/Mangalore_tiles)). Corrugated galvanised iron (CGI) sheet roofs on timber trusses dominate Assam-type houses in the Northeast ([World Housing Encyclopedia: Assam-type](https://world-housing.net/wp-content/uploads/2024/09/record_154.pdf)), and slate covers kath-kuni roofs in Himachal ([Wikipedia: Kath kuni](https://en.wikipedia.org/wiki/Kath_kuni_architecture)).

## The rules table: encode values as jurisdiction profiles, not constants

The tables below hold every number a developer needs to turn this research into validator rules and 3D defaults. **Type** marks the authority behind each row:

- **REG:** statutory bye-law or NBC.
- **IS:** an Indian Standard structural or material code.
- **PRAC:** construction practice or a market norm.
- **DER:** derived here from cited values.

**Confidence** follows the source:

- **High:** primary code text read word for word, or several agreeing sources.
- **Medium:** NBC read through OCR or a summary, or consistent practitioner sources.
- **Low:** a single blog, a search snippet, or an assumption.

"Profiles" refers to the jurisdiction sets the engine should ship: NBC/MBBL (default), TN, MP-legacy, Kerala, Legacy-≤50 m²-plot and EWS-Annex-C.

### A. Room minimums (area; minimum clear width)

| Parameter | National default (NBC/MBBL) | State / profile variants | Type | Conf. | Source |
|---|---|---|---|---|---|
| Habitable room, sole room | ≥9.5 m²; ≥2.4 m | TN 7.5 m²/2.4 m; Legacy ≤50 m² plot 7.5/2.1; MP 9.5/2.4; Bengaluru 8.0/2.4 (unverified) | REG | High | [MBBL 4.3.1.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [TNCDBR 52(5)](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf) |
| Second habitable room | ≥7.5 m²; ≥2.1 m | EWS: rooms 9.0/2.5 + 6.5/2.1, total ≥15.5 m² | REG | High | [MBBL 3.4.6](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [NBC Annex C](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt) |
| Kitchen (dining elsewhere) | ≥5.0 m²; ≥1.8 m (4.5 m² with separate store) | Legacy 3.3/1.5 (≤50 m²), 4.5/1.5 (>50 m²); EWS 3.3/1.5; cooking alcove 2.4/1.2; TN, MP same as NBC | REG | High | [MBBL 4.4.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Kitchen used for dining | ≥7.5 m²; ≥2.1 m | — | REG | High | [MBBL 4.4.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Bathroom | ≥1.8 m²; ≥1.2 m | TN 1.4/1.0; MP 1.5; Kerala 1.5 with each side ≥1.1; Legacy ≤50 and EWS 1.2/1.0 | REG | High | [MBBL 4.5.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [KMBR r.38](https://lsgkerala.gov.in/htm/kmbr/kmbr_chapter6.html) |
| WC | ≥1.1 m²; ≥0.9 m | TN 1.0/0.9; Kerala 1.1 with one side ≥1.0; EWS 0.9/0.9; MP WC + basin 1.3 m² | REG | High | [MBBL 4.5.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [MP BVR r.68](https://architexturez.net/system/files/pdf/Bhopal%20Building%20Bye%20Laws.pdf) |
| Combined bath + WC | ≥2.8 m²; ≥1.2 m | TN 2.4/1.2; MP 2.4/1.2; Kerala 2.2/1.1; Legacy ≤50 and EWS 1.8/1.0; Bengaluru 2.0 (unverified) | REG | High | [MBBL 4.5.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [TNCDBR 52(7)](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf) |
| Store room | ≥3 m² | Legacy: no minimum | REG | High | [MBBL 4.8.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Private garage | ≥3.0 × 6.0 m | Legacy 2.75 × 5.40 m | REG | High | [MBBL 4.9.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Loft | ≤25% of room floor; height ≤1.5 m; ≥2.2 m clear below | Legacy: ≥1.75 m from loft to ceiling | REG | High | [MBBL 4.6](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Mezzanine | Living use ≥9.5 m²; all mezzanines ≤1/3 of plinth area; never a kitchen | TN ≤1/2 of plinth; Kerala ≤1/3 of the floor | REG | High | [MBBL 4.7](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [TNCDBR 52(8)](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf) |
| Corridor / passage clear width | ≥1.0 m (residential) | Kerala 1.0; accessible route 1.5 (NBC Annex B); practice 0.9–1.2 | REG | Medium | [advocatetanmoy (legacy MBBL)](https://advocatetanmoy.com/general-building-requirements-india-model-building-bye-laws/); [KMBR r.41](https://lsgkerala.gov.in/htm/kmbr/kmbr_chapter6.html) |
| Accessible toilet (where required) | Type A 2200 × 2300; Type B 1700 × 2200 mm | — | REG | Medium | [NBC Annex B](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt) |

### B. Heights and vertical datums

| Parameter | National default | Variants | Type | Conf. | Source |
|---|---|---|---|---|---|
| Habitable clear height (floor to slab soffit) | ≥2.75 m (pitched roof: average 2.75) | MP-legacy and EWS 2.6 m | REG | High | [MBBL 4.3.1](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Clear height under a beam | ≥2.4 m | — | REG | High | [MBBL 4.3.1](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| AC room, to false ceiling or duct | ≥2.4 m | TN 2.5 m | REG | High | [TNCDBR 52(5)(a)](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf) |
| Kitchen | ≥2.75 m (except at upper-floor trap) | MP-legacy and EWS 2.6 m | REG | High | [MBBL 4.4.1](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Bath / WC | ≥2.1 m | MP, Kerala, Legacy 2.2 m | REG | High | [MBBL 4.5.1](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [KMBR r.38](https://lsgkerala.gov.in/htm/kmbr/kmbr_chapter6.html) |
| Store / mezzanine / garage | ≥2.2 / ≥2.2 / ≥2.4 m | TN habitable mezzanine 2.5 m | REG | High | [MBBL 4.7–4.9](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Basement | ≥2.4 m clear; ceiling 0.9–1.2 m above ground; not a residence | — | REG | High | [MBBL 4.10](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Plinth (surrounding ground to FFL) | ≥450 mm; courtyard and garage ≥150 mm | TN: above notified flood level; Legacy: above average road level; practice 450–600, flood zones 750–900 | REG + PRAC | High | [MBBL 4.2.1](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [HouseYog plinth](https://www.houseyog.com/blog/plinth-height-house/) |
| DPC | 40 mm CC 1:2:4 at plinth top | 38–50 mm | PRAC | Medium | [BMTPC HBD 12](https://www.bmtpc.org/DataFiles/CMS/file/PDF_Files/HBD_12.pdf) |
| Floor-to-floor | 3.0 m default (3.0–3.3); below about 2.95 m fails 2.75 m clear | 2.8–3.2 m documented; Bengaluru GF 3.15 m | PRAC / DER | High | [HouseYog](https://www.houseyog.com/blog/house-building-dimensions-india/); [WHE 52](https://www.world-housing.net/WHEReports/wh100052.pdf) |
| Slab / floor finish / ceiling plaster | 125 mm (span ≤3.5 m) or 150 mm / ~50 mm / ~6 mm | IS 456 span/depth 20 (simple) or 26 (continuous) | PRAC / IS | Medium / Low | [HouseYog](https://www.houseyog.com/blog/house-building-dimensions-india/); [InfraLens IS 456](https://infralens.in/code/IS-456-2000) |
| Door head = lintel soffit | +2100 mm | 2000–2100 | PRAC | High | [HouseYog](https://www.houseyog.com/blog/house-building-dimensions-india/) |
| Lintel depth | 150 mm | 150–250 | PRAC | Medium | [HouseYog](https://www.houseyog.com/blog/house-building-dimensions-india/) |
| Window sill, living and bedroom | +900 default | 610–760 (HouseYog schedule); 750–900 (HouseYog dims); privacy bedroom 900–1200 | PRAC | Medium | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/); [Studio Matrx layout](https://www.studiomatrx.org/guides/functional-house-layout-india) |
| Kitchen window sill | 1050–1100 (above the platform) | 1067–1219 | PRAC | Medium | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/) |
| Bath ventilator sill | 1500–1800 (head at 2100) | — | PRAC / DER | Medium | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/) |
| Chajja / sunshade projection | ≤0.75 m over open spaces; underside ≥2.2 m above FFL | TN 0.6 m in setbacks; practice 450–600 (450–900 per Studio Matrx) | REG + PRAC | High (limit) | [MBBL 4.29.1(a)](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [Studio Matrx elevation](https://www.studiomatrx.org/guides/indian-house-front-elevation) |
| Parapet / balcony / verandah guard | 1.0–1.2 m above finished floor | TN 1.2–1.5; MP ≥1.05; Legacy 1.0–1.5; Delhi ≤1.5 (snippet) | REG | High | [MBBL 4.12](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [TNCDBR 52(13)](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf) |
| Height exemptions | Parapet ≤1.5 m and stair cover ≤3 m not counted in building height | City-specific | REG | Medium | [MBBL 4.29.3](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Mumty height | 2.2 m stair headroom inside; ≤3 m (Delhi, snippet); ~2.7 m assumed | Bengaluru mumty floor 2.75 m | PRAC | Low | [Housing.com Delhi](https://housing.com/news/delhi-building-bye-laws-far-ground-coverage-setback-and-more/); [RERA design](https://files.verified.realestate/rera/public/storage/upload/hi05Sbg2IJnCTAwbYCTYgX4c9xwSqUkWf6ddzR0d.pdf) |
| Chimney | ≥0.9 m above flat roof; ≥0.6 m above ridge | — | REG | High | [MBBL 4.11](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Footing depth | 0.9–1.5 m below ground (not modelled) | Depends on soil | PRAC | Medium | [HouseYog](https://www.houseyog.com/blog/house-building-dimensions-india/) |

### C. Light and ventilation

| Parameter | National default | Variants | Type | Conf. | Source |
|---|---|---|---|---|---|
| Window area, excluding doors (incl. frames) | ≥1/10 of floor area (flat floor); by climate: hot-dry 1/10, warm-humid 1/6, intermediate 1/8, cold 1/12 | TN flat 1/8; MP 1/10 | REG | High | [MBBL 4.30.1](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Openable portion | Only the openable part of a partly fixed window counts | InfraLens: ≥50% openable | REG | Medium | [NBC cl. 20.1.2 note 1](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt) |
| Kitchen opening uplift | +25% | — | REG | High | [MBBL 4.30.1 note 3](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Depth rule | No point >7.5 m from an opening | Kerala same | REG | High | [MBBL 4.30.1.3](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Lighting through a verandah | Verandah ≤2.4 m wide | Kerala ≤3 m, opening onto ≥3 m of open space | REG | High | [MBBL 4.30](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [KMBR r.49](https://lsgkerala.gov.in/htm/kmbr/kmbr_chapter6.html) |
| Internal light courtyard | ≥3.0 × 3.0 m (buildings ≤12.5 m) | — | REG | High | [MBBL 4.30](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Bath / WC ventilator | ≥0.3 m², side ≥0.3 m, to external air or shaft | Legacy 0.37 m²; TN 0.5 m² where ventilated through an open-to-sky space | REG | High | [MBBL 4.5.3](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [TNCDBR 52(16)](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf) |
| Kitchen window | ≥1 m², not into a shaft | Legacy only | REG | Medium | [advocatetanmoy](https://advocatetanmoy.com/general-building-requirements-india-model-building-bye-laws/) |
| WC/bath ventilation shaft, building ≤10 m | ≥1.2 m², side ≥0.9 m | Legacy (≤9 m) 1.5 m²/1.0 m; Kerala (≤3 storeys) 1.08 m²/0.9 m | REG | Medium | [MBBL Table 4.5](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [KMBR r.49](https://lsgkerala.gov.in/htm/kmbr/kmbr_chapter6.html) |

### D. Stairs, railings and guards

| Parameter | National default (house, A-2) | Variants | Type | Conf. | Source |
|---|---|---|---|---|---|
| Clear width | ≥1.0 m; 0.75 m for two-storey row house | TN 0.75 (ordinary residential) / 0.90; MP 0.85; Legacy 0.75 (≤50 m²) / 0.90; EWS 0.60–0.90; practice 900–1200 | REG | High | [MBBL 4.17.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [TNCDBR 52(17)](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf) |
| Tread (no nosing) | ≥250 mm | EWS 225; Kerala general 300 (not applied to 1–2 family homes) | REG | High | [MBBL 4.17.3](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Riser | ≤190 mm | MP ≤170; EWS ≤200; practice 150–175 | REG | High | [MBBL 4.17.4.1](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [MP BVR r.77](https://architexturez.net/system/files/pdf/Bhopal%20Building%20Bye%20Laws.pdf) |
| Risers per flight | ≤12 | TN 15; MP 15 | REG | High | [MBBL 4.17.4.1](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Headroom | ≥2.2 m under landings and throughout | EWS 2.1 m | REG | High | [MBBL 4.17.4.2](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Landing | Depth ≥ flight width | MP: landing width ≥2 × stair width + 150 mm; accessible landing 1200 mm (1–2 family) | PRAC / REG | Medium | [Infralens](https://infralens.in/knowledge/staircase-design-calculation); [MP BVR r.77](https://architexturez.net/system/files/pdf/Bhopal%20Building%20Bye%20Laws.pdf) |
| Handrail height | Not mandated for private dwellings in the Part 3 text read; accessible 850–950 mm plus 650–750 mm second rail | Legacy 1.0 m from tread centre; Kerala 0.9 m; practice 900–1000 | REG (local) / PRAC | Medium | [NBC Annex B](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt); [KMBR r.39](https://lsgkerala.gov.in/htm/kmbr/kmbr_chapter6.html) |
| Baluster gap | ≤100 mm; no horizontal climbable bars in child homes | No code value found | PRAC | Low | [Studio Matrx staircase](https://www.studiomatrx.org/guides/staircase-design-india) |
| Comfort check 2R + T | 550–650 mm (sources disagree) | Treat as a warning only | PRAC | Low | [HouseYog stairs](https://www.houseyog.com/blog/?p=2613); [Infralens](https://infralens.in/knowledge/staircase-design-calculation) |
| Dog-legged footprint, 3.0 m storey | ~2.5 × 4.5 m; 18 risers × ~167 mm; 275 mm tread | — | DER / PRAC | Medium | [Infralens](https://infralens.in/knowledge/staircase-design-calculation) |

### E. Structure and masonry

| Parameter | Default | Range / code | Type | Conf. | Source |
|---|---|---|---|---|---|
| Brick | 230 × 110 × 70 (non-modular) | Modular 190 × 90 × 90 | IS 1077 | High | [civilblog](https://civilblog.org/2014/04/22/specification-for-common-burnt-clay-building-bricks-is-1077-1992) |
| Joint / course | 10 mm / 80 mm | Modular course 100 mm | PRAC / DER | Medium | [InfraLens brick](https://infralens.in/term/brick) |
| Wall thickness (raw → finished) | External 230 → ~255–260; partition 115 → ~140 | AAC 200/100; concrete block 200/100; stone 300–450 (cap 450) | PRAC | High | [HouseYog](https://www.houseyog.com/blog/house-building-dimensions-india/); [DDMA](https://ddma.delhi.gov.in/sites/default/files/ddma/EQT/eqtip16.pdf) |
| Plaster | 12 mm inside; 15–20 mm outside; 6–10 mm ceiling | — | PRAC | Medium | [JK Cement](https://www.jkcement.com/plastering-thickness-for-internal-wall/amp/); [HouseYog](https://www.houseyog.com/blog/plaster-thickness-for-walls/) |
| Column | G 230×230; G+1 230×300; G+2 300×300; G+3 300×380 | IS 13920: ≥300 mm for >2 storeys in Zones III–V, else ≥200 (scope contested) | PRAC / IS | Medium | [HouseYog columns](https://www.houseyog.com/blog/?p=3180); [IS 13920 cl. 7.1](https://infralens.in/code/IS-13920-2016/clause/7-1) |
| Beam | 230 × 380–450 (230 × 300 for short spans) | Width ≥200 mm (IS 13920 cl. 6.1.2) | PRAC / IS | Medium | [STAAD.Pro](https://docs.bentley.com/LiveContent/web/STAAD.Pro%20Help-v20/ja/GUID-A865CF18-CDA5-4949-8156-6FFA19B3DDD3.html) |
| Plinth beam | 230 × 300 | ≥230 deep; mandatory in Zones III–V | PRAC / IS | Medium | [InfraLens](https://infralens.in/thumbrules/plinth-beam-depth-thumb-rule) |
| Nominal cover | 20 mm (mild) / 30 mm (moderate) | Chajja 25 mm | IS 456 | Medium | [InfraLens IS 456](https://infralens.in/code/IS-456-2000) |

### F. Opening defaults for the parts library (W × H, mm)

| Part | Default | Code floor / conflict | Type | Conf. | Source |
|---|---|---|---|---|---|
| Main door | 1000–1200 × 2100 (single or double); 2400 high for premium | Exit ≥1000 wide; market 1067 (3.5 ft) | PRAC / REG | High | [Studio Matrx doors](https://www.studiomatrx.org/guides/home-doors-complete-guide-india-2026); [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/) |
| Bedroom door | 900 × 2100 | Legacy habitable 0.80 × 2.00 (≤50 m²) or **0.90 × 2.20** (>50 m²); accessible 900 clear | PRAC / REG | Medium | [advocatetanmoy](https://advocatetanmoy.com/general-building-requirements-india-model-building-bye-laws/) |
| Kitchen door | 800 × 2100 | Legacy ≥0.75 × 2.00 | PRAC / REG | Medium | [Studio Matrx doors](https://www.studiomatrx.org/guides/home-doors-complete-guide-india-2026) |
| Bath / WC door | **750** × 2100 | Market often 686–700, below legacy ≥0.75 | PRAC / REG | Medium | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/); [advocatetanmoy](https://advocatetanmoy.com/general-building-requirements-india-model-building-bye-laws/) |
| Balcony door | 900 single; 1500–1800 French or sliding | — | PRAC | Medium | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/) |
| Pooja door | 750 × 1980 | — | PRAC | Low | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/) |
| Door frame (chaukhat) | 100 × 62 main; 75 × 62 internal; +10–12 mm packing each side | IS 4021 tables not read | PRAC | Medium | [Studio Matrx frames](https://www.studiomatrx.org/guides/door-frame-sizes-india) |
| Shutter thickness | Flush 30–35; main or solid 38–45 | — | PRAC | Medium | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/) |
| Windows | Bedroom 1200 × 1200 or 1500 × 1200; living 1500/1800 × 1200; kitchen 1200 × 900; stair 1200 × 600 | Must satisfy table C | PRAC | High | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/) |
| Bath ventilator | **600 × 600** (NBC) or **900 × 450** (all profiles) | Market 600 × 450 = 0.27 m², below NBC's 0.3 m² | DER | High (arithmetic) | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/); [MBBL 4.5.3](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| MS grill | Bar gap ≤100–110 mm; one openable panel per habitable room | — | PRAC | Low | [Studio Matrx grills](https://www.studiomatrx.org/guides/window-grills-design-guide-india) |
| Door handle | 1050 mm above floor | — | PRAC | Medium | [HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/) |

### G. Site, projections, boundary and gate

| Parameter | National default | Variants | Type | Conf. | Source |
|---|---|---|---|---|---|
| Front boundary wall | ≤1.5 m above street centre line, or ≤2.4 m if the top 0.9 m is open | Corner plots: 0.75 m (+0.75 m railing) for 10 m from the corner; TN setback wall ≤2.0 m; MP rear/side ≤3 m | REG | High | [MBBL 4.14](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf); [TNCDBR r.28](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf) |
| Compound wall build-up (practice) | 1.5–1.8 m: solid base 600–900 mm plus grille, ≥40% open | 1.2–1.8 m common | PRAC | Medium | [Studio Matrx elevation](https://www.studiomatrx.org/guides/indian-house-front-elevation) |
| Main gate | 3.0–3.6 m clear (one car); 5.0–5.5 m (two cars); 1.5–2.1 m high; double leaf above ~2.5–3 m | Wicket 0.9–1.1 m | PRAC | Medium | [Studio Matrx gate size](https://www.studiomatrx.org/guides/gate-size-and-width-india) |
| Balcony over setback | ≤1.2 m projection; useful depth ≥0.9 m | MP 1.2 m | REG | High | [MBBL 4.29.1(c)](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Entrance canopy | ≤4.5 × 2.4 m; ≥2.2 m clear below; one per single-storey block, two for multi-storey | — | REG | High | [MBBL 4.29.1(b)](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Cupboard projection | ≤0.75 m deep | Not into ground-floor side setback | REG | High | [MBBL 4.29.1(d)](https://www.gdagkp.in/Gda/pdf/MODEL-BUILDING-BYE-LAWS-2016.pdf) |
| Setback fallback | Rear 3.0 m average, ≥1.8 m at any point; detached sides 3.0 m | Local master plan overrides | REG | Medium | [NBC 8.2.1](https://archive.org/stream/nationalbuilding01/in.gov.nbc.2016.vol1.digital_djvu.txt) |

### H. Finishes, fit-out and furniture (3D defaults)

| Parameter | Default | Range | Type | Conf. | Source |
|---|---|---|---|---|---|
| Floor tile | Vitrified 600 × 600 | 800 × 800 and 600 × 1200 premium; Kota stone 600 × 600 at ~25 mm | PRAC | Medium | [IndiaMART](https://dir.indiamart.com/rangareddy/double-charged-vitrified-tiles.html); [Kajaria](https://www.kajariaceramics.com/catalogo/pvt/catalogo_generale); [Studio Matrx Kota](https://www.studiomatrx.org/guides/kota-stone-rajasthan-guide-india) |
| Bath wall tile | To 2100 mm (lintel level), 300 × 600 | Full height optional | PRAC | Medium | [Studio Matrx bath tiles](https://www.studiomatrx.org/guides/bathroom-wall-tiles-guide-india) |
| False ceiling drop | 75–150 mm (200–300 with ducts) | Must keep ≥2.4 m in AC rooms | PRAC | Medium | [HouseYog false ceiling](https://www.houseyog.com/blog/?p=4251) |
| Kitchen platform | ~850–870 high, 600 deep, 18–20 mm stone top | 810–910 high | PRAC | Medium | [Design Cafe kitchen](https://www.designcafe.com/blog/modular-kitchen-interiors/standard-kitchen-dimensions/) |
| Wall cabinets | 300–380 deep, 530–610 above counter | — | PRAC | Medium | [Design Cafe kitchen](https://www.designcafe.com/blog/modular-kitchen-interiors/standard-kitchen-dimensions/) |
| Beds | Single 910 × 1900; double 1220 × 1900; queen 1520 × 1980; king 1830 × 1980 | Not standardised | PRAC | Medium | [Studio Matrx beds](https://www.studiomatrx.org/guides/bed-and-mattress-sizes-india) |
| Clearances | Bed sides ≥600; bed foot and wardrobe front ≥750; walkway ≥900; kitchen aisle ≥1000 (≥1200 for two cooks) | — | PRAC | Medium | [Studio Matrx ergonomics](https://www.studiomatrx.org/guides/furniture-ergonomics-guide-india) |
| Pooja unit | 290–510 deep, 1320–1980 high | No standard | PRAC | Low | [Design Cafe pooja](https://www.designcafe.com/interior-design/pooja-room-design/a-sleek-white-wooden-finished-pooja-unit/) |

## Market-standard parts often fail the code, so the library must lead

Market-standard parts often fail the code. This is the most useful finding for the parts library, because it means defaults copied from the market will produce non-compliant houses.

- **Ventilator.** The ubiquitous 2 × 1.5 ft (610 × 457 mm) toilet ventilator ([HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/)) has about **0.28 m² of opening, under NBC's 0.3 m² minimum** and well under the legacy 0.37 m².
- **Bathroom door.** The common 2 ft 3 in bathroom door (686 mm) is narrower than the 0.75 m the legacy bye-law requires.
- **Stair width.** Practitioner guides teach a 900 mm house stair ([HouseYog stairs](https://www.houseyog.com/blog/?p=2613)), but MBBL 2016 requires 1.0 m.
- **Chajja depth.** A design guide recommends 750–900 mm chajjas over main doors ([Studio Matrx elevation](https://www.studiomatrx.org/guides/indian-house-front-elevation)), which exceeds the 0.75 m that MBBL 4.29.1 allows over open spaces.
- **Parapet.** The popular 1.05 m parapet is below Tamil Nadu's 1.2 m floor.

The library's defaults must be code-first, with market sizes offered only where the active jurisdiction profile allows them.

### Doors, windows and ventilators share one lintel line

Indian openings are modular in feet. Doors are almost all **2100 mm (7 ft) high**, with widths of 1000–1200 mm (main), 900 mm (bedroom), 750–900 mm (kitchen) and 700–750 mm (bathroom) ([Studio Matrx doors](https://www.studiomatrx.org/guides/home-doors-complete-guide-india-2026)). Window sizes follow the same 4 × 4 ft, 5 × 4 ft and 6 × 4 ft logic ([HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/)).

The sill heights in that schedule reveal the governing rule. A 1219 mm bedroom window on a 610–760 mm sill, and a 457 mm bathroom ventilator on a 1524 mm sill, both top out near 2100 mm. So **window head = door head = lintel level**, and the sill is derived from the window's height. No source states this outright; it is inferred from the schedule, but it explains why the elevation reads as one continuous lintel-and-chajja band. Encoding it this way also makes it impossible to model a window as a door: any opening with a sill above zero is a window or ventilator.

Indian "door size" figures mix three different bases: the masonry opening, the frame's outer size and the shutter size. The frame (chaukhat) face is about 62 mm, with 10–12 mm packing on each side ([Studio Matrx frames](https://www.studiomatrx.org/guides/door-frame-sizes-india)). A door part should therefore store opening, frame section and leaf separately. Wet-area doors should default to WPC (wood-plastic composite), PVC or RCC frames rather than untreated timber.

### Stairs, grills, railings and gates carry the visible style

**Stairs.** The dog-legged RCC stair is the "workhorse" of Indian housing. Open-well stairs appear in premium homes, spirals are for terrace access only, and floating stairs suit contemporary minimalist homes ([Studio Matrx staircase](https://www.studiomatrx.org/guides/staircase-design-india)). Treads come in granite, marble, Kota stone, teak or anti-skid tile. Handrails come in MS or SS round bar, timber, brass or glass with a cap ([Studio Matrx staircase](https://www.studiomatrx.org/guides/staircase-design-india)).

**Window grills.** These fall into five families: geometric, floral, jali (lattice), minimal horizontal lines, and curved scroll. The plain MS square-bar grid is the economy default ([Studio Matrx grills](https://www.studiomatrx.org/guides/window-grills-design-guide-india)).

**Gates.** Gates come as MS, wrought iron, stainless steel, aluminium or wood, in swing or sliding form ([Studio Matrx gate size](https://www.studiomatrx.org/guides/gate-size-and-width-india)).

**Facades.** Studio Matrx identifies seven Indian facade families, of which **Modern RCC is the most common new urban build**:

- Modern RCC
- Minimalist Box
- Tropical Contemporary
- Vernacular Revival
- Colonial Bungalow
- Mediterranean
- Industrial Loft

Stone cladding is used mainly as an accent strip, not a full wrap ([Studio Matrx elevation](https://www.studiomatrx.org/guides/indian-house-front-elevation); [Housing.com front design](https://housing.com/news/house-front-design-indian-style/)).

**Regional idioms** are distinct enough to be style packs:

- **Kerala:** exposed laterite or white walls under steep Mangalore-tile roofs on MS trusses ([Onmanorama Kannur](https://onmanorama.com/lifestyle/decor/2019/04/26/elegance-charm-fill-this-house-in-kannur.html)).
- **Chettinad:** pillared verandahs around a courtyard, Athangudi tile floors and egg-plaster walls ([Houzz India Chettinad](https://www.houzz.in/magazine/ideas-that-inspire-6-chettinad-elements-from-heritage-mansions-stsetivw-vs~93704669)).
- **Rajasthani:** sandstone with jharokha oriels and jaali screens ([Studio Matrx Rajasthan](https://www.studiomatrx.org/guides/vernacular-architecture-rajasthan)).
- **Northeast:** ekra walls and CGI roofs on raised floors ([Meghalaya PMAY-G model](https://www.megcnrd.gov.in/pmay-g_modelhouse/PMAY-G_Model-6.pdf)).

No source gives market shares by style or region, so the split between packs is a product decision, not a research finding.

### Parts-library catalog outline

Each row is one parametric part family. The parameters column lists what the assembler sets from the plan and the rules table. The style columns list the mesh and material variants the parts library prebuilds once. Style signatures come from the sources cited above; how they are grouped into packs is this report's proposal.

| Component | Parametric core (driven by rules table) | Modern | Classic | Regular / economy | Regional packs |
|---|---|---|---|---|---|
| Wall assembly | Thickness 230/115 (AAC 200/100, block 200/100, stone ≤450); plaster faces; 80 mm course grid | Smooth texture paint, one stone or HPL accent strip 1.2–1.8 m wide | Rusticated plinth band, cornice bands | Plastered and painted; distemper inside | Kerala exposed laterite; Rajasthan sandstone; hill stone + timber; NE ekra |
| RCC frame | Column per storey count and seismic zone; beam depth; downstand where spanning; plinth beam; slab 125/150 | Exposed beam soffits in double-height spaces | Columns expressed as pilasters | Hidden in 230 walls | Kerala timber posts at verandah |
| Main door | Opening 1000–1200 × 2100/2400; frame 100–120 × 62–75; single, double or pivot leaf | Tall flush or pivot, concealed hardware | Carved teak panelled, brass hardware | Flush laminate + MS safety grill door | Chettinad carved teak; Rajasthani studded |
| Internal doors | Opening 800–900 × 2100; frame 75 × 62; leaf 30–35 | Flush, veneer or laminate | Raised-panel | Flush, painted | — |
| Wet-area doors | Opening 750 × 2100; WPC/PVC/RCC frame | WPC membrane | PVC panel | PVC or BWP flush | — |
| Pooja door / unit | Opening 750 × 1980–2100; unit 290–510 deep | Backlit panel, CNC jaali | Carved double-leaf with bells | Laminate wall unit | Chettinad / South carved wood |
| Windows | Head = lintel; sill derived; W × H from table F; must satisfy table C | Slim aluminium or uPVC 3-track sliding, black frames | Arched or shuttered casement | 2-track aluminium sliding | Kerala louvred timber; Rajasthan small recessed + jharokha |
| Ventilators | 600 × 600 or 900 × 450; sill 1500–1800; louvre, top-hung or exhaust-fan cut-out | Fixed-louvre glass | Concrete jaali | Glass louvre | — |
| Window grills | Bar gap ≤100; one hinged panel per room | Minimal horizontal, powder-coat black | Floral or scroll wrought iron | MS square-bar grid | Jali-pattern laser-cut |
| Chajja | Projection ≤750 (≤600 TN setbacks); underside ≥2.2 m; ~100 mm thick, 1:20 slope | Thin deep slab or box frame around the window | Bracketed with cornice | Flat RCC 450 | Deep 600–900 in warm-humid zones, profile permitting |
| Balcony + railing | Projection ≤1.2 m; guard 1.0–1.2 (TN 1.2–1.5) | SS + toughened glass | Turned concrete balusters | MS vertical bars | Rajasthani jharokha; Kerala timber |
| Staircase | Risers from floor-to-floor ÷ n (≤190, MP ≤170); ≤12 per flight (15 in TN/MP); width ≥1.0; headroom ≥2.2 | Floating or open-well with glass | Granite or marble dog-legged, turned balusters | RCC dog-legged, granite treads, MS rail | External stair to upper rental floor (common, unsourced) |
| Terrace set | Parapet 1.0–1.2 (TN 1.2–1.5); mumty with 2.2 m headroom; tank stand height parameter | Glass or slatted parapet segments | Balustraded parapet with coping | 230 brick parapet + coping; china mosaic | — |
| Sloped roof | Pitch 30–45°; eaves 900–1200 | Partial sloped feature roof | Hipped tile roof (colonial) | GI / CGI sheet | Kerala Mangalore tile; Himachal slate; NE CGI gable or hipped |
| Elevation accents | Placement on grid; % of facade | HPL or wood louvres, ACP, fluted GFRC panels | Arches, columns, cornices | Plinth band only | Jaali 10–25% of facade (hot-dry); Chettinad pillars |
| Compound wall | ≤1.5 m solid or ≤2.4 m with top 0.9 m open; piers; coping | Texture-painted + slatted panels | Stone-clad with pillar caps | Plastered brick + MS grille | Laterite (Kerala); rubble (hills) |
| Gate | Clear 3.0–3.6 m (one car) or 5.0–5.5 m (two); 1.5–2.1 m high; swing or sliding; wicket 0.9–1.1 | Sliding HPL or laser-cut sheet | Wrought-iron scroll double-leaf | MS bar double-leaf swing | Wood-clad |
| Floors | Tile module and grout scale | 800 × 800 or 600 × 1200 GVT | Marble-look or polished stone | 600 × 600 vitrified or Kota | Athangudi (Chettinad); terracotta |
| Kitchen | Platform 850–870 × 600; wall cabinets 300–380 | Handle-less modular, quartz top | Laminate with granite | Granite platform, open shelves | — |
| Bathroom | Fixtures EWC / IWC, wash basin, floor trap; tile to 2.1 m | Wall-hung, glass partition | Classic sanitaryware | IWC option, ceramic tile | — |
| Furniture | Bed, wardrobe, sofa, dining sized per table H with clearance checks | Platform beds, slab sofas | Carved diwan, teak dining | Steel almirah, basic cot | — |

## Indian 2D plans mix millimetres, feet and D/W/V marks

The governing drawing standard is **IS 962:1989**, the code of practice for architectural and building drawings. It specifies:

- **Line types:** thick continuous lines for cut outlines, thin lines for dimensions, hatching and leaders, dashed lines for hidden elements, and chain lines with thick ends for section cuts.
- **Dimension ends:** "short oblique lines, drawn at 45°" rather than arrowheads.
- **Units:** dimensioning "normally in millimetres", with the unit symbol omissible if a note states it.
- **Window symbols:** "window openings shall be defined in elevation, and doors, screens and sliding windows on the plan".
- **Fitments:** a "Stair/UP" fitment symbol.
- **Designations:** type designations such as "W 12 b".
- **Room numbering:** clockwise from the main entrance.
- **Submission colours:** proposed work in red, plot lines thick black, streets green.

([IS 962:1989](https://law.resource.org/pub/in/bis/S03/is.962.1989.pdf)). IS 962 also fixes the **dimension basis**. Framed structures are dimensioned to column centres, and wall-bearing ones to wall faces. A parser therefore cannot assume one basis; it must first detect whether solid column squares are present.

Practice follows IS 962 loosely:

- **Doors** are a wall gap with a quarter-circle swing arc.
- **Windows** are a gap with thin parallel lines.
- **Stairs** are tread lines with an UP or DN arrow, which must agree between floors.
- **Columns** are solid-black rectangles hidden in 230 mm walls, tagged C1 and C2 on lettered and numbered grids.

([Studio Matrx reading floor plans](https://www.studiomatrx.org/guides/beginners-guide-reading-floor-plans-india); [Studio Matrx column layouts](https://www.studiomatrx.org/guides/understanding-column-layout-drawings)). The swing arc is therefore the primary cue separating a door from a window, and the D/W/V mark beside the opening is the second. Treating every wall gap as a door is the probable mechanism behind the v0.01 error.

### What is written on Indian plans, and in which units

Units are mixed:

- **Professional drawings** are "almost universally dimensioned in millimetres, with no unit written". A four-digit number is millimetres ([Studio Matrx reading floor plans](https://www.studiomatrx.org/guides/beginners-guide-reading-floor-plans-india)).
- **Consumer plans** label rooms in feet and inches, such as 12'0" × 10'0", and plots in feet, such as 30 × 40 ([Studio Matrx reading drawings](https://www.studiomatrx.org/students/build-your-own-house-india/reading-house-drawings-india); [HouseYog 30×40 listing](https://www.houseyog.com/30x40-house-plan-east-facing-2bhk-1200-sqft/dfp/214)).
- **Dimension basis** varies too. Centre-to-centre dimensions overstate usable area compared with clear internal dimensions.

Indian diploma civil drawing teaches a standard abbreviation set ([civil drawing lab manual](https://jesjharsuguda.org.in/wp-content/uploads/2022/01/CIVIL-ENGINEERING-DRAWING-1-LAB-MANUAL-1-1.pdf)):

- **Openings:** D, W, V, W/V (window-cum-ventilator), CG (collapsible gate), RS (rolling shutter), CB (cupboard), JW (jolly work, i.e. jaali).
- **Sanitary:** EWC, IWC (European and Indian water closets), WB (wash basin), FT and GT (floor and gully traps), MH and IC (manhole and inspection chamber), ST (septic tank), OHT (overhead tank), RWP (rainwater pipe).
- **Levels and materials:** PL, FFL, GL (plinth, finished floor and ground levels), DPC, RCC, PCC, NTS (not to scale).

The same manual gives numbered sizes in its specification:

- D1 panelled door 1100 × 2100.
- W1 panelled window 1200 × 1200.
- V1 glazed ventilator 900 × 450.

Consumer schedules list sizes in both feet and millimetres ([HouseYog schedule](https://www.houseyog.com/blog/standard-door-window-sizes-india-schedule/)). Typical room labels include hall, puja, sit-out, wash area, attached toilet with dressing, common bathroom and car parking ([HouseYog 30×40 listing](https://www.houseyog.com/30x40-house-plan-east-facing-2bhk-1200-sqft/dfp/214)). The market indexes plans by plot size in feet (20 × 30, 30 × 40, 30 × 50, 40 × 60, 50 × 80), road facing, floors (G, G+1, duplex), BHK and a Vastu flag ([Brick & Bolt plans](https://www.bricknbolt.com/house-floor-plans?vastuCompliant=true)). No source confirms whether "30 × 40" means frontage × depth, so the reader should infer it from the drawing or ask the user.

### What users will upload, and why a benchmark must be built

A complete Indian set comprises:

- Floor plans for each floor plus the terrace.
- A front elevation, often as a 3D view.
- A section.
- Structural sheets: centreline plan, footing and column layout with schedule, plinth and floor beam layouts.
- Electrical and plumbing layouts.
- A door/window schedule.

([Skill-Lync G+1 project](https://skill-lync.com/student-projects/sketch-a-g-1-residential-plan-according-to-vaastu-shastra-and-calculation-of-loads-as-per-is-code-761); [NaksheWala packages](https://www.nakshewala.com/our-packages.php)). Free online plans are often a "Printable NTS drawing" only ([HouseYog 30×40 listing](https://www.houseyog.com/30x40-house-plan-east-facing-2bhk-1200-sqft/dfp/214)). Submission drawings put several views on one sheet, and West Bengal's approval system requires CAD drawn at 1:1 true scale ([WB OBPS manual](https://obpsudma.wb.gov.in/help/User%20Manual_Version%205.0_04_11_2025_HMC)). Pixel scale is therefore unreliable. Scale must be solved from written dimension chains and room labels, after segmenting multi-view sheets and stripping grey furniture.

The machine-learning baseline is thin. CubiCasa5K, the standard floor-plan dataset, is **5,000 mostly Finnish plans** annotated at 5–120 minutes each ([CubiCasa5K paper](https://ar5iv.labs.arxiv.org/html/1904.01920)). A TU Delft thesis found its labels ambiguous and inconsistent, and found that more data in one style does not always help another ([TU Delft thesis](https://repository.tudelft.nl/file/File_3e7d7f89-cf96-4167-9f5d-b481349d0c60)). **No public Indian floor-plan dataset was found.**

The user asked to test 2D-to-3D conversion "like machine learning models" across many builders' plans. That requires an in-house Indian test set covering five input types:

- NTS consumer PDFs.
- AutoCAD prints in mm.
- Municipal submission sheets.
- Brochure unit plans.
- Phone photos.

Each sample would be scored on the following metrics, which are this report's proposal rather than sourced practice:

- Unit-detection accuracy.
- Door/window/ventilator classification accuracy.
- Room-area error against the written labels.
- Room reachability.
- Rule-engine agreement.

## Three severity tiers separate law, practice and Vastu

The rules engine should never present a Vastu preference with the same weight as a bye-law. The sources themselves draw the line:

- **Statutory.** The WC-into-kitchen prohibition is statutory and "one of the oldest and most consistently enforced sanitary provisions" in plan-scrutiny software ([Studio Matrx bathroom regulations](https://www.studiomatrx.org/guides/bathroom-building-regulations-india)).
- **Practice.** Through-room circulation (one room as the only passage to another) is called "the most common residential plan failure", yet no code prohibits it ([Studio Matrx functional layout](https://www.studiomatrx.org/guides/functional-house-layout-india)).
- **Convention.** Vastu guidance comes from popular-press and vendor sources that disagree on details ([Square Yards Vastu plan](https://www.squareyards.com/blog/house-plan-with-vastu-vastuart); [JK Cement Vastu](https://www.jkcement.com/blog/vastu/vastu-shastra-for-home/amp/)).

The engine also needs a tier the user's v0.01 complaints expose: **model integrity**, covering geometry that no professional drawing could contain.

| Tier | Meaning and UI behaviour | Default | Representative checks |
|---|---|---|---|
| **0 – Integrity error** | Model is physically or topologically impossible; block 3D generation and route the plan back for correction | Always on | Room unreachable from the main entrance through door openings; stair not connecting consecutive floors or arrows disagreeing; opening with sill > 0 typed as a door; opening wider than its wall; overlapping rooms; no external door |
| **1 – Bye-law error (REG)** | Violates the active jurisdiction profile; show clause, edition and profile; blocks a "construction-ready" label but not preview | Always on; profile chosen by city | Table A minimums; table B heights (2.75 m / 2.4 m under beam / 2.1 m bath); WC door, window or opening into a kitchen (TN: any bath); openings (excluding doors) under 1/10 or the climate fraction; point >7.5 m from an opening; bath or WC without 0.3 m² ventilator to air or shaft; stair riser, tread, width, risers-per-flight or 2.2 m headroom failures; parapet outside 1.0–1.2 m (TN 1.2–1.5); plinth <450 mm; chajja >0.75 m or <2.2 m above floor; balcony >1.2 m; front boundary wall >1.5 m solid; kitchen in mezzanine; wet room over a dry room without a watertight-floor flag |
| **1S – Structural-code advisory (IS)** | Needs an engineer; amber-red, shown on the structural sheet | On when seismic zone is known | Columns <300 mm on >2 storeys in Zones III–V (IS 13920 cl. 7.1); missing plinth beams in Zones III–V; beam width <200 mm; slab depth vs span against IS 456 span/depth ratios |
| **2 – Practice warning (FUNC)** | Professional-quality issue; amber with a suggested fix | On | Main entrance opens directly into a bedroom or kitchen (no foyer); bedroom or living room reachable only through a bedroom; common bath only through a bedroom; WC opens into dining or is visible from it; kitchen not adjacent to dining; corridor <1.05 m; room aspect ratio beyond 1:2; window head not on lintel line; missing chajja on W/S/SW openings; single-aspect habitable room (no cross-ventilation); bed, wardrobe or kitchen-aisle clearances below table H; 2R + T outside 550–650 mm; BHK carpet area outside plausibility bands |
| **3 – Vastu advisory (VASTU)** | Cultural preference; blue info chips, never blocking; conflicts with climate shown as trade-offs | Off by default; one-click project toggle; north reference set by user | Core: nothing heavy or wet in NE (toilet, stair, kitchen, overhead tank); kitchen SE (NW alternative); master bedroom SW, never SE; entrance N/E/NE; pooja NE/N/E; stair not NE and turning clockwise; Brahmasthan (centre) free. Advanced: entrance pada, sink and stove positions, sump NE vs tank SW/W, plot slope |

The functional rules come from Indian planning texts:

- **Dining** should be close to the kitchen.
- **Water closets** should be "far from the kitchen and dining room".
- **Services** should be independently accessible from every bedroom.

([INFLIBNET principles of planning](https://ebooks.inflibnet.ac.in/hsp01/chapter/principles-of-planning-and-housing-standards/)). Practitioners add a **"dead-end test"**: from the entrance, check whether reaching each room means passing through another functional room ([Studio Matrx functional layout](https://www.studiomatrx.org/guides/functional-house-layout-india)). On a room-adjacency graph built from door openings, this becomes a shortest-path check. It catches the user's "living room entered from the bedrooms" complaint as a high-priority Tier 2 warning. The v0.01 bathroom-off-the-kitchen layout is a Tier 1 error under MBBL 4.5.4, and in Tamil Nadu even a plain bath would trigger it ([TNCDBR 2019](https://ccmc.gov.in/img/upload/TNCDBR_Rules,_2019.pdf)). The rooms with no entrance are a Tier 0 integrity failure.

Vastu zoning needs its own geometry ([SubhaVaastu directions](https://www.subhavaastu.com/vastu-directions); [Online-Compass 16 zones](https://online-compass.com/blog/vastu-shastra-16-zones-online-compass-guide); [Studio Matrx functional layout](https://www.studiomatrx.org/guides/functional-house-layout-india)):

- **Centre:** practitioners take the centre of the plot or flat as the Brahmasthan.
- **Zones:** they divide the plan into 8 directions plus the centre, or into 16 sectors of 22.5°.
- **North reference:** sources disagree on magnetic vs true north, and declination can reach about 20°. The user should choose the reference.
- **Tolerance:** some practitioners accept ±15° when Vastu and solar orientation conflict, which supports a "borderline" band.

Vastu partly agrees with climate planning: an Indian textbook puts the kitchen on the east aspect for morning sun ([INFLIBNET](https://ebooks.inflibnet.ac.in/hsp01/chapter/principles-of-planning-and-housing-standards/)). Where the two disagree, the conflict should be shown, not resolved silently. Vastu compliance is sold as a standard feature by Make My House, NaksheWala and 360Plot ([Make My House](https://www.makemyhouse.com/); [NaksheWala packages](https://www.nakshewala.com/our-packages.php); [360Plot](https://360plot.com/architectural-drawings)). That makes the overlay a commercial necessity even though it never blocks output.

Typical metro carpet areas are 400–650 sq ft for a 1BHK, 650–1,000 for a 2BHK and 1,000–1,400 for a 3BHK. In a 2BHK, the master bedroom is typically 13–17 m², the second bedroom 9.3–13 m² and the kitchen 5.6–9.3 m² ([Square Yards 2BHK](https://www.squareyards.com/blog/what-is-2-bhk)). These are apartment figures and not statutory, so they belong in Tier 2 as sanity bands only.

## ₹10,000 buys a coordinated drawing set, not a picture

Indian pricing confirms that the user's ₹10,000+ target corresponds to a complete package, not one image.

| Tier | What is delivered | Indicative price | Source |
|---|---|---|---|
| Single 3D view | One 3D floor plan or one elevation, block furniture, ~1 revision | ₹1,500–₹6,000 (360Plot 3D floor plan ₹1,999) | [CEI 3D floor plan](https://constructionestimatorindia.com/3d-floor-plan-package-price-india/); [360Plot](https://360plot.com/architectural-drawings) |
| Plan + 3D elevation | Furnished 2D plan, 3D front elevation | Houseyog from ₹8,000; Make My House full packages ₹8,999–₹49,999 | [Houseyog pricing](https://www.houseyog.com/pricing); [Make My House](https://www.makemyhouse.com/) |
| Essential / complete set | Plan + elevation + structure; or plan + structure + working + electrical + plumbing | Houseyog ₹15,000 / ₹21,000 | [Houseyog pricing](https://www.houseyog.com/pricing) |
| Premium 3D floor plan | Multiple floors, detailed materials and lighting, elevation view | ₹10,000–₹25,000 | [CEI 3D floor plan](https://constructionestimatorindia.com/3d-floor-plan-package-price-india/) |
| Exterior render set | 2–4 views (day ₹2,500–6,000; night ₹6,000–15,000; aerial ₹8,000–18,000 per view) | ₹10,000–₹40,000 | [CEI exterior rendering](https://constructionestimatorindia.com/3d-exterior-rendering-cost-india/) |
| Architect-led | Planning, elevation, structural, MEP, CAD | ₹45–₹70 per sq ft (≈₹1.1–1.75 lakh for 2,500 sq ft) | [Ongrid pricing](https://ongrid.design/pages/ongrid-pricing) |

The canonical Indian bundle is NaksheWala's three-step ladder ([NaksheWala packages](https://www.nakshewala.com/our-packages.php)):

- **Package 1:** a furnished 2D plan with dimensions, Vastu and door/window locations.
- **Package 2:** adds a 3D front elevation showing the **front and one side**, with colours, balcony, door and window design and the **boundary wall**.
- **Package 3:** adds a dimensioned 2D elevation with levels, working drawings with **staircase details**, structural drawings for **column, foundation, beam, lintel and roof**, and plumbing (including the septic tank) and electrical layouts.

The 3D floor plan and walkthrough are usually upsells. Turnaround is 3–10 working days ([Make My House](https://www.makemyhouse.com/)). Revisions range from one round at the budget end to "unlimited during planning" at Houseyog ([Houseyog pricing](https://www.houseyog.com/pricing)).

Make My House's studio arm reviews in **two stages, greybox and draft render** ([Make My House Studio](https://www.makemyhouse.com/studio)). That pattern maps directly onto in-app checkpoints:

1. Validated plan.
2. Greybox (an untextured massing model).
3. Styled draft.
4. Final.

Quality markers are consistent across vendors ([Studio Matrx archviz](https://www.studiomatrx.org/guides/architectural-visualization-india); [CEI exterior rendering](https://constructionestimatorindia.com/3d-exterior-rendering-cost-india/)):

- **Lighting** is "the biggest quality driver": golden hour rather than flat midday sun, and Indian atmospheric haze represented.
- **Materials** are physically based (PBR), at correct texture scale.
- **Entourage** (people, plants, vehicles) sets scale.
- **Post-production** is "the final 10% of quality".
- **Professional delivery** includes draft previews, dimensioned elevations with finish specifications and print-resolution files.

Common elevation mistakes include scattered windows, missing chajjas, too many materials, a monolithic compound wall and overlit facades ([Studio Matrx elevation](https://www.studiomatrx.org/guides/indian-house-front-elevation)). The prevailing workflow is AutoCAD → SketchUp → V-Ray or Lumion → Photoshop, though that rests on editorial claims rather than usage surveys.

For Doric Labs, a ₹10,000+ deliverable therefore means all of the following, generated from one model so that 2D and 3D always agree:

- Dimensioned floor and terrace plans with a D/W/V schedule.
- A furnished 3D cut-view.
- A 3D elevation showing front plus side, with compound wall and gate, in day and dusk versions.
- A section through the stair.
- A column, beam and plinth-beam layout.
- A Vastu overlay.

## Conclusion

The research changes where the effort should go. The v0.01 failures were not rendering problems. Each was a missing rule:

- **Unreachable rooms** fail a graph check.
- **A bathroom off the kitchen** fails MBBL 4.5.4.
- **Doors in place of windows** fail the "openings excluding doors" test and the arc-versus-sill parsing rule.
- **The timber look** disappears once walls are 230 mm brick with RCC members sized to them.

A deterministic validator built on the tables above is therefore the highest-leverage component. It should sit before the parts assembler and again after it, so that any expensive AI assembly step runs last, on a skeleton already known to be legal, and is checked on the way out. The second non-obvious lesson is that "Indian standard" and "Indian market standard" are not the same thing. Ventilators, bathroom doors, stair widths, chajja depths and parapets as commonly built or taught fail at least one jurisdiction's code. A library that copies the market inherits those violations. One built code-first, with jurisdiction profiles, does not.

What remains uncertain also matters for the roadmap:

- **Delhi and Bengaluru** bye-law tables remain unverified.
- **MP's current 2012 rules** remain unverified.
- **NBC clause numbering** may be superseded by SP 7:2026.
- **Several practice figures** rest on single publishers: baluster gaps, mumty height and chajja thickness.
- **No Indian plan dataset** exists to measure reading accuracy.

Each of these should be a versioned, swappable rule or a benchmark Doric builds itself, not a constant. Doric's competitive edge is speed and consistency, not a different deliverable. Indian firms take 3–10 working days and sell 2D, 3D elevation and structural drawings as a separate ladder. A system that issues the whole coordinated set in minutes, with every number traceable to a clause, would exceed the ₹10,000 benchmark on scope.
