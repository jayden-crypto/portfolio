"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  FloatType,
  MathUtils,
  Matrix4,
  type Points,
  RGBAFormat,
  ShaderMaterial,
  type PerspectiveCamera,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { GPUComputationRenderer, type Variable } from "three/examples/jsm/misc/GPUComputationRenderer.js";
import buildlog from "@/content/buildlog.json";
import { useFlight } from "@/lib/store";
import { WAYPOINTS } from "@/lib/waypoints";
import { PROJECTS } from "@/content/projects";
import { rng as rngFn } from "../rng";
import { buildFrame, droneSamplingSoup, vtolSoup } from "../drone/build";
import { drone } from "../droneState";
import { sky } from "../skyState";
import { spineShared } from "../hyperspace/shared";
import { MAX_ZONES, trackTextZones, writeZones } from "../textZones";
import { positionShader, renderFragment, renderVertex, velocityShader } from "./spine.glsl";
import type { TargetsRequest, TargetsResponse } from "./targets.worker";
import { SHAPE_Z, buildProjectShape, type ProjectShape } from "./workTargets";

/**
 * The particle spine: one GPGPU system for the whole page (512² high tier, 256² mid). It begins as the
 * hero drone's surface, is released at the drone's burning edge on take-off, streams beside the camera
 * through the climb, and reforms into each section's emblem as it docks. Targets are built in a worker.
 */

/** The latest commit's hash, rasterised on the main thread (worker font loading is unreliable in Safari). */
async function rasterizeHash() {
  const commits = (buildlog as { commits: { sha: string }[] }).commits;
  const sha = commits.length ? commits[commits.length - 1].sha : null;
  if (!sha) return null;
  await document.fonts.ready;
  const w = 640, h = 120;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const family = getComputedStyle(document.body).fontFamily;
  ctx.font = `700 104px ${family}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.fillText(sha, w / 2, h / 2 + 4);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = rgba[i * 4 + 3];
  return { alpha, w, h };
}

function dataTexture(data: Float32Array, size: number) {
  const t = new DataTexture(data, size, size, RGBAFormat, FloatType);
  t.needsUpdate = true;
  return t;
}

/** Camera-space x of each emblem's centre, as authored in targets.worker.ts (only the VTOL is off-centre). */
const EMBLEM_X = [0, 0, 2.4, 0, 0, 0, 0];

const placeholderColors = new DataTexture(new Uint8Array([255, 90, 31, 255]), 1, 1, RGBAFormat);
placeholderColors.needsUpdate = true;

/**
 * Per-particle colours sampled from the project card images: only their saturated pixels (the bars, lines
 * and photos, not the white chart backgrounds), plus the accent. Built once on the main thread.
 */
async function projectColors(size: number) {
  const srcs = PROJECTS.filter((p) => p.plate).map((p) => `${p.plate!.src}.webp`);
  const pool: number[] = [];
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 72;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  for (const src of srcs) {
    const img = new Image();
    img.src = src;
    try {
      await img.decode();
    } catch {
      continue;
    }
    ctx.drawImage(img, 0, 0, 96, 72);
    const d = ctx.getImageData(0, 0, 96, 72).data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      if (max > 70 && (max - min) / max > 0.38) pool.push(r, g, b);
    }
  }
  for (let k = 0; k < 400; k++) pool.push(255, 90, 31); // the accent is always in the mix
  const n = size * size, data = new Uint8Array(n * 4), colours = pool.length / 3;
  const r = rngFn(77);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(r() * colours) * 3;
    data.set([pool[k], pool[k + 1], pool[k + 2], 255], i * 4);
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.needsUpdate = true;
  return t;
}

type Sim = {
  gpu: GPUComputationRenderer;
  pos: Variable;
  vel: Variable;
  droneTex: DataTexture;
  targets: DataTexture[];
};

export function Spine({ size }: { size: number }) {
  const gl = useThree((s) => s.gl);
  const view = useThree((s) => s.size);
  const [sim, setSim] = useState<Sim | null>(null);
  const points = useRef<Points>(null);
  const N = size * size;

  // Build targets in the worker, then the simulation.
  useEffect(() => {
    let alive = true;
    let made: Sim | null = null;
    const worker = new Worker(new URL("./targets.worker.ts", import.meta.url), { type: "module" });
    (async () => {
      const frame = buildFrame();
      const soup = droneSamplingSoup(frame);
      const vtol = vtolSoup();
      const text = await rasterizeHash();
      const req: TargetsRequest = {
        count: N,
        drone: soup,
        vtol,
        text,
        commits: (buildlog as { commits: unknown[] }).commits.length,
      };
      worker.postMessage(req, [soup.positions.buffer, soup.thresholds.buffer, vtol.buffer]);
    })();
    worker.onmessage = (e: MessageEvent<TargetsResponse>) => {
      worker.terminate();
      if (!alive) return;
      const gpu = new GPUComputationRenderer(size, size, gl);
      gpu.setDataType(FloatType);
      const p0 = gpu.createTexture();
      const v0 = gpu.createTexture();
      // Start every particle on the drone surface, invisible (w = 0).
      const d = e.data.drone;
      const pa = p0.image.data as Float32Array;
      for (let i = 0; i < N; i++) {
        pa[i * 4] = d[i * 4];
        pa[i * 4 + 1] = d[i * 4 + 1];
        pa[i * 4 + 2] = d[i * 4 + 2];
        pa[i * 4 + 3] = 0;
      }
      const pos = gpu.addVariable("texturePosition", positionShader, p0);
      const vel = gpu.addVariable("textureVelocity", velocityShader, v0);
      gpu.setVariableDependencies(pos, [pos, vel]);
      gpu.setVariableDependencies(vel, [pos, vel]);
      const droneTex = dataTexture(d, size);
      const targets = e.data.targets.map((t, i) => (i === 0 ? droneTex : dataTexture(t, size)));
      Object.assign(vel.material.uniforms, {
        uTime: { value: 0 }, uDt: { value: 0 }, uDronePhase: { value: 1 }, uDissolve: drone.dissolve,
        uDrone: { value: droneTex }, uDroneCenter: { value: new Vector3() }, uDroneScale: { value: 0.1 },
        uTargetA: { value: targets[1] }, uTargetB: { value: targets[2] }, uMorph: { value: 0 }, uFreedom: { value: 1 },
        uCamera: { value: new Matrix4() },
        uShiftA: { value: new Vector2() }, uShiftB: { value: new Vector2() },
      });
      Object.assign(pos.material.uniforms, {
        uDt: { value: 0 }, uDronePhase: { value: 1 }, uDissolve: drone.dissolve, uDrone: { value: droneTex },
        uDroneMatrix: { value: drone.matrix }, uCarry: { value: new Vector3() }, uCarryAmount: { value: 0 },
      });
      const err = gpu.init();
      if (err) {
        console.warn(`particle spine disabled: ${err}`);
        gpu.dispose();
        return;
      }
      made = { gpu, pos, vel, droneTex, targets };
      spineShared.tunnel = targets[6];
      spineShared.size = size;
      spineShared.targets = e.data.targets;
      setSim(made);
    };
    return () => {
      alive = false;
      worker.terminate();
      if (made) {
        made.gpu.dispose();
        made.targets.forEach((t) => t.dispose());
      }
    };
  }, [gl, size, N]);

  const { geometry, material, zones } = useMemo(() => {
    const ref = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      ref[i * 2] = ((i % size) + 0.5) / size;
      ref[i * 2 + 1] = (Math.floor(i / size) + 0.5) / size;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute("aRef", new BufferAttribute(ref, 2));
    const zones = new Float32Array(MAX_ZONES * 4);
    const m = new ShaderMaterial({
      vertexShader: renderVertex,
      fragmentShader: renderFragment,
      uniforms: {
        uPositions: { value: null },
        uSize: { value: size >= 512 ? 0.16 : 0.24 },
        uPixelRatio: { value: 1 },
        uColorInk: { value: new Color("#FFF1DE") },
        uColorPaper: { value: new Color("#F4E4D2") }, // warm starlight on the night sky
        uColors: { value: placeholderColors },
        uColorMix: { value: 0 },
        uAway: sky.away,
        uIntensity: { value: 0.5 },
        uZones: { value: Array.from({ length: MAX_ZONES }, () => new Vector4()) },
        uZoneCount: { value: 0 },
        uFeather: { value: 28 },
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    return { geometry: g, material: m, zones };
  }, [N, size]);

  useEffect(() => trackTextZones(), []);

  useEffect(() => {
    let alive = true;
    let tex: DataTexture | null = null;
    void projectColors(size).then((t) => {
      if (!alive) return t.dispose();
      tex = t;
      baseColors.current = t;
      material.uniforms.uColors.value = t;
    });
    return () => {
      alive = false;
      tex?.dispose();
    };
  }, [material, size]);

  const st = useRef({ last: new Vector3(), init: false, center: new Vector3() });

  // The particle index (Work): one shape per project, built on first use and cached for this aspect ratio.
  // Wide screens only; on narrow ones the list has no open space beside it and the DOM shows the image.
  const baseColors = useRef<DataTexture | null>(null);
  const shapes = useRef({
    map: new Map<number, ProjectShape | null>(),
    building: new Set<number>(),
    last: null as ProjectShape | null,
    alive: true,
    builtFor: 0, // box width (px) the cached shapes were built for
    box: { top: 0, left: 0, w: 0, h: 0 }, // #work-shape in document space
  });
  // Track the #work-shape box (cached; no layout reads in the frame loop). A new width rebuilds the shapes.
  useEffect(() => {
    const sh = shapes.current;
    const el = document.getElementById("work-shape");
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      sh.box = { top: r.top + window.scrollY, left: r.left + window.scrollX, w: r.width, h: r.height };
      if (Math.abs(r.width - sh.builtFor) > 2) {
        sh.map.forEach((v) => { v?.pos.dispose(); v?.col.dispose(); });
        sh.map.clear();
        sh.last = null;
        sh.builtFor = r.width;
      }
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(document.body);
    void document.fonts.ready.then(measure);
    measure();
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const sh = shapes.current;
    sh.alive = true;
    return () => {
      sh.alive = false;
      sh.map.forEach((v) => { v?.pos.dispose(); v?.col.dispose(); });
      sh.map.clear();
      sh.building.clear();
      sh.last = null;
      useFlight.setState({ workGL: false });
    };
  }, [size]);

  useFrame((state, delta) => {
    if (!sim) return;
    const f = useFlight.getState();
    const dt = Math.min(Math.max(delta, 1 / 240), 1 / 30);
    const v = sim.vel.material.uniforms, p = sim.pos.material.uniforms;

    // Phase: the drone stage until the first waypoint, then emblem-to-emblem.
    const dronePhase = f.flightIndex < 1 ? 1 : 0;
    const i = MathUtils.clamp(Math.floor(f.flightIndex), 1, WAYPOINTS.length - 2);
    const frac = MathUtils.clamp(f.flightIndex - i, 0, 1);
    const morph = MathUtils.smoothstep(frac, 0.3, 0.85);
    let freedom = 0.05 + 0.8 * Math.pow(Math.sin(Math.PI * frac), 1.3);
    if (i === 1) freedom = Math.max(freedom, 0.7 * (1 - morph)); // the take-off cloud is mostly flow

    // Camera displacement this frame: free particles ride along with it.
    const cam = state.camera.position;
    const s = st.current;
    if (!s.init) { s.last.copy(cam); s.init = true; }
    p.uCarry.value.copy(cam).sub(s.last);
    s.last.copy(cam);
    p.uCarryAmount.value = dronePhase ? 1 : freedom * 0.9;

    s.center.setFromMatrixPosition(drone.matrix);
    v.uDroneCenter.value.copy(s.center);
    v.uDroneScale.value = drone.matrix.getMaxScaleOnAxis();
    v.uTime.value = state.clock.elapsedTime;
    v.uDt.value = p.uDt.value = dt;
    v.uDronePhase.value = p.uDronePhase.value = dronePhase;
    // Work's target is the active project's shape, laid onto the #work-shape box: built for the box's width
    // (all eight, one at a time, from the moment the flight passes Flight log), shifted onto its live position.
    const sh = shapes.current;
    const box = sh.box;
    const wide = box.w > 0;
    const halfH = -SHAPE_Z * Math.tan(MathUtils.degToRad((state.camera as PerspectiveCamera).fov / 2));
    const halfW = halfH * (view.width / view.height);
    const build = (idx: number) => {
      sh.building.add(idx);
      void buildProjectShape(PROJECTS[idx], idx, size, (box.w / view.width) * 2 * halfW).then((built) => {
        if (!sh.alive) return void (built?.pos.dispose(), built?.col.dispose());
        sh.map.set(idx, built);
        sh.building.delete(idx);
        if (built && !useFlight.getState().workGL) useFlight.setState({ workGL: true });
      });
    };
    let shape: ProjectShape | null = null;
    if (wide && f.flightIndex > 1.5 && f.flightIndex < 4.6) {
      const got = sh.map.get(f.workIndex);
      if (got === undefined && !sh.building.has(f.workIndex)) build(f.workIndex);
      else if (!sh.building.size) {
        const next = PROJECTS.findIndex((_, k) => !sh.map.has(k));
        if (next >= 0) build(next);
      }
      if (got) sh.last = got;
      shape = got ?? sh.last;
    }
    if (!wide && f.workGL) useFlight.setState({ workGL: false });
    v.uTargetA.value = i === 3 && shape ? shape.pos : sim.targets[i];
    v.uTargetB.value = i + 1 === 3 && shape ? shape.pos : sim.targets[i + 1];
    // The box's centre this frame, in camera space at the shape's depth.
    const bx = box.left + box.w / 2, by = box.top - f.scrollY + box.h / 2;
    const onto = (x: Vector2) => x.set(((bx / view.width) * 2 - 1) * halfW, (1 - (by / view.height) * 2) * halfH);
    v.uMorph.value = morph;
    // Docked on a project's shape: no wander, so the bars keep crisp edges.
    if (shape && i === 3 && frac < 0.2) freedom = Math.min(freedom, 0.05 * (frac / 0.2));
    v.uFreedom.value = freedom;
    spineShared.i = i;
    spineShared.morph = morph;
    spineShared.freedom = freedom;
    spineShared.dronePhase = dronePhase === 1;
    v.uCamera.value.copy(state.camera.matrixWorld);
    // Emblems authored off-centre (camera-space x) slide toward the centre as the screen narrows.
    const fit = MathUtils.clamp((view.width / view.height) / 1.6, 0.3, 1);
    if (i === 3 && shape) onto(v.uShiftA.value);
    else v.uShiftA.value.set(-(EMBLEM_X[i] ?? 0) * (1 - fit), 0);
    if (i + 1 === 3 && shape) onto(v.uShiftB.value);
    else v.uShiftB.value.set(-(EMBLEM_X[i + 1] ?? 0) * (1 - fit), 0);

    sim.gpu.compute();

    const m = material.uniforms;
    m.uPositions.value = sim.gpu.getCurrentRenderTarget(sim.pos).texture;
    // Additive points: a docked shape packs the whole system into a small area, so it's drawn dim (a fine
    // dotted silhouette, not a white blob); the spread-out stream is drawn brighter. Scaled by count.
    // A dark sky needs a little more light for the same visibility (and zones keep it off the text there).
    const darkBoost = 1 + 1.2 * Math.max(0, -sky.away.value);
    const docked = (size >= 512 ? 0.022 : 0.08) * darkBoost, stream = size >= 512 ? 0.4 : 0.85;
    const flow = dronePhase ? 1 : MathUtils.smoothstep(freedom, 0.25, 0.9);
    m.uIntensity.value = (dronePhase ? (size >= 512 ? 0.5 : 0.9) : MathUtils.lerp(docked, stream, flow)) * (1 - MathUtils.smoothstep(f.hyperT, 0.05, 0.4)); // the streaks take over in the jump
    // Colour: a faint tint of the work everywhere, the full colours when the spine docks at Work.
    const atWork = Math.max(0, 1 - Math.abs(f.flightIndex - 3) * 1.6);
    m.uColorMix.value = dronePhase ? 0.15 : 0.3 + 0.7 * atWork;
    // At Work the cloud *is* the project's image: its own colours, and bright enough to read.
    m.uColors.value = shape && atWork > 0.3 ? shape.col : (baseColors.current ?? placeholderColors);
    if (shape) m.uIntensity.value *= 1 + 2.4 * atWork;
    // Contact sits on its own (the footer would cut a shape in half); the jump's streaks are separate.
    if (!f.hyper) m.uIntensity.value *= 1 - MathUtils.smoothstep(f.flightIndex, 5.4, 5.85);
    // Near the drone the particles are only ~3 units from the lens: draw them bigger there.
    m.uSize.value = (size >= 512 ? 0.16 : 0.24) * (dronePhase ? 2.6 : 1) * (shape ? 1 + atWork : 1);
    const dpr = state.gl.getPixelRatio();
    m.uPixelRatio.value = dpr;
    // Zones only matter under paper text; skip the work otherwise.
    const n = sky.away.value < 0.99 ? writeZones(zones, view.width, view.height, dpr) : 0;
    for (let k = 0; k < n; k++) (m.uZones.value as Vector4[])[k].fromArray(zones, k * 4);
    m.uZoneCount.value = n;
    if (points.current) points.current.visible = !(dronePhase && drone.dissolve.value < 0.001);
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={1} />;
}
