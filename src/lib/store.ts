"use client";
// Shared state. Per-frame values (progress, altitude, velocity, throttle) are written transiently with
// setState and read with getState() in tickers / useFrame — React only subscribes to coarse values.
import { create } from "zustand";
import type { WaypointId } from "./waypoints";

export type Mode = "flight" | "recruiter";

type State = {
  // transient, per frame
  progress: number;
  altitude: number;
  velocity: number;
  throttle: number;
  /** Hyperspace jump progress, 0 → 1 over ~1.2 s (0 when not jumping). */
  hyperT: number;
  /** Fractional waypoint index (eased), drives the camera spline. */
  flightIndex: number;
  /** Current scroll offset in px. Read this, not window.scrollY: reading scrollY forces a layout. */
  scrollY: number;
  // coarse, React-subscribed
  wp: WaypointId;
  mode: Mode;
  reducedMotion: boolean;
  paletteOpen: boolean;
  openSlug: string | null;
  /** Work carousel: the card at the front (the cylinder) or first in view (the list). Changes on snap only. */
  workIndex: number;
  /** Work turntable angle from the pinned scroll (fractional card index, 0 → N−1), when scroll drives it. */
  workScroll: number;
  /** True while the WebGL cylinder draws the Work cards (the DOM list is then an invisible, focusable mirror). */
  workGL: boolean;
  /** True while the WebGL/Rapier hangar is running (the 2D fallback and visible token list step aside). */
  hangarGL: boolean;
  /** True during the hyperspace jump to Contact. */
  hyper: boolean;
  /** GPU quality tier: decided once, after first paint. "low" means no WebGL at all. */
  tier: Tier | "unknown";
};

export type Tier = "high" | "mid" | "low";

export const useFlight = create<State>(() => ({
  progress: 0,
  altitude: 0,
  velocity: 0,
  throttle: 0,
  flightIndex: 0,
  hyperT: 0,
  scrollY: 0,
  wp: "ground",
  mode: "flight",
  reducedMotion: false,
  paletteOpen: false,
  openSlug: null,
  workIndex: 0,
  workScroll: 0,
  workGL: false,
  hangarGL: false,
  hyper: false,
  tier: "unknown",
}));

/** True when the full flight runs: flight mode and no reduced-motion preference. */
export const isFlying = (s: Pick<State, "mode" | "reducedMotion">) => s.mode === "flight" && !s.reducedMotion;

/** The jump needs the flight and a WebGL stage. */
export const canJump = (s: Pick<State, "mode" | "reducedMotion" | "tier">) => isFlying(s) && (s.tier === "high" || s.tier === "mid");

export const MODE_KEY = "altitude:mode";

export function setMode(mode: Mode) {
  try {
    sessionStorage.setItem(MODE_KEY, mode);
  } catch {
    /* private mode: mode still applies for this page view */
  }
  document.documentElement.dataset.mode = mode;
  useFlight.setState({ mode });
}
