"use client";
import { useEffect, useRef, useState } from "react";
import s from "./Hangar.module.css";

/** Without the WebGL hangar: the same controller in 2D, side-on, started on request. */
export function Fallback() {
  const [on, setOn] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!on || !canvas.current) return;
    let stop: (() => void) | null = null;
    let alive = true;
    void import("./sim2d").then(({ startSim }) => {
      if (alive && canvas.current) stop = startSim(canvas.current, { reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches });
    });
    return () => {
      alive = false;
      stop?.();
    };
  }, [on]);

  return (
    <div className={s.fallback}>
      {on ? (
        <>
          <canvas ref={canvas} className={s.fallbackCanvas} aria-label="Side view of the drone simulation" role="img" />
          <p className={s.fallbackHint}>Click or tap either side to knock the drone. Then try the gains.</p>
        </>
      ) : (
        <button type="button" className="btn" onClick={() => setOn(true)}>
          Start simulation
        </button>
      )}
    </div>
  );
}
