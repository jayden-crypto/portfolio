import { describe, expect, it } from "vitest";
import { dissolveThreshold, noise3, rng, sampleTriangles, sampleText, transform } from "@/gl/particles/sample";

describe("particle target sampling", () => {
  it("samples triangles in proportion to their area", () => {
    // Triangle A: area 0.5 at x ≈ 0; triangle B: area 1.5 at x ≈ 10.
    const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 10, 0, 0, 13, 0, 0, 10, 1, 0]);
    const out = sampleTriangles(pos, 20000, rng(1));
    let a = 0;
    for (let i = 0; i < 20000; i++) if (out[i * 4] < 5) a++;
    expect(a / 20000).toBeCloseTo(0.25, 1);
  });

  it("every sample lies inside its triangle", () => {
    const pos = new Float32Array([0, 0, 0, 2, 0, 0, 0, 2, 0]);
    const out = sampleTriangles(pos, 5000, rng(2));
    for (let i = 0; i < 5000; i++) {
      const x = out[i * 4], y = out[i * 4 + 1];
      expect(x).toBeGreaterThanOrEqual(-1e-6);
      expect(y).toBeGreaterThanOrEqual(-1e-6);
      expect(x + y).toBeLessThanOrEqual(2 + 1e-5);
    }
  });

  it("interpolates the per-vertex attribute, so particles burn exactly when their patch of mesh does", () => {
    const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    const attr = new Float32Array([0.2, 0.6, 0.4]);
    const out = sampleTriangles(pos, 4000, rng(3), attr);
    for (let i = 0; i < 4000; i++) {
      const x = out[i * 4], y = out[i * 4 + 1], w = out[i * 4 + 3];
      expect(w).toBeCloseTo(0.2 * (1 - x - y) + 0.6 * x + 0.4 * y, 5);
    }
  });

  it("dissolves from the rotor tips inward", () => {
    // Averaged over noise, the threshold must fall with distance from the hub.
    const avg = (r: number) => {
      let s = 0;
      for (let k = 0; k < 64; k++) s += dissolveThreshold(Math.cos(k) * r, 0, Math.sin(k) * r, 0.6);
      return s / 64;
    };
    expect(avg(0.05)).toBeGreaterThan(avg(0.3));
    expect(avg(0.3)).toBeGreaterThan(avg(0.58));
    for (let k = 0; k < 200; k++) {
      const t = dissolveThreshold(Math.sin(k) * 0.7, Math.cos(k * 1.3) * 0.1, Math.cos(k) * 0.7, 0.6);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThanOrEqual(1);
    }
  });

  it("noise is deterministic and bounded", () => {
    for (let k = 0; k < 500; k++) {
      const v = noise3(k * 0.37, k * 0.11, k * 0.73);
      expect(v).toBe(noise3(k * 0.37, k * 0.11, k * 0.73));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("samples text pixels only, centred and scaled to width", () => {
    const w = 10, h = 4, alpha = new Uint8ClampedArray(w * h);
    alpha[1 * w + 9] = 255; // single lit pixel, right edge
    const out = sampleText(alpha, w, h, 50, rng(4), 5);
    for (let i = 0; i < 50; i++) {
      expect(out[i * 4]).toBeGreaterThanOrEqual(2);
      expect(out[i * 4]).toBeLessThanOrEqual(2.5 + 1e-6);
    }
  });

  it("transforms with a three.js column-major matrix", () => {
    const p = new Float32Array([1, 2, 3, 1]);
    transform(p, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 20, 30, 1]);
    expect(Array.from(p)).toEqual([11, 22, 33, 1]);
  });
});
