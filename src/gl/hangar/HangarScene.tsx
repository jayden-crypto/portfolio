"use client";
import RAPIER from "@dimforge/rapier3d-compat";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  type Group,
  LinearFilter,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { STACK } from "@/content/stack";
import { PALETTE } from "@/lib/altitude";
import { hangar } from "@/lib/hangarBridge";
import { QUAD, QuadController, ROTORS, type Quat, type V3, rotate } from "@/lib/quad";
import { useFlight } from "@/lib/store";
import { activity } from "../activity";
import { ARM, MOTORS, buildBlade, buildDisc, buildFrame } from "../drone/build";
import { rng } from "../rng";

/**
 * The hangar: a Rapier playground over the #hangar-stage box, in camera space, in meters. The stack falls in
 * as physical tokens; a quadcopter hovers in the middle under the QuadController (the same code, force for
 * force, that tests/pid.test.ts flies in Rapier). Click applies an impulse at the hit point; drag flings.
 */

const DT = 1 / 120;
const DEPTH = 9; // camera-space distance of the stage's front face
const BOX_D = 1.2; // m, front to back
const INK = "#15110D", PAPER = "#F2EEE6";

type Token = { body: RAPIER.RigidBody; mesh: Mesh; mass: number };

function tokenTexture(label: string, wPx: number, hPx: number, family: string, fontPx: number, bg = PAPER) {
  const k = 2;
  const c = document.createElement("canvas");
  c.width = Math.round(wPx * k);
  c.height = Math.round(hPx * k);
  const ctx = c.getContext("2d")!;
  ctx.scale(k, k);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, wPx, hPx);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, wPx - 1.5, hPx - 1.5);
  ctx.fillStyle = INK;
  ctx.font = `780 ${fontPx}px ${family}`;
  (ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = "condensed";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label.toUpperCase(), wPx / 2, hPx / 2 + 1);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearFilter;
  t.generateMipmaps = false;
  return t;
}

export default function HangarScene() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const view = useThree((s) => s.size);
  const outer = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const droneRef = useRef<Group>(null);
  const shadowRef = useRef<Mesh>(null);
  const props = useRef<(Object3D | null)[]>([]);
  // What the render needs, handed over once the world is built (the mutable sim state stays in `st`).
  const [scene, setScene] = useState<{ box: { w: number; h: number }; tokens: Token[] } | null>(null);

  const st = useRef({
    stage: null as HTMLElement | null,
    geo: { top: 0, left: 0, w: 0, h: 0 },
    world: null as RAPIER.World | null,
    drone: null as RAPIER.RigidBody | null,
    tokens: [] as Token[],
    ctrl: new QuadController(),
    box: { w: 2.5, h: 1.6 },
    ppm0: 300,
    acc: 0,
    stepN: 0,
    started: false,
    thrusts: [0, 0, 0, 0],
    spin: [0, 0, 0, 0],
    drag: null as null | { body: RAPIER.RigidBody; mass: number; offset: V3; x0: number; y0: number; t0: number; live: boolean },
  });

  // A directional light aims at its target's *world* position: the target must live in this group, or the
  // light aims at the world origin far below and the tokens are lit from behind.
  const lightTarget = useMemo(() => new Object3D(), []);
  const parts = useMemo(() => {
    const frame = buildFrame();
    frame.deleteAttribute("aThreshold");
    return {
      frame,
      frameMat: new MeshStandardMaterial({ color: new Color("#5E6880"), metalness: 0.12, roughness: 0.42 }),
      blade: buildBlade(),
      bladeMat: new MeshStandardMaterial({ color: new Color("#5A6378"), metalness: 0.1, roughness: 0.5, side: DoubleSide }),
      disc: buildDisc(),
      discMats: MOTORS.map(() => new MeshBasicMaterial({ color: new Color(PALETTE.paper), transparent: true, opacity: 0.1, depthWrite: false, side: DoubleSide })),
      bulb: new SphereGeometry(0.013, 10, 8),
      hit: new BoxGeometry(1.2, 0.25, 1.2), // pick target, model units
      hitMat: new MeshBasicMaterial({ visible: false }),
      shadowGeo: new CircleGeometry(0.5, 32),
      shadowMat: new MeshBasicMaterial({ color: new Color("#0A0C1E"), transparent: true, opacity: 0.25, depthWrite: false }),
      floorGeo: new PlaneGeometry(1, 1),
      floorMat: new MeshBasicMaterial({ color: new Color(PALETTE.paper), transparent: true, opacity: 0.07, depthWrite: false }),
    };
  }, []);

  // Model units → meters: the motor offset ARM/√2 maps to QUAD.arm.
  const DRONE_SCALE = QUAD.arm / (ARM / Math.SQRT2);

  // World, bodies, input.
  useEffect(() => {
    const s = st.current;
    const stage = document.getElementById("hangar-stage");
    if (!stage) return;
    s.stage = stage;
    let alive = true;
    const measure = () => {
      const r = stage.getBoundingClientRect();
      s.geo = { top: r.top + window.scrollY, left: r.left + window.scrollX, w: r.width, h: r.height };
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    ro.observe(document.body);

    (async () => {
      await RAPIER.init();
      await document.fonts.ready;
      if (!alive) return;
      // Desk scale: the drone (≈1 m across with its guard rings) is about a quarter of the stage's width.
      const ppm = MathUtils.clamp((s.geo.w * 0.26) / 1, 120, 330);
      s.ppm0 = ppm;
      const W = s.geo.w / ppm, H = s.geo.h / ppm;
      s.box = { w: W, h: H };
      const world = new RAPIER.World({ x: 0, y: -QUAD.g, z: 0 });
      world.timestep = DT;
      // Walls: floor, ceiling, left, right, back, front (the glass toward the camera).
      const wall = (hx: number, hy: number, hz: number, x: number, y: number, z: number) =>
        world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.7).setRestitution(0.2));
      const t = 0.5;
      wall(W, t, BOX_D, 0, -t, -BOX_D / 2);
      wall(W, t, BOX_D, 0, H + t, -BOX_D / 2);
      wall(t, H, BOX_D, -W / 2 - t, H / 2, -BOX_D / 2);
      wall(t, H, BOX_D, W / 2 + t, H / 2, -BOX_D / 2);
      wall(W, H, t, 0, H / 2, -BOX_D - t);
      wall(W, H, t, 0, H / 2, t);

      // The drone, at its hover point, with the hangar airframe collider (tested in pid.test.ts).
      const target: V3 = [0, H * 0.55, -0.45];
      s.ctrl.target = target;
      const drone = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...target).setCanSleep(false));
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.42, 0.05, 0.42).setMass(QUAD.mass).setFriction(0.5).setRestitution(0.3), drone);
      s.drone = drone;

      // Tokens: sized like the DOM tokens at this scale, spawned in the upper part of the box; they rain in.
      const family = getComputedStyle(document.body).fontFamily;
      // Narrow stages get smaller tokens (all of them still fall in), so they don't bury the drone.
      // Bold slabs: bigger on wide stages, smaller on narrow ones so they never bury the drone.
      const k = s.geo.w < 600 ? 0.75 : 1.45;
      const fontPx = 18 * k;
      const measureCtx = document.createElement("canvas").getContext("2d")!;
      measureCtx.font = `780 ${fontPx}px ${family}`;
      (measureCtx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = "condensed";
      // Tokens rain in on both sides of the drone's column (never onto it), alternating left and right.
      const rnd = rng(5);
      const keep = Math.min(0.62, W * 0.2); // half-width of the drone's clear column
      const cursor = { left: -keep, right: keep }, rows = { left: 0, right: 0 };
      s.tokens = STACK.map((label, i) => {
        const hPx = 40 * k, wPx = Math.ceil(measureCtx.measureText(label.toUpperCase()).width) + 34 * k;
        const w = wPx / ppm, h = hPx / ppm, d = h * 0.7;
        const lane = i % 2 ? "right" : "left";
        let px: number;
        if (lane === "right") {
          if (cursor.right + w > W / 2 - 0.05) { cursor.right = keep; rows.right++; }
          px = cursor.right + w / 2;
          cursor.right += w + 0.05;
        } else {
          if (cursor.left - w < -W / 2 + 0.05) { cursor.left = -keep; rows.left++; }
          px = cursor.left - w / 2;
          cursor.left -= w + 0.05;
        }
        const row = rows[lane];
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(px, H * (0.6 + 0.12 * (row % 3)) + rnd() * 0.08, -0.2 - rnd() * (BOX_D - 0.4))
            .setRotation(quatFromEuler((rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 1.2)),
        );
        world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setDensity(45).setFriction(0.6).setRestitution(0.3), body);
        const ember = i % 4 === 1; // every fourth slab in the accent
        const tex = tokenTexture(label, wPx, hPx, family, fontPx, ember ? PALETTE.accent : PAPER);
        const face = new MeshStandardMaterial({ map: tex, roughness: 0.75 });
        const side = new MeshStandardMaterial({ color: new Color(ember ? "#C2430F" : "#D8D0C2"), roughness: 0.8 });
        // RoundedBox groups: 0..5 = +x, −x, +y, −y, +z, −z. The label goes on ±z, the paper edge on the rest.
        const mesh = new Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(h, d) * 0.12), [side, side, side, side, face, face]);
        return { body, mesh, mass: body.mass() };
      });

      s.world = world;
      setScene({ box: s.box, tokens: s.tokens });
      useFlight.setState({ hangarGL: true });
    })();

    // ── input ──
    const ray = new Raycaster();
    const ndc = new Vector2();
    const pick = (cx: number, cy: number) => {
      const g = inner.current;
      if (!g) return null;
      ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      g.updateMatrixWorld();
      const targets: Object3D[] = s.tokens.map((t) => t.mesh);
      const hitBox = droneRef.current?.getObjectByName("hit");
      if (hitBox) targets.push(hitBox);
      const hit = ray.intersectObjects(targets, false)[0];
      if (!hit) return null;
      const local = g.worldToLocal(hit.point.clone());
      const o = g.worldToLocal(ray.ray.origin.clone());
      const dir = local.clone().sub(o).normalize();
      const isDrone = hit.object === hitBox;
      const tok = isDrone ? null : s.tokens.find((t) => t.mesh === hit.object)!;
      const body = isDrone ? s.drone! : tok!.body;
      return { body, mass: isDrone ? QUAD.mass : tok!.mass, isDrone, point: local, dir };
    };
    const offsetOf = (body: RAPIER.RigidBody, p: Vector3): V3 => {
      const t = body.translation(), q = body.rotation();
      return rotate([-q.x, -q.y, -q.z, q.w], [p.x - t.x, p.y - t.y, p.z - t.z]);
    };
    const worldPoint = (body: RAPIER.RigidBody, off: V3) => {
      const t = body.translation(), q = body.rotation();
      const r = rotate([q.x, q.y, q.z, q.w], off);
      return { x: t.x + r[0], y: t.y + r[1], z: t.z + r[2] };
    };

    const onDown = (e: PointerEvent) => {
      if (!s.world || (e.pointerType === "mouse" && e.button !== 0)) return;
      const h = pick(e.clientX, e.clientY);
      if (!h) return;
      s.drag = { body: h.body, mass: h.mass, offset: offsetOf(h.body, h.point), x0: e.clientX, y0: e.clientY, t0: e.timeStamp, live: false };
      stage.setPointerCapture(e.pointerId);
      // Tap: an impulse at the hit point, into the scene and a little up, so it spins about where you hit it.
      const dv = h.isDrone ? 1.7 : 2.6; // m/s
      const j = { x: h.dir.x * dv * h.mass, y: (h.dir.y + 0.45) * dv * h.mass, z: h.dir.z * dv * h.mass };
      h.body.applyImpulseAtPoint(j, { x: h.point.x, y: h.point.y, z: h.point.z }, true);
    };
    const onMove = (e: PointerEvent) => {
      const d = s.drag;
      if (d && !d.live && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) d.live = true;
      if (!d) stage.style.cursor = pick(e.clientX, e.clientY) ? "pointer" : "";
    };
    const onUp = (e: PointerEvent) => {
      const d = s.drag;
      s.drag = null;
      if (!d?.live) return;
      // Fling: the gesture's velocity, in m/s at the stage's scale, applied at the grabbed point.
      const secs = Math.max(0.05, (e.timeStamp - d.t0) / 1000);
      const ppm = s.geo.w / s.box.w;
      const vx = MathUtils.clamp((e.clientX - d.x0) / ppm / secs, -6, 6);
      const vy = MathUtils.clamp(-(e.clientY - d.y0) / ppm / secs, -6, 6);
      d.body.applyImpulseAtPoint({ x: vx * d.mass * 0.6, y: vy * d.mass * 0.6, z: -0.3 * d.mass }, worldPoint(d.body, d.offset), true);
    };
    const onCancel = () => (s.drag = null);
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", onUp);
    stage.addEventListener("pointercancel", onCancel);

    return () => {
      alive = false;
      ro.disconnect();
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onCancel);
      stage.style.cursor = "";
      useFlight.setState({ hangarGL: false });
      hangar.running = false;
      activity.hangar = false;
      s.tokens.forEach((t) => {
        t.mesh.geometry.dispose();
        (t.mesh.material as MeshStandardMaterial[]).forEach((m) => {
          m.map?.dispose();
          m.dispose();
        });
      });
      s.world?.free();
      s.world = null;
    };
  }, [camera]);

  // The fixed-step physics loop: exactly the force application tests/pid.test.ts verifies.
  const stepPhysics = () => {
    const s = st.current;
    const world = s.world!, drone = s.drone!;
    s.ctrl.setGains(hangar.gains);
    const p = drone.translation(), v = drone.linvel(), q = drone.rotation(), w = drone.angvel();
    const pos: V3 = [p.x, p.y, p.z], rot: Quat = [q.x, q.y, q.z, q.w];
    // If it ever escapes (or the solver blows up), put it back at its hover point.
    if (!Number.isFinite(p.x + p.y + p.z) || Math.abs(p.x) > s.box.w || p.y < -1 || p.y > s.box.h + 1) {
      drone.setTranslation({ x: s.ctrl.target[0], y: s.ctrl.target[1], z: s.ctrl.target[2] }, true);
      drone.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      drone.setLinvel({ x: 0, y: 0, z: 0 }, true);
      drone.setAngvel({ x: 0, y: 0, z: 0 }, true);
      s.ctrl.reset();
      return;
    }
    const cmd = s.ctrl.update({ position: pos, velocity: [v.x, v.y, v.z], rotation: rot, angvel: [w.x, w.y, w.z] }, DT);
    drone.resetForces(true);
    drone.resetTorques(true);
    ROTORS.forEach((r, i) => {
      const arm = rotate(rot, r);
      const f = rotate(rot, [0, cmd.thrusts[i], 0]);
      drone.addForceAtPoint({ x: f[0], y: f[1], z: f[2] }, { x: pos[0] + arm[0], y: pos[1] + arm[1], z: pos[2] + arm[2] }, true);
    });
    drone.addTorque({ x: cmd.yawTorque[0], y: cmd.yawTorque[1], z: cmd.yawTorque[2] }, true);
    world.step();
    s.thrusts = cmd.thrusts;
    if (++s.stepN % 2 === 0) hangar.push(Math.hypot(cmd.error.pitch, cmd.error.roll)); // 60 Hz for the sparkline
  };

  useFrame((state, delta) => {
    const s = st.current;
    const o = outer.current, g = inner.current;
    if (!o || !g || !s.world || !s.drone) return;
    const f = useFlight.getState();
    const top = s.geo.top - f.scrollY;
    const onScreen = top + s.geo.h > -100 && top < view.height + 100 && s.geo.w > 0;
    o.visible = onScreen;
    activity.hangar = onScreen;
    hangar.running = onScreen;
    if (!onScreen) return;

    // Camera space: the stage's front face at DEPTH, its bottom-centre at the physics origin.
    const wpp = (2 * DEPTH * Math.tan(MathUtils.degToRad(camera.fov / 2))) / view.height;
    const ppm = s.geo.w / s.box.w;
    o.position.copy(camera.position);
    o.quaternion.copy(camera.quaternion);
    g.position.set((s.geo.left + s.geo.w / 2 - view.width / 2) * wpp, -(top + s.geo.h - view.height / 2) * wpp, -DEPTH);
    g.scale.setScalar(ppm * wpp);
    // Seen from a little above (≈14°), so the drone shows its X and props instead of a thin edge.
    g.rotation.x = 0.24;

    // Fixed 120 Hz steps, catching up at most 100 ms.
    s.acc = Math.min(s.acc + delta, 0.1);
    while (s.acc >= DT) {
      stepPhysics();
      s.acc -= DT;
    }

    // Sync meshes (physics frame = the inner group's local frame).
    for (const t of s.tokens) {
      const p = t.body.translation(), q = t.body.rotation();
      t.mesh.position.set(p.x, p.y, p.z);
      t.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
    const d = droneRef.current;
    if (d) {
      const p = s.drone.translation(), q = s.drone.rotation();
      d.position.set(p.x, p.y, p.z);
      d.quaternion.set(q.x, q.y, q.z, q.w);
      // Props spin with their thrust (reversed in turtle mode); the blur discs show load.
      props.current.forEach((pr, i) => {
        if (!pr) return;
        const t = s.thrusts[i];
        s.spin[i] += (i % 2 ? -1 : 1) * Math.sign(t || 1) * (18 + Math.abs(t) * 9) * delta;
        pr.rotation.y = s.spin[i];
        parts.discMats[i].opacity = 0.04 + Math.min(0.14, Math.abs(t) * 0.025);
      });
      // Contact shadow on the floor: tighter and darker as it gets lower.
      const sh = shadowRef.current;
      if (sh) {
        const hgt = Math.max(0, p.y);
        sh.position.set(p.x, 0.002, p.z);
        sh.scale.setScalar(0.9 + hgt * 0.35);
        (sh.material as MeshBasicMaterial).opacity = MathUtils.clamp(0.32 - hgt * 0.12, 0.06, 0.32);
      }
    }
  });

  if (!scene) return null;
  return (
    <group ref={outer} visible={false}>
      <hemisphereLight args={[new Color("#E8EEFF"), new Color("#3A3F66"), 2.4]} />
      <group ref={inner}>
        <primitive object={lightTarget} position={[0, 0, -BOX_D / 2]} />
        <directionalLight position={[1.5, 3.5, 3]} intensity={2.6} color="#FFF1E2" target={lightTarget} />
        {/* Floor: a faint paper plane, and the drone's contact shadow. */}
        <mesh geometry={parts.floorGeo} material={parts.floorMat} rotation-x={-Math.PI / 2} position={[0, 0, -BOX_D / 2]} scale={[scene.box.w, BOX_D, 1]} />
        <mesh ref={shadowRef} geometry={parts.shadowGeo} material={parts.shadowMat} rotation-x={-Math.PI / 2} />
        {scene.tokens.map((t, i) => (
          <primitive key={i} object={t.mesh} />
        ))}
        <group ref={droneRef}>
          <group scale={DRONE_SCALE}>
            <mesh geometry={parts.frame} material={parts.frameMat} />
            <mesh name="hit" geometry={parts.hit} material={parts.hitMat} />
            {MOTORS.map((m, i) => (
              <group key={i} position={[m[0], m[1] + 0.045, m[2]]}>
                <group ref={(el) => void (props.current[i] = el)}>
                  <mesh geometry={parts.blade} material={parts.bladeMat} />
                </group>
                <mesh geometry={parts.disc} material={parts.discMats[i]} />
              </group>
            ))}
            <mesh geometry={parts.bulb} position={[MOTORS[0][0] - 0.14, 0.05, MOTORS[0][2]]}>
              <meshBasicMaterial color={PALETTE.navRed} />
            </mesh>
            <mesh geometry={parts.bulb} position={[MOTORS[1][0] + 0.14, 0.05, MOTORS[1][2]]}>
              <meshBasicMaterial color={PALETTE.navGreen} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

function quatFromEuler(x: number, y: number, z: number) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 + s1 * s2 * c3, w: c1 * c2 * c3 - s1 * s2 * s3 };
}
