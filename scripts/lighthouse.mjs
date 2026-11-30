// Lighthouse, desktop and mobile, against out/ served like production (gzip + cache headers).
//   npm run build && npm run lighthouse
// Uses Lighthouse's default headless Chrome (no GPU → the site's low tier), which is also what a visitor
// with a software renderer gets. Pass --gpu to measure the WebGL path on this machine's GPU instead.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { serve } from "./serve.mjs";

const gpu = process.argv.includes("--gpu");
const PORT = 4195;
const server = await serve(PORT, { prod: true });
const dir = path.resolve("node_modules/.cache/lighthouse"); // git-ignored; reports kept for inspection
mkdirSync(dir, { recursive: true });
const flags = `--headless=new${gpu ? " --use-angle=metal --enable-gpu --ignore-gpu-blocklist" : ""}`;
let failed = false;
for (const mode of ["desktop", "mobile"]) {
  const out = path.join(dir, `${mode}.json`);
  // Async: the static server runs in this process and must keep answering while Lighthouse loads pages.
  await promisify(execFile)("npx", ["--yes", "lighthouse@12", `http://localhost:${PORT}/`, ...(mode === "desktop" ? ["--preset=desktop"] : []), "--quiet", `--chrome-flags=${flags}`, "--output=json", `--output-path=${out}`, "--only-categories=performance,accessibility,best-practices,seo"], { maxBuffer: 64 * 1024 * 1024 });
  const r = JSON.parse(readFileSync(out, "utf8"));
  const sc = Object.fromEntries(Object.entries(r.categories).map(([k, v]) => [k, Math.round(v.score * 100)]));
  const a = r.audits;
  console.log(`${mode.padEnd(8)} perf ${sc.performance}  a11y ${sc.accessibility}  best ${sc["best-practices"]}  seo ${sc.seo}  | LCP ${a["largest-contentful-paint"].displayValue}  TBT ${a["total-blocking-time"].displayValue}  CLS ${a["cumulative-layout-shift"].displayValue}`);
  // The brief's bar: desktop performance ≥ 90 and accessibility 100.
  if (mode === "desktop" && (sc.performance < 90 || sc.accessibility < 100)) failed = true;
}
server.close();
process.exit(failed ? 1 : 0);
