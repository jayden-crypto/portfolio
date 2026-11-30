// Shared between the Hangar's DOM panel (initial bundle) and whichever simulation runs it: the WebGL/Rapier
// hangar or the 2D fallback. No three.js, no Rapier.
import { DEFAULT_ATTITUDE } from "./gains";
import type { Gains } from "./pid";

const SAMPLES = 300; // 5 s at 60 Hz

export const hangar = {
  /** Live attitude gains, set by the sliders, read by the controller every step. */
  gains: { ...DEFAULT_ATTITUDE } as Gains,
  /** Attitude error magnitude (rad), ring buffer for the sparkline. */
  errors: new Float32Array(SAMPLES),
  head: 0,
  /** True while some simulation is pushing samples. */
  running: false,
  push(err: number) {
    this.errors[this.head] = err;
    this.head = (this.head + 1) % SAMPLES;
  },
};
