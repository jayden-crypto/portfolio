// The particle index (Work): for the active project, the whole particle system re-forms into that project's
// image, coloured from it, in the open space to the right of the project list. Built lazily on the main
// thread (it needs the decoded image), one project at a time, and cached.
import { DataTexture, FloatType, RGBAFormat } from "three";
import type { Project } from "@/content/projects";
import { PALETTE } from "@/lib/altitude";
import { rng } from "../rng";

export type ProjectShape = { pos: DataTexture; col: DataTexture };

const SAMPLE_W = 240, SAMPLE_H = 180; // the 4:3 plate, sampled at this resolution
const Z = -16; // camera-space depth of the shape
const FOV = 50; // the flight camera's resting field of view

const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAPER = hex("#F4E4D2");
const ACCENT = hex(PALETTE.accent);

/** Candidate pixels of the project's visual: [x, y, r, g, b] in sample space (y down). */
async function candidates(p: Project, family: string): Promise<number[]> {
  const c = document.createElement("canvas");
  c.width = SAMPLE_W;
  c.height = SAMPLE_H;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const out: number[] = [];
  if (p.plate) {
    const img = new Image();
    img.src = `${p.plate.src}.webp`;
    try {
      await img.decode();
    } catch {
      return out;
    }
    ctx.drawImage(img, 0, 0, SAMPLE_W, SAMPLE_H);
    const d = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    // Backgrounds: the plate's matte and the chart's own (usually white) ground. Any colour covering more
    // than 8% of the image counts, so only the marks (bars, lines, labels, photo detail) become particles.
    const bins = new Map<number, number>();
    for (let i = 0; i < d.length; i += 4) {
      const key = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
      bins.set(key, (bins.get(key) ?? 0) + 1);
    }
    const grounds = [hex(p.plate.bg)];
    bins.forEach((count, key) => {
      if (count > SAMPLE_W * SAMPLE_H * 0.08) grounds.push([((key >> 8) & 15) * 16 + 8, ((key >> 4) & 15) * 16 + 8, (key & 15) * 16 + 8]);
    });
    const isGround = (r: number, g: number, b: number) => grounds.some((bg) => Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) < 60);
    for (let y = 0; y < SAMPLE_H; y++)
      for (let x = 0; x < SAMPLE_W; x++) {
        const i = (y * SAMPLE_W + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
        // Everything that isn't the plate's own background: bars, lines, photos, labels.
        if (isGround(r, g, b)) continue;
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        // Grey ink (axes, text) would vanish as additive light on a dark sky: draw it in paper.
        const sat = max ? (max - min) / max : 0;
        if (sat < 0.25) out.push(x, y, PAPER[0], PAPER[1], PAPER[2]);
        else out.push(x, y, r, g, b);
      }
    return out;
  }
  // No image: the project's name, set large, in the accent.
  const word = p.name.split(":")[0].toUpperCase();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = 120;
  const set = () => {
    ctx.font = `800 ${size}px ${family}`;
    (ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = "condensed";
  };
  set();
  while (ctx.measureText(word).width > SAMPLE_W * 0.92 && size > 20) {
    size -= 4;
    set();
  }
  ctx.fillText(word, SAMPLE_W / 2, SAMPLE_H / 2);
  const d = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
  for (let y = 0; y < SAMPLE_H; y++)
    for (let x = 0; x < SAMPLE_W; x++) if (d[(y * SAMPLE_W + x) * 4 + 3] > 128) out.push(x, y, ACCENT[0], ACCENT[1], ACCENT[2]);
  return out;
}

/**
 * The shape for one project at this aspect ratio: positions (camera space, w = 1) and colours, one per
 * particle. Placed where the Work layout leaves open sky: the right half of the screen, about 38% of its width.
 */
export async function buildProjectShape(p: Project, seed: number, size: number, aspect: number): Promise<ProjectShape | null> {
  const family = getComputedStyle(document.body).fontFamily;
  const cand = await candidates(p, family);
  const n = cand.length / 5;
  if (!n) return null;
  const halfH = -Z * Math.tan(((FOV / 2) * Math.PI) / 180), halfW = halfH * aspect;
  const w = Math.min(halfW * 0.76, halfH * 1.5), h = (w * 3) / 4;
  const cx = halfW * 0.44, cy = -halfH * 0.04;
  const N = size * size, pos = new Float32Array(N * 4), col = new Uint8Array(N * 4);
  const r = rng(900 + seed);
  for (let i = 0; i < N; i++) {
    const k = Math.floor(r() * n) * 5;
    const u = (cand[k] + r()) / SAMPLE_W, v = (cand[k + 1] + r()) / SAMPLE_H;
    pos[i * 4] = cx + (u - 0.5) * w;
    pos[i * 4 + 1] = cy + (0.5 - v) * h;
    pos[i * 4 + 2] = Z + (r() - 0.5) * 0.3;
    pos[i * 4 + 3] = 1;
    col[i * 4] = cand[k + 2];
    col[i * 4 + 1] = cand[k + 3];
    col[i * 4 + 2] = cand[k + 4];
    col[i * 4 + 3] = 255;
  }
  const posTex = new DataTexture(pos, size, size, RGBAFormat, FloatType);
  posTex.needsUpdate = true;
  const colTex = new DataTexture(col, size, size, RGBAFormat);
  colTex.needsUpdate = true;
  return { pos: posTex, col: colTex };
}
