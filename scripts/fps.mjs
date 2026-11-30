// Frame-time probe on a real GPU.
//
//   npm run build && npm run fps            → desktop run (1440×900 @2x, detected tier)
//   npm run fps -- --headed                 → show the window (if headless reports a software renderer)
//
// Launches Playwright's Chromium with GPU flags and checks the WebGL renderer string (software renderers
// such as SwiftShader make the numbers meaningless). Headless has no vsync, so rAF intervals say nothing;
// instead the page runs with ?probe, which times every rendered frame including the GPU finishing
// (gl.finish()). That frame *cost* is what has to fit in 16.7 ms for 60 fps. The whole page is flown with
// scripted wheel input.
// The second run approximates a mid-range Android: 390×844, mid tier, 4× CPU throttle (CPU only — the
// GPU is not throttled, so treat it as a CPU-side check).
import { chromium } from "@playwright/test";
import { serve } from "./serve.mjs";

const headed = process.argv.includes("--headed");
const PORT = 4175;
const server = await serve(PORT);

const RUNS = [
  { name: "desktop 1440×900 @2x", viewport: { width: 1440, height: 900 }, dpr: 2, query: "?probe", cpu: 1 },
  { name: "android proxy 390×844 @2.6x, mid, 4× CPU", viewport: { width: 390, height: 844 }, dpr: 2.6, query: "?probe&tier=mid", cpu: 4 },
];

const browser = await chromium.launch({
  headless: !headed,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"],
});

const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
const results = [];

for (const run of RUNS) {
  const ctx = await browser.newContext({ viewport: run.viewport, deviceScaleFactor: run.dpr });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const w = window;
    w.__frames = [];
    w.__recording = false;
    const loop = (t) => {
      if (w.__recording) w.__frames.push(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  await page.goto(`http://localhost:${PORT}/${run.query}`, { waitUntil: "networkidle" });
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  await page.waitForSelector(".stage[data-ready]", { timeout: 15000 }).catch(() => null);
  const stage = await page.evaluate(() => window.__stage ?? null);
  if (run.cpu > 1) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: run.cpu });
  }

  // Each probe sample is { gl, dom }: GL = advance() + finish(); DOM = the style/layout flush that the frame's
  // CSS-variable writes cause, forced right after so it's measured instead of hidden in the browser's pipeline.
  const take = async () => {
    const raw = await page.evaluate(() => (window.__frameCost ?? []).splice(0));
    const sort = (a) => a.slice().sort((x, y) => x - y);
    return { gl: sort(raw.map((r) => r.gl)), dom: sort(raw.map((r) => r.dom)), style: sort(raw.map((r) => r.style)), layout: sort(raw.map((r) => r.layout)), total: sort(raw.map((r) => r.gl + r.dom)) };
  };
  const row = (label, all, note) => ({
    run: `${run.name}: ${label}`,
    renderer: renderer.replace(/^ANGLE \((.*)\)$/, "$1").replace(", Unspecified Version", ""),
    tier: stage?.tier ?? "none",
    dpr: stage?.dpr ?? "-",
    frames: all.total.length,
    "GL p95": all.gl.length ? pct(all.gl, 0.95).toFixed(2) + " ms" : "-",
    "DOM p95": all.dom.length ? pct(all.dom, 0.95).toFixed(2) + " ms" : "-",
    "style p95": all.style.length ? pct(all.style, 0.95).toFixed(2) + " ms" : "-",
    "layout p95": all.layout.length ? pct(all.layout, 0.95).toFixed(2) + " ms" : "-",
    "total p50": all.total.length ? pct(all.total, 0.5).toFixed(2) + " ms" : "-",
    "total p95": all.total.length ? pct(all.total, 0.95).toFixed(2) + " ms" : "-",
    "> 16.7 ms": all.total.length ? ((all.total.filter((c) => c > 16.7).length / all.total.length) * 100).toFixed(1) + "%" : "-",
    note,
  });

  // 1) Hero: sweep the pointer across the portrait for ~4 s while the fluid sim runs.
  const fig = await page.locator("#hero-portrait").boundingBox();
  if (fig && fig.y < run.viewport.height) {
    await take();
    for (let i = 0; i < 240; i++) {
      const t = i / 30;
      await page.mouse.move(fig.x + fig.width * (0.5 + 0.4 * Math.sin(t * 2.1)), fig.y + Math.min(fig.height, run.viewport.height - fig.y) * (0.5 + 0.4 * Math.sin(t * 1.3)));
      await page.waitForTimeout(16);
    }
    results.push(row("hero, fluid active", await take(), "pointer sweeps"));
  }

  // 2) Work: scroll to the carousel and spin it with drags (bend + chromatic aberration + springs).
  if (await page.evaluate(() => { const w = document.getElementById("work"); if (w) window.scrollTo(0, w.offsetTop); return !!w; })) {
    const ready = await page.waitForFunction(() => document.getElementById("work-cards")?.hasAttribute("data-gl"), null, { timeout: 8000 }).then(() => true, () => false);
    const box = ready ? await page.locator("#work-cards").boundingBox() : null;
    if (box) {
      await page.waitForTimeout(800);
      await take();
      const cy = box.y + box.height / 2;
      for (let k = 0; k < 4; k++) {
        await page.mouse.move(box.x + box.width * 0.8, cy);
        await page.mouse.down();
        for (let i = 0; i <= 10; i++) { await page.mouse.move(box.x + box.width * (0.8 - i * 0.06), cy); await page.waitForTimeout(16); }
        await page.mouse.up();
        await page.waitForTimeout(700);
      }
      results.push(row("work carousel, spinning", await take(), "4 flicks"));
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1200);
  }

  // 3) Hangar: Rapier + the PID drone, with knocks and flicks while it recovers.
  if (await page.evaluate(() => { const h = document.getElementById("hangar"); if (h) window.scrollTo(0, h.offsetTop + 120); return !!h; })) {
    const ready = await page.waitForFunction(() => document.getElementById("hangar")?.hasAttribute("data-gl"), null, { timeout: 20000 }).then(() => true, () => false);
    const box = ready ? await page.locator("#hangar-stage").boundingBox() : null;
    if (box) {
      await page.waitForTimeout(2500); // tokens settle
      await take();
      for (let k = 0; k < 4; k++) {
        await page.mouse.click(box.x + box.width * (0.3 + 0.13 * k), box.y + box.height * 0.6);
        await page.waitForTimeout(900);
      }
      results.push(row("hangar, physics + PID", await take(), "4 clicks"));
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1200);
  }

  // 4) Hyperspace: Launch from the Build log (streaks + FOV ramp + the post pass).
  if (await page.evaluate(() => { const b = document.getElementById("build-log"); if (b) window.scrollTo(0, b.offsetTop); return !!b; })) {
    await page.waitForTimeout(1500);
    const btn = page.getByRole("button", { name: "Launch to contact" });
    if (await btn.count()) {
      await take();
      await btn.click();
      await page.waitForTimeout(1400);
      results.push(row("hyperspace jump", await take(), "1.2 s"));
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1200);
  }

  // 2) Fly the whole page: steady wheel input, then let Lenis settle.
  await page.mouse.move(run.viewport.width / 2, run.viewport.height / 2);
  await take();
  const t0 = Date.now();
  // Keep wheeling until the bottom: Lenis eases, so a fixed step count undershoots.
  for (let i = 0; i < 4000; i++) {
    await page.mouse.wheel(0, 90);
    await page.waitForTimeout(16);
    if (i % 20 === 0 && (await page.evaluate(() => scrollY >= document.documentElement.scrollHeight - innerHeight - 2))) break;
  }
  await page.waitForTimeout(1500);
  const seconds = (Date.now() - t0) / 1000;
  const reached = await page.evaluate(() => Math.round(scrollY / (document.documentElement.scrollHeight - innerHeight) * 100));
  results.push(row("full flight", await take(), `${reached}% in ${seconds.toFixed(0)} s`));
  await ctx.close();
}

await browser.close();
server.close();
console.table(results);
if (results.some((r) => /swiftshader|software|llvmpipe/i.test(r.renderer))) {
  console.warn("Software renderer detected — these numbers are not GPU numbers. Re-run with --headed.");
  process.exitCode = 2;
}
