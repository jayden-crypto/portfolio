// Minimal static server for out/ (mirrors Vercel's clean URLs: /work/x → /work/x.html).
// `prod: true` also mirrors Vercel's delivery: gzip for text, immutable caching for hashed /_next/static.
import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve("out");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".avif": "image/avif", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".woff": "font/woff", ".pdf": "application/pdf", ".txt": "text/plain", ".xml": "application/xml", ".ico": "image/x-icon",
};

async function resolve(urlPath) {
  const p = path.join(ROOT, decodeURIComponent(urlPath.split("?")[0]));
  if (!p.startsWith(ROOT)) return null;
  for (const c of [p, `${p}.html`, path.join(p, "index.html")]) {
    try { if ((await stat(c)).isFile()) return c; } catch {}
  }
  return null;
}

export function serve(port = 4173, { prod = false } = {}) {
  const server = createServer(async (req, res) => {
    const file = await resolve(req.url ?? "/");
    if (!file) {
      const nf = await readFile(path.join(ROOT, "404.html")).catch(() => "Not found");
      res.writeHead(404, { "content-type": TYPES[".html"] }).end(nf);
      return;
    }
    const type = TYPES[path.extname(file)] ?? "application/octet-stream";
    let body = await readFile(file);
    const headers = { "content-type": type };
    if (prod) {
      if (/text|javascript|json|xml|svg/.test(type) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
        body = gzipSync(body);
        headers["content-encoding"] = "gzip";
      }
      headers["cache-control"] = req.url?.startsWith("/_next/static/") ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate";
    }
    res.writeHead(200, headers);
    res.end(body);
  });
  return new Promise((ok) => server.listen(port, () => ok(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.argv[2] ?? 4173);
  const prod = process.argv.includes("--prod");
  await serve(port, { prod });
  console.log(`serving out/ on http://localhost:${port}${prod ? " (gzip + cache headers)" : ""}`);
}
