# Doric Labs: notes for Claude

Read `AGENTS.md` (the rules all agents follow) and `README.md` (layout and how to run).

- Claude leads: it owns `services/api`, `packages/plan-schema`, CI, deployment and auth, and it reviews all Codex output.
- Codex owns `apps/web` (site design, 3D builder, asset library). Briefs live in `docs/briefs/`.
- Codex runs on the DeskYield accounts: `CODEX_HOME=%USERPROFILE%\.codex-deskyield-1` or `-2`.
- Checks: `cd services/api && .venv/Scripts/python -m pytest -q`, and `cd apps/web && npm run lint && npm run build`.
- Changing PlanJSON is a contract change: bump `schema_version`, update the examples, and say so in the commit message.
