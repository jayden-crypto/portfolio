// Web versions of the portrait: public/assets/me-{480,800,1200}.{avif,webp}. Run by `npm run depth` (so a
// new photo needs no code changes) and by prebuild when public/assets/me.jpg is newer than its variants.
import sharp from "sharp";
import { stat } from "node:fs/promises";

const SRC = "public/assets/me.jpg";
const WIDTHS = [480, 800, 1200];
const force = process.argv.includes("--force");

const srcTime = (await stat(SRC)).mtimeMs;
const stale = async (f) => force || !(await stat(f).catch(() => null)) || (await stat(f)).mtimeMs < srcTime;

const meta = await sharp(SRC).metadata();
let made = 0;
for (const w of WIDTHS) {
  const width = Math.min(w, meta.width);
  for (const [ext, opts] of [["avif", { quality: 55, effort: 6 }], ["webp", { quality: 78 }]]) {
    const out = `public/assets/me-${w}.${ext}`;
    if (!(await stale(out))) continue;
    await sharp(SRC).resize(width)[ext](opts).toFile(out);
    made++;
  }
}
console.log(made ? `portrait: wrote ${made} variants` : "portrait: up to date");
