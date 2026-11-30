// Project screenshots → web formats.
// Source: assets-src/projects/<slug>/*.png (copies; originals live outside the repo and are never touched).
// Output: public/assets/projects/<slug>/<name>-plate.{avif,webp}  (720×540, chart matted on its own background)
//         public/assets/projects/<slug>/<name>-full.{avif,webp}   (≤1600 wide, case study)
// Manifest: src/content/images.json
import sharp from "sharp";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const SRC = "assets-src/projects";
const OUT = "public/assets/projects";
const PLATE = { w: 720, h: 540, pad: 0.06 };
const FULL_MAX = 1600;

// Which images ship, and which one is the card plate. Excluded images stay in assets-src only.
export const USE = {
  framebreaker: { plate: "bugs-by-library", gallery: ["bugs-by-library", "pipeline", "polars-bug-repro"] },
  sametokens: { plate: "ollama-token-inflation", gallery: ["translation-changed", "ollama-token-inflation", "mismatch-rates"] },
  typeone: { plate: "false-losers", gallery: ["false-losers", "relative-lift-coverage"] },
  dckm: { plate: "segmentation-kvasir", gallery: ["segmentation-kvasir", "pipeline"] },
};

async function cornerColor(file) {
  const { data } = await sharp(file).extract({ left: 4, top: 4, width: 1, height: 1 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { r: data[0], g: data[1], b: data[2] };
}

// DCKM card: the "Vanilla K-Means" and "DCKM (Ours)" column headers plus the middle row
// (Dice 0.706 vs 0.827), so it reads as a result at card size. Coordinates are in the original figure.
async function dckmCardSource(file) {
  const X = 1046, W = 2092 - X, HEAD = 48, ROW_TOP = 552, ROW_H = 464, GAP = 10;
  const header = await sharp(file).extract({ left: X, top: 0, width: W, height: HEAD }).toBuffer();
  const row = await sharp(file).extract({ left: X, top: ROW_TOP, width: W, height: ROW_H }).toBuffer();
  return sharp({ create: { width: W, height: HEAD + GAP + ROW_H, channels: 3, background: "#ffffff" } })
    .composite([{ input: header, top: 0, left: 0 }, { input: row, top: HEAD + GAP, left: 0 }])
    .png()
    .toBuffer();
}

async function plate(input, bg) {
  const innerW = Math.round(PLATE.w * (1 - PLATE.pad * 2));
  const innerH = Math.round(PLATE.h * (1 - PLATE.pad * 2));
  const fitted = await sharp(input).resize(innerW, innerH, { fit: "inside", withoutEnlargement: false }).toBuffer();
  return sharp({ create: { width: PLATE.w, height: PLATE.h, channels: 3, background: bg } })
    .composite([{ input: fitted, gravity: "centre" }]);
}

const manifest = {};
for (const slug of await readdir(SRC)) {
  const use = USE[slug];
  if (!use) { console.warn(`skip: no USE entry for ${slug}`); continue; }
  await mkdir(path.join(OUT, slug), { recursive: true });
  manifest[slug] = { plate: null, gallery: [] };

  const plateSrc = path.join(SRC, slug, `${use.plate}.png`);
  const bg = await cornerColor(plateSrc);
  const plateInput = slug === "dckm" ? await dckmCardSource(plateSrc) : plateSrc;
  const p = await plate(plateInput, bg);
  const pBuf = await p.png().toBuffer();
  await sharp(pBuf).avif({ quality: 62, effort: 6 }).toFile(path.join(OUT, slug, `${use.plate}-plate.avif`));
  await sharp(pBuf).webp({ quality: 82 }).toFile(path.join(OUT, slug, `${use.plate}-plate.webp`));
  manifest[slug].plate = { name: use.plate, w: PLATE.w, h: PLATE.h, bg: `rgb(${bg.r} ${bg.g} ${bg.b})` };

  for (const name of use.gallery) {
    const f = path.join(SRC, slug, `${name}.png`);
    const meta = await sharp(f).metadata();
    const w = Math.min(meta.width, FULL_MAX);
    const h = Math.round((meta.height * w) / meta.width);
    const r = sharp(f).resize(w);
    await r.clone().avif({ quality: 60, effort: 6 }).toFile(path.join(OUT, slug, `${name}-full.avif`));
    await r.clone().webp({ quality: 82 }).toFile(path.join(OUT, slug, `${name}-full.webp`));
    manifest[slug].gallery.push({ name, w, h });
  }
  console.log(`${slug}: plate + ${use.gallery.length} images`);
}
await writeFile("src/content/images.json", JSON.stringify(manifest, null, 2) + "\n");
