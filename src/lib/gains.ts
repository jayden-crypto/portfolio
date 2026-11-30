// Attitude-gain defaults and slider ranges. Separate from quad.ts so the DOM panel can import them
// without pulling the controller into the initial bundle.
import type { Gains } from "./pid";

export const DEFAULT_ATTITUDE: Gains = { kp: 5, ki: 0.6, kd: 0.6 };
export const GAIN_RANGES = { kp: [0, 14], ki: [0, 4], kd: [0, 2] } as const;
