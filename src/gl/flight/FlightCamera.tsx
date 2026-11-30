"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CatmullRomCurve3, Euler, MathUtils, PerspectiveCamera, Vector3 } from "three";
import { useFlight } from "@/lib/store";
import { WAYPOINTS } from "@/lib/waypoints";

/** World scale: 1 unit = 100 m. */
export const UNIT = 100;
const EYE = 0.6; // camera height above the ground at 0 m, in units

/** The flight path: a centripetal Catmull-Rom spline through every waypoint's knot at its altitude. */
export function makeFlightPath() {
  return new CatmullRomCurve3(
    WAYPOINTS.map((w) => new Vector3(w.knot[0], w.altitude / UNIT, w.knot[1])),
    false,
    "centripetal",
  );
}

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
  const st = useRef({ yaw: 0, bank: 0, fov: 50, init: false });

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

    // Look at the horizon on the ground; tip up toward the black as we leave the atmosphere.
    const pitch = MathUtils.degToRad(MathUtils.lerp(1.5, 22, MathUtils.smoothstep(f.altitude, 18000, 100000)));

    // Turbulence: a little shake with throttle, more inside the cloud band.
    const t = state.clock.elapsedTime;
    const inCloud = MathUtils.smoothstep(f.altitude, 1200, 3000) * (1 - MathUtils.smoothstep(f.altitude, 8000, 11000));
    const shake = f.throttle * (0.004 + 0.01 * inCloud);
    const sx = Math.sin(t * 13.1) * Math.sin(t * 7.3 + 1.7);
    const sy = Math.sin(t * 11.7 + 0.5) * Math.sin(t * 5.9);

    camera.position.set(p.x, p.y, p.z);
    euler.set(pitch + sy * shake, s.yaw + sx * shake, s.bank);
    camera.quaternion.setFromEuler(euler);

    // Speed reads as a wider field of view.
    const fov = 50 + f.throttle * 9;
    if (Math.abs(fov - s.fov) > 0.01) {
      s.fov = MathUtils.damp(s.fov, fov, 8, dt);
      camera.fov = s.fov;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}
