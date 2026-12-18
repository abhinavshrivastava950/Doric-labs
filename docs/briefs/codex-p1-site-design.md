# Codex brief P1-B: Doric Labs site design (landing page + app shell)

Read `AGENTS.md` first.

## Goal
Design and build the **Doric Labs** web presence: a premium landing page that makes people want to upload their plan, plus the logged-in app shell that the product screens will live in.

## Brand
- **Name:** Doric Labs. **Domain:** doriclabs.tech. **Promise:** "Upload a 2D home plan. Walk through your home in 3D, in seconds."
- **Feel:** architectural, calm, luxurious, precise. Inspired by the Doric column: proportion, restraint, stone and light.
- **Colors:** a warm off-white or stone base, deep charcoal text, one restrained accent such as muted bronze or terracotta. **No** neon gradients, purple-blue glow or glassmorphism clichés.
- **Type:** an elegant serif for headlines and a clean sans for UI (self-hosted, OFL-licensed fonts).
- **Logo:** a simple wordmark plus a minimal Doric column glyph as SVG made by you. Put it in `apps/web/src/brand/`.

## Build this
1. **Routing:** add `react-router-dom` routes:
   - `/` landing page.
   - `/app` app shell, which hosts the existing analysis screen for now; keep it working.
   - `/dev/*` reserved for dev pages; don't touch it.
2. **Landing page `/`:**
   - Hero with a clear call to action ("Upload your plan").
   - A before/after visual: a 2D plan next to a 3D render. Use a placeholder image slot, which we'll fill with a real render later.
   - "How it works" in 3 steps.
   - Feature grid: instant 3D, real doors and windows, walkthrough, style presets, share link, GLB export.
   - Short FAQ and footer.
   - Fully responsive; mobile matters.
3. **App shell `/app`:** top bar with logo, a projects nav placeholder and an account menu placeholder. Restyle the current upload screen to the new brand without changing its logic.
4. **Design tokens:** set up colors, type scale, spacing and radius in Tailwind v4 `@theme` within `src/index.css`, then use them everywhere.
5. **Meta:** title, description, Open Graph and Twitter card tags, and a favicon from the glyph.

## Quality bar
- Lighthouse on `/`: Performance ≥ 90, Accessibility ≥ 95, SEO ≥ 95.
- Strict TypeScript with no `any` in new code. `npm run lint && npm run build` both pass.
- Don't edit `src/three/**`: another agent is building the 3D builder there in parallel.

## Final report
List the files you changed, screenshots of desktop and mobile, and anything left undone.
