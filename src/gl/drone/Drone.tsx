"use client";
import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Scene,
  AdditiveBlending,
  BufferAttribute,
  Color,
  DoubleSide,
  type Group,
  MathUtils,
  type Material,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Mesh,
  type PerspectiveCamera,
  SphereGeometry,
  Vector3,
} from "three";
import { PALETTE } from "@/lib/altitude";
import { useFlight } from "@/lib/store";
import { drone } from "../droneState";
import { dissolveThreshold } from "../particles/sample";
import { MOTORS, ROTOR, R_MAX, bladeThresholds, buildBlade, buildDisc, buildFrame } from "./build";

/**
 * The hero quadcopter, built from primitives. It hangs from a DOM anchor (#drone-anchor) so the layout,
 * not the shader, decides where it flies: always in open sky, never behind text (it's darker than the sky,
 * and under ink text GL may only lighten). As the visitor scrolls past the hero it takes off and burns
 * away from the rotor tips inward; the particle spine is born at the burning edge.
 */

/** Adds the dissolve: discard behind the front, a warm emissive rim at it. */
function dissolving<T extends Material>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uDissolve = drone.dissolve;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aThreshold;\nvarying float vTh;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTh = aThreshold;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uDissolve;\nvarying float vTh;")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vTh < uDissolve) discard;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\nfloat edge = (1.0 - smoothstep(0.0, 0.05, vTh - uDissolve)) * step(0.001, uDissolve);\ntotalEmissiveRadiance += vec3(1.0, 0.84, 0.62) * edge * 2.4;",
      );
  };
  m.customProgramCacheKey = () => "dissolve";
  return m;
}

const DEPTH = 3.2; // units in front of the camera

export function Drone() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const root = useRef<Group>(null);
  // Its own scene, drawn after the hero overlay (the portrait), so the drone flies in front of the photo.
  const ownScene = useMemo(() => new Scene(), []);
  const props = useRef<(Mesh | null)[]>([]);
  const strobe = useRef<Mesh>(null);

  const parts = useMemo(() => {
    const frame = buildFrame();
    const frameMat = dissolving(new MeshStandardMaterial({ color: new Color("#5E6880"), metalness: 0.12, roughness: 0.42 }));
    const bladeGeo = MOTORS.map((m) => {
      const g = buildBlade();
      g.setAttribute("aThreshold", new BufferAttribute(bladeThresholds(g, m), 1));
      return g;
    });
    const bladeMat = dissolving(new MeshStandardMaterial({ color: new Color("#5A6378"), metalness: 0.1, roughness: 0.5, side: DoubleSide }));
    const disc = buildDisc();
    const discMat = new MeshBasicMaterial({ color: new Color(PALETTE.paper), transparent: true, opacity: 0.1, depthWrite: false, side: DoubleSide });
    // Nav lights: port red, starboard green (on the outer rings), white strobe at the tail.
    const lights = [
      { pos: [MOTORS[0][0] - ROTOR * 0.75, 0.05, MOTORS[0][2]] as const, color: PALETTE.navRed },
      { pos: [MOTORS[1][0] + ROTOR * 0.75, 0.05, MOTORS[1][2]] as const, color: PALETTE.navGreen },
    ].map((l) => ({ ...l, th: dissolveThreshold(l.pos[0], l.pos[1], l.pos[2], R_MAX) }));
    const bulb = new SphereGeometry(0.013, 10, 8);
    const glow = new SphereGeometry(0.05, 12, 10);
    const strobeTh = dissolveThreshold(0, 0.02, 0.24, R_MAX);
    return { frame, frameMat, bladeGeo, bladeMat, disc, discMat, lights, bulb, glow, strobeTh };
  }, []);

  // Two DOM anchors, both in open sky: hovering in the hero (#drone-anchor) and burning away in the empty
  // take-off stretch below it (#drone-away). Both scroll with the page, so the drone's whole path stays in
  // the layout's free space. Geometry is cached: reading getBoundingClientRect per frame forces a layout.
  const anchors = useRef({
    home: { el: null as HTMLElement | null, top: 0, left: 0, w: 0, h: 0 },
    away: { el: null as HTMLElement | null, top: 0, left: 0, w: 0, h: 0 },
  });
  useEffect(() => {
    const a = anchors.current;
    a.home.el = document.getElementById("drone-anchor");
    a.away.el = document.getElementById("drone-away");
    const measure = () => {
      for (const k of ["home", "away"] as const) {
        const el = a[k].el;
        if (!el) continue;
        const r = el.getBoundingClientRect();
        Object.assign(a[k], { top: r.top + window.scrollY, left: r.left + window.scrollX, w: r.width, h: r.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const k of ["home", "away"] as const) if (a[k].el) ro.observe(a[k].el!);
    ro.observe(document.body);
    void document.fonts.ready.then(measure);
    return () => ro.disconnect();
  }, []);

  const v = useMemo(() => ({ ndc: new Vector3(), dir: new Vector3(), pos: new Vector3() }), []);

  useFrame((state) => {
    const g = root.current;
    const { home, away } = anchors.current;
    if (!g || !home.el) return;
    const f = useFlight.getState();
    const t = state.clock.elapsedTime;

    // Take-off. Wide layouts fly in screen space, so the drone stays in view at any scroll speed: it holds where
    // it hovered while the hero scrolls away under it, glides to the take-off spot (the #drone-away anchor's
    // column, 40% down the screen, open sky by then), and burns out by ~85% of a screen of scrolling, before Flight log arrives.
    // Narrow layouts stack the portrait between the two anchors, so there the drone burns where it hovers,
    // driven by its own screen position (55% → 12% of the viewport), so the burn is always in view.
    const narrow = size.width < 761;
    const sv = f.scrollY / size.height; // scroll in screens
    // Two moves, so it never crosses the portrait (which scrolls up under it): first sideways, clear of the
    // photo's column while the photo is still below it; then down into the take-off sky, burning as it goes.
    const goX = away.el && !narrow ? MathUtils.smootherstep(sv, 0.0, 0.12) : 0;
    const go = away.el && !narrow ? MathUtils.smootherstep(sv, 0.14, 0.6) : 0;
    const homeY = (home.top + home.h / 2 - f.scrollY) / size.height;
    const d = (narrow ? 1 - MathUtils.smoothstep(homeY, 0.12, 0.55) : MathUtils.smoothstep(sv, 0.4, 0.85)) * 1.08;
    drone.dissolve.value = d;
    g.visible = d < 1.05 && f.altitude < 4000;
    if (!g.visible) return;

    // Screen position: from the hover point (as laid out at the top of the page) to the take-off spot; on narrow
    // layouts it rides with the page. Size from the anchors' widths (smaller = farther).
    const lerp = MathUtils.lerp;
    const startY = home.top + home.h / 2 - (narrow ? f.scrollY : 0);
    const cx = lerp(home.left + home.w / 2, away.left + away.w / 2, goX);
    const cy = lerp(startY, size.height * 0.4, go);
    const w = lerp(home.w, away.w, goX);
    // FlightCamera moved the camera this frame, but its matrixWorld is only refreshed at render: refresh it now,
    // or unproject mixes last frame's transform with this frame's position and the drone slides off while scrolling.
    camera.updateMatrixWorld();
    v.ndc.set((cx / size.width) * 2 - 1, -(cy / size.height) * 2 + 1, 0.5).unproject(camera);
    v.dir.copy(v.ndc).sub(camera.position).normalize();
    v.pos.copy(camera.position).addScaledVector(v.dir, DEPTH);
    const worldW = 2 * DEPTH * Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const scale = ((w / size.width) * worldW) / (2 * R_MAX);

    // Hover: a slow bob and a breathing wobble.
    g.position.copy(v.pos);
    g.position.y += Math.sin(t * 1.4) * 0.025 * scale;
    g.quaternion.copy(camera.quaternion);
    // Seen from a little above and three-quarters on, so the X and the props read at a glance.
    g.rotateX(0.62 - go * 0.3 + Math.sin(t * 0.9) * 0.02);
    g.rotateY(-0.62 + Math.sin(t * 0.5) * 0.06);
    g.rotateZ(Math.sin(t * 1.1 + 0.4) * 0.025);
    g.scale.setScalar(scale);
    g.updateMatrixWorld();
    drone.matrix.copy(g.matrixWorld);
    drone.ready = true;

    // Props: fast spin (alternating direction), discs fade as the rings burn.
    props.current.forEach((p, i) => p && (p.rotation.y = t * (i % 2 ? -38 : 38)));
    parts.discMat.opacity = 0.1 * (1 - MathUtils.smoothstep(d, 0.15, 0.45));
    // Strobe: double flash once a second.
    if (strobe.current) {
      const ph = t % 1.2;
      strobe.current.visible = (ph < 0.06 || (ph > 0.16 && ph < 0.22)) && d < parts.strobeTh;
    }
    g.children.forEach((c) => {
      const th = c.userData.th as number | undefined;
      if (th !== undefined) c.visible = d < th;
    });
  });

  // Draw pass: after the hero overlay (2), before the genie (3); depth cleared so it sits in front.
  useFrame(({ gl }) => {
    if (!root.current?.visible) return;
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(null);
    gl.clearDepth();
    gl.render(ownScene, camera);
    gl.autoClear = autoClear;
  }, 2.5);

  return createPortal(
    <group ref={root} visible={false}>
      <hemisphereLight args={[new Color("#FFE7D2"), new Color("#5A4030"), 2.2]} />
      <directionalLight position={[2.5, 3, 2]} intensity={2.6} color="#FFD9B0" />
      <directionalLight position={[-2, 0.5, -2]} intensity={1.1} color={PALETTE.accent} />
      <mesh geometry={parts.frame} material={parts.frameMat} />
      {MOTORS.map((m, i) => (
        <group key={i} position={[m[0], m[1] + 0.045, m[2]]}>
          <mesh ref={(el) => void (props.current[i] = el)} geometry={parts.bladeGeo[i]} material={parts.bladeMat} />
          <mesh geometry={parts.disc} material={parts.discMat} renderOrder={2} />
        </group>
      ))}
      {parts.lights.map((l) => (
        <group key={l.color} position={l.pos as unknown as [number, number, number]} userData={{ th: l.th }}>
          <mesh geometry={parts.bulb}>
            <meshBasicMaterial color={l.color} />
          </mesh>
          <mesh geometry={parts.glow}>
            <meshBasicMaterial color={l.color} transparent opacity={0.35} blending={AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <mesh ref={strobe} geometry={parts.glow} position={[0, 0.02, 0.24]}>
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.9} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>,
    ownScene,
  );
}
