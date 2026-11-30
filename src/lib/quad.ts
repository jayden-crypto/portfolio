// A simplified quadcopter controller, in the standard cascade:
//
//   position hold (PD) → desired thrust direction → attitude PIDs (roll, pitch) → torque commands
//   altitude PID → collective thrust
//   X-mixer: collective + torques → four rotor thrusts, each saturated to [0, T_MAX]
//
// Pure math on plain arrays (no three.js), unit-tested, and run against real Rapier physics in the tests.
// Body frame: x right, y up, z back (−z is forward). Motors on the X at (±A, ±A).
// It's a demo controller, not flight code: no estimator, no motor dynamics, perfect sensing.

import { DEFAULT_ATTITUDE } from "./gains";
import { type Gains, PID, clamp } from "./pid";

export { DEFAULT_ATTITUDE, GAIN_RANGES } from "./gains";

export type V3 = [number, number, number];
export type Quat = [number, number, number, number]; // x, y, z, w

export const QUAD = {
  mass: 1.2, // kg
  arm: 0.24, // m, motor offset along x and z from the hub
  g: 9.81,
  tMax: 7, // N per rotor
  hoverHeight: 1.4, // m above the floor
  yawDamping: 0.05, // N·m per rad/s
  /** Max commanded tilt for position hold, radians. */
  maxTilt: 0.35,
};

/** Rotor order: front-left, front-right, back-left, back-right. Positions in the body frame. */
export const ROTORS: V3[] = [
  [-QUAD.arm, 0.03, -QUAD.arm],
  [QUAD.arm, 0.03, -QUAD.arm],
  [-QUAD.arm, 0.03, QUAD.arm],
  [QUAD.arm, 0.03, QUAD.arm],
];


// ── vector helpers ──
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];

/** Rotate v by quaternion q. */
export function rotate(q: Quat, v: V3): V3 {
  const [x, y, z, w] = q;
  const uv = cross([x, y, z], v);
  const uuv = cross([x, y, z], uv);
  return [v[0] + 2 * (w * uv[0] + uuv[0]), v[1] + 2 * (w * uv[1] + uuv[1]), v[2] + 2 * (w * uv[2] + uuv[2])];
}
/** Rotate v by the inverse of q (world → body). */
export const unrotate = (q: Quat, v: V3) => rotate([-q[0], -q[1], -q[2], q[3]], v);

export type QuadState = {
  position: V3; // world, m
  velocity: V3; // world, m/s
  rotation: Quat;
  angvel: V3; // world, rad/s
};

export type QuadCommand = {
  /** Thrust per rotor, N, along the body's +y. Negative only in turtle mode (motors reversed). */
  thrusts: [number, number, number, number];
  /** Yaw damping torque, world frame, N·m (stands in for rotor drag). */
  yawTorque: V3;
  /** Attitude error in the body frame (rad, about x and z), for the sparkline. */
  error: { pitch: number; roll: number };
};

export class QuadController {
  pitch: PID;
  roll: PID;
  altitude = new PID({ kp: 6, ki: 1.5, kd: 4 }, { integral: 2, output: 8 });
  /** Hover point, world m. */
  target: V3 = [0, QUAD.hoverHeight, 0];
  /** Turtle mode latch: on while flipping itself upright. */
  turtle = false;

  constructor(gains: Gains = DEFAULT_ATTITUDE) {
    const lim = { integral: 0.5, output: 3 }; // output: torque, N·m
    this.pitch = new PID({ ...gains }, lim);
    this.roll = new PID({ ...gains }, lim);
  }

  setGains(g: Gains) {
    this.pitch.gains = { ...g };
    this.roll.gains = { ...g };
  }

  reset() {
    this.turtle = false;
    this.pitch.reset();
    this.roll.reset();
    this.altitude.reset();
  }

  update(s: QuadState, dt: number): QuadCommand {
    const { mass, g, arm, tMax, maxTilt } = QUAD;

    // 1. Position hold (PD, ζ ≈ 0.75) → desired horizontal acceleration, limited by *magnitude* so the
    //    combined lean never exceeds maxTilt → desired up vector (thrust direction).
    let ax = -3 * (s.position[0] - this.target[0]) - 2.6 * s.velocity[0];
    let az = -3 * (s.position[2] - this.target[2]) - 2.6 * s.velocity[2];
    const aMax = g * Math.tan(maxTilt), aLen = Math.hypot(ax, az);
    if (aLen > aMax) {
      ax *= aMax / aLen;
      az *= aMax / aLen;
    }
    const upDesired: V3 = [ax, g, az];
    const ud = scale(upDesired, 1 / len(upDesired));

    // 2. Attitude error: the rotation taking the current up vector to the desired one (axis × angle).
    //    Works at any orientation, including upside down, unlike small-angle roll/pitch.
    const up = rotate(s.rotation, [0, 1, 0]);
    let axis = cross(up, ud);
    const sin = len(axis), cos = dot(up, ud);
    const angle = Math.atan2(sin, cos);
    if (sin < 1e-6) axis = cos < 0 ? rotate(s.rotation, [1, 0, 0]) : [0, 0, 0];
    else axis = scale(axis, 1 / sin);
    const eBody = unrotate(s.rotation, scale(axis, angle));
    const wBody = unrotate(s.rotation, s.angvel);

    // 3. Attitude PIDs: error about body x (pitch) and body z (roll); D on measured body rates (gyro).
    //    Setpoint is the error itself (measurement 0 relative to target), rate = −d(error)/dt.
    const tauX = this.pitch.update(eBody[0], 0, dt, wBody[0]);
    const tauZ = this.roll.update(eBody[2], 0, dt, wBody[2]);

    // 4. Altitude: collective thrust, tilt-compensated (more thrust when tilted, so height holds) down to
    //    ~70° of tilt. Past that, "turtle mode": thrust would push it sideways or into the floor, so
    //    collective drops to a quarter of hover and the differential thrust flips it upright first.
    const accZ = this.altitude.update(this.target[1], s.position[1], dt, s.velocity[1]);
    const hover = mass * (g + accZ);
    const collective = up[1] >= 0.35 ? hover / up[1] : hover * (0.25 + (Math.max(up[1], 0) / 0.35) * (1 / 0.35 - 0.25));

    // 5. X-mixer. Force F along body +y at (x, 0, z): τ = (−zF, 0, xF), so
    //    T_i = T/4 + τz·sign(x_i)/(4A) − τx·sign(z_i)/(4A).
    const diff = ROTORS.map(([x, , z]) => (tauZ * Math.sign(x)) / (4 * arm) - (tauX * Math.sign(z)) / (4 * arm));
    let thrusts: [number, number, number, number];
    // Turtle mode: crashed upside down, or on its side and at rest (lying on something). Props that only
    // push one way can't flip a quad from there (the lower rotors sit on the pivot), so, as on real FPV
    // quads, the motors reverse. Latched until it's mostly upright, so the flip completes.
    const speed = len(s.velocity), spin = len(s.angvel);
    if (up[1] < -0.2 || (up[1] < 0.26 && speed < 0.4 && spin < 1.2)) this.turtle = true;
    else if (up[1] > 0.6) this.turtle = false;
    if (this.turtle) {
      // Collective is cut and the differential runs at full authority: one side's reversed thrust lifts
      // that edge and it rolls over the other.
      const peak = Math.max(...diff.map(Math.abs), 1e-6);
      thrusts = diff.map((d) => (d / peak) * tMax * 0.8) as typeof thrusts;
    } else {
      thrusts = diff.map((d) => clamp(collective / 4 + d, 0, tMax)) as typeof thrusts;
    }

    const yawTorque = rotate(s.rotation, [0, -QUAD.yawDamping * wBody[1], 0]);
    return { thrusts, yawTorque, error: { pitch: eBody[0], roll: eBody[2] } };
  }
}
