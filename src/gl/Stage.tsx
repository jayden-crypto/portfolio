"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { Color, MathUtils } from "three";
import { useFlight } from "@/lib/store";
import { Clouds } from "./clouds/Clouds";
import { FlightCamera } from "./flight/FlightCamera";
import { TIERS, type StageTier } from "./quality";
import { Sky } from "./sky/Sky";
import { Stars } from "./sky/Stars";
import { sky, themeCached } from "./skyState";

/** The one persistent WebGL context, fixed behind the DOM. */
export default function Stage({ tier }: { tier: StageTier }) {
  const q = TIERS[tier];
  const [ready, setReady] = useState(false);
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
        <SkySync />
        <FlightCamera />
        <Sky />
        <Stars count={q.stars} />
        <Clouds count={q.clouds} />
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
function Clock({ tier }: { tier: StageTier }) {
  const advance = useThree((s) => s.advance);
  const setDpr = useThree((s) => s.setDpr);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    // ?probe: measure each frame's full cost (CPU + GPU via finish()) for scripts/fps.mjs.
    // Never on in normal use: finish() stalls the pipeline.
    const probe = new URLSearchParams(location.search).has("probe");
    const ctx = gl.getContext();
    const cost: number[] = [];
    if (probe) (window as unknown as { __frameCost: number[] }).__frameCost = cost;
    let frame = 0;
    let last = performance.now();
    const samples: number[] = [];
    let dpr = Math.min(window.devicePixelRatio, TIERS[tier].dpr[1]);
    const w = window as unknown as { __stage?: object };
    w.__stage = { tier, dpr };

    const tick = () => {
      const now = performance.now();
      const s = useFlight.getState();
      const resting = Math.abs(s.velocity) < 2 && s.throttle < 0.01;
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
        advance(now);
        ctx.finish();
        cost.push(performance.now() - t0);
      } else advance(now);
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, [advance, setDpr, gl, tier]);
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
    sky.sun.value = Math.max(0, a) * (1 - MathUtils.smoothstep(alt, 0, 9000));
    sky.stars.value = MathUtils.smoothstep(alt, 22000, 60000);
    sky.time.value = state.clock.elapsedTime;
    state.gl.setClearColor(sky.bottom.value);
  });
  return null;
}

const WARM_WHITE = new Color("#FFF6EC");
