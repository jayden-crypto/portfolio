// Card faces for the WebGL cylinder, drawn with Canvas 2D in the page's own (already loaded) font.
// Front: the 4:3 plate, the name, the one-line outcome. Back: the stack, my role, where the link goes.
// Mirrors the DOM card's design: paper stock, ink text, a visible edge.
import type { Project } from "@/content/projects";

export const CARD_W = 420;
export const CARD_H = 520;
const PAD = 10;
const INK = "#15110D", PAPER = "#F2EEE6", MUTED = "#B9B1A8", KIND = "#FF5A1F", EDGE = "#2A2420", STOCK = "#141010";

const images = new Map<string, Promise<HTMLImageElement | null>>();
function image(src: string) {
  let p = images.get(src);
  if (!p) {
    p = new Promise((ok) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => ok(img);
      img.onerror = () => ok(null);
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Greedy word wrap. Returns the lines actually drawn (stops at maxLines, ellipsising the last). */
function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number, maxLines: number) {
  const words = text.split(/\s+/);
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
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxW && last.includes(" ")) last = last.slice(0, last.lastIndexOf(" "));
    lines[maxLines - 1] = `${last}…`;
  }
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
  return lines.length;
}

function canvas(scale: number) {
  const c = document.createElement("canvas");
  c.width = Math.round(CARD_W * scale);
  c.height = Math.round(CARD_H * scale);
  const ctx = c.getContext("2d")!;
  ctx.scale(scale, scale);
  return { c, ctx };
}

/** The page's mono family (read once from the CSS variable), for instrument labels on the faces. */
const MONO = typeof document !== "undefined" ? `${getComputedStyle(document.documentElement).getPropertyValue("--font-mono") || "monospace"}, monospace` : "monospace";

function stock(ctx: CanvasRenderingContext2D, fill: string) {
  // The card's visible edge: three stacked strokes at the bottom, like the DOM card's box-shadow.
  ctx.fillStyle = EDGE;
  roundRect(ctx, 0, 3, CARD_W, CARD_H - 3, 10);
  ctx.fill();
  ctx.fillStyle = fill;
  roundRect(ctx, 0, 0, CARD_W, CARD_H - 3, 10);
  ctx.fill();
}

/** Front: image-dominant. The plate, then the index and the name; the words live in the readout beside it. */
export async function drawFront(p: Project, family: string, scale: number, index = 0, total = 8) {
  const { c, ctx } = canvas(scale);
  stock(ctx, STOCK);
  const plateW = CARD_W - PAD * 2, plateH = (plateW * 3) / 4;
  ctx.save();
  roundRect(ctx, PAD, PAD, plateW, plateH, 6);
  ctx.clip();
  if (p.plate) {
    const img = await image(`${p.plate.src}.webp`);
    ctx.fillStyle = p.plate.bg;
    ctx.fillRect(PAD, PAD, plateW, plateH);
    if (img) ctx.drawImage(img, PAD, PAD, plateW, plateH);
  } else {
    // Typographic plate: the name cropped at the edge in ember on black, the first four stack items.
    ctx.fillStyle = "#0B0807";
    ctx.fillRect(PAD, PAD, plateW, plateH);
    // The name, one word per line if needed, sized so the longest line fits: never cropped at the edge.
    ctx.fillStyle = KIND;
    (ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = "condensed";
    ctx.textBaseline = "top";
    const words = p.name.split(":")[0].toUpperCase().split(/\s+/);
    const maxW = plateW - 32, maxH = plateH - 120;
    ctx.font = `800 100px ${family}`;
    const oneLine = ctx.measureText(words.join(" ")).width;
    const lines = (oneLine / 100) * 150 > maxW && words.length > 1 ? words : [words.join(" ")];
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width)) / 100; // width per px of font size
    const size = Math.min(150, maxW / widest, maxH / (lines.length * 0.88));
    ctx.font = `800 ${size}px ${family}`;
    lines.forEach((l, i) => ctx.fillText(l, PAD + 16, PAD + 14 + i * size * 0.88));
    (ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = "normal";
    ctx.font = `500 14px ${MONO}`;
    ctx.fillStyle = MUTED;
    p.stack.slice(0, 4).forEach((t, i) => ctx.fillText(t.toUpperCase(), PAD + 16, PAD + plateH - 92 + i * 20));
  }
  ctx.restore();

  ctx.textBaseline = "alphabetic";
  const y = PAD + plateH + 40;
  ctx.font = `500 13px ${MONO}`;
  ctx.fillStyle = MUTED;
  ctx.fillText(`${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`, 24, y - 12);
  if (p.kind) {
    ctx.fillStyle = KIND;
    ctx.textAlign = "right";
    ctx.fillText(p.kind.toUpperCase(), CARD_W - 24, y - 12);
    ctx.textAlign = "left";
  }
  ctx.fillStyle = PAPER;
  ctx.font = `800 40px ${family}`;
  (ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = "condensed";
  wrapText(ctx, p.name.toUpperCase(), 24, y + 30, CARD_W - 48, 38, 2);
  (ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = "normal";
  return c;
}

export function drawBack(p: Project, family: string, scale: number) {
  // (the back is already dark: ink stock, paper text)
  const { c, ctx } = canvas(scale);
  stock(ctx, INK);
  ctx.fillStyle = PAPER;
  ctx.textBaseline = "alphabetic";
  ctx.font = `640 24px ${family}`;
  let y = 52;
  y += wrapText(ctx, p.name, 28, y, CARD_W - 56, 28, 2) * 28 + 18;

  const label = (t: string) => {
    ctx.fillStyle = "#A7A097";
    ctx.font = `600 14px ${family}`;
    ctx.fillText(t, 28, y);
    y += 26;
  };
  if (p.role) {
    label("Role");
    ctx.fillStyle = PAPER;
    ctx.font = `450 17px ${family}`;
    ctx.fillText(p.role, 28, y);
    y += 40;
  }
  label("Stack");
  ctx.fillStyle = PAPER;
  ctx.font = `450 16px ${family}`;
  // Stack as a flowing list of plain items, wrapped to the card.
  let x = 28;
  const maxX = CARD_W - 28;
  for (const t of p.stack) {
    const w = ctx.measureText(t).width;
    if (x + w > maxX && x > 28) {
      x = 28;
      y += 26;
    }
    if (y > CARD_H - 110) break;
    ctx.fillText(t, x, y);
    x += w + 18;
  }
  y += 44;
  if (p.link && y < CARD_H - 70) {
    label("Link");
    ctx.fillStyle = PAPER;
    ctx.font = `450 16px ${family}`;
    ctx.fillText(p.link.href.replace(/^https?:\/\//, ""), 28, y);
  }
  ctx.fillStyle = "#A7A097";
  ctx.font = `500 15px ${family}`;
  ctx.fillText("Click or press Enter to read the case study", 28, CARD_H - 34);
  return c;
}
