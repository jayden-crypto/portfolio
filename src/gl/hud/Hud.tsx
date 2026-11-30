"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { MathUtils, Vector3 } from "three";
import { useFlight } from "@/lib/store";
import { drone } from "../droneState";
import { spineShared } from "../hyperspace/shared";
import { zonesCSS } from "../textZones";

/**
 * The machine's instrument overlay: corner brackets on a few tracked points of whatever shape the particle
 * spine has formed, their live camera-space coordinates, and thin leader lines between them; in the hero, a
 * bracket on the drone. Drawn on a 2D canvas over the WebGL (no DOM writes per frame), never inside a text
 * zone, and only while a shape is formed (it fades out in the free stream).
 */

const TRACK = 6;
const fmt = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}`;

export function Hud({ particles }: { particles: number }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const view = useThree((s) => s.size);

  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    Object.assign(c.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
    c.setAttribute("aria-hidden", "true");
    return c;
  }, []);

  useEffect(() => {
    const host = gl.domElement.parentElement;
    host?.appendChild(canvas);
    return () => canvas.remove();
  }, [gl, canvas]);

  const v = useMemo(() => ({ p: new Vector3(), q: new Vector3(), alpha: 0, droneA: 0 }), []);
  const mono = useMemo(() => `${getComputedStyle(document.documentElement).getPropertyValue("--font-mono") || "monospace"}, monospace`, []);

  useFrame((_, delta) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, gl.getPixelRatio());
    const W = view.width, H = view.height;
    if (canvas.width !== Math.round(W * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const f = useFlight.getState();
    if (f.hyper) return;

    const sh = spineShared;
    const formed = !sh.dronePhase && sh.targets.length > 0 ? 1 - MathUtils.smoothstep(sh.freedom, 0.15, 0.45) : 0;
    v.alpha = MathUtils.damp(v.alpha, formed, 6, delta);
    v.droneA = MathUtils.damp(v.droneA, sh.dronePhase && drone.ready && drone.dissolve.value < 0.9 ? 1 : 0, 6, delta);
    const zones = zonesCSS(H);
    const inZone = (x: number, y: number, pad: number) => zones.some(([l, t, r, b]) => x > l - pad && x < r + pad && y > t - pad && y < b + pad);
    const toScreen = (out: Vector3) => {
      out.applyMatrix4(camera.projectionMatrix);
      return out.z < 1 && out.z > -1 ? [((out.x + 1) / 2) * W, ((1 - out.y) / 2) * H] : null;
    };

    ctx.font = `500 10.5px ${mono}`;
    ctx.textBaseline = "middle";
    ctx.lineWidth = 1;

    // ── Tracked points on the formed emblem ──
    if (v.alpha > 0.01) {
      const A = sh.targets[sh.i], B = sh.targets[sh.i + 1];
      if (A && B) {
        const n = A.length / 4;
        const pts: { x: number; y: number; c: Vector3; k: number }[] = [];
        for (let k = 0; k < TRACK; k++) {
          const idx = Math.floor(((k + 0.5) / TRACK) * n * 0.997) * 4;
          const c = v.p.set(
            MathUtils.lerp(A[idx], B[idx], sh.morph),
            MathUtils.lerp(A[idx + 1], B[idx + 1], sh.morph),
            MathUtils.lerp(A[idx + 2], B[idx + 2], sh.morph),
          ).clone();
          const s = toScreen(v.q.copy(c));
          if (!s || s[0] < 8 || s[0] > W - 8 || s[1] < 8 || s[1] > H - 8 || inZone(s[0], s[1], 12)) continue;
          pts.push({ x: s[0], y: s[1], c, k });
        }
        ctx.globalAlpha = v.alpha;
        // Leader lines, in tracking order.
        ctx.strokeStyle = "rgba(242,238,230,0.22)";
        ctx.beginPath();
        pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
        for (const p of pts) {
          // Corner brackets.
          ctx.strokeStyle = "rgba(242,238,230,0.8)";
          const r = 6;
          ctx.beginPath();
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            ctx.moveTo(p.x + sx * r, p.y + sy * (r - 3));
            ctx.lineTo(p.x + sx * r, p.y + sy * r);
            ctx.lineTo(p.x + sx * (r - 3), p.y + sy * r);
          }
          ctx.stroke();
          const label = `${String(p.k + 1).padStart(2, "0")}  ${fmt(p.c.x / 10)} ${fmt(p.c.y / 10)} ${fmt(p.c.z / 10)}`;
          const lx = p.x + 12, tw = ctx.measureText(label).width;
          if (lx + tw < W - 10 && !inZone(lx + tw / 2, p.y, 4)) {
            ctx.fillStyle = "rgba(242,238,230,0.72)";
            ctx.fillText(label, lx, p.y);
          }
        }
        // Particle count beside the first visible point.
        const first = pts[0];
        if (first) {
          const label = `${particles.toLocaleString("en-US")} PTS`;
          if (!inZone(first.x, first.y + 22, 6)) {
            ctx.fillStyle = "rgba(255,90,31,0.9)";
            ctx.fillText(label, first.x + 12, first.y + 20);
          }
        }
      }
    }

    // ── The drone, in the hero ──
    if (v.droneA > 0.01) {
      const c = v.p.setFromMatrixPosition(drone.matrix).applyMatrix4(camera.matrixWorldInverse);
      const s = toScreen(v.q.copy(c));
      const scalePx = (drone.matrix.getMaxScaleOnAxis() * 0.62 * H) / (2 * Math.tan(MathUtils.degToRad((camera as { fov?: number }).fov ?? 50) / 2) * Math.max(0.01, -c.z));
      if (s && !inZone(s[0], s[1], 0)) {
        ctx.globalAlpha = v.droneA * 0.85;
        ctx.strokeStyle = "rgba(242,238,230,0.75)";
        const hw = Math.max(40, scalePx), hh = hw * 0.5, k = 10;
        const [x, y] = s;
        ctx.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.moveTo(x + sx * hw, y + sy * (hh - k));
          ctx.lineTo(x + sx * hw, y + sy * hh);
          ctx.lineTo(x + sx * (hw - k), y + sy * hh);
        }
        ctx.stroke();
        ctx.fillStyle = "rgba(255,90,31,0.95)";
        ctx.fillText("UAV-01", x - hw, y - hh - 10);
        ctx.fillStyle = "rgba(242,238,230,0.7)";
        ctx.fillText(`ALT ${Math.round(f.altitude)} M`, x - hw, y + hh + 12);
      }
    }
    ctx.globalAlpha = 1;
  });

  return null;
}
