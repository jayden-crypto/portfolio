"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Color, MathUtils } from "three";
import { useFlight } from "@/lib/store";
import { activity } from "./activity";
import { Clouds } from "./clouds/Clouds";
import { Drone } from "./drone/Drone";
import { Spine } from "./particles/Spine";
import { Carousel } from "./work/Carousel";
import { makeHyperPost } from "./hyperspace/post";
import { Streaks } from "./hyperspace/Streaks";
import { Hud } from "./hud/Hud";
import { HeroLayer } from "./hero/HeroLayer";
import { FlightCamera } from "./flight/FlightCamera";
import { TIERS, type StageTier } from "./quality";
import { Sky } from "./sky/Sky";
import { Stars } from "./sky/Stars";
import { sky, themeCached } from "./skyState";

/** The one persistent WebGL context, fixed behind the DOM. */
export default function Stage({ tier }: { tier: StageTier }) {
  const q = TIERS[tier];
  const [ready, setReady] = useState(false);
  // Once the stage has faded in, the shell stops painting its own sky background.
  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => document.documentElement.setAttribute("data-gl", ""), 950);
    return () => {
      window.clearTimeout(id);
      document.documentElement.removeAttribute("data-gl");
    };
  }, [ready]);
  return (
    <div className="stage" data-ready={ready || undefined} aria-hidden="true">
      <Canvas
        frameloop="never"
        flat
        dpr={q.dpr}
        gl={{ antialias: false, alpha: false, stencil: false, powerPreference: "high-performance" }}
        camera={{ fov: 50, near: 0.1, far: 4000, position: [0, 0.6, 0] }}
        onCreated={({ gl }) => {
          gl.setClearColor(new Color(themeCached(0).sky));
          requestAnimationFrame(() => setReady(true));
        }}
      >
        <Clock tier={tier} />
        <Renderer />
        <SkySync />
        <FlightCamera />
        <Sky />
        <Stars count={q.stars} />
        <Clouds count={q.clouds} />
        <Drone />
        <Spine size={q.particles} />
        <Carousel textureScale={q.cardTexture} />
        <HangarMount />
        <Streaks count={q.streaks} />
        <Hud particles={q.particles * q.particles} />
        <HeroLayer fluid={q.fluid} />
      </Canvas>
    </div>
  );
}

/**
 * One clock: R3F renders from gsap.ticker (frameloop="never"), the same tick that drives Lenis and
 * ScrollTrigger, so camera and scroll can't drift by a frame. When the page is at rest the scene
 * renders at half rate (clouds drift slowly); the ticker itself sleeps while the tab is hidden.
 * If frames run long on a high-DPR screen, DPR steps down once.
 */
// advance() takes a timestamp in SECONDS: with frameloop="never", R3F sets clock.elapsedTime to it and
// derives useFrame's delta from it. (Passing milliseconds made every delta hit its clamp and every
// time-driven effect run at the wrong speed.)
function Clock({ tier }: { tier: StageTier }) {
  const advance = useThree((s) => s.advance);
  const setDpr = useThree((s) => s.setDpr);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    // ?probe: measure each frame's full cost (CPU + GPU via finish()) for scripts/fps.mjs.
    // Never on in normal use: finish() stalls the pipeline.
    const probe = new URLSearchParams(location.search).has("probe");
    const ctx = gl.getContext();
    const cost: { gl: number; dom: number; style: number; layout: number }[] = [];
    if (probe) (window as unknown as { __frameCost: typeof cost }).__frameCost = cost;
    let frame = 0;
    let last = performance.now();
    const samples: number[] = [];
    let dpr = Math.min(window.devicePixelRatio, TIERS[tier].dpr[1]);
    const w = window as unknown as { __stage?: object };
    w.__stage = { tier, dpr };

    const tick = () => {
      const now = performance.now();
      const s = useFlight.getState();
      const resting = Math.abs(s.velocity) < 2 && s.throttle < 0.01 && !activity.hero && !activity.work && !activity.hangar && !s.hyper;
      if (resting && frame++ % 2) return;
      samples.push(now - last);
      last = now;
      if (samples.length >= 120) {
        samples.sort((a, b) => a - b);
        const p90 = samples[Math.floor(samples.length * 0.9)];
        samples.length = 0;
        if (!resting && p90 > 22 && dpr > 1) {
          dpr = Math.max(1, dpr - 0.5);
          setDpr(dpr);
          w.__stage = { tier, dpr };
        }
      }
      if (probe) {
        const t0 = performance.now();
        advance(now / 1000);
        ctx.finish();
        const t1 = performance.now();
        void getComputedStyle(document.body).color; // flush style only
        const t2 = performance.now();
        void document.documentElement.offsetHeight; // then layout
        const t3 = performance.now();
        cost.push({ gl: t1 - t0, dom: t3 - t1, style: t2 - t1, layout: t3 - t2 });
      } else advance(now / 1000);
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, [advance, setDpr, gl, tier]);
  return null;
}

// Rapier (836 KB gz) loads only when the visitor is past Flight log, on the way to the hangar.
const HangarScene = lazy(() => import("./hangar/HangarScene"));
function HangarMount() {
  const [on, setOn] = useState(() => useFlight.getState().flightIndex > 2.5);
  useEffect(() => {
    if (on) return;
    return useFlight.subscribe((st) => {
      if (st.flightIndex > 2.5) setOn(true);
    });
  }, [on]);
  return on ? (
    <Suspense fallback={null}>
      <HangarScene />
    </Suspense>
  ) : null;
}

/** Priority 1: the world. Overlay layers (the hero) render at priority 2 on top. During the hyperspace jump
 *  the world goes through the post pass (radial blur, chromatic aberration, bloom) instead. */
function Renderer() {
  const post = useMemo(() => makeHyperPost(), []);
  useEffect(() => () => post.dispose(), [post]);
  useFrame(({ gl, scene, camera }) => {
    const t = useFlight.getState().hyperT;
    if (t > 0.001) return post.render(gl, scene, camera, t);
    gl.setRenderTarget(null);
    gl.render(scene, camera);
  }, 1);
  return null;
}

/** Writes this frame's sky colors into the shared uniforms. */
function SkySync() {
  const away = useRef(1);
  useFrame((state, dt) => {
    const alt = useFlight.getState().altitude;
    const t = themeCached(alt);
    sky.top.value.set(t.skyTop);
    sky.bottom.value.set(t.skyBottom);
    // Ease through the ink/paper flip so clouds fade through the sky color instead of popping.
    away.current = MathUtils.damp(away.current, t.away, 6, dt);
    sky.away.value = away.current;
    const a = away.current;
    if (a >= 0) sky.cloud.value.set(t.skyBottom).lerp(WARM_WHITE, 0.78 * a);
    else sky.cloud.value.set(t.skyBottom).multiplyScalar(1 - 0.5 * -a);
    // Dusk glow fades out over the first 6 km; stars are out from the ground (it's night) and fill in as we climb.
    sky.sun.value = 1 - MathUtils.smoothstep(alt, 0, 6000);
    sky.stars.value = 0.35 + 0.65 * MathUtils.smoothstep(alt, 3000, 45000);
    sky.time.value = state.clock.elapsedTime;
    state.gl.setClearColor(sky.bottom.value);
  });
  return null;
}

const WARM_WHITE = new Color("#FFF6EC");
