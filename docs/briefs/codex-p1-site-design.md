# Codex brief P1-B: Doric Labs site design (landing page + app shell)

Read `AGENTS.md` first.

## Goal
Design and build the **Doric Labs** web presence: a premium landing page that makes people want to upload their plan, plus the logged-in app shell that the product screens will live in.

## Design ambition: this is the most important part
The founder wants a **very stylish** site. Aim for Awwwards "Site of the Day" quality, not a template. The site should feel like a high-end architecture studio's portfolio that happens to be software.
- **Signature hero moment:** a 2D floor plan drawn in fine ink lines that **rises into a 3D house** as the visitor scrolls (walls extrude, light sweeps across, the camera eases around). This *is* the product promise, so make it unforgettable.
  - Build it with a lightweight procedural Three.js / React Three Fiber scene in `src/site/hero/`, with its own simple geometry. Don't import from `src/three/`.
  - Lazy-load the canvas and show a static SVG/WebP poster first.
  - Respect `prefers-reduced-motion`: show the poster with a subtle crossfade instead of the animation.
- **Editorial layout:** generous whitespace, asymmetric grid, large serif display type, fine hairline rules, numbered sections (01 / 02 / 03), architectural drawing details (dimension lines, grid marks, north arrow) used as decoration.
- **Motion:** smooth scrolling and scroll-linked reveals. Text lines rise in with a mask, images clip-reveal, and buttons get magnetic hover. Keep it quiet and precise, never bouncy. Use `motion` (MIT) and `lenis` (MIT). No GSAP.
- **Materials:** stone, plaster, oak and brass tones; soft natural light; subtle paper or plaster grain texture made in CSS or SVG, not downloaded images.
- **Details that signal quality:** custom cursor on desktop over the hero (falls back gracefully), refined focus states, a section counter, a smooth page-transition between `/` and `/app`, and an OG image that looks like an architectural drawing.
- **Fonts (OFL, self-hosted via `@fontsource`):** a refined display serif (e.g. Fraunces or Cormorant) paired with a precise grotesk (e.g. Manrope, Geist or Inter Tight).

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
- Don't edit `src/three/**`, `src/dev/**` or `dev-builder.html`: another agent is building the 3D builder there in parallel, on its own branch. You own `src/main.tsx`, `src/App.tsx`, routing, `src/index.css` and `index.html`.

## Final report
List the files you changed, screenshots of desktop and mobile, and anything left undone.
