"use client";
import { type ComponentType, useEffect, useState } from "react";
import { isFlying, useFlight } from "@/lib/store";
import type { StageTier } from "@/gl/quality";

type StageComponent = ComponentType<{ tier: StageTier }>;

/**
 * Loads the WebGL stage after first paint, when the browser is idle, and only in flight mode.
 * The HTML is already complete and usable; the stage is presentation layered behind it.
 * Low tier (or no WebGL) never downloads three.js beyond the detector.
 */
export function StageMount() {
  const flying = useFlight(isFlying);
  const tier = useFlight((s) => s.tier);
  const [Stage, setStage] = useState<StageComponent | null>(null);

  useEffect(() => {
    if (!flying || Stage) return;
    let cancelled = false;
    const start = async () => {
      const m = await import("@/gl/boot");
      const t = useFlight.getState().tier === "unknown" ? await m.detectTier() : useFlight.getState().tier;
      if (cancelled) return;
      useFlight.setState({ tier: t });
      document.documentElement.dataset.tier = t;
      if (t !== "low") setStage(() => m.Stage as StageComponent);
    };
    // Safari has no requestIdleCallback.
    const idle = "requestIdleCallback" in window;
    const id = idle ? window.requestIdleCallback(() => void start(), { timeout: 1500 }) : window.setTimeout(() => void start(), 400);
    return () => {
      cancelled = true;
      if (idle) window.cancelIdleCallback(id);
      else window.clearTimeout(id);
    };
  }, [flying, Stage]);

  if (!flying || !Stage || tier === "low" || tier === "unknown") return null;
  return <Stage tier={tier} />;
}
