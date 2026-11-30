// Procedural geometry: the hero quadcopter (rendered and dissolved) and a tilt-rotor VTOL silhouette
// (particle emblem only). No external models. Every drone vertex carries `aThreshold`, the same dissolve
// field the particles are sampled with (see particles/sample.ts).
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  CylinderGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { dissolveThreshold } from "../particles/sample";

/** Arm length (hub to motor, along each diagonal) and rotor radius, model units. */
export const ARM = 0.42;
export const ROTOR = 0.19;
export const R_MAX = ARM + ROTOR;

const UP = new Vector3(0, 1, 0);
const at = (g: BufferGeometry, pos: [number, number, number], rot?: { axis: Vector3; angle: number }, scale?: [number, number, number]) => {
  const m = new Matrix4();
  const q = rot ? new Quaternion().setFromAxisAngle(rot.axis, rot.angle) : new Quaternion();
  m.compose(new Vector3(...pos), q, new Vector3(...(scale ?? [1, 1, 1])));
  return g.applyMatrix4(m);
};

/** Motor positions on the X: front-left, front-right, back-left, back-right (−z is forward). */
export const MOTORS: [number, number, number][] = [
  [-1, 0, -1],
  [1, 0, -1],
  [-1, 0, 1],
  [1, 0, 1],
].map(([x, y, z]) => [(x * ARM) / Math.SQRT2, y + 0.035, (z * ARM) / Math.SQRT2]);

function withThreshold(g: BufferGeometry) {
  const ni = g.index ? g.toNonIndexed() : g;
  ni.deleteAttribute("uv");
  const p = ni.getAttribute("position");
  const th = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) th[i] = dissolveThreshold(p.getX(i), p.getY(i), p.getZ(i), R_MAX);
  ni.setAttribute("aThreshold", new BufferAttribute(th, 1));
  return ni;
}

/** The airframe (everything that doesn't spin), merged. */
export function buildFrame() {
  const parts: BufferGeometry[] = [];
  // Fuselage: a flattened capsule along z, with a raised canopy.
  parts.push(at(new CapsuleGeometry(0.105, 0.26, 6, 16), [0, 0, 0], { axis: new Vector3(1, 0, 0), angle: Math.PI / 2 }, [1, 0.55, 1]));
  parts.push(at(new SphereGeometry(0.075, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), [0, 0.035, -0.04], undefined, [1, 0.55, 1.5]));
  // Arms and motor pods.
  for (const [x, , z] of MOTORS) {
    const len = Math.hypot(x, z);
    const angle = Math.atan2(x, z);
    parts.push(at(new CylinderGeometry(0.016, 0.02, len, 8, 6), [x / 2, 0.005, z / 2], { axis: new Vector3(Math.cos(angle), 0, -Math.sin(angle)), angle: Math.PI / 2 }));
    parts.push(at(new CylinderGeometry(0.042, 0.048, 0.07, 18, 2), [x, 0.012, z]));
    // Rotor guard ring: gives the tips a silhouette (and the first thing to burn away).
    parts.push(at(new TorusGeometry(ROTOR + 0.012, 0.006, 6, 48), [x, 0.05, z], { axis: new Vector3(1, 0, 0), angle: Math.PI / 2 }));
  }
  // Landing skids and struts.
  for (const sx of [-0.11, 0.11]) {
    parts.push(at(new CylinderGeometry(0.008, 0.008, 0.34, 6, 4), [sx, -0.1, 0], { axis: new Vector3(1, 0, 0), angle: Math.PI / 2 }));
    for (const sz of [-0.08, 0.08]) parts.push(at(new CylinderGeometry(0.006, 0.006, 0.09, 6, 2), [sx * 0.8, -0.06, sz], { axis: new Vector3(0, 0, 1), angle: sx > 0 ? -0.35 : 0.35 }));
  }
  const merged = mergeGeometries(parts.map(withThreshold), false)!;
  merged.computeVertexNormals();
  return merged;
}

/** One two-blade propeller, centred on its motor (spun in the component). */
export function buildBlade() {
  const blade = new BoxGeometry(ROTOR * 2, 0.004, 0.03, 12, 1, 1);
  // A slight twist reads as a real prop at a glance.
  const p = blade.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setY(i, p.getY(i) + Math.sign(x) * p.getZ(i) * 0.25);
  }
  return blade;
}

/** Motion-blur disc under each spinning prop. */
export function buildDisc() {
  return at(new CircleGeometry(ROTOR, 40), [0, 0, 0], { axis: new Vector3(1, 0, 0), angle: -Math.PI / 2 });
}

/** Thresholds for one blade placed at a motor (in drone space), so blades burn with the rest. */
export function bladeThresholds(blade: BufferGeometry, motor: [number, number, number]) {
  const p = blade.getAttribute("position");
  const th = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) th[i] = dissolveThreshold(p.getX(i) + motor[0], p.getY(i) + motor[1], p.getZ(i) + motor[2], R_MAX);
  return th;
}

/**
 * Triangle soup of the airframe with thresholds, for particle sampling. Just the frame (which includes the
 * rotor guard rings): flat rotor discs would release as coherent sheets that read as rectangles edge-on.
 */
export function droneSamplingSoup(frame: BufferGeometry) {
  const all = frame.clone();
  return {
    positions: new Float32Array(all.getAttribute("position").array),
    thresholds: new Float32Array(all.getAttribute("aThreshold").array),
  };
}

/** Tilt-rotor VTOL (Flight log emblem): fuselage, high wing, two tilting nacelles with rotors, V-tail. */
export function vtolSoup() {
  const parts: BufferGeometry[] = [
    at(new CapsuleGeometry(0.22, 2.2, 6, 16), [0, 0, 0], { axis: new Vector3(1, 0, 0), angle: Math.PI / 2 }, [1, 0.85, 1]),
    at(new BoxGeometry(5.2, 0.07, 0.6, 24, 1, 3), [0, 0.2, -0.1]),
    at(new BoxGeometry(1.6, 0.05, 0.38, 8, 1, 2), [0, 0.32, 1.25], { axis: UP, angle: 0 }),
  ];
  for (const s of [-1, 1]) {
    parts.push(at(new CylinderGeometry(0.16, 0.18, 0.8, 16, 2), [s * 2.6, 0.45, -0.1]));
    parts.push(at(new CircleGeometry(1.05, 40), [s * 2.6, 0.88, -0.1], { axis: new Vector3(1, 0, 0), angle: -Math.PI / 2 }));
    parts.push(at(new BoxGeometry(0.05, 0.55, 0.32, 1, 4, 2), [s * 0.45, 0.55, 1.3], { axis: new Vector3(0, 0, 1), angle: -s * 0.55 }));
  }
  const all = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => {
    for (const k of Object.keys(g.attributes)) if (k !== "position") g.deleteAttribute(k);
    return g;
  }), false)!;
  return new Float32Array(all.getAttribute("position").array);
}
