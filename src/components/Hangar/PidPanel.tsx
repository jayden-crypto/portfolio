"use client";
import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { hangar } from "@/lib/hangarBridge";
import type { Gains } from "@/lib/pid";
import { DEFAULT_ATTITUDE, GAIN_RANGES } from "@/lib/gains";
import s from "./Hangar.module.css";

const LABELS: Record<keyof Gains, { name: string; hint: string; step: number }> = {
  kp: { name: "Kp", hint: "proportional: how hard it pushes back", step: 0.1 },
  ki: { name: "Ki", hint: "integral: removes steady offset", step: 0.05 },
  kd: { name: "Kd", hint: "derivative: damps the swing", step: 0.02 },
};

/** Gains sliders, a live error sparkline, and the honest label. Drives whichever simulation is running. */
export function PidPanel() {
  const [gains, setGains] = useState<Gains>({ ...DEFAULT_ATTITUDE });
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    hangar.gains = { ...gains };
  }, [gains]);

  // Sparkline: drawn on the shared gsap clock, only while on screen and a simulation is running.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let visible = false;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(c);
    const ctx = c.getContext("2d");
    const draw = () => {
      if (!visible || !ctx || !hangar.running) return;
      const dpr = Math.min(2, devicePixelRatio);
      const w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const ink = getComputedStyle(c).color;
      // Scale: 0 to 30° of error.
      const max = (30 * Math.PI) / 180;
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = ink;
      ctx.fillRect(0, h - 1, w, 1);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const n = hangar.errors.length;
      for (let i = 0; i < n; i++) {
        const v = hangar.errors[(hangar.head + i) % n];
        const x = (i / (n - 1)) * w, y = h - 2 - Math.min(1, v / max) * (h - 4);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    };
    gsap.ticker.add(draw);
    return () => {
      gsap.ticker.remove(draw);
      io.disconnect();
    };
  }, []);

  return (
    <form className={`panel ${s.pid}`} aria-labelledby="pid-title" onSubmit={(e) => e.preventDefault()}>
      <h3 id="pid-title" className={s.pidTitle}>
        <span className={s.live} aria-hidden="true" /> Attitude controller
      </h3>
      {(Object.keys(LABELS) as (keyof Gains)[]).map((k) => (
        <div key={k} className={s.gain}>
          <label htmlFor={`gain-${k}`}>
            <span className={s.gainName}>{LABELS[k].name}</span> <span className={s.gainHint}>{LABELS[k].hint}</span>
          </label>
          <input
            id={`gain-${k}`}
            type="range"
            min={GAIN_RANGES[k][0]}
            max={GAIN_RANGES[k][1]}
            step={LABELS[k].step}
            value={gains[k]}
            onChange={(e) => setGains((g) => ({ ...g, [k]: Number(e.target.value) }))}
          />
          <output htmlFor={`gain-${k}`} className={s.gainValue}>
            {gains[k].toFixed(2)}
          </output>
        </div>
      ))}
      <figure className={s.spark}>
        <canvas ref={canvas} className={s.sparkCanvas} aria-hidden="true" />
        <figcaption>Attitude error, last 5 seconds (0 to 30°)</figcaption>
      </figure>
      <button type="button" className="btn btn--ghost" onClick={() => setGains({ ...DEFAULT_ATTITUDE })}>
        Reset gains
      </button>
      <p className={s.honest}>
        Simplified attitude controller: altitude and roll/pitch PID with an X-quad mixer, position hold, and
        turtle mode (motors reverse to flip it upright). A demo, not flight code.
      </p>
    </form>
  );
}
