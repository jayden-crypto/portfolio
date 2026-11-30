import type { DataTexture } from "three";

/** Shared particle-spine state: the tunnel target (hyperspace streaks) and the live emblem blend (HUD). */
export const spineShared = {
  tunnel: null as DataTexture | null,
  size: 0,
  /** Camera-space emblem targets (xyzw per particle), index = waypoint; [0] unused. */
  targets: [] as Float32Array[],
  /** Current emblem blend: from targets[i] to targets[i + 1] by `morph`; `freedom` 1 = free stream. */
  i: 1,
  morph: 0,
  freedom: 1,
  dronePhase: true,
};
