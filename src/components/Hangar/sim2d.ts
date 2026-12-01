// 2D fallback for the hangar (no WebGL, recruiter mode, reduced motion): the same QuadController, flown in
// a vertical plane and drawn side-on. Lazy-loaded when the visitor presses "Start simulation".
import gsap from "gsap";
import { hangar } from "@/lib/hangarBridge";
import { QUAD, QuadController, ROTORS, type Quat } from "@/lib/quad";

const DT = 1 / 120;
const IZ = (QUAD.mass / 12) * (0.6 ** 2 + 0.1 ** 2); // same body as the 3D hangar's collider
const WORLD_W = 3.6; // m across the canvas
const HALF = 0.3; // body half-width, m

export function startSim(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
  const ctx = canvas.getContext("2d")!;
  const ctrl = new QuadController(hangar.gains);
  const st = { x: 0, y: QUAD.hoverHeight, th: 0, vx: 0, vy: 0, w: 0 };
  let thrusts = [0, 0, 0, 0];
  let acc = 0;
  hangar.running = true;

  const step = () => {
    ctrl.setGains(hangar.gains);
    const rotation: Quat = [0, 0, Math.sin(st.th / 2), Math.cos(st.th / 2)];
    const cmd = ctrl.update({ position: [st.x, st.y, 0], velocity: [st.vx, st.vy, 0], rotation, angvel: [0, 0, st.w] }, DT);
    thrusts = cmd.thrusts;
    hangar.push(Math.hypot(cmd.error.pitch, cmd.error.roll));
    const total = thrusts.reduce((a, b) => a + b, 0);
    const tauZ = ROTORS.reduce((a, r, i) => a + r[0] * thrusts[i], 0);
    // Body up after rotating (0, 1) by θ about z: (−sin θ, cos θ).
    st.vx += ((-Math.sin(st.th) * total) / QUAD.mass) * DT;
    st.vy += ((Math.cos(st.th) * total) / QUAD.mass - QUAD.g) * DT;
    st.w += (tauZ / IZ) * DT;
    st.x += st.vx * DT;
    st.y += st.vy * DT;
    st.th += st.w * DT;
    // Floor and walls.
    const floor = 0.06 + Math.abs(Math.sin(st.th)) * HALF;
    if (st.y < floor) {
      st.y = floor;
      if (st.vy < 0) st.vy = -st.vy * 0.2;
      st.vx *= 0.92;
      st.w *= 0.9;
    }
    const wall = WORLD_W / 2 - HALF;
    if (Math.abs(st.x) > wall) {
      st.x = Math.sign(st.x) * wall;
      st.vx = -st.vx * 0.4;
    }
  };

  const draw = () => {
    const dpr = Math.min(2, devicePixelRatio);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const ink = getComputedStyle(canvas).color;
    const ppm = w / WORLD_W;
    const X = (m: number) => w / 2 + m * ppm, Y = (m: number) => h - 12 - m * ppm;
    ctx.strokeStyle = ctx.fillStyle = ink;
    // Floor and the hover target.
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, Y(0), w, 1.5);
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(X(-0.8), Y(QUAD.hoverHeight));
    ctx.lineTo(X(0.8), Y(QUAD.hoverHeight));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // The drone, side-on: body, two rotor pairs, thrust as lines along body up.
    ctx.save();
    ctx.translate(X(st.x), Y(st.y));
    ctx.rotate(-st.th);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-HALF * ppm, 0);
    ctx.lineTo(HALF * ppm, 0);
    ctx.stroke();
    ctx.fillRect(-0.09 * ppm, -0.05 * ppm, 0.18 * ppm, 0.1 * ppm);
    const pairs = [thrusts[0] + thrusts[2], thrusts[1] + thrusts[3]];
    [-QUAD.arm, QUAD.arm].forEach((x, i) => {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo((x - 0.16) * ppm, -0.06 * ppm);
      ctx.lineTo((x + 0.16) * ppm, -0.06 * ppm);
      ctx.stroke();
      // Thrust: up from the rotor, length ∝ thrust (reversed motors draw downward).
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(x * ppm, -0.08 * ppm);
      ctx.lineTo(x * ppm, -0.08 * ppm - pairs[i] * 0.05 * ppm);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    ctx.restore();
  };

  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    acc = Math.min(acc + (now - last) / 1000, 0.1);
    last = now;
    while (acc >= DT) {
      step();
      acc -= DT;
    }
    draw();
  };
  gsap.ticker.add(tick);

  // Click or tap: knock it, harder on the side you hit.
  const knock = (side: number) => {
    st.w += side * (opts.reducedMotion ? 5 : 9);
    st.vx += -side * 1.2;
    st.vy += 1;
    hangar.markKnock();
  };
  const onClick = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    knock(e.clientX - r.left < r.width / 2 ? -1 : 1);
  };
  hangar.knock = () => knock(Math.random() < 0.5 ? -1 : 1);
  canvas.addEventListener("pointerdown", onClick);

  return () => {
    gsap.ticker.remove(tick);
    canvas.removeEventListener("pointerdown", onClick);
    hangar.running = false;
    hangar.knock = null;
  };
}
