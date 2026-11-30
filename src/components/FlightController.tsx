"use client";
import { useEffect } from "react";
import { startFlight } from "@/lib/scroll";
import { MODE_KEY, isFlying, useFlight, type Mode } from "@/lib/store";

/**
 * Owns the scroll engine. Starts smooth flight (Lenis + per-frame sky) in flight mode, or native scroll
 * with static section themes in recruiter mode / reduced motion, and switches live when either changes.
 */
export function FlightController() {
  useEffect(() => {
    const root = document.documentElement;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    // sessionStorage is the source of truth ("remembered for the visit"); the head script mirrors it pre-paint.
    let stored: string | null = null;
    try {
      stored = sessionStorage.getItem(MODE_KEY);
    } catch {
      /* storage blocked */
    }
    const mode: Mode = stored === "recruiter" ? "recruiter" : "flight";
    root.dataset.mode = mode;
    useFlight.setState({ mode, reducedMotion: mq.matches });

    // Every effect of the first commit has run (this component is mounted last): listeners such as the
    // Cmd/Ctrl+K shortcut are live. Tests wait for this instead of sleeping.
    root.dataset.hydrated = "";

    let handle: { destroy: () => void } | null = null;
    let flying: boolean | null = null;
    const apply = () => {
      const next = isFlying(useFlight.getState());
      if (next === flying) return;
      flying = next;
      handle?.destroy();
      root.classList.toggle("flying", next);
      root.dataset.motion = useFlight.getState().reducedMotion ? "reduce" : "full";
      handle = startFlight({ smooth: next });
    };
    apply();

    const onMq = () => useFlight.setState({ reducedMotion: mq.matches });
    mq.addEventListener("change", onMq);
    const unsub = useFlight.subscribe((st, prev) => {
      if (st.mode !== prev.mode || st.reducedMotion !== prev.reducedMotion) apply();
    });
    return () => {
      mq.removeEventListener("change", onMq);
      unsub();
      handle?.destroy();
    };
  }, []);
  return null;
}
