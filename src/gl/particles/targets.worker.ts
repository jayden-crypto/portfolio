// Builds every particle target off the main thread and transfers them back as Float32Arrays.
// Emblems are authored in camera space (x right, y up, −z forward). The simulation transforms them by the
// live camera matrix, so each forms exactly where it's designed to on screen, in the open areas of its
// section, at whatever scroll position the visitor stops.
import { fill, rng, sampleText, sampleTriangles } from "./sample";

export type TargetsRequest = {
  count: number;
  drone: { positions: Float32Array; thresholds: Float32Array };
  vtol: Float32Array;
  text: { alpha: Uint8ClampedArray; w: number; h: number } | null;
  commits: number;
};

export type TargetsResponse = {
  /** Drone surface in model space; w = dissolve threshold. */
  drone: Float32Array;
  /** Camera-space targets, index = waypoint (0 is unused: the drone stage). */
  targets: Float32Array[];
};

function rotY(points: Float32Array, a: number) {
  const c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < points.length; i += 4) {
    const x = points[i], z = points[i + 2];
    points[i] = c * x + s * z;
    points[i + 2] = -s * x + c * z;
  }
  return points;
}
function rotX(points: Float32Array, a: number) {
  const c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < points.length; i += 4) {
    const y = points[i + 1], z = points[i + 2];
    points[i + 1] = c * y - s * z;
    points[i + 2] = s * y + c * z;
  }
  return points;
}
function shift(points: Float32Array, x: number, y: number, z: number) {
  for (let i = 0; i < points.length; i += 4) {
    points[i] += x;
    points[i + 1] += y;
    points[i + 2] += z;
  }
  return points;
}

function build(req: TargetsRequest): TargetsResponse {
  const N = req.count;
  const out: Float32Array[] = [new Float32Array(4)];

  const drone = sampleTriangles(req.drone.positions, N, rng(101), req.drone.thresholds);

  // 1 · Take-off: a loose cloud ahead of the camera; the stream flows through it.
  {
    const r = rng(102);
    const t = fill(new Float32Array(N * 4), 0, N, () => [(r() - 0.5) * 20, (r() - 0.45) * 10, -5 - r() * 22, 1]);
    out[1] = t;
  }

  // 2 · Flight log: the tilt-rotor VTOL silhouette, three-quarters on, in the open band above the text.
  {
    const t = sampleTriangles(req.vtol, N, rng(103));
    for (let k = 0; k < t.length; k += 4) { t[k] *= 0.85; t[k + 1] *= 0.85; t[k + 2] *= 0.85; }
    rotY(t, 0.5);
    rotX(t, 0.62); // tipped toward the camera so the wing planform shows
    shift(t, 2.4, 5.2, -16);
    out[2] = t;
  }

  // 3 · Work: a turntable rim under the card cylinder, with tick marks on an inner ring.
  {
    const r = rng(104);
    const t = fill(new Float32Array(N * 4), 0, N, () => {
      const a = r() * Math.PI * 2;
      const tick = r() < 0.16;
      const rad = tick ? 6.9 - (Math.floor(a / (Math.PI / 24)) % 4 === 0 ? r() * 0.6 : r() * 0.25) : 8 + (r() - 0.5) * 0.18;
      const ang = tick ? Math.round(a / (Math.PI / 24)) * (Math.PI / 24) + (r() - 0.5) * 0.004 : a;
      return [Math.cos(ang) * rad, -4.2 + (r() - 0.5) * 0.06, -17 + Math.sin(ang) * rad, 1];
    });
    out[3] = t;
  }

  // 4 · Hangar: a floor grid running away from the camera, on the open lower half of the screen.
  {
    const r = rng(105);
    const step = 1.5;
    const t = fill(new Float32Array(N * 4), 0, N, () => {
      const along = r();
      if (r() < 0.5) {
        const x = Math.round((r() - 0.5) * 24 / step) * step;
        return [x + (r() - 0.5) * 0.03, -4.4, -9 - along * 22, 1];
      }
      const z = -9 - Math.round((r() * 22) / step) * step;
      return [(along - 0.5) * 24, -4.4, z + (r() - 0.5) * 0.03, 1];
    });
    out[4] = t;
  }

  // 5 · Build log: the commit graph, one bead per real commit, the latest hash written above it, in the
  //     open band at the top of the screen.
  {
    const r = rng(106);
    const beads = Math.max(2, Math.min(60, req.commits));
    const bx = (i: number) => -7 + (14 * i) / (beads - 1);
    const by = (x: number) => 3.7 + Math.sin(x * 0.55) * 0.35;
    const textPts = req.text ? sampleText(req.text.alpha, req.text.w, req.text.h, N, rng(107), 5.2) : null;
    const t = fill(new Float32Array(N * 4), 0, N, (i) => {
      const k = r();
      if (textPts && k < 0.45) return [textPts[i * 4], textPts[i * 4 + 1] + 5.0, -15 + textPts[i * 4 + 2], 1];
      if (k < 0.75) {
        // Bead: a small sphere shell.
        const b = Math.floor(r() * beads);
        const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u) * 0.26;
        return [bx(b) + Math.cos(a) * s, by(bx(b)) + u * 0.26, -15 + Math.sin(a) * s, 1];
      }
      const x = -7 + r() * 14;
      return [x, by(x) + (r() - 0.5) * 0.03, -15 + (r() - 0.5) * 0.03, 1];
    });
    out[5] = t;
  }

  // 6 · Contact: a long cylinder around the view axis, the hyperspace tunnel's raw material (Phase 7).
  {
    const r = rng(108);
    const t = fill(new Float32Array(N * 4), 0, N, () => {
      const a = r() * Math.PI * 2, rad = 6 + r() * 5;
      return [Math.cos(a) * rad, Math.sin(a) * rad, -6 - r() * 110, 1];
    });
    out[6] = t;
  }

  return { drone, targets: out };
}

self.onmessage = (e: MessageEvent<TargetsRequest>) => {
  const res = build(e.data);
  const transfer = [res.drone.buffer, ...res.targets.map((t) => t.buffer)];
  (self as unknown as Worker).postMessage(res, transfer);
};
