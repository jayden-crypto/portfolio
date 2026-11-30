import RAPIER from "@dimforge/rapier3d-compat";
import { beforeAll, describe, expect, it } from "vitest";
import { PID } from "@/lib/pid";
import { DEFAULT_ATTITUDE, QUAD, QuadController, ROTORS, type Quat, type V3, rotate } from "@/lib/quad";

describe("PID", () => {
  it("has no derivative kick on a setpoint step (derivative on measurement)", () => {
    const pid = new PID({ kp: 0, ki: 0, kd: 10 });
    pid.update(0, 0, 0.01);
    expect(pid.update(100, 0, 0.01)).toBe(0); // setpoint jumped, measurement didn't: D stays 0
  });

  it("clamps the integral (anti-windup) and the output", () => {
    const pid = new PID({ kp: 1, ki: 1, kd: 0 }, { integral: 2, output: 5 });
    for (let i = 0; i < 1000; i++) pid.update(100, 0, 0.01);
    expect(pid.integral).toBeLessThanOrEqual(2);
    expect(pid.update(100, 0, 0.01)).toBe(5);
  });

  it("stops integrating while saturated, so it recovers without overshoot from wind-up", () => {
    const pid = new PID({ kp: 1, ki: 5, kd: 0 }, { integral: 100, output: 1 });
    for (let i = 0; i < 500; i++) pid.update(10, 0, 0.01); // saturated the whole time
    expect(pid.integral).toBeLessThan(1);
  });

  it("uses a supplied measured rate for D", () => {
    const pid = new PID({ kp: 0, ki: 0, kd: 2 });
    expect(pid.update(0, 0, 0.01, 3)).toBe(-6);
  });
});

// ── closed loop, in the same physics engine as the site ──

type Sim = { world: RAPIER.World; body: RAPIER.RigidBody; ctrl: QuadController };
const DT = 1 / 120;

function makeSim(opts: { rotation?: Quat; position?: V3; half?: V3 } = {}): Sim {
  const world = new RAPIER.World({ x: 0, y: -QUAD.g, z: 0 });
  world.timestep = DT;
  world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0));
  const [x, y, z] = opts.position ?? [0, QUAD.hoverHeight, 0];
  const desc = RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setCanSleep(false);
  if (opts.rotation) desc.setRotation({ x: opts.rotation[0], y: opts.rotation[1], z: opts.rotation[2], w: opts.rotation[3] });
  const body = world.createRigidBody(desc);
  const [hx, hy, hz] = opts.half ?? [0.3, 0.05, 0.3];
  world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setMass(QUAD.mass), body);
  return { world, body, ctrl: new QuadController() };
}

function state(b: RAPIER.RigidBody) {
  const p = b.translation(), v = b.linvel(), q = b.rotation(), w = b.angvel();
  return { position: [p.x, p.y, p.z] as V3, velocity: [v.x, v.y, v.z] as V3, rotation: [q.x, q.y, q.z, q.w] as Quat, angvel: [w.x, w.y, w.z] as V3 };
}

/** Same force application as the hangar: thrust along body up at each rotor, plus yaw damping. */
function step(sim: Sim) {
  const s = state(sim.body);
  const cmd = sim.ctrl.update(s, DT);
  sim.body.resetForces(true);
  sim.body.resetTorques(true);
  ROTORS.forEach((r, i) => {
    const arm = rotate(s.rotation, r);
    const f = rotate(s.rotation, [0, cmd.thrusts[i], 0]);
    sim.body.addForceAtPoint({ x: f[0], y: f[1], z: f[2] }, { x: s.position[0] + arm[0], y: s.position[1] + arm[1], z: s.position[2] + arm[2] }, true);
  });
  sim.body.addTorque({ x: cmd.yawTorque[0], y: cmd.yawTorque[1], z: cmd.yawTorque[2] }, true);
  sim.world.step();
  return cmd;
}

const tiltOf = (b: RAPIER.RigidBody) => Math.acos(Math.max(-1, Math.min(1, rotate(state(b).rotation, [0, 1, 0])[1])));

function run(sim: Sim, seconds: number, onStep?: (t: number) => void) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    step(sim);
    onStep?.(i * DT);
  }
}

/** A hard knock: a sideways and twisting impulse on one rotor. */
function knock(sim: Sim) {
  const s = state(sim.body);
  const arm = rotate(s.rotation, ROTORS[1]);
  sim.body.applyImpulseAtPoint({ x: -1.2, y: 1.4, z: 0.6 }, { x: s.position[0] + arm[0], y: s.position[1] + arm[1], z: s.position[2] + arm[2] }, true);
}

describe("quad controller in Rapier", () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it("holds a level hover at the target height", () => {
    const sim = makeSim();
    run(sim, 4);
    const s = state(sim.body);
    expect(Math.abs(s.position[1] - QUAD.hoverHeight)).toBeLessThan(0.05);
    expect(tiltOf(sim.body)).toBeLessThan(0.02);
  });

  it("recovers from a hard knock: levels out and returns to its spot", () => {
    const sim = makeSim();
    run(sim, 1);
    knock(sim);
    let maxTilt = 0;
    run(sim, 6, () => (maxTilt = Math.max(maxTilt, tiltOf(sim.body))));
    const s = state(sim.body);
    expect(maxTilt).toBeGreaterThan(0.4); // the knock was real
    expect(tiltOf(sim.body)).toBeLessThan(0.05);
    expect(Math.hypot(s.position[0], s.position[2])).toBeLessThan(0.15);
    expect(Math.abs(s.position[1] - QUAD.hoverHeight)).toBeLessThan(0.1);
  });

  it("rights itself from upside down", () => {
    const a = (170 * Math.PI) / 180;
    const sim = makeSim({ rotation: [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], position: [0, 2.6, 0] });
    run(sim, 6);
    expect(tiltOf(sim.body)).toBeLessThan(0.08);
  });

  it("rights itself after landing upside down on the floor (turtle mode)", () => {
    const a = Math.PI; // exactly inverted, resting on the floor
    const sim = makeSim({ rotation: [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], position: [0, 0.06, 0] });
    run(sim, 6);
    expect(tiltOf(sim.body)).toBeLessThan(0.1);
    expect(state(sim.body).position[1]).toBeGreaterThan(QUAD.hoverHeight - 0.2);
  });

  it("settles within a second of a knock; detuned (almost no D, high P) it keeps oscillating", () => {
    // Attitude error (distance from the attitude it's trying to hold), not raw tilt: raw tilt also includes
    // the deliberate lean while it flies back to its spot.
    const errors = (gains: typeof DEFAULT_ATTITUDE) => {
      const sim = makeSim();
      sim.ctrl.setGains(gains);
      run(sim, 1);
      knock(sim);
      const e: { t: number; err: number }[] = [];
      for (let i = 0; i < Math.round(4 / DT); i++) {
        const cmd = step(sim);
        e.push({ t: i * DT, err: Math.hypot(cmd.error.pitch, cmd.error.roll) });
      }
      return e;
    };
    const rms = (e: { t: number; err: number }[]) => Math.sqrt(e.reduce((a, x) => a + x.err ** 2, 0) / e.length);
    const tuned = errors(DEFAULT_ATTITUDE), detuned = errors({ kp: 12, ki: 0.6, kd: 0.08 });
    const settled = tuned.filter((x) => x.t >= 1 && x.t <= 2.5);
    expect(Math.max(...settled.map((x) => x.err))).toBeLessThan(0.03);
    expect(rms(detuned.filter((x) => x.t > 1.5))).toBeGreaterThan(rms(tuned.filter((x) => x.t > 1.5)) * 4);
  });

  it("with the hangar's airframe and an off-origin hover point, it still recovers from a knock", () => {
    // The WebGL hangar uses a wider collider (the guard rings) and hovers mid-stage.
    const sim = makeSim({ half: [0.42, 0.05, 0.42], position: [0.3, 0.9, -0.6] });
    sim.ctrl.target = [0.3, 0.9, -0.6];
    run(sim, 1);
    knock(sim);
    run(sim, 5);
    const s = state(sim.body);
    expect(tiltOf(sim.body)).toBeLessThan(0.05);
    expect(Math.hypot(s.position[0] - 0.3, s.position[1] - 0.9, s.position[2] + 0.6)).toBeLessThan(0.15);
  });

  it("rights itself after landing on its side on the floor", () => {
    const a = Math.PI / 2; // on its edge, resting on the floor
    const sim = makeSim({ rotation: [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], position: [0, 0.31, 0] });
    run(sim, 6);
    expect(tiltOf(sim.body)).toBeLessThan(0.1);
    expect(state(sim.body).position[1]).toBeGreaterThan(QUAD.hoverHeight - 0.2);
  });
});
