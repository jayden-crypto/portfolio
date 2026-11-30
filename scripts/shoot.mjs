// Screenshots of the built site at 1440×900 and 390×844.
//
//   npm run shoot                         → review shots into .shots/ (gitignored), full-page + per-section
//   npm run shoot -- --phase 1 --name "Skeleton and content"
//                                         → also writes the build-log frames for the current HEAD commit:
//                                           public/buildlog/<NN>-<slug>-<hash>-<w>.webp + manifest entry
//
// Fails if the page logs console errors. Requires `npm run build` first.
import { chromium } from "@playwright/test";
import { execSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { serve } from "./serve.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const PORT = 4173;
const BASE = `http://localhost:${PORT}`;
const VIEWPORTS = [
  { w: 1440, h: 900 },
  { w: 390, h: 844 },
];
// Waypoints, plus two mid-climb frames: inside the cloud band and the indigo transition.
const SECTIONS = ["ground", "takeoff", "flight-log", "clouds@0.5", "work", "hangar", "build-log", "contact"];

const server = await serve(PORT);
// GPU-backed (Metal via ANGLE) so the WebGL stage renders as it does for visitors.
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const errors = [];
await mkdir(".shots", { recursive: true });

const frames = {};
for (const vp of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1 });
  page.on("console", (m) => m.type() === "error" && errors.push(`[${vp.w}] ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`[${vp.w}] ${e.message}`));
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector(".stage[data-ready]", { timeout: 15000 }).catch(() => console.warn(`[${vp.w}] no WebGL stage`));
  await page.waitForTimeout(1000); // stage fade-in
  frames[vp.w] = await page.screenshot();
  await writeFile(`.shots/${vp.w}-00-first-view.png`, frames[vp.w]);

  for (const [i, id] of SECTIONS.entries()) {
    await page.evaluate((id) => {
      // "clouds@0.5": halfway between flight-log and work.
      if (id.startsWith("clouds@")) {
        const a = document.getElementById("flight-log").offsetTop, b = document.getElementById("work").offsetTop;
        window.scrollTo(0, a + (b - a) * Number(id.split("@")[1]));
      } else window.scrollTo(0, document.getElementById(id).offsetTop);
    }, id);
    await page.waitForTimeout(1200); // let Lenis settle and the sky update
    await page.screenshot({ path: `.shots/${vp.w}-${String(i + 1).padStart(2, "0")}-${id.replace("@", "-")}.png` });
  }

  // Case study overlay.
  await page.goto(BASE + "/work/framebreaker", { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `.shots/${vp.w}-90-case-study.png` });

  // Recruiter mode.
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Skip the flight" }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `.shots/${vp.w}-91-recruiter.png`, fullPage: true });
  await page.close();
}

if (args.phase) {
  const hash = execSync("git rev-parse --short=7 HEAD").toString().trim();
  const n = String(args.phase).padStart(2, "0");
  const name = args.name ?? `Phase ${args.phase}`;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  await mkdir("public/buildlog", { recursive: true });
  const src = {};
  for (const vp of VIEWPORTS) {
    const file = `public/buildlog/${n}-${slug}-${hash}-${vp.w}.webp`;
    await sharp(frames[vp.w]).webp({ quality: 78 }).toFile(file);
    src[vp.w] = file.replace(/^public/, "");
  }
  const manifestPath = "src/content/buildlog-shots.json";
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")).filter((s) => s.phase !== Number(args.phase));
  manifest.push({ phase: Number(args.phase), name, hash, src });
  manifest.sort((a, b) => a.phase - b.phase);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`build log: phase ${args.phase} @ ${hash}`);
}

await browser.close();
server.close();

if (errors.length) {
  console.error("Console errors:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("screenshots in .shots/ — no console errors");
