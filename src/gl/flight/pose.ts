// The flight path and the camera's pose along it, shared by the camera rig and everything that has to be
// placed relative to where the camera will be (particle emblems docked in front of each waypoint).
import { CatmullRomCurve3, Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { WAYPOINTS } from "@/lib/waypoints";

/** World scale: 1 unit = 100 m. */
export const UNIT = 100;
/** Camera height above the ground at 0 m, in units. */
export const EYE = 0.6;

/** The flight path: a centripetal Catmull-Rom spline through every waypoint's knot at its altitude. */
export function makeFlightPath() {
  return new CatmullRomCurve3(
    WAYPOINTS.map((w) => new Vector3(w.knot[0], w.altitude / UNIT, w.knot[1])),
    false,
    "centripetal",
  );
}

/** Look at the horizon on the ground; tip up toward the black as we leave the atmosphere. */
export function pitchAt(altitude: number) {
  return MathUtils.degToRad(MathUtils.lerp(1.5, 22, MathUtils.smoothstep(altitude, 18000, 100000)));
}

const tmp = { p: new Vector3(), t: new Vector3() };

/** Position, yaw and pitch of the docked camera (no bank, no shake) at a fractional waypoint index. */
export function poseAt(path: CatmullRomCurve3, flightIndex: number, altitude: number) {
  const n = WAYPOINTS.length - 1;
  const u = MathUtils.clamp(flightIndex / n, 0, 1);
  path.getPoint(u, tmp.p);
  path.getTangent(Math.min(u, 0.999), tmp.t);
  return {
    position: new Vector3(tmp.p.x, altitude / UNIT + EYE, tmp.p.z),
    yaw: Math.atan2(-tmp.t.x, -tmp.t.z),
    pitch: pitchAt(altitude),
  };
}

/**
 * Camera-to-world matrix of the docked camera at waypoint i. Emblems are authored in camera space
 * (x right, y up, −z forward) and placed in the world with this, so each one appears where the camera
 * will be looking when that section docks.
 */
export function waypointMatrix(path: CatmullRomCurve3, i: number) {
  const { position, yaw, pitch } = poseAt(path, i, WAYPOINTS[i].altitude);
  const q = new Quaternion().setFromEuler(new Euler(pitch, yaw, 0, "YXZ"));
  return new Matrix4().compose(position, q, new Vector3(1, 1, 1));
}
