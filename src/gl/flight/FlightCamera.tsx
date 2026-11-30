"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Euler, MathUtils, PerspectiveCamera, Vector3 } from "three";
import { useFlight } from "@/lib/store";
import { WAYPOINTS } from "@/lib/waypoints";
import { EYE, UNIT, makeFlightPath, pitchAt } from "./pose";

export { UNIT, makeFlightPath };

/**
 * Flies the camera along the spline. Position comes from the eased waypoint index (so it docks with the
 * DOM), height comes from the exact altitude (so the sky color matches the text theme). Heading follows the
 * path; the camera banks into turns, pitches up toward space, and shakes a little with throttle.
 */
export function FlightCamera() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const path = useMemo(makeFlightPath, []);
  const p = useMemo(() => new Vector3(), []);
  const tan = useMemo(() => new Vector3(), []);
  const euler = useMemo(() => new Euler(0, 0, 0, "YXZ"), []);
  const st = useRef({ yaw: 0, bank: 0, fov: 50, init: false, hyper: false });

  useFrame((state, dt) => {
    const f = useFlight.getState();
    const n = WAYPOINTS.length - 1;
    const u = MathUtils.clamp(f.flightIndex / n, 0, 1);
    path.getPoint(u, p);
    path.getTangent(Math.min(u, 0.999), tan);
    p.y = f.altitude / UNIT + EYE;

    const yaw = Math.atan2(-tan.x, -tan.z);
    const s = st.current;
    if (!s.init) { s.yaw = yaw; s.init = true; }
    // Bank into the turn: proportional to how fast the heading is changing.
    let dYaw = yaw - s.yaw;
    dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
    s.yaw += dYaw;
    const targetBank = MathUtils.clamp((-dYaw / Math.max(dt, 1e-3)) * 0.35, -0.22, 0.22);
    s.bank = MathUtils.damp(s.bank, targetBank, 3, dt);

    const pitch = pitchAt(f.altitude);

    // Turbulence: a little shake with throttle, more inside the cloud band.
    const t = state.clock.elapsedTime;
    const inCloud = MathUtils.smoothstep(f.altitude, 1200, 3000) * (1 - MathUtils.smoothstep(f.altitude, 8000, 11000));
    const shake = f.throttle * (0.004 + 0.01 * inCloud);
    const sx = Math.sin(t * 13.1) * Math.sin(t * 7.3 + 1.7);
    const sy = Math.sin(t * 11.7 + 0.5) * Math.sin(t * 5.9);

    camera.position.set(p.x, p.y, p.z);
    euler.set(pitch + sy * shake, s.yaw + sx * shake, s.bank);
    camera.quaternion.setFromEuler(euler);

    // Speed reads as a wider field of view; the hyperspace jump ramps it hard. The jump's start and end are
    // set directly (no damping), so the cut to Contact is clean.
    const fov = 50 + f.throttle * 9 + 64 * f.hyperT * f.hyperT;
    const snap = f.hyper !== s.hyper;
    s.hyper = f.hyper;
    if (snap || f.hyper || Math.abs(fov - s.fov) > 0.01) {
      s.fov = snap || f.hyper ? fov : MathUtils.damp(s.fov, fov, 8, dt);
      camera.fov = s.fov;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}
