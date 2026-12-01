# Altitude — portfolio of Karanveer Singh

A single-page portfolio where scrolling is a climb from golden hour to space. One persistent GPGPU particle system is the spine; "the machine's view" (depth, point cloud, edges) is the hidden layer.

- **Spec:** `PORTFOLIO_BRIEF.md`. Local only and gitignored. It is the source of truth for content and the quality bar.
- **Plan:** `PLAN.md`. Tokens, wireframes, scene graph, scroll flow, particle plan, TODO list.
- **Status:** Phase 10 done: three audit rounds (calmer motion, particle index, HANGAR floor, fuzz-in). The bug ledger is in (drafts, not yet filed). Next: the TODOs in PLAN.md §15. Update this line at the end of each phase.
- `AGENTS.md` is written by `next dev`. It says to read `node_modules/next/dist/docs/` before using Next APIs; do that, because this Next version differs from older ones.

## Stack

- Next.js 16 (App Router, TypeScript), `output: 'export'`, deployed to the Vercel free tier. No backend, no paid APIs, fonts or assets.
- React pinned to **19.3.x**, because @react-three/fiber 9 requires `react <19.4`.
- three + @react-three/fiber + drei + @react-three/postprocessing + @react-three/rapier.
- **Renderer: WebGL2 + GLSL**, not WebGPU, because pmndrs postprocessing and GPUComputationRenderer are WebGL-only.
- GSAP + ScrollTrigger, Lenis (driven by `gsap.ticker`), zustand, detect-gpu.
- leva and r3f-perf in development only.
- Styling is CSS Modules + CSS custom properties. No Tailwind.
- Font: Bricolage Grotesque variable (OFL), self-hosted woff2 via `next/font/local`.
- Package manager: **npm**.

## Commands

```bash
npm run dev            # dev server
npm run build          # prebuild (fetch-buildlog) + static export to out/
npm run lint           # eslint
npm run typecheck      # tsc --noEmit
npm test               # vitest: PID + quad controller flown in real Rapier, altitude contrast, waypoints, particle sampling
npm run e2e            # playwright against out/: axe, routing, keyboard, recruiter mode, no-JS
npm run shoot          # review screenshots 1440×900 + 390×844 → .shots/ (fails on console errors)
npm run shoot -- --phase N --name "Phase name"   # also writes public/buildlog/ frames for HEAD
npm run images         # sharp: assets-src/projects PNGs → AVIF/WebP plates + case-study figures
npm run depth          # scripts/.venv python: Depth Anything V2 Small → public/assets/me-depth.png
node scripts/serve.mjs [port]   # serve out/ with clean URLs
npm run budget         # after build: initial JS < 200 KB gz (noModule polyfills excluded), three.js not initial
npm run fps            # after build: GPU (Metal) Chromium; hero with fluid active + full flight; GL / style / layout cost
npm run og             # after build: render public/og.jpg (1200×630) from the live hero scene
node scripts/restyle-bench.mjs  # after build: cost of one custom-property write + style flush, per variable and element
npm run lighthouse     # after build: desktop + mobile against a gzip/cache server; fails if desktop perf < 90 or a11y < 100 (--gpu for the WebGL path)
npx playwright test --project=webkit   # Safari's engine (Firefox: Playwright's build won't launch on this macOS; check by hand)
node scripts/serve.mjs 4192 --prod     # serve out/ like Vercel (gzip, immutable /_next/static)
```
`npm run fps` reports frame **cost**, not rAF intervals, because headless has no vsync. Per rendered frame (`?probe`) it splits GL (advance + gl.finish), style recalc and layout, forced right after so DOM work can't hide in the browser's pipeline. It refuses to report on a software renderer (SwiftShader), and also runs an Android proxy: 390×844, mid tier, 4× CPU throttle (CPU only). Keep this list accurate.

## Architecture rules

- **One clock.** R3F uses `frameloop="never"`. `gsap.ticker` advances Lenis, then ScrollTrigger, then the CSS vars, then `root.advance()`. Never add a separate `requestAnimationFrame` loop. **`advance()` takes seconds** (`performance.now() / 1000`): R3F sets `clock.elapsedTime` to it and derives `delta` from it.
- **Frame priorities:** 0 = update (camera, layout, sims), 1 = main scene render (`<Renderer>`; during the hyperspace jump it renders through `src/gl/hyperspace/post.ts`), 2 = hero overlay, 2.5 = drone (its own scene, depth cleared, so it flies in front of the portrait), 3 = genie overlay. Anything that moves objects in the main scene must run at priority 0. Set `activity.<layer>` while animating so the clock keeps full rate at rest.
- **Scroll state** goes into the zustand store as transient `setState` writes. `useFrame` reads `getState()`. React components subscribe only to coarse values (the active waypoint), never per frame.
- **`src/lib/waypoints.ts` is the single table** for altitude, sky color, spline knot and particle target per section. Don't hard-code those anywhere else.
- **One `<Canvas>`, one WebGL context**, fixed behind the DOM, `aria-hidden`, lazy-loaded after first paint. The `gl/` folder must never be imported by the initial bundle. Tier detection (`src/gl/detect.ts`) is its own small chunk; the stage chunk is fetched only for high/mid. Software renderers (SwiftShader, llvmpipe…) get the low tier.
- **Portrait:** the DOM `<img>` uses the generated `me-{480,800,1200}.{avif,webp}` (`scripts/portrait.mjs`, run by `npm run depth` and prebuild); the WebGL layer loads `img.currentSrc`, so there's one download.
- **The DOM is the truth.** Every section is semantic HTML with real content, and the site is fully usable with WebGL off, in recruiter mode and under reduced motion. GL is the presentation layer.
- **Work is a particle index** (`src/components/Work/Work.tsx`): a DOM list of real links; pointing at or focusing a row sets `workIndex`. Rows never change height; the active project's line shows in the right column. On wide screens with the stage up, the spine's Work target becomes that project's image, laid onto the `#work-shape` box and shifted onto its live position each frame (`src/gl/particles/workTargets.ts`: all eight prebuilt one at a time once past Flight log; image-less projects form their name), and `workGL` turns on. About 0.9 s after the particles settle, the real image fades in over them so it's legible. Without it (low tier, recruiter, reduced motion), the right column shows the plate. Up/Down/Home/End move between rows. Nothing pins or takes over scrolling.
- **Bug ledger** (`src/components/Bugs/`, data in `src/content/bugs.ts`): every row is a draft write-up in the public framebreaker/sametokens repos, labelled "Drafted, not yet filed". Never call a row reported, confirmed or fixed until an upstream issue exists and a maintainer has responded; then add the issue link and status. The library filter is radios + `:has()`, no JS. It isn't a waypoint: `Section` takes `theme` for its static colours.
- **Shaders** live in `*.glsl.ts` files as `/* glsl */` template strings.
- **Pure math** (`pid.ts`, `quad.ts`, `color.ts`, `altitude.ts`, `waypoints.ts`) has no three or React imports and is unit-tested.
- **The hangar controller is tested in physics, not just in isolation.** `tests/pid.test.ts` flies `QuadController` in `@dimforge/rapier3d-compat` (the same build the site loads), applying forces exactly as `src/gl/hangar/HangarScene.tsx` does: hover, knock recovery, upside-down and on-its-side recovery (turtle mode), and visible oscillation when detuned. Change the controller or its force application only with those tests passing.
- **Rapier is used directly, not through @react-three/rapier**: the playground lives in camera space over the `#hangar-stage` box, and the wrapper treats physics space as three's world space. Rapier (820 KB gz) loads lazily once the visitor is past Flight log.
- Stop rendering when the tab is hidden. Use on-demand rendering where a section is static (contact).
- **Theme variables live on `#shell`, never `:root`.** A style change on the root element restyles the whole document (measured 1.6 ms per write, even for an unused variable); `#shell` restyles only what uses the variable. `#shell` re-declares `color: var(--text)`, because body sits above it. The hero lift-off is a scroll-driven CSS animation (`animation-timeline: scroll()`); only browsers without it get `--lift` written on the hero name. Muted text and the plate are banded by altitude (`themeAt`), so they change about 26 times per climb, not every frame. Never read `window.scrollY` or layout inside the frame loop: use `useFlight.getState().scrollY`.
- **GL never fights the text.** Every GL material reads the shared sky uniforms in `src/gl/skyState.ts` (from the same `themeAt()` as the DOM), and may only move luminance *away* from the text color (`sky.away`: lighter under ink, darker under paper). The sky itself is a linear-RGB mix of two AA-tested ends. Any new GL layer behind text must follow this rule.
- Text outside a `.panel` must not exist in flight mode: panels become opaque plates exactly where `plateOn` says the sky can't carry AA (10–19 km today).
- The `react-hooks/immutability` and `react-hooks/use-memo` lint rules are off for `src/gl/**` only, because R3F mutates three.js objects inside `useFrame` by design.
- Seeded randomness only (`src/gl/rng.ts`), so screenshots and the build log are reproducible.
- **Particle spine** (`src/gl/particles/`): targets are built in `targets.worker.ts` from pure functions in `sample.ts` (unit-tested). Emblems are authored in **camera space** and transformed by the live camera matrix in the sim, so they form in their section's open area at any scroll position. Place new emblems in empty screen regions, never behind text. Docked shapes render dim (all particles in a small area); the stream renders brighter.
- **Hyperspace jump** (`launch()` in `src/lib/scroll.ts`): Launch button, Contact in the altimeter/palette, never by scrolling (no scroll-jacking). It locks Lenis for 0.7 s, hides the content (`html[data-hyper]`), then cuts to Contact and focuses its heading. Without the flight or WebGL it's a plain fly-to. Programmatic scrolls never trigger it.
- **Initial JS is at ~197 KB of 200 KB.** Data that grows (the commit history) goes through server components as props (HTML), never imported into client code. New client features must be lazy or tiny; run `npm run budget`.
- **Text zones** (`src/gl/textZones.ts`): `.panel` and `[data-text-zone]` (`="fixed"` for fixed chrome) mark where text is. Additive GL fades out inside them under paper text. New text containers outside a `.panel` need `data-text-zone`.
- **Drone** starts at `#drone-anchor` in the hero. On wide layouts it then flies in *screen space* to the `#drone-away` column (40% down the screen) and burns out over about one screen of scroll, so it stays in view at any scroll speed. On narrow layouts it rides with the page. Its dissolve threshold is one function (`dissolveThreshold`) shared by the mesh attribute and the particle samples, so particles release exactly where the surface burns.

## Content rules

- Use **only facts from `PORTFOLIO_BRIEF.md`.** Never invent metrics, dates, employers, users or claims, including facts read from project READMEs. If something is missing, leave a visible `TODO` and add it to the TODO list in `PLAN.md`.
- Copy: plain verbs, sentence case, active voice. Buttons say exactly what happens ("Download resume", "Copy email").
- No "passionate", no tracked-out all-caps eyebrows, no monospace "data" labels, no `→` on buttons, no middle-dot meta strings.
- Every resume link: `href="/resume.pdf" download="Karanveer_Singh_Resume.pdf"`. Never edit the resume's content.
- The resume is low-key by the user's choice. It appears **only** as one quiet link in Contact and as a command-palette action. It never goes in the hero. Hero links are GitHub, LinkedIn and Copy email.
- Raw project screenshots live in `assets-src/projects/` (not deployed). Only `npm run images` output goes in `public/`.
- Site email is `jayden.dev420@gmail.com`. No other email address goes into site files.
- Git identity is set in this repo's local config to the user's GitHub noreply address, at the user's request. Never change it, and never set global git config.
- Project images: originals in the external asset folder are never moved or edited. Work only on the copies in `public/assets/projects/<slug>/`. Charts are matted on 4:3 plates, never cropped through titles or axes.
- No stock photos, no trademarked logos. Stack tokens are text labels.

## Visual rules

- **Night flight (Phase 9, approved by the user; overrides the brief's golden-hour palette):** a near-black sky by altitude (`src/lib/altitude.ts`), paper text everywhere, one ember accent `#FF5A1F`. The sky's glow is clamped to `GLOW_CEILING` in the shader, and tests check text against it. Nav-light red `#FF3B30` and green `#30D158` are tiny state indicators only. Space is true `#000000`.
- **Signature moments (and nothing else moves):** the fuzz-in name on load, the drone take-off into particles, the particle index at Work, and the HANGAR word as the physics floor (`HangarScene`; the DOM heading is visually hidden while it's up) with the stack as one brick wall on it. A light gust every 3.5 s keeps the PID trace alive; 'Knock the drone' (`hangar.knock`) and the recovery time (`hangar.markKnock`/`onRecover`) work in both the Rapier and 2D sims. The hero meta row shows Patiala's time (`LocalTime`).
- **Motion (Emil Kowalski / Taste rules, adopted after the audit):** one or two scroll moments, no tilt, no overshoot on UI. Hover 150 ms ease, gated by `(hover: hover) and (pointer: fine)`; press `scale(0.97)` in 120 ms. Reduced motion keeps short fades and colour changes, removes movement. No auto-playing effect on the portrait.
- **Type roles:** Bricolage condensed uppercase for the name and h2s; `.serif` (Instrument Serif italic, accent) for one word at most per heading; `.mono` (Geist Mono) only for instrument labels: waypoint eyebrows, indexes, the altimeter. Mono labels are now allowed, as an exception to the content rules below.
- **AA contrast at every altitude**, enforced by `tests/altitude.contrast.test.ts`. Never weaken that test to make a palette change pass.
- Spend boldness in one place: the flight and particle spine. Layout and type stay calm and aligned. Content docks; it doesn't fade-and-slide-up.
- All motion has a reduced-motion path (crossfades ≤ 150 ms). Visible focus states everywhere.

## Quality bar (from the brief)

**Performance**
- Name, positioning line and links render as HTML first. LCP < 2.0 s on desktop.
- 60 fps on an M1 Air at 1440p, and ≥ 40 fps on a mid-range Android (proxy: 4× CPU throttle). This machine is an M2, so target p95 frame time ≤ 12 ms here.
- Initial JS before the WebGL chunk < 200 KB gzipped. Total first-visit transfer < 4 MB.
- DPR clamped to 2 (1.5 on mid tier).

**Tiers**
- High: 512² particles, full post.
- Mid: 256² particles, quarter-resolution fluid, lighter post.
- Low or `prefers-reduced-motion`: no flythrough or particles. Static gradients per section, Work shows the active project's plate instead of particles. Still a complete site.

**Accessibility**
- Keyboard and screen reader work with WebGL off. The Work list responds to Up/Down; Esc closes overlays. Lighthouse a11y score 100.
- Recruiter mode ("Skip the flight") is remembered for the visit.

**SEO**
- Title, description, OG image, sitemap, JSON-LD `Person`.

**Lighthouse**
- ≥ 90 performance on desktop.

## Per-phase loop (from Phase 1 on)

1. `npm run typecheck && npm run lint && npm test && npm run build`. Fix every error, including browser-console errors.
2. Screenshot at 1440×900 and 390×844. Look at the screenshots, critique them against the brief, and fix what's off.
3. Commit the phase code (hash H). Then run `npm run build && npm run shoot -- --phase N --name "…"`, which writes `public/buildlog/<NN>-<slug>-<H>-<w>.webp` and the manifest entry, and commit `buildlog: phase N screenshots @ H`.
4. Before pushing, run `gh auth status` and confirm the active account is **jayden-crypto**; this machine also has another account logged in. Then push.
5. Report in ≤ 6 lines: what shipped, what was cut or changed and why, measured fps (headed GPU Chrome, not headless), and open TODOs.

## Guardrails

- Never handle GitHub, Vercel or any other credentials. If auth is needed, ask the user to run the login command.
- Never overwrite an existing GitHub repo. If `jayden-crypto/portfolio` is taken, stop and ask.
- Python only inside `scripts/.venv`, never the system Python. The Hugging Face model cache stays outside the repo.
- Don't commit `PORTFOLIO_BRIEF.md`, `NOTES.local.md`, the root `/me.jpg`, `.env*`, `scripts/.venv` or `.DS_Store`. `PLAN.md` and this file are public, so keep local paths, account names and other companies' names out of them.
- GL text (troika) needs the static woff instance in `public/fonts/`, not the variable woff2.
- Ask before any decision that changes the concept, adds a cost, or needs an asset only the user can provide.

## Session state (survives compaction and cold starts)

Hooks in `.claude/settings.json`: `save-state.sh` writes `.claude/state/snapshot.md` before compaction (auto-generated, git-ignored); `rehydrate.sh` prints the handoff and snapshot at session start and after compaction.

`.claude/state/handoff.md` is yours to maintain, by hand:
- Update it **before any compact**, and whenever a significant decision or refusal happens (including what the user declined, and why).
- Contents: decisions and the reasoning behind them, half-finished work, things explicitly declined, the next concrete step.
- Keep it **under 20 lines** (rehydrate shows only the first 20). Replace stale lines; don't append history.
- Use phrasing that doesn't rot: "verify X completed", not "X is running".
- It's committed to git: commit it alongside the related work.
