"use client";
// Lenis → GSAP ticker → ScrollTrigger → store → CSS vars (and, from Phase 2, R3F).
// One clock: gsap.ticker drives Lenis and everything that reads scroll.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { themeAt } from "./altitude";
import { useFlight } from "./store";
import { WAYPOINTS, altitudeAt, flightIndexAt, type WaypointId } from "./waypoints";

gsap.registerPlugin(ScrollTrigger);

let lenis: Lenis | null = null;

export type FlightHandle = { destroy: () => void };

/**
 * Start scroll tracking. `smooth` enables Lenis and the per-frame sky/theme; without it the page
 * uses native scroll and static per-section themes, and only the waypoint + altimeter update.
 */
export function startFlight({ smooth }: { smooth: boolean }): FlightHandle {
  const root = document.documentElement;
  const sections = WAYPOINTS.map((w) => ({ w, el: document.getElementById(w.id) })).filter(
    (s): s is { w: (typeof WAYPOINTS)[number]; el: HTMLElement } => !!s.el,
  );

  let anchors: { scroll: number; altitude: number }[] = [];
  const measure = () => {
    anchors = sections.map(({ w, el }) => ({ scroll: Math.max(0, el.offsetTop - innerHeight * 0.15), altitude: w.altitude }));
    anchors[0].scroll = 0;
    // The last section docks when the page bottoms out.
    anchors[anchors.length - 1].scroll = Math.min(anchors[anchors.length - 1].scroll, ScrollTrigger.maxScroll(window));
  };

  if (smooth) {
    lenis = new Lenis({ autoRaf: false, lerp: 0.1, wheelMultiplier: 0.9 });
    lenis.on("scroll", ScrollTrigger.update);
  }
  const raf = (time: number) => lenis?.raf(time * 1000);
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);

  // Per-frame writes. Only touch the DOM when a value actually changes.
  let lastSky = "";
  let lastThrottle = -1;
  const writeTheme = (altitude: number) => {
    const t = themeAt(altitude);
    if (t.sky === lastSky) return;
    lastSky = t.sky;
    root.style.setProperty("--sky", t.sky);
    root.style.setProperty("--text", t.text);
    root.style.setProperty("--text-2", t.textMuted);
    root.style.setProperty("--plate", t.plate);
    root.style.setProperty("--plate-a", t.plateOn ? "1" : "0");
    root.dataset.dark = String(t.dark);
  };
  const tick = () => {
    const y = lenis ? lenis.scroll : window.scrollY;
    const v = lenis ? lenis.velocity * 60 : 0; // px/s
    const s = useFlight.getState();
    const altitude = altitudeAt(y, anchors);
    const target = smooth ? Math.min(1, Math.abs(v) / 2600) : 0;
    const throttle = s.throttle + (target - s.throttle) * (target > s.throttle ? 0.18 : 0.06);
    useFlight.setState({
      altitude,
      flightIndex: flightIndexAt(y, anchors),
      velocity: v,
      throttle,
      progress: y / Math.max(1, ScrollTrigger.maxScroll(window)),
    });

    if (smooth) {
      writeTheme(altitude);
      const q = Math.round(throttle * 100) / 100;
      if (q !== lastThrottle) {
        lastThrottle = q;
        root.style.setProperty("--throttle", String(q));
      }
    }
  };
  gsap.ticker.add(tick);

  // Active waypoint: the section that holds the viewport's centre line.
  const triggers = sections.map(({ w, el }) =>
    ScrollTrigger.create({
      trigger: el,
      start: "top 55%",
      end: "bottom 55%",
      onToggle: (self) => {
        if (!self.isActive) return;
        useFlight.setState({ wp: w.id });
        // Static modes: the fixed chrome (top bar, altimeter) takes the active section's theme.
        if (!smooth) writeTheme(w.altitude);
      },
    }),
  );

  ScrollTrigger.addEventListener("refresh", measure);
  measure();
  ScrollTrigger.refresh();

  const onVisibility = () => {
    if (document.hidden) {
      gsap.ticker.sleep();
      lenis?.stop();
    } else {
      gsap.ticker.wake();
      lenis?.start();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    destroy() {
      document.removeEventListener("visibilitychange", onVisibility);
      ScrollTrigger.removeEventListener("refresh", measure);
      triggers.forEach((t) => t.kill());
      gsap.ticker.remove(tick);
      gsap.ticker.remove(raf);
      lenis?.destroy();
      lenis = null;
      for (const p of ["--sky", "--text", "--text-2", "--plate", "--plate-a", "--throttle"]) root.style.removeProperty(p);
      delete root.dataset.dark;
    },
  };
}

/** Fly to a waypoint. Moves focus to the section heading once there, for keyboard and screen-reader users. */
export function flyTo(id: WaypointId | string) {
  const el = document.getElementById(id);
  if (!el) return;
  const focus = () => {
    const h = el.querySelector<HTMLElement>("h1, h2");
    h?.focus({ preventScroll: true });
  };
  if (lenis) {
    lenis.scrollTo(el, { offset: 0, duration: 1.8, easing: (t) => 1 - Math.pow(1 - t, 4), onComplete: focus });
  } else {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
    focus();
  }
}

export function lockScroll(locked: boolean) {
  if (locked) lenis?.stop();
  else lenis?.start();
  document.documentElement.classList.toggle("scroll-locked", locked);
}
