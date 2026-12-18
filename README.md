# Doric Labs

**Upload a 2D home plan. Get a beautiful, accurate 3D home in seconds.**

Doric Labs reads a floor plan (image or PDF): it finds the walls, doors, windows, rooms and scale, turns them into a structured **PlanJSON**, and builds a 3D home in the browser from a library of pre-made parametric assets. Most plans need no LLM call at all.

> Status: **P0, foundation.** The code still runs the original Structura analysis pipeline while we move to the PlanJSON → 3D architecture. The roadmap is below.

## Repository layout

```
apps/web/              React 19 + Vite + React Three Fiber web app
services/api/          FastAPI service: plan parsing pipeline (OpenCV, OCR, fallback VLM)
  pipeline/            preprocess → detect → vectorize (→ engineering modules, Pro)
  models/              Pydantic models
  data/                material and cost reference data
packages/plan-schema/  PlanJSON schema: the contract between plan parsing and the 3D builder
samples/plans/         sample floor plans used for tests
docs/briefs/           task briefs for coding agents
AGENTS.md              rules every coding agent follows
```

## Run locally

**API** (Python 3.12):
```bash
cd services/api
python -m venv .venv && .venv/Scripts/activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                             # then fill in keys; MOCK_MODE=true needs none
python -m uvicorn main:app --reload --port 8000
```

**Web** (Node 20+):
```bash
cd apps/web
npm install
npm run dev        # http://localhost:5173, proxies /api to :8000
```

## Roadmap

| Phase | What ships |
|---|---|
| **P0 Foundation** | Monorepo, rebrand, CI, PlanJSON v1 schema |
| **P1 Core** | Pipeline outputs PlanJSON (CV + OCR); 3D builder and asset library; site design |
| **P2 Product (beta)** | Upload → 3D, 2D fix editor, share links, GLB export, accounts (Supabase), security hardening |
| **P3 Pro** | Multi-floor, engineering layer (IS 456 / ACI 318 / Eurocode 2), cost by region, Vastu, payments |

## Licensing notes
- Code: MIT (see `LICENSE`).
- Training data and model weights must allow commercial use. **No CubiCasa5K weights (CC BY-NC) and no AGPL detectors.**
- 3D textures: CC0 only (Poly Haven, ambientCG).

## Credits
Doric Labs grew out of **Structura**, built by Mayank Sahu, Abhinav Shrivastava and Rishikant Kushwaha at IIIT Naya Raipur for the Technovate hackathon ([original repo](https://github.com/msnotfound/structura)).
