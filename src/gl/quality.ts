// Quality tiers. Detected once after first paint; `?tier=high|mid|low` overrides for testing.
import { getGPUTier } from "detect-gpu";
import type { Tier } from "@/lib/store";
import type { FluidOptions } from "./hero/fluid";

export type StageTier = Exclude<Tier, "low">;

export const TIERS: Record<StageTier, { dpr: [number, number]; clouds: number; stars: number; fluid: FluidOptions; particles: number; cardTexture: number; streaks: number }> = {
  // particles: side of the GPGPU texture (512² ≈ 262k particles, 256² ≈ 65k).
  high: { dpr: [1, 2], clouds: 150, stars: 1800, fluid: { simRes: 128, dyeRes: 512, iterations: 20 }, particles: 512, cardTexture: 2, streaks: 30000 },
  // Mid: fluid at quarter resolution (half per axis), fewer pressure iterations.
  mid: { dpr: [1, 1.5], clouds: 70, stars: 900, fluid: { simRes: 64, dyeRes: 256, iterations: 12 }, particles: 256, cardTexture: 1.25, streaks: 12000 },
};

export async function detectTier(): Promise<Tier> {
  const forced = new URLSearchParams(location.search).get("tier");
  if (forced === "high" || forced === "mid" || forced === "low") return forced;
  try {
    // Benchmarks are self-hosted (scripts/copy-gpu-benchmarks.mjs): no third-party request.
    const r = await getGPUTier({ benchmarksURL: "/gpu-benchmarks" });
    if (r.tier >= 3 && !r.isMobile) return "high";
    if (r.tier >= 2) return "mid";
    return "low";
  } catch {
    return "low";
  }
}
