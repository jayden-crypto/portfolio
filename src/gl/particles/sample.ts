// Particle target sampling. Pure TypeScript, no three.js: runs inside the targets worker and is unit-tested.
// Every target is a Float32Array of count × 4 (xyz + w). Texel i of every target is particle i's home.

export type Rng = () => number;

/** Seeded PRNG (mulberry32), same as src/gl/rng.ts. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 3D value noise in [0, 1]. Deterministic; used to roughen the dissolve front. */
export function noise3(x: number, y: number, z: number): number {
  const hash = (i: number, j: number, k: number) => {
    let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x - xi), fy = s(y - yi), fz = s(z - zi);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (i: number, j: number, k: number) => hash(xi + i, yi + j, zi + k);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), fx), lerp(c(0, 1, 0), c(1, 1, 0), fx), fy),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), fx), lerp(c(0, 1, 1), c(1, 1, 1), fx), fy),
    fz,
  );
}

/**
 * Dissolve threshold for a point on the drone (model space, drone ≈ 1 unit across): low at the rotor tips,
 * high at the hub, roughened by noise. A surface point burns away once the dissolve uniform passes its
 * threshold. The mesh carries this as a per-vertex attribute and the particles carry the barycentric
 * interpolation of the same attribute, so a particle is released exactly when its patch of surface burns.
 */
export function dissolveThreshold(x: number, y: number, z: number, rMax: number): number {
  const r = Math.min(1, Math.hypot(x, z) / rMax);
  const n = noise3(x * 7 + 11, y * 7, z * 7) - 0.5;
  return Math.min(1, Math.max(0, 0.92 - 0.78 * r + 0.34 * n));
}

/**
 * Area-weighted uniform sampling of a triangle soup.
 * @param pos   non-indexed positions, 9 floats per triangle
 * @param attr  optional per-vertex scalar (3 per triangle), interpolated into w
 */
export function sampleTriangles(pos: Float32Array, count: number, r: Rng, attr?: Float32Array, wDefault = 1): Float32Array {
  const tris = pos.length / 9;
  const cdf = new Float64Array(tris);
  let total = 0;
  for (let t = 0; t < tris; t++) {
    const o = t * 9;
    const ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2];
    const bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    total += 0.5 * Math.hypot(cx, cy, cz);
    cdf[t] = total;
  }
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    // Binary search the CDF.
    const target = r() * total;
    let lo = 0, hi = tris - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    let u = r(), v = r();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w0 = 1 - u - v, o = lo * 9;
    out[i * 4] = pos[o] * w0 + pos[o + 3] * u + pos[o + 6] * v;
    out[i * 4 + 1] = pos[o + 1] * w0 + pos[o + 4] * u + pos[o + 7] * v;
    out[i * 4 + 2] = pos[o + 2] * w0 + pos[o + 5] * u + pos[o + 8] * v;
    out[i * 4 + 3] = attr ? attr[lo * 3] * w0 + attr[lo * 3 + 1] * u + attr[lo * 3 + 2] * v : wDefault;
  }
  return out;
}

/** Pixels with alpha > 0.5 of a rasterised string, as points (x right, y up), centred, `width` units wide. */
export function sampleText(alpha: Uint8ClampedArray, w: number, h: number, count: number, r: Rng, width: number): Float32Array {
  const on: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha[y * w + x] > 127) on.push(x, y);
  const out = new Float32Array(count * 4);
  if (on.length === 0) return out;
  const scale = width / w;
  const pts = on.length / 2;
  for (let i = 0; i < count; i++) {
    const k = Math.floor(r() * pts) * 2;
    out[i * 4] = (on[k] + r() - w / 2) * scale;
    out[i * 4 + 1] = (h / 2 - on[k + 1] - r()) * scale;
    out[i * 4 + 2] = (r() - 0.5) * 0.04;
    out[i * 4 + 3] = 1;
  }
  return out;
}

/** Apply a column-major 4×4 matrix (three.js layout) to every xyz in place. */
export function transform(points: Float32Array, m: ArrayLike<number>) {
  for (let i = 0; i < points.length; i += 4) {
    const x = points[i], y = points[i + 1], z = points[i + 2];
    points[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    points[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    points[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }
  return points;
}

/** Fill `out` from index `from` to `to` with `fn(i)` → [x, y, z, w]. */
export function fill(out: Float32Array, from: number, to: number, fn: (i: number) => [number, number, number, number]) {
  for (let i = from; i < to; i++) out.set(fn(i), i * 4);
  return out;
}
