// PID controller. Pure, unit-tested, shared by the WebGL hangar and the 2D fallback.
//
// - Derivative on measurement: the D term uses the measured rate, not the error's derivative, so a step in
//   the setpoint doesn't kick the output ("derivative kick").
// - Anti-windup: the integral is clamped, and it stops integrating while the output is saturated in the
//   same direction (conditional integration).
// - Output saturation.

export type Gains = { kp: number; ki: number; kd: number };

export class PID {
  integral = 0;
  private prevMeasurement: number | null = null;

  constructor(
    public gains: Gains,
    private limits: { integral: number; output: number } = { integral: Infinity, output: Infinity },
  ) {}

  /**
   * @param setpoint     target value
   * @param measurement  current value
   * @param dt           seconds since the last update (> 0)
   * @param rate         measured d(measurement)/dt if available (e.g. a gyro); estimated otherwise
   */
  update(setpoint: number, measurement: number, dt: number, rate?: number): number {
    const { kp, ki, kd } = this.gains;
    const error = setpoint - measurement;
    const dMeas = rate ?? (this.prevMeasurement === null ? 0 : (measurement - this.prevMeasurement) / dt);
    this.prevMeasurement = measurement;

    const unsat = kp * error + ki * this.integral - kd * dMeas;
    const out = clamp(unsat, -this.limits.output, this.limits.output);
    // Integrate only if that doesn't push further into saturation.
    const saturated = out !== unsat && Math.sign(error) === Math.sign(unsat);
    if (!saturated) this.integral = clamp(this.integral + error * dt, -this.limits.integral, this.limits.integral);
    return out;
  }

  reset() {
    this.integral = 0;
    this.prevMeasurement = null;
  }
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
