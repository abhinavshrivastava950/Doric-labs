# GPT-6 Luna plan reading: first evaluation (2026-12-19)

**Setup:**
- **How it was called:** `gpt-6-luna` through **Codex** (development backend, DeskYield-2 account), medium reasoning unless noted.
- **What it received:** the plan image plus everything local OCR (RapidOCR) read, with exact pixel positions.
- **Answer format:** strict JSON (rooms, every opening and the two spaces it connects, entrance, stairs, north arrow, units).
- **Scoring:** like an ML model, against hand-checked ground truth.
- **Code:** `services/api/pipeline/luna.py` and `tools/luna/eval_understanding.py`. Raw usage is logged in `services/api/cache/llm_usage.jsonl`.

## Accuracy
| Plan | Rooms | Openings matched | False positives | F1 door / window / ventilator | Every room reachable | Entrance |
|---|---|---|---|---|---|---|
| Indian 2BHK 30×40, clean (synthetic) | **5/5** | **10/10** | 0 | **1.00 / 1.00 / 1.00** | ✅ | ✅ |
| Same plan, **phone photo** | **5/5** | **10/10** | 0 | **1.00 / 1.00 / 1.00** | ✅ | ✅ |
| Sample plan 2 (low-quality drawing), medium | 6/6 | 10/11 | 0 | 0.75 / 1.00 / – | ❌ (main door missed) | ✅ |
| Sample plan 2, **high** effort | 6/6 | 8/11 | 2 | 0.50 / 1.00 / – | ❌ | ✅ |

- **Both Indian plans scored perfectly in 2 separate runs each.** The confusion matrix is fully diagonal: no window read as a door and no missing doors, which are exactly the two v0.01 failures.
- **Sample plan 2:**
  - Windows are always right, each one counted once; the old pipeline split every window in two.
  - Door **positions** are right, but the **rooms Luna says a door connects** vary from run to run.
  - The plan itself has a real flaw: BEDROOM 2 has no door.
- **"Second look":** rules check Luna's reading (door to outside? every room reachable?). If something fails, Luna gets one targeted follow-up. In the test it fixed the missing BATH door and **correctly confirmed BEDROOM 2 as a flaw in the drawing** instead of inventing a door. Clean plans never trigger it.
- **High effort does not help:** worse accuracy, 3.4× slower, 5× the output tokens. **Medium is the setting.**

## Tokens and time (9 calls)
| Call | Calls | Avg time | Input via Codex | **Input, API-equivalent** | Output (of which reasoning) |
|---|---|---|---|---|---|
| Read plan, medium | 7 | 18.6 s | 14,224 | **2,374** | 722 (60) |
| Read plan, high | 1 | 48.3 s | 13,341 | 1,491 | 3,639 (2,984) |
| Second look, medium | 1 | 11.2 s | 12,922 | **1,072** | 339 (256) |
| **Total** | 9 | 190 s | 125,836 | **19,186** | 9,035 |

- **Codex overhead:** Codex adds **≈11,850 input tokens of its own instructions to every call**. That was measured with text-only calls: a 6-word prompt costs 11,861. The OpenAI API won't add these, so the **API-equivalent** column is what production pays.
- **Per plan today:** about **2.4k input + 0.7k output tokens**, plus about 1.1k + 0.3k when a second look is needed. Roughly 15–20 s. ₹ cost will be calculated once the API key and Luna's price list are in hand.

## What this means for the design
1. **Luna detects and classifies; geometry connects.** Luna is reliable at *finding* doors, windows and ventilators and their types. Which two rooms an opening joins will come from our traced geometry (the room on each side of the wall at that point), not from Luna. That removes the run-to-run variance seen on sample plan 2.
2. **OCR stays as Luna's eyes.** OCR's exact positions anchored Luna well: average position error was 18–21 px on clean plans.
3. **The second look stays.** It is cheap, only runs when rules fail, and it separates "AI missed it" from "the drawing is flawed".
4. **Next (Phase A):**
   - The **solid-wall extractor**, because today's CV reads 9″ walls as two lines, so geometry fails on Indian plans.
   - Hand Luna's detections to the geometry, then reconcile into PlanJSON.
   - Grow the test set (more synthetic variants, plus real builder plans).

## Also running
Two Codex (GPT-6.3 Astra) jobs are building the Indian parts library: structure/openings and finishes/interiors.

**Disk warning:** C: had 0 GB free. I removed only my own leftovers (about 2 GB). Please free more space, since builds and AI runs need room.
