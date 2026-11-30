# Altitude

The portfolio of Karanveer Singh, flight software engineer. The whole page is one flight: scrolling climbs from golden hour at ground level, through cloud and the stratosphere, to the black of space. Altitude drives the sky, the light, the text color and the altimeter that doubles as navigation.

Everything works as plain, accessible HTML first. The WebGL flight is layered on top and lazy-loaded.

**Built with Claude Code.** The site is built in phases, pair-programming with [Claude Code](https://claude.com/claude-code). The build log section replays that construction from this repo's history.

## Stack

- Next.js (App Router, TypeScript), static export, hosted on Vercel
- GSAP + ScrollTrigger and Lenis on a single clock, zustand for shared state
- three.js, React Three Fiber, drei, postprocessing and Rapier (from Phase 2 on), WebGL2 + GLSL
- Bricolage Grotesque (SIL OFL), self-hosted
- Vitest and Playwright (with axe) for tests and screenshots

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # static export to out/
npm test           # unit tests, including WCAG AA contrast at every altitude
npm run e2e        # Playwright: accessibility, routing, keyboard, recruiter mode
```

**Change the portrait.** Replace `public/assets/me.jpg`, then run `npm run depth`. It regenerates the depth map for the hero's sensor view, and no code changes are needed. It needs a one-time Python setup:

```bash
python3 -m venv scripts/.venv
scripts/.venv/bin/pip install torch transformers pillow
```

**Project images.** `npm run images` converts the screenshots in `assets-src/projects/` into AVIF/WebP card plates and case-study figures.
