"use client";
import { useEffect, useRef, useState } from "react";
import { flyTo } from "@/lib/scroll";
import { useFlight } from "@/lib/store";
import { NAV_WAYPOINTS, formatAltitude } from "@/lib/waypoints";
import s from "./Chrome.module.css";

/**
 * Altimeter: scroll progress, section nav and the altitude story in one instrument.
 * Modelled on a primary-flight-display altitude tape: the tape scrolls past a fixed readout,
 * waypoints are "bugs" on the tape, and the active one carries a green nav light.
 * Per-frame values are written straight to the DOM; React only re-renders when the waypoint changes.
 */
export function Altimeter() {
  const wp = useFlight((st) => st.wp);
  const [open, setOpen] = useState(false);
  const readout = useRef<HTMLSpanElement>(null);
  const mobileReadout = useRef<HTMLSpanElement>(null);
  const tape = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let lastText = "";
    let lastPos = -1;
    const n = NAV_WAYPOINTS.length;
    return useFlight.subscribe((st) => {
      const alt = st.altitude;
      // Fractional position along the waypoint ladder.
      let pos = n - 1;
      for (let i = 0; i < n - 1; i++) {
        const a = NAV_WAYPOINTS[i].altitude, b = NAV_WAYPOINTS[i + 1].altitude;
        if (alt <= b) { pos = i + (alt - a) / (b - a); break; }
      }
      const t = pos / (n - 1);
      const text = formatAltitude(alt);
      if (text !== lastText) {
        lastText = text;
        if (readout.current) readout.current.textContent = text;
        if (mobileReadout.current) mobileReadout.current.textContent = text;
      }
      if (Math.abs(t - lastPos) > 0.0005) {
        lastPos = t;
        cursor.current?.style.setProperty("--t", t.toFixed(4));
        tape.current?.style.setProperty("--shift", `${(alt / 50).toFixed(1)}px`);
      }
    });
  }, []);

  return (
    <nav className={s.altimeter} aria-label="Waypoints" data-open={open || undefined} data-text-zone="fixed">
      <div className={s.tape} ref={tape} aria-hidden="true" />
      <div className={s.cursor} ref={cursor} aria-hidden="true">
        <span ref={readout} className={s.readout}>
          0 m
        </span>
      </div>
      <button type="button" className={s.toggle} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="visually-hidden">Waypoints, current: {NAV_WAYPOINTS.find((w) => w.id === wp)?.label ?? "Ground"}</span>
        <span aria-hidden="true" className={s.toggleDot} />
        <span aria-hidden="true" ref={mobileReadout}>
          0 m
        </span>
      </button>
      <ol className={s.ladder}>
        {NAV_WAYPOINTS.map((w) => (
          <li key={w.id}>
            <a
              href={`#${w.id}`}
              aria-current={wp === w.id ? "location" : undefined}              onClick={(e) => {
                e.preventDefault();
                setOpen(false);
                flyTo(w.id);
              }}
            >
              <span className={s.bug} aria-hidden="true" />
              <span className={s.label}>{w.label}</span>
              <span className={s.alt}>{formatAltitude(w.altitude)}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
