// Quality tiers: what each WebGL tier renders. Detection lives in detect.ts (its own small chunk).
import type { Tier } from "@/lib/store";
import type { FluidOptions } from "./hero/fluid";

export type StageTier = Exclude<Tier, "low">;

export const TIERS: Record<StageTier, { dpr: [number, number]; clouds: number; stars: number; fluid: FluidOptions; particles: number; cardTexture: number; streaks: number }> = {
  // particles: side of the GPGPU texture (512² ≈ 262k particles, 256² ≈ 65k).
  high: { dpr: [1, 1.5], clouds: 150, stars: 1800, fluid: { simRes: 128, dyeRes: 512, iterations: 20 }, particles: 512, cardTexture: 2, streaks: 30000 },
  // Mid: fluid at quarter resolution (half per axis), fewer pressure iterations.
  mid: { dpr: [1, 1.5], clouds: 70, stars: 900, fluid: { simRes: 64, dyeRes: 256, iterations: 12 }, particles: 256, cardTexture: 1.25, streaks: 12000 },
};
