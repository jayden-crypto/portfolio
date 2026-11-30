// Quality tiers. Detected once after first paint; `?tier=high|mid|low` overrides for testing.
import { getGPUTier } from "detect-gpu";
import type { Tier } from "@/lib/store";

export type StageTier = Exclude<Tier, "low">;

export const TIERS: Record<StageTier, { dpr: [number, number]; clouds: number; stars: number }> = {
  high: { dpr: [1, 2], clouds: 150, stars: 1800 },
  mid: { dpr: [1, 1.5], clouds: 70, stars: 900 },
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
