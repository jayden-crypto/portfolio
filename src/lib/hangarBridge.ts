// Shared between the Hangar's DOM panel (initial bundle) and whichever simulation runs it: the WebGL/Rapier
// hangar or the 2D fallback. No three.js, no Rapier.
import { DEFAULT_ATTITUDE } from "./gains";
import type { Gains } from "./pid";

const SAMPLES = 300; // 5 s at 60 Hz
const RECOVERED = (2 * Math.PI) / 180, KNOCKED = (5 * Math.PI) / 180;

export const hangar = {
  /** Live attitude gains, set by the sliders, read by the controller every step. */
  gains: { ...DEFAULT_ATTITUDE } as Gains,
  /** Attitude error magnitude (rad), ring buffer for the sparkline. */
  errors: new Float32Array(SAMPLES),
  head: 0,
  /** True while some simulation is pushing samples. */
  running: false,
  /** Knocks the running simulation's drone (set by whichever simulation is up). For the keyboard button. */
  knock: null as null | (() => void),
  /** Called once the drone is back within 2° after a knock, with how long that took (ms). */
  onRecover: null as null | ((ms: number) => void),
  knockedAt: 0,
  peak: 0,
  settledSince: 0,
  /** Start timing a recovery (any knock: the button, a click on the drone, the 2D sim's tap). */
  markKnock() {
    this.knockedAt = performance.now();
    this.peak = 0;
    this.settledSince = 0;
  },
  push(err: number) {
    this.errors[this.head] = err;
    this.head = (this.head + 1) % SAMPLES;
    if (!this.knockedAt) return;
    const now = performance.now();
    this.peak = Math.max(this.peak, err);
    if (err < RECOVERED) {
      if (!this.settledSince) this.settledSince = now;
      // Back within 2° and staying there for 0.4 s; only counts if the knock actually tipped it past 5°.
      else if (now - this.settledSince > 400) {
        if (this.peak > KNOCKED) this.onRecover?.(this.settledSince - this.knockedAt);
        this.knockedAt = 0;
      }
    } else this.settledSince = 0;
    if (now - this.knockedAt > 15000) this.knockedAt = 0; // never recovered (detuned): stop timing
  },
};
