// Renders the Open Graph image from the live hero scene: portrait mid-reveal, name and headline.
//   npm run build && npm run og   → public/og.jpg (1200×630)
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { serve } from "./serve.mjs";

const server = await serve(4177);
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
await page.goto("http://localhost:4177/?tier=high", { waitUntil: "networkidle" });
// Chrome that only makes sense on the live page.
await page.addStyleTag({ content: `[class*="topbar"], nav[aria-label="Waypoints"], ul[aria-label="Contact links"] { display: none !important; }` });
await page.waitForSelector("#hero-portrait[data-gl]", { timeout: 15000 });
await page.waitForTimeout(2300); // mid opening sweep: the reveal at its most legible
const png = await page.screenshot();
await sharp(png).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toFile("public/og.jpg");
await browser.close();
server.close();
console.log("wrote public/og.jpg");
