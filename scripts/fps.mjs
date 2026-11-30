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

  // Fly the whole page: steady wheel input, then let Lenis settle.
  await page.mouse.move(run.viewport.width / 2, run.viewport.height / 2);
  await page.evaluate(() => { if (window.__frameCost) window.__frameCost.length = 0; });
  const t0 = Date.now();
  // Keep wheeling until the bottom: Lenis eases, so a fixed step count undershoots.
  for (let i = 0; i < 4000; i++) {
    await page.mouse.wheel(0, 90);
    await page.waitForTimeout(16);
    if (i % 20 === 0 && (await page.evaluate(() => scrollY >= document.documentElement.scrollHeight - innerHeight - 2))) break;
  }
  await page.waitForTimeout(1500);
  const seconds = (Date.now() - t0) / 1000;
  const cost = (await page.evaluate(() => window.__frameCost ?? [])).slice().sort((a, b) => a - b);
  const reached = await page.evaluate(() => Math.round(scrollY / (document.documentElement.scrollHeight - innerHeight) * 100));
  results.push({
    run: run.name,
    renderer: renderer.replace(/^ANGLE \((.*)\)$/, "$1").replace(", Unspecified Version", ""),
    tier: stage?.tier ?? "none",
    dpr: stage?.dpr ?? "-",
    frames: cost.length,
    "p50 cost": cost.length ? pct(cost, 0.5).toFixed(2) + " ms" : "-",
    "p95 cost": cost.length ? pct(cost, 0.95).toFixed(2) + " ms" : "-",
    "p99 cost": cost.length ? pct(cost, 0.99).toFixed(2) + " ms" : "-",
    "> 16.7 ms": cost.length ? ((cost.filter((c) => c > 16.7).length / cost.length) * 100).toFixed(1) + "%" : "-",
    "fps ceiling (p95)": cost.length ? Math.floor(1000 / pct(cost, 0.95)) : "-",
    flown: `${reached}% in ${seconds.toFixed(0)} s`,
  });
  await ctx.close();
}

await browser.close();
server.close();
console.table(results);
if (results.some((r) => /swiftshader|software|llvmpipe/i.test(r.renderer))) {
  console.warn("Software renderer detected — these numbers are not GPU numbers. Re-run with --headed.");
  process.exitCode = 2;
}
