// Performance budget check against out/ (run after `npm run build`).
//  - Initial JS (scripts in index.html, excluding noModule legacy polyfills) < 200 KB gzipped
//  - three.js must not be in the initial set
// Prints the lazy chunks too, so growth is visible phase to phase.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

const BUDGET_KB = 200;
const html = await readFile("out/index.html", "utf8");
const tags = [...html.matchAll(/<script([^>]*)src="([^"]+)"([^>]*)>/g)];
let initial = 0;
let failed = false;
const initialFiles = new Set();
for (const [, pre, src, post] of tags) {
  if (/nomodule/i.test(pre + post)) continue;
  const buf = await readFile(path.join("out", src));
  initial += gzipSync(buf).length;
  initialFiles.add(path.basename(src));
  if (buf.includes("WebGLRenderer")) {
    console.error(`✗ three.js found in initial chunk ${src}`);
    failed = true;
  }
}
const kb = initial / 1024;
console.log(`${kb <= BUDGET_KB ? "✓" : "✗"} initial JS ${kb.toFixed(1)} KB gz (budget ${BUDGET_KB} KB)`);
if (kb > BUDGET_KB) failed = true;

const dir = "out/_next/static/chunks";
const lazy = [];
for (const f of await readdir(dir)) {
  if (!f.endsWith(".js") || initialFiles.has(f)) continue;
  const buf = await readFile(path.join(dir, f));
  const gz = gzipSync(buf).length / 1024;
  if (gz > 8) lazy.push([f, gz, buf.includes("WebGLRenderer") ? "three.js" : ""]);
}
lazy.sort((a, b) => b[1] - a[1]);
for (const [f, gz, note] of lazy) console.log(`  lazy ${gz.toFixed(1).padStart(6)} KB  ${f} ${note}`);
process.exit(failed ? 1 : 0);
