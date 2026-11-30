// Snapshot of the open case study, as the genie's texture. A small renderer for what the panel actually
// contains (paper ground, text blocks, images, rules), drawn at their current on-screen rects with their
// computed fonts and colours. Not a general DOM rasteriser; it only has to look right for ~0.7 s while it folds.

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function snapshotPanel(panel: HTMLElement, scale: number) {
  const W = innerWidth, H = innerHeight;
  const c = document.createElement("canvas");
  c.width = Math.round(W * scale);
  c.height = Math.round(H * scale);
  const ctx = c.getContext("2d")!;
  ctx.scale(scale, scale);
  const panelStyle = getComputedStyle(panel);
  ctx.fillStyle = panelStyle.backgroundColor || "#F5F1EA";
  ctx.fillRect(0, 0, W, H);

  const onScreen = (r: DOMRect) => r.bottom > 0 && r.top < H && r.width > 0 && r.height > 0;

  // Rules (the header's bottom border).
  panel.querySelectorAll<HTMLElement>("header").forEach((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const bw = parseFloat(cs.borderBottomWidth);
    if (bw > 0 && onScreen(r)) {
      ctx.fillStyle = cs.borderBottomColor;
      ctx.fillRect(r.left, r.bottom - bw, r.width, bw);
    }
  });

  // Images.
  panel.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    const r = img.getBoundingClientRect();
    if (!onScreen(r) || !img.complete || img.naturalWidth === 0) return;
    try {
      ctx.drawImage(img, r.left, r.top, r.width, r.height);
    } catch {
      /* not decodable yet: leave the paper showing */
    }
  });

  // Text blocks: leaves only (an element whose own children aren't also drawn).
  const sel = "h2, p, dt, li, figcaption, .btn, button";
  panel.querySelectorAll<HTMLElement>(sel).forEach((el) => {
    if (el.querySelector(sel)) return;
    const r = el.getBoundingClientRect();
    if (!onScreen(r)) return;
    const cs = getComputedStyle(el);
    const isButton = el.matches(".btn, button");
    if (isButton) {
      const bg = cs.backgroundColor;
      if (bg && !bg.endsWith(", 0)") && bg !== "transparent") {
        ctx.fillStyle = bg;
        ctx.fillRect(r.left, r.top, r.width, r.height);
      }
      const bw = parseFloat(cs.borderTopWidth);
      if (bw > 0) {
        ctx.strokeStyle = cs.borderTopColor;
        ctx.lineWidth = bw;
        ctx.strokeRect(r.left + bw / 2, r.top + bw / 2, r.width - bw, r.height - bw);
      }
    }
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    ctx.fillStyle = cs.color;
    ctx.textBaseline = "alphabetic";
    const size = parseFloat(cs.fontSize);
    const lh = cs.lineHeight === "normal" ? size * 1.2 : parseFloat(cs.lineHeight);
    const padL = parseFloat(cs.paddingLeft), padT = parseFloat(cs.paddingTop);
    const lines = wrapLines(ctx, el.textContent ?? "", r.width - padL - parseFloat(cs.paddingRight) + 1);
    const ascent = size * 0.78 + (lh - size) / 2;
    lines.forEach((l, i) => {
      const y = r.top + padT + i * lh + ascent;
      if (y < H + lh) ctx.fillText(l, r.left + padL, y);
    });
  });
  return c;
}
