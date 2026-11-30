// Microbenchmark: cost of one custom-property write + style flush, per variable and per target element.
//   npm run build && node scripts/restyle-bench.mjs
import { chromium } from "@playwright/test";
import { serve } from "./serve.mjs";

const server = await serve(4178);
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:4178/", { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
const out = await page.evaluate(() => {
  const root = document.documentElement;
  const bench = (target, name, n = 60) => {
    const t = [];
    for (let i = 0; i < n; i++) {
      target.style.setProperty(name, `#${(0x100000 + ((i * 7919) % 0xefffff)).toString(16)}`);
      const t0 = performance.now();
      void getComputedStyle(document.body).color;
      t.push(performance.now() - t0);
    }
    t.sort((a, b) => a - b);
    return +t[t.length >> 1].toFixed(2);
  };
  return {
    elements: document.querySelectorAll("*").length,
    "root --zzz (unused)": bench(root, "--zzz"),
    "root --sky": bench(root, "--sky"),
    "root --text-2": bench(root, "--text-2"),
    "root --plate": bench(root, "--plate"),
    "shell --zzz": bench(document.getElementById("shell"), "--zzz"),
  };
});
console.log(out);
await browser.close();
server.close();
