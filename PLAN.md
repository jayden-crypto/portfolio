# Altitude — build plan (Phase 0)

Status: **approved 2026-11-30**, with the decisions in §0. Phase 1 in progress.

## 0. Decisions after review (these override anything below)

- **Resume is low-key.** The hero links are **GitHub, LinkedIn, Copy email**. The resume appears only as one quiet link in Contact and as an action in the Cmd/Ctrl+K palette, which moves from the stretch goals into Phase 1. File: `public/resume.pdf`, downloaded as `Karanveer_Singh_Resume.pdf`.
- **Portrait:** `me.jpg` is a placeholder. The hero reads `public/assets/me.jpg` and `me-depth.png` with no hard-coded dimensions or focal point in code. To change it, replace the file and run `npm run depth`.
- **Positioning:** headline "I find where software quietly goes wrong." Support: "Flight software engineer at ARC FLY. My fuzzers found 12 bugs in Python's data engines and 4 issues in local LLM runtimes, and I built the safety layer between a VTOL drone's AI and its flight controller."
- **Commits** use the GitHub noreply address, set in this repo's local git config only.
- All Phase 0 defaults are approved.

### Phase 2 notes
- **No preflight loader.** The HTML is complete and usable at first paint, and the WebGL chunk loads in the background on idle and fades in, so there's nothing to wait for. WP0 stays unbuilt unless a later phase adds a genuinely blocking asset.
- **The sky is a gradient, so the contrast system checks both ends.** `themeAt()` now picks ink or paper by worst-case contrast across the visible gradient, and the plate turns on only where needed (10–19 km).
- **GL content may only move away from the text color.** Clouds are lit under ink text, and the cloud layer fades out at 10–14 km, before the text flips to paper.
- **fps is measured as frame cost, not rAF intervals.** Headless has no vsync.

### Phase 4 notes
- **Emblems live in camera space, not world space.** Placing them in the world in front of each waypoint's docked camera put them behind text whenever the visitor stopped between docks. In camera space they form in each section's open area at any scroll position.
- **The drone follows DOM anchors.** It hovers in the hero (#drone-anchor) and burns in the empty take-off gap (#drone-away). On narrow screens the portrait sits between the two, so it burns where it hovers instead.
- **Rotor discs aren't sampled as particles.** Flat discs released as coherent sheets that read as rectangles edge-on; the guard rings carry the tips instead.
- **Brightness depends on spread.** Docked shapes pack every particle into a small area, so they're drawn ~20× dimmer than the stream to stay a fine dotted silhouette.
- **Zones.** Additive particles can't darken, so under paper text they fade inside text zones (.panel / data-text-zone). Under ink text they can only lighten, which already raises contrast.
Spec: `PORTFOLIO_BRIEF.md`. Conventions: `CLAUDE.md`.

---

## 1. Phase 0 findings

### Tooling (checked 2026-11-30, Apple M2, arm64)

| Tool | Version | Notes |
|---|---|---|
| node / npm | 26.7.0 / 11.19.0 | npm is the package manager (the brief specifies `npm run depth`); pnpm is installed but unused |
| git | 2.55.0 | |
| python3 | 3.14.7 (Homebrew) | torch 2.15.0 has wheels for 3.14, so no second Python is needed |
| Homebrew | 7.0.16 | |
| gh | 2.98.0 | Logged in as `jayden-crypto` (active). More than one account is logged in, so every push first checks that the active account is `jayden-crypto` |
| `jayden-crypto/portfolio` | does not exist yet | Free for `gh repo create` in Phase 1 |

Current package versions (`npm view`): next 16.4.6, react 19.3.1, three 0.187.0, @react-three/fiber 9.8.2 (peer react `>=19 <19.4`, so react stays pinned to 19.3.x), drei 10.7.9, @react-three/postprocessing 3.2.2 (on postprocessing 6.39), @react-three/rapier 2.2.0, gsap 3.15.1, lenis 1.3.29, zustand 5.1.0, detect-gpu 5.0.70.

### Resume: **not yet supplied**

The resume named in the brief wasn't found on this machine. No other resume will be substituted. The search details are in `NOTES.local.md`, which is gitignored. → Question 1.

### Portrait

There's no portrait in the asset folder. `me.jpg` in the project root is 1170×762 and landscape. Phase 1 copies it to `public/assets/me.jpg` and gitignores the root copy, so it isn't committed twice. → Question 2.

### Project screenshots → projects

Source: `portfolio_assets/public/assets/projects/`. Copied in Phase 1, originals never touched. Every image was opened and checked.

| Folder | Slug | Images | Card visual | Case study |
|---|---|---|---|---|
| `framebreaker/` | framebreaker | 3 | `bugs-by-library.png`. Its "12 bugs found" title matches the card line | `pipeline.png`, `polars-bug-repro.png` (matches the "1–2 row reproducer" detail) |
| `sametokens/` | sametokens | 3 | `ollama-token-inflation.png`: bar chart, readable at card size | `translation-changed.png` (matches "15 of 16 sentences"), `mismatch-rates.png` ⚑ |
| `typeone/` | typeone | 3 | `false-losers.png` (matches "10.1% false alarms vs ~5% promised") | `relative-lift-coverage.png` (matches "78.8% coverage") · `peeking.png` ⚑ |
| `dckm-paper/` | **dckm** (renamed on copy) | 3 | `segmentation-kvasir.png`, cropped to the header and middle row ⚑ | full `segmentation-kvasir.png`, `pipeline.png` · `ablation-dice.png` ⚑ |
| — | ghostwatch | **0** | typographic plate | |
| — | one-mobility | **0** | typographic plate | |
| — | sluice | **0** | typographic plate | |
| — | aoi | **0** | typographic plate | |

**Folders that matched no project:** none.

⚑ **Defaults below — veto any of them:**
- **sametokens `mismatch-rates.png`** plots 8 models, but the card says "9 popular LLMs". The repo README explains that Mistral's bar was left off, and that explanation isn't in the brief. Default: it goes in the case study only, captioned with the chart's own title. It is not the card.
- **typeone `peeking.png`** shows a result (daily peeking inflates false winners) that the brief doesn't state. Default: **left out**, so I don't write copy for a claim you didn't give me.
- **dckm `ablation-dice.png`** includes ISIC2018 and deep-feature bars where DCKM doesn't beat K-Means. The brief's numbers cover only the two polyp benchmarks. Default: **left out**. The paper link carries the full results.
- **dckm card crop:** the segmentation figure is the strongest visual, but it's clinical endoscopy imagery. The crop keeps the column headers and one row (Dice 0.706 → 0.827) so it reads as a result. If you'd rather not lead with endoscopy, the fallback card is `pipeline.png`.

**Aspect ratios** run from 3.1:1 (`framebreaker/pipeline`) down to 0.9:1 (`dckm/pipeline`), so cropping would cut titles and axes. Every card instead has a fixed **4:3 plate**, and each chart is *matted* inside it, contained on paper that matches the charts' own off-white background, so the mattes read as printed plates, not as cut-off screenshots. Images are converted with `sharp` to AVIF + WebP: plate 720w, case study 1600w, with the PNG kept as a fallback. The 3.6 MB `segmentation-kvasir.png` should come out around 150–250 KB as AVIF.

---

## 2. Questions (only the real blockers)

1. **Resume:** where is the resume the brief names? Details are in `NOTES.local.md`. If it only exists online, drop the PDF into this folder and I'll copy it. Until then every resume link points at `/resume.pdf`, and that file is a listed TODO.
2. **Portrait:** do I use `me.jpg` as it is, or will you send a sharper one? At 1440p the hero shows the photo ~1.3–2× upscaled, so it will look soft. Ideal: ≥ 2000 px on the long side, plain background, face lit from the front. The depth model separates a person from a plain wall far more cleanly than from a busy room. If you have nothing else, `me.jpg` works and I'll grade it into the palette.
3. **Positioning line:** pick one (or edit). Every noun comes from the brief.
   - **A.** "I build software that finds where systems quietly go wrong, from a differential fuzzer to the safety layer on a VTOL drone."
   - **B.** "Flight software engineer and final-year robotics student. I build fuzzers, audits and safety layers that catch silent failures."
   - **C.** "I find where software quietly goes wrong: 12 bugs where Polars, pandas, DuckDB and PyArrow disagree, 4 new issues in how local LLM runtimes tokenize, and a safety layer for a VTOL drone." ← **my pick.** It has numbers a recruiter can repeat, and the drone keeps the flight concept honest. It's long, so on mobile it wraps to four lines; A is the short fallback.

Everything else is a stated default in this plan. Approving the plan approves those defaults.

---

## 3. Stack decisions (deviations from the brief's defaults)

| Decision | Choice | Why |
|---|---|---|
| Renderer | **WebGL2 + GLSL** (not WebGPURenderer + TSL) | `@react-three/postprocessing` runs on `postprocessing` 6.x, which only supports `WebGLRenderer`. So do `GPUComputationRenderer` and most of drei's shader helpers. WebGPU would mean dropping the whole post stack, or running two pipelines. WebGL2 also runs identically in Safari and Firefox, which the Phase 8 pass tests. |
| Styling | **CSS Modules + CSS custom properties**, no Tailwind | Colors are a runtime function of altitude (`--sky`, `--ink`, `--plate`, written once per frame). Tokens as CSS variables are the natural fit, and the initial JS budget stays lower. |
| Shaders | GLSL in `.ts` files as `/* glsl */` template strings | No Turbopack loader config; shaders stay type-adjacent and tree-shakeable. |
| Render clock | R3F `frameloop="never"`, advanced from `gsap.ticker` | One clock for Lenis, ScrollTrigger, the DOM CSS vars and WebGL, so scroll and camera can't drift apart by a frame. It also gives one place to sleep when the tab is hidden. |
| Case-study routing | Static `/work/[slug]` pages + `history.pushState` from the carousel | Static export can't use intercepting routes. A direct load of `/work/ghostwatch` renders the home page with that case study open; in-page opens push the URL; Back triggers the genie close. |
| Tests | Vitest for pure modules; Playwright for screenshots, axe a11y smoke and fps probes | The PID controller and the contrast system are math, and they get unit tests. |
| Rapier | Lazy-loaded when the visitor nears WP5 | Its WASM is the biggest single asset (~700 KB gz) and is fetched only when the hangar is close. |

---

## 4. Design tokens

### Palette — altitude drives color

| Token | Hex | Altitude | Use |
|---|---|---|---|
| `--golden` | `#F3A35C` | 0 m | ground, hero sky low |
| `--haze` | `#F6D7C3` | 0–2 km | hero sky high, takeoff |
| `--ozone` | `#5E8BD6` | ~9 km | mid-climb (Work) |
| `--indigo` | `#1B1F4A` | ~35 km | high altitude (Build log) |
| `--space` | `#000000` | 100 km | contact — true black |
| `--ink` | `#15110D` | — | text on light sky (warm near-black) |
| `--paper` | `#F5F1EA` | — | text on dark sky; chart mattes are tuned separately to the charts' background |
| `--nav-red` | `#FF3B30` | — | tiny state only: inactive waypoint marker / "offline" |
| `--nav-green` | `#30D158` | — | tiny state only: active waypoint, "live" PID loop, "Copied" |

**Interpolation:** the sky is a function of altitude in **OKLCH**, taking the hue path from haze (≈50°) to ozone (≈260°) *through magenta*. That's the real twilight band, not the muddy grey you get by interpolating in sRGB.

**AA at every altitude, and how it's guaranteed:**
1. Per frame, text color = whichever of `--ink` / `--paper` has the higher contrast against the current sky color.
2. Between ozone and indigo the sky passes through mid-luminance (relative luminance ≈ 0.18), where the best of ink or paper only reaches ≈ 4.1:1. So docked panels sit on a **plate**: the sky color pushed in OKLab lightness away from the text color, just far enough to reach 4.5:1. It's a quiet tint, not a card.
3. `altitude.contrast.test.ts` sweeps altitude 0 → 1 in 1,000 steps and asserts body text ≥ 4.5:1, large text and the focus ring ≥ 3:1. The build fails if a palette tweak breaks AA.
4. Hero text over the portrait gets a fixed scrim gradient, measured by the same test.

### Typography

**Bricolage Grotesque** (SIL OFL), variable on wght 200–800 · wdth 75–100 · opsz 12–96. Self-hosted, Latin-subset woff2 via `next/font/local`.
- **Why not Saira:** its squared HUD letterforms read as esports and lean into the cockpit cliché. The flight is already the bold thing; the type should be the calm, editorial counterweight.
- **Why Bricolage:** the optical-size axis keeps a 200 px name crisp and the 17 px body legible from **one file**. The width axis is the "throttle": the hero name compresses from wdth 100 to 75 as scroll velocity rises and springs back when the visitor stops.
- One family for display and body (one font request; the voice comes from opsz). Tabular figures (`tnum`) on the altimeter. Sentence case everywhere.

**Scale.** Fluid between a 390 px and a 1440 px viewport; text steps use a ratio of ~1.25.

| Token | Size | Line height | Weight / opsz |
|---|---|---|---|
| `--t-display` | `clamp(4rem, 13vw, 13.5rem)` | 0.88 | 720 / 96, wdth animated |
| `--t-h1` | `clamp(2.5rem, 5vw, 4.5rem)` | 1.0 | 650 / 72 |
| `--t-h2` | `clamp(1.75rem, 3vw, 2.5rem)` | 1.1 | 600 / 40 |
| `--t-h3` | `1.5rem` | 1.2 | 600 / 24 |
| `--t-lead` | `1.3125rem` | 1.45 | 420 / 20 |
| `--t-body` | `1.0625rem` | 1.55 | 400 / 16 |
| `--t-small` | `0.875rem` | 1.45 | 450 / 12 |

Measure: 62ch max. Spacing scale: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 72 · 112 px. Radius: 2 px on controls, 10 px on cards (they're physical objects with a visible edge thickness, not soft blobs).

**Motion tokens:** `--spring-snappy` (stiffness 420, damping 30) for flips and buttons, `--spring-soft` (180/22) for docking, and back-out 1.4 for the genie overshoot. All motion collapses to ≤ 150 ms crossfades under `prefers-reduced-motion`.

---

## 5. Wireframes

### Hero (WP1, 0 m), 1440 × 900

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Skip the flight                                                    ◐ snd │  ← real links, HTML
│                                         ┌───────────────────────────┐ ┃  │
│                                         │  portrait (top layer)     │ ┃  │
│                                         │  ~~ fluid mask ~~ reveals │ ┃0 │ ← altimeter tape
│                                         │  sensor view: depth point │ ┃  │   (right edge,
│                                         │  cloud + Sobel wireframe  │ ┃  │    waypoint bugs)
│  Karanveer                              │                 ✦ drone   │ ┃  │
│  Singh        ← display, wdth = throttle└───────────────────────────┘ ┃  │
│                                                                          │
│  I find where software quietly goes wrong: 12 bugs where Polars, …      │  ← lead, 62ch
│                                                                          │
│  [ GitHub ]   [ LinkedIn ]   [ Copy email ]                             │  ← paint before WebGL
│                                                                          │
│ ════════════════ ground line, golden hour ═══════════════════════════════ │
└──────────────────────────────────────────────────────────────────────────┘
```
Mobile (390): name on top, portrait full-width beneath (touch drag drives the fluid; the ghost cursor wanders when idle), links as full-width stacked buttons, and the altimeter shrinks to a 3 px progress rail with a waypoint sheet on tap.

### Work (WP4, ~9 km)

```
┌──────────────────────────────────────────────────────────────────────────┐
│  Work                                                                ┃   │
│                                                                      ┃9k │
│        ╱▔▔▔▔╲      ┌────────────────┐      ╱▔▔▔▔╲                    ┃   │
│       ▕ card ▏     │ ┌────────────┐ │     ▕ card ▏   ← cylinder:     ┃   │
│  ╱▔▔╲ ▕  -1  ▏     │ │ 4:3 plate  │ │     ▕  +1  ▏ ╱▔▔╲  cards bend +  │
│ ▕ -2 ▏ ╲____╱      │ │ chart matte│ │      ╲____╱ ▕ +2 ▏ chromatic     │
│  ╲__╱              │ └────────────┘ │              ╲__╱  aberration ∝  │
│                    │ framebreaker   │                    velocity      │
│                    │ A differential │                                  │
│                    │ fuzzer that …  │  ← hover/focus: spring flip      │
│                    └────────────────┘     back = stack, role, links    │
│                 [ Previous ]      1 of 8      [ Next ]                   │  ← no dot pager
│                 Drag, scroll or use ← →  (shown once, then gone)         │
└──────────────────────────────────────────────────────────────────────────┘
Enter/click → case study expands from this card's exact rect (clip-path FLIP)
Esc / Close / Back → panel genies back into the slot
```

### Contact (WP7, 100 km, after the hyperspace cut)

```
┌──────────────────────────────────────────────────────────────────────────┐
│                                                                  (black) │
│                                                                          │
│                                                                          │
│   Get in touch                                                           │
│                                                                          │
│   jayden.dev420@gmail.com            [ Copy email ]  → "Copied" ● green  │
│                                                                          │
│   LinkedIn        GitHub        Download resume (quiet)                  │
│                                                                          │
│                                                                          │
│   Built with Claude Code.   Source on GitHub                             │  ← two plain links
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```
A few faint stars and nothing moving. The GPU drops to on-demand rendering here.

---

## 6. File tree

```
portfolio/
├─ CLAUDE.md  PLAN.md  README.md
├─ PORTFOLIO_BRIEF.md            # gitignored by default (local paths, resume file names)
├─ next.config.ts                # output: 'export', images.unoptimized
├─ public/
│  ├─ resume.pdf                 # TODO until found
│  ├─ assets/ me.jpg  me-depth.png  projects/<slug>/*.{avif,webp,png}
│  ├─ fonts/ bricolage-grotesque-latin.woff2 (variable, DOM)  bricolage-600-latin.woff (static, GL text)
│  ├─ buildlog/ <NN>-<phase>-<hash>-<1440|390>.webp
│  └─ og.png                     # rendered from the hero scene
├─ scripts/
│  ├─ .venv/ (gitignored)  make_depth.py
│  ├─ optimize-images.mjs        # sharp → avif/webp, plate mattes
│  ├─ fetch-buildlog.mjs         # GitHub API → src/content/buildlog.json (fallback: committed copy)
│  ├─ shoot.mjs                  # Playwright screenshots 1440×900 + 390×844
│  └─ fps.mjs                    # GPU-backed Chrome, scripted scroll, frame-time probe, CDP throttle
├─ src/
│  ├─ app/ layout.tsx  page.tsx  work/[slug]/page.tsx  sitemap.ts  robots.ts  globals.css
│  ├─ content/ site.ts  experience.ts  projects.ts  stack.ts  buildlog.json
│  ├─ components/                # semantic HTML, works with WebGL off
│  │  ├─ Hero/  Altimeter/  FlightLog/  BuildLog/  Contact/  Preflight/
│  │  ├─ Work/ Carousel.tsx  Card.tsx  CaseStudy.tsx
│  │  ├─ Hangar/ PidPanel.tsx  Sparkline.tsx  PidFallback2D.tsx
│  │  └─ RecruiterMode.tsx  SkipLink.tsx
│  ├─ gl/                        # lazy chunk: everything three.js
│  │  ├─ Stage.tsx  Clock.tsx  Quality.tsx
│  │  ├─ sky/  clouds/  flight/ (spline, camera rig)
│  │  ├─ hero/ fluid.ts  sensorView.ts
│  │  ├─ drone/ geometry.ts  Drone.tsx  dissolve.glsl.ts
│  │  ├─ particles/ sim.glsl.ts  render.glsl.ts  targets.worker.ts  Spine.tsx
│  │  ├─ work/ CardPlanes.tsx  genie.glsl.ts
│  │  ├─ hangar/ World.tsx  Tokens.tsx  PidDrone.tsx
│  │  ├─ hyperspace/  post/
│  └─ lib/ store.ts  scroll.ts  altitude.ts  contrast.ts  pid.ts  quality.ts  flip.ts  waypoints.ts
└─ tests/ altitude.contrast.test.ts  pid.test.ts  waypoints.test.ts  e2e/*.spec.ts
```

---

## 7. Scene graph

```
<body>
  <a SkipLink/>  <RecruiterMode toggle/>
  <main> WP1…WP7 as <section aria-labelledby> (the truth; fully usable alone)
  <Altimeter nav/>
  <div #stage aria-hidden="true" fixed, z-0>                 ← lazy-mounted after first paint
    <Canvas frameloop="never" dpr={tier.dpr} gl={{ antialias:false, powerPreference:'high-performance' }}>
      <Quality/>                      detect-gpu → tier → store (high / mid / low)
      <FlightCamera/>                 CatmullRomCurve3 through waypoint anchors; progress from store
      <Sky/>                          inverted sphere; altitude → OKLCH gradient, sun disc, stars > 25 km
      <Clouds/>                       instanced soft sprites, band 2–12 km, depth-faded
      <HeroLayer/>                    screen quad: portrait · sensor view · fluid-sim mask (unmounted > WP2)
      <Drone/>                        procedural quad; dissolve shader; nav lights; reused in hangar
      <Spine/>                        GPGPU particles: points (flight) / line streaks (hyperspace)
      <CardPlanes/>                   8 cards on a cylinder + one 64×64-segment genie plane
      <Hangar/>                       <Physics paused offscreen>: bounds, stack tokens, PidDrone
      <Post/>                         Bloom · ChromaticAberration(∝ velocity) · RadialBlur (hyperspace only)
    </Canvas>
  </div>
</body>
```
Low tier, reduced motion or recruiter mode: `#stage` is never mounted, and a CSS altitude gradient per section stands in.

---

## 8. Scroll state flow (Lenis → GSAP → store → R3F)

```
wheel / touch / keys
   │
   ▼
Lenis({ autoRaf:false })  ── lenis.on('scroll', ScrollTrigger.update)
   ▲
   │ gsap.ticker.add(t => { lenis.raf(t*1000); root.advance(t); })   gsap.ticker.lagSmoothing(0)
   │
ScrollTrigger: one master trigger over <main> + one per waypoint section
   │ onUpdate → useFlight.setState({ progress, velocity, wp, wpLocal })   ← transient write,
   │                                                                         no React render
   ├──► DOM: gsap.quickSetter writes --sky / --ink / --plate / --throttle on :root
   │         (Altimeter subscribes with a selector on `wp` only → re-renders 7×, not 60×/s)
   └──► R3F: useFrame reads useFlight.getState() → camera.t, sky uniform, spine morph, post strength

visibilitychange(hidden) → gsap.ticker.sleep(); lenis.stop()   (zero GPU while hidden)
```
`waypoints.ts` is the single table mapping each waypoint to its scroll anchor, altitude, spline knot, particle target and sky color. Altitude is piecewise-eased between waypoints, so each section *docks* at its altitude rather than drifting.

| WP | Section | Altitude | Particle shape |
|---|---|---|---|
| 1 | Hero | 0 m | drone surface |
| 2 | Takeoff | 0 → 2 km | dissolve → free curl-noise stream around the camera |
| 3 | Flight log | 3 km | VTOL tilt-rotor silhouette |
| 4 | Work | 9 km | turntable rim under the card cylinder |
| 5 | Hangar | 20 km | settles into the hangar's floor grid and bounds |
| 6 | Build log | 35 km | commit graph: one bead per commit from `buildlog.json` |
| 7 | Contact | 100 km | streak tunnel → a faint, still starfield |

---

## 9. Particle plan

- **Simulation:** `GPUComputationRenderer`, two RGBA32F variables: `position` (xyz plus a per-particle seed) and `velocity` (xyz plus a per-particle dissolve threshold).
  - **High:** 512² = 262,144 particles
  - **Mid:** 256² = 65,536 particles
  - **Low:** none
- **Force model, per particle:**
  `a = k·(mix(targetA, targetB, morph) − p)·(1 − freedom) + curl(p·f, t)·freedom − c·v`
  - k varies ±20% per particle, and arrival is staggered by seed, so shapes assemble organically rather than snapping.
  - `freedom` is 1 in the flight stream and 0 when docked into a shape.
- **Targets:** every shape is a DataTexture the same size as the sim. Texel *i* is particle *i*'s home, and indices are shuffled once, so morphs don't sweep like scanlines. All targets are built in a **Web Worker** (`targets.worker.ts`) and transferred as `Float32Array`, keeping the main thread free during load.
  - **From meshes** (drone, VTOL): `MeshSurfaceSampler` over the merged procedural geometry, area-weighted. For the drone, the w channel stores that point's dissolve threshold. It's computed with the *same* 3D simplex noise the mesh's dissolve shader uses, biased by radius from the hub (`1 − 0.7·r̂ + 0.3·noise`). A particle is released exactly when its surface patch burns away, starting from the rotor tips, so mesh and particles never disagree.
  - **From text** (the build-log commit hash): draw the string in Bricolage on a main-thread canvas (Safari's worker font loading is unreliable), transfer the ImageData to the worker, read alpha, keep pixels with alpha > 0.5, sample with replacement to fill N, and jitter z ±0.02.
  - **Procedural** (turntable rim, hangar grid, commit graph, tunnel): parametric distributions in the worker.
- **Rendering:** `THREE.Points` with size attenuation, additive blending, and depth-write off for the flight stream. Hyperspace switches to `LineSegments`: each particle draws from `pos − vel·stretch` to `pos`, read from the same sim textures, so the streaks *are* the spine, stretched.
- **Budget:** the sim runs at half rate (every other frame, interpolated) on mid tier, and stops entirely while the spine is docked and static.

**Hero fluid sim** (stable fluids: advect → divergence → pressure Jacobi → gradient subtract; ping-pong half-float FBOs):
- **High:** sim 128², dye 512², 20 Jacobi iterations
- **Mid:** sim 64², dye 256², 12 iterations

Splats come from cursor *velocity*, with slow dye dissipation for the ink-in-water feel. The dye density is the reveal mask. The sensor view combines a point grid displaced by `me-depth.png` (cool ozone-to-indigo ramp, near = bright) with a Sobel pass over the portrait for the wireframe edges. The ghost cursor is a Lissajous path with noise.

---

## 10. Work cards: WebGL planes vs CSS 3D

**Choice: WebGL planes for the visuals, with a mirrored layer of real DOM buttons for input and accessibility.**

| | CSS 3D | WebGL planes (chosen) |
|---|---|---|
| Velocity bend + chromatic aberration | Not possible (flat elements; filters are per element and costly) | Vertex bend + shared post pass, almost free |
| Genie close | Needs ~40 cloned DOM strips: heavy and janky | A densely segmented plane in a vertex shader, which is what the brief asks for |
| Crisp text | Native | Troika SDF text, crisp at any scale. Troika reads ttf/otf/woff but not woff2, and it doesn't take variable axes, so GL text uses a **static Bricolage instance** (wght 600, wdth 100, opsz 24, Latin subset, ~25 KB woff). It's cut with fontTools `varLib.instancer` in `scripts/.venv` and counted in the transfer budget |
| Keyboard / screen reader | Native | Must be mirrored ← the cost |

**How a11y stays real.** A DOM `<ul>` of 8 `<button>`s sits in a CSS 3D cylinder driven by the *same* `cylinder(i, θ)` function as the GL planes. It's invisible (opacity 0 but in the tree, so focus works) and handles hit-testing, focus, `aria-roledescription="carousel"` and `aria-label`s. The focus ring is drawn in GL on the matching plane, plus a DOM outline as backup.
- ← / → rotate the cylinder; Enter opens; Esc closes.
- On low tier or in recruiter mode, those same DOM cards become visible and form a horizontal scroll-snap list. Nothing is duplicated.

**Clip-path open (DOM).** The case-study panel animates `clip-path: inset(...)` from the card's exact screen rect to full screen (FLIP). Then `pushState('/work/<slug>')`, focus moves to the panel heading, and focus is trapped inside.

**Genie close.**
1. Panel text fades out over 120 ms.
2. The `#stage` layer lifts above the DOM.
3. A 64×64-segment plane, textured with the panel background and the case study's lead image, warps toward the card slot. The bottom rows arrive first, x pinches with smoothstep, and it overshoots with back-out.
4. The card reappears and focus returns to its button.

Under reduced motion, both open and close become crossfades.

---

## 11. Hangar: PID drone

- `lib/pid.ts` is pure TypeScript and unit-tested: derivative on measurement (no derivative kick), integral clamp (anti-windup), output saturation.
- **Loops:** an altitude PID sets total thrust; roll and pitch PIDs work on attitude error from the body quaternion; yaw is rate damping.
- **Mixer:** X-quad, `T_i = T/4 ± roll ± pitch ± yaw`, clamped to [0, T_max]. Each rotor gets `rigidBody.addForceAtPoint(T_i · bodyUp, rotorWorldPos)` in Rapier's fixed 1/120 s step. Yaw comes from rotor-drag torque.
- **Interaction:** a click calls `applyImpulseAtPoint` at the hit point. The drone tumbles, then recovers.
- **Panel:** Kp / Ki / Kd sliders for the attitude loop (real `<input type="range">` with labels), a live roll-error sparkline (last 5 s, canvas 2D) and a "Reset gains" button. A green nav light shows the loop is closed.
- **On-screen label:** "Simplified attitude controller: altitude and roll/pitch PID with an X-quad mixer. A demo, not flight code."
- **Tokens:** text-labelled rounded slabs for stack items taken only from the brief: Python, TypeScript, ROS 2, ArduPilot, FastAPI, PostgreSQL, DuckDB, Polars, pandas, PyTorch, Flutter, Next.js, Supabase, dbt, Dagster, Docker, GitHub Actions, Hugging Face. Click applies an impulse at the hit point; drag throws.
- **Low tier:** `PidFallback2D` runs the same `pid.ts` as a side-view roll-axis sim on canvas 2D, behind a "Start simulation" button, so the signature piece exists without WebGL.

---

## 12. Build log (WP6) and the per-phase loop

- **Screenshot naming:** a screenshot can't contain the hash of the commit it's part of. So each phase:
  1. Commit the phase code (hash H).
  2. Screenshot that build.
  3. Save as `public/buildlog/<NN>-<phase>-<H>-<w>.webp`.
  4. Commit as `buildlog: phase N screenshots @ H`.
- **Data:** `fetch-buildlog.mjs` runs at prebuild and reads `/repos/jayden-crypto/portfolio/commits` from the GitHub API (unauthenticated, so `GITHUB_TOKEN` is optional). If the API fails, it falls back to the committed `buildlog.json`, because Vercel clones are shallow and `git log` there is incomplete.
- **UI:** a scrubber (a real range input: arrow keys, drag), with phase images wiping into each other and the commit list beside them.
- **fps measurement:** headless Playwright falls back to software GL, so its numbers are meaningless. `fps.mjs` launches *headed* Chrome with GPU (ANGLE/Metal), scrolls through the flight on a script, and reads an in-page frame-time probe (p50, p95, % of frames over 16.7 ms). The Android proxy adds CDP `Emulation.setCPUThrottlingRate(4)`; that throttles CPU only, not GPU, and the report says so.
- **Hardware:** this machine is an **M2**, so reported fps are M2 numbers. The target is p95 ≤ 12 ms at 1440p, leaving headroom for an M1 Air.
- **Lighthouse:** run against `npx serve out`.
- The build → screenshot → commit → push loop **starts in Phase 1.** Phase 0 has no repo yet.

---

## 13. Self-review: generic defaults I caught and changed

| Generic default | Revised to |
|---|---|
| Dot side-nav for sections | **Altimeter tape** modelled on a primary-flight-display altitude tape: scrolling numerals in tabular figures, waypoints as "bugs", the active one marked with a green nav light. It's scroll progress, nav and the altitude story in one instrument |
| Vertical timeline with dots on a line | A **ruled chronology table** (dates · role at org · one sentence) on the grid. Calm; the drama belongs to the flight |
| "Hi, I'm … a passionate …" hero | Name + one specific positioning line with numbers + three real buttons, painted as HTML before any WebGL |
| Grid of rounded cards with drop shadows and a screenshot | Physical cards with visible edge thickness on a turntable, charts matted as printed plates, and a typographic plate (name cropped at the plate edge) for image-less projects. No fake product screenshots |
| A "Project" eyebrow on every card | A kind label **only on DCKM** ("Research paper"), where it carries information. The other seven are all projects, so the label would be noise |
| Fade-up-on-scroll per section | Panels **dock** at their waypoint altitude with a soft spring, as the brief asks |
| Fake progress loader | Preflight shows real checks only (GPU tier, fonts, asset %), ≤ 1.2 s, and is skipped when cached |
| Skills section with logos or percentage bars | Stack as physical text tokens in the hangar; no logos, no bars |
| "Let's build something amazing together!" | "Get in touch", with the email as the largest thing on the screen |
| "Scroll to explore" mouse icon | None. The idle drone and the altimeter reading "0 m" are the invitation |
| Dark-mode toggle | None. Altitude is the theme |

---

## 14. Phase order

As in the brief, Phases 1–9, with these additions to Phase 1:
- scaffold in a temp dir and move it in **without** overwriting CLAUDE.md (create-next-app 16 may emit its own AGENTS.md/CLAUDE.md, which gets merged by hand)
- `.gitignore` also covers `PORTFOLIO_BRIEF.md`, `NOTES.local.md` and the root `/me.jpg`. The brief stays out of the public repo by default because it holds local paths and resume file names. Say so if you'd like it published as part of the build-log story
- contrast and PID unit tests land with their modules

Subagents prototype the fluid sim and the genie shader in isolation before integration (Phases 3 and 5).

**Known risks, settled in the prototypes:**
- **WebGL2 call.** The WebGL2-over-WebGPU decision rests on package metadata (postprocessing 6.x targets `WebGLRenderer`), not on a spike. The Phase 2 canvas setup confirms it.
- **Genie layering.** The stage draws an opaque sky, so lifting it above the DOM would hide the Work heading and the altimeter for ~600 ms. Preferred: no lift. The Work section's DOM is transparent apart from its text, so the genie plane renders in place behind it. The Phase 5 prototype decides.
- **Dev tools.** r3f-perf 7.2.3 (peer fiber ≥ 8, react ≥ 18) and leva 0.10.1 (react ^19) both fit the pinned versions.
- **Rapier WASM** (~700 KB gz) is the largest lazy asset. If first-visit transfer nears 4 MB, the hangar's tokens fall back to a lighter custom rigid-body step (the PID drone keeps Rapier).

---

## 15. TODO list (open from day one)

- [x] `public/resume.pdf`: copied unedited from the version without a phone number (no company name in text or metadata)
- [x] Git author email: the GitHub noreply address, set in this repo's local config only
- [ ] Portrait: `me.jpg` is a placeholder. Swap the file and run `npm run depth`
- [x] Positioning: headline + support line from the user (§0)
- [ ] Ghostwatch, One Mobility, sluice, AOI: no images, so typographic plates
- [ ] One Mobility: no link in the brief
- [ ] sluice: no link and no detail line
- [ ] AOI: no link
- [ ] Bio: drafted from brief facts only (`src/content/site.ts`). Needs your review
- [ ] Card "role" for the flip-card backs: the brief gives a role only for One Mobility and Ghostwatch ("My part"). The others need one or will show the stack only
- [ ] Site URL: set `NEXT_PUBLIC_SITE_URL` once the Vercel domain exists (sitemap, canonical, JSON-LD)
- [ ] Vercel: connecting the GitHub repo in Vercel needs your login. That's a one-time step for you after Phase 1; I won't touch your Vercel account
- [ ] OG image: rendered from the hero scene in Phase 3

### Phase 5 notes
- **Card faces are drawn with Canvas 2D, not troika SDF text.** It uses the page's own loaded font, so there's no second font file or text library, and the faces look exactly like the DOM cards. That matters with ~4 KB of initial-JS budget left.
- **The DOM list is the carousel's stage and its accessibility.** In GL mode it keeps its box (and takes the drag) but paints nothing; its links stay focusable. Arrow keys move focus and the cylinder follows. Without GL, the same list is the scroll-snap layout.
- **Wheel:** trackpad horizontal swipes and shift-wheel rotate the cylinder. A plain vertical wheel keeps scrolling the page: hijacking it on an endless cylinder would trap the visitor.
- **Genie layering:** the genie draws in the WebGL overlay pass, behind the DOM, so the Work heading and controls stay on top while the panel folds. No stage lift needed.
- **Clock bug found and fixed:** `advance()` was given milliseconds since Phase 2. Every simulation ran at its 1/30 s delta clamp (2× speed at 60 fps), and time-driven effects ran 1000× fast; the hero's opening sweep had never actually played. Effects were re-checked at the correct speed.
### Phase 6 notes
- **Rapier directly, not @react-three/rapier.** The playground is in camera space over the stage box; the wrapper assumes physics space = three world space. Using the engine directly is also exactly what the tests run.
- **The controller is proven in physics.** Pure `QuadController` (position hold → attitude PIDs with derivative on measured rate and anti-windup → X-mixer), flown in Rapier in the tests: hover, knock recovery, upside-down and on-its-side recovery, and oscillation when detuned.
- **Turtle mode.** A quad with one-way props can't right itself from its back or side (the lower rotors sit on the pivot). As on real FPV quads, the motors reverse; it's labelled on the page.
- **Tokens never land on the drone** (they spawn on either side of its column) and are smaller on narrow stages, so the drone isn't buried.
- **Transfer:** 839 KB on load; 1.74 MB for the whole flight including Rapier (budget 4 MB).
- **A hydration marker** (`html[data-hydrated]`) replaced a race in the e2e tests (keys pressed before listeners attached).
### Phase 7 notes
- **The jump owns scrolling for 1.2 s**, then cuts cleanly to Contact and moves focus to its heading. Triggers: the Launch button, Contact in the altimeter/palette, or scrolling gradually down out of the Build log. Programmatic scrolls (tests, deep links) never trigger it.
- **No postprocessing library.** Radial blur, chromatic aberration and bloom are one full-screen shader that exists only during the jump; the rest of the time the scene renders straight to screen. Jump frame cost: 1.6 ms p95 (M2).
- **Streaks grow out of the spine**: they're drawn from the spine's own Contact target (the tunnel cylinder it forms on approach), so the particles visibly stretch into the jump.
- **The content steps back during the jump** (opacity), so GL never sits behind readable text.
- **Build log:** continuous scrub with a wipe between phases; the commit list follows the scrub. Commit data is passed from a server component as props, so it lives in the HTML and doesn't grow the JS bundle with every commit.
### Phase 8 notes
- **Lighthouse (production-like server, gzip + caching):** desktop 99 (LCP 0.6–0.7 s, TBT 0–30 ms, CLS 0). Mobile: the current, repeatable figure is 80–81 (LCP 3.0–3.2 s, TBT ~500 ms): the emulated phone has a GPU, so the mid-tier WebGL stage loads, and evaluating three.js and the stage chunk on Lighthouse's 4× throttled CPU makes ~500 ms of long tasks. Earlier runs the same day read 90; the reason for the difference wasn't pinned down. Next lever: split the stage boot into smaller tasks or start it later on mobile. Accessibility, Best Practices and SEO 100 in both.
- **The big fix: tier detection was loading the whole WebGL stage.** One import exported both the detector and the stage, so every visitor (even with no WebGL, or a software renderer) downloaded and evaluated three.js. Detection is now its own chunk; the stage loads only for high/mid. Software renderers (SwiftShader, llvmpipe) get the static low tier. That took desktop from 57 to 99.
- **Portrait:** responsive AVIF/WebP (8.7 KB on phones vs 113 KB JPEG) generated by `npm run depth`; the WebGL portrait reuses the file the browser picked.
- **Font:** trimming unused weight range saves only 5 KB (4%); left as is.
- **Reduced motion:** a complete static site (no stage, list carousel, crossfades, 2D hangar sim, plain go-to-contact); e2e + axe cover it.
- **Browsers:** Chromium and WebKit (Safari's engine) pass the full e2e suite and render every WebGL state. Firefox couldn't be automated: Playwright's Firefox build exits on launch on this macOS version ("Could not find profile folder"), inside and outside the sandbox. Needs a manual check.### Phase 9 notes: night-flight redesign
- **Approved by the user; this overrides two brief defaults.** The golden-hour-first palette becomes a near-black night sky with one ember accent (`#FF5A1F`), and mono instrument labels are now allowed (Geist Mono, uppercase, for waypoint and index labels only). §4's palette table is historical; `src/lib/altitude.ts` is the source of truth.
- **Palette:** dusk `#1C100B` → ember `#130D12` → night `#0C1029` → deep `#05060F` → space `#000000`. Text is paper everywhere, so no plate is needed. The sky's horizon glow is clamped in the shader to `GLOW_CEILING` (`#7A3A1C`), and the contrast test checks text, muted text and the accent against that ceiling.
- **Type roles:** Bricolage condensed (wdth 75, weight 780–800, uppercase) for the name and h2s; Instrument Serif italic in the accent for one word per heading; Geist Mono for labels. The two extra fonts add about 42 KB and aren't preloaded.
- **Hero:** a giant condensed name whose letters lift off one by one as you scroll (`--lift`, written only while the hero is on screen), a mono meta row, and the portrait beside the copy.
- **Work is pinned and scroll-driven.** The section grows tall while the turntable is up; scroll position is the single source of the angle. Buttons, drag, clicks and keys all call `goToWork(i)`, which scrolls to that card. A readout beside the turntable carries the words, so the cards are image-led. Cards that swing behind the readout fade out.
- **HUD:** a 2D canvas tracks points on the formed emblem with brackets and camera-space labels, and labels the drone in the hero. It skips text zones. Text zones are now sticky-aware, so the pinned readout counts as text.
- **Particles take the project images' colours** near Work. Hangar slabs are bolder, and every fourth one is accent.
- **Measured (M2, headless GPU):** full flight p95 1.8 ms; Android proxy 3.5 ms. Lighthouse desktop 99, mobile 80, CLS 0.001. Initial JS is 198.5 KB of 200. The hero meta row is a fixed two-row grid on phones, because the fallback font wrapped it to three lines and cost 0.1 CLS.
- **Panel bleed** is capped at the page gutter. On a 390 px phone it ran 8 px past the edge.
