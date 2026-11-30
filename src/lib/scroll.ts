"use client";
// Lenis → GSAP ticker → ScrollTrigger → store → CSS vars (and, from Phase 2, R3F).
// One clock: gsap.ticker drives Lenis and everything that reads scroll.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { themeAt } from "./altitude";
import { canJump, useFlight } from "./store";
import { WAYPOINTS, altitudeAt, flightIndexAt, type WaypointId } from "./waypoints";

gsap.registerPlugin(ScrollTrigger);

let lenis: Lenis | null = null;
// `holdUntil`: while goToWork's scroll runs, the index stays on the requested card. A time limit, not just
// onComplete, because a user scroll interrupts Lenis's scrollTo and its onComplete never fires.
const work = { top: 0, span: 1, n: 0, holdUntil: 0 };

export type FlightHandle = { destroy: () => void };

/**
 * Start scroll tracking. `smooth` enables Lenis and the per-frame sky/theme; without it the page
 * uses native scroll and static per-section themes, and only the waypoint + altimeter update.
 */
export function startFlight({ smooth }: { smooth: boolean }): FlightHandle {
  // Theme variables live on #shell, not :root (see globals.css): root style changes restyle everything.
  const root = document.getElementById("shell") ?? document.documentElement;
  const sections = WAYPOINTS.map((w) => ({ w, el: document.getElementById(w.id) })).filter(
    (s): s is { w: (typeof WAYPOINTS)[number]; el: HTMLElement } => !!s.el,
  );

  let anchors: { scroll: number; altitude: number }[] = [];
  // Work pin: while the WebGL turntable is up, the Work section is tall and its content sticky, and the
  // scroll position through it *is* the turntable angle (see goToWork for the other controls).
  const workEl = document.getElementById("work");
  const measureWork = () => {
    const n = document.querySelectorAll("#work-cards > li").length;
    work.top = workEl?.offsetTop ?? 0;
    work.span = Math.max(1, (workEl?.offsetHeight ?? 0) - innerHeight);
    work.n = n;
  };
  const measure = () => {
    measureWork();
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

  // Per-frame writes. A custom-property write restyles every element that inherits it, so: each theme
  // variable is written only when it changes perceptibly (≥ 3/255 in a channel; muted text and the plate
  // are banded by altitude in themeAt, so they change ~26 times per climb); --sky is skipped once WebGL
  // draws the sky (html[data-gl]); and --throttle goes on the hero name alone, only while it's on screen.
  const html = document.documentElement;
  const heroName = document.getElementById("hero-name");
  const written = new Map<string, string>();
  const near = (a: string, b: string) => {
    if (!b) return false;
    for (let i = 1; i < 7; i += 2) if (Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) >= 3) return false;
    return true;
  };
  const set = (name: string, value: string, colorTolerance = false, el: HTMLElement = root) => {
    const prev = written.get(name) ?? "";
    if (value === prev || (colorTolerance && near(value, prev))) return;
    written.set(name, value);
    el.style.setProperty(name, value);
  };
  const writeTheme = (altitude: number) => {
    const t = themeAt(altitude);
    if (!html.hasAttribute("data-gl")) set("--sky", t.sky, true);
    set("--text", t.text);
    set("--text-2", t.textMuted, true);
    set("--plate", t.plate, true);
    set("--plate-a", t.plateOn ? "1" : "0");
  };
  const HERO_ZONE = 1800; // m: above this the hero name is off screen

  const tick = () => {
    const y = lenis ? lenis.scroll : window.scrollY;
    const v = lenis ? lenis.velocity * 60 : 0; // px/s
    const s = useFlight.getState();
    const altitude = altitudeAt(y, anchors);
    const target = smooth ? Math.min(1, Math.abs(v) / 2600) : 0;
    const throttle = s.throttle + (target - s.throttle) * (target > s.throttle ? 0.18 : 0.06);
    const flightIndex = flightIndexAt(y, anchors);
    // Scrolling gradually out of the Build log toward Contact launches the jump. Programmatic jumps
    // (nav, tests) cross the threshold in one frame from far away and don't count.
    if (smooth && !s.hyper && v > 0 && s.flightIndex >= 5.0 && s.flightIndex < JUMP_AT && flightIndex >= JUMP_AT) launch();
    if (s.workGL && work.n > 1) {
      const ws = Math.min(1, Math.max(0, (y - work.top) / work.span)) * (work.n - 1);
      const wi = Math.round(ws);
      if (Math.abs(ws - s.workScroll) > 1e-4) useFlight.setState({ workScroll: ws });
      if (wi !== s.workIndex && performance.now() > work.holdUntil) useFlight.setState({ workIndex: wi });
    }
    useFlight.setState({
      altitude,
      scrollY: y,
      flightIndex,
      velocity: v,
      throttle,
      progress: y / Math.max(1, ScrollTrigger.maxScroll(window)),
    });

    if (smooth) {
      writeTheme(altitude);
      if (heroName && altitude < HERO_ZONE) {
        set("--throttle", String(Math.round(throttle * 50) / 50), false, heroName);
        // Lift-off: 0 → 1 over the first screen of scroll (letters leave one by one; see Hero.module.css).
        set("--lift", String(Math.round(Math.min(1, y / innerHeight) * 200) / 200), false, heroName);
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
      for (const p of ["--sky", "--text", "--text-2", "--plate", "--plate-a"]) root.style.removeProperty(p);
      heroName?.style.removeProperty("--throttle");
      heroName?.style.removeProperty("--lift");
    },
  };
}

/** Re-measure the Work pin (call after it gains or loses its pinned height). */
export function refreshWork() {
  ScrollTrigger.refresh();
}

/**
 * Bring Work card i to the front. While scroll drives the turntable, that means scrolling to card i's
 * position in the pinned section (so scroll stays the single source of truth); otherwise it just sets it.
 */
export function goToWork(i: number) {
  const s = useFlight.getState();
  const n = work.n || 1;
  const idx = Math.max(0, Math.min(n - 1, i));
  if (lenis && s.workGL && n > 1) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    work.holdUntil = performance.now() + (reduce ? 100 : 1100);
    useFlight.setState({ workIndex: idx });
    lenis.scrollTo(work.top + (idx / (n - 1)) * work.span, {
      duration: reduce ? 0 : 0.9,
      easing: (t) => 1 - Math.pow(1 - t, 3),
      onComplete: () => (work.holdUntil = 0),
    });
  } else useFlight.setState({ workIndex: idx });
  return idx;
}

/** Fractional waypoint index at which scrolling down from the Build log launches the jump. */
const JUMP_AT = 5.4;
const JUMP_SECONDS = 1.2;

/**
 * The hyperspace jump to Contact: scroll locks, the content steps back, the GL stretches the particle
 * spine into streaks (FOV ramp, radial blur, chromatic aberration, bloom) for ~1.2 s, then a clean cut:
 * the page is at Contact and focus is on its heading. Without the flight or WebGL it's a plain fly-to.
 */
export function launch(): void {
  const contact = document.getElementById("contact");
  const s = useFlight.getState();
  if (!contact || s.hyper) return;
  if (!lenis || !canJump(s)) return flyTo("contact", { plain: true });
  const root = document.documentElement;
  useFlight.setState({ hyper: true, hyperT: 0 });
  lenis.stop();
  root.dataset.hyper = "";
  const p = { t: 0 };
  gsap.to(p, {
    t: 1,
    duration: JUMP_SECONDS,
    ease: "power2.in",
    onUpdate: () => useFlight.setState({ hyperT: p.t }),
    onComplete: () => {
      lenis?.start();
      lenis?.scrollTo(contact, { immediate: true, force: true });
      useFlight.setState({ hyper: false, hyperT: 0 });
      delete root.dataset.hyper;
      contact.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    },
  });
}

/** Fly to a waypoint. Moves focus to the section heading once there, for keyboard and screen-reader users. */
export function flyTo(id: WaypointId | string, opts: { plain?: boolean } = {}): void {
  const el = document.getElementById(id);
  if (!el) return;
  if (id === "contact" && !opts.plain && canJump(useFlight.getState())) return launch();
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
