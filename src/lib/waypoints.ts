// The single table of mission waypoints. Altitude, sky, nav label and (later) spline knots
// and particle targets all key off this. Don't hard-code these values anywhere else.

export type WaypointId = "ground" | "takeoff" | "flight-log" | "work" | "hangar" | "build-log" | "contact";

export type Waypoint = {
  id: WaypointId;
  /** Nav label. Takeoff is a transition, not a destination, so it has none. */
  label: string | null;
  /** Altitude in metres the section docks at. */
  altitude: number;
  /** Horizontal position of the flight path at this waypoint, in world units (1 unit = 100 m). */
  knot: [x: number, z: number];
};

export const WAYPOINTS: readonly Waypoint[] = [
  { id: "ground", label: "Ground", altitude: 0, knot: [0, 0] },
  { id: "takeoff", label: null, altitude: 1500, knot: [2, -40] },
  { id: "flight-log", label: "Flight log", altitude: 3000, knot: [-26, -100] },
  { id: "work", label: "Work", altitude: 9000, knot: [22, -180] },
  { id: "hangar", label: "Hangar", altitude: 20000, knot: [-14, -270] },
  { id: "build-log", label: "Build log", altitude: 35000, knot: [16, -350] },
  { id: "contact", label: "Contact", altitude: 100000, knot: [0, -430] },
] as const;

export const NAV_WAYPOINTS = WAYPOINTS.filter((w) => w.label !== null) as (Waypoint & { label: string })[];

export const MAX_ALTITUDE = WAYPOINTS[WAYPOINTS.length - 1].altitude;

export function waypoint(id: WaypointId): Waypoint {
  const w = WAYPOINTS.find((x) => x.id === id);
  if (!w) throw new Error(`unknown waypoint ${id}`);
  return w;
}

/** "2,150 m", "35,000 m", "100 km". Tabular figures are applied in CSS. */
export function formatAltitude(m: number): string {
  const v = Math.max(0, Math.round(m / 10) * 10);
  if (v >= 100000) return "100 km";
  return `${v.toLocaleString("en-US")} m`;
}

/**
 * Map a scroll position to altitude, given each waypoint's scroll anchor.
 * Between anchors the climb is eased (smoothstep), so a section *docks*: the altitude
 * barely changes while its content is in view and climbs fastest in between.
 */
export function altitudeAt(scroll: number, anchors: readonly { scroll: number; altitude: number }[]): number {
  if (anchors.length === 0) return 0;
  const f = flightIndexAt(scroll, anchors);
  const i = Math.min(anchors.length - 2, Math.floor(f));
  if (i < 0) return anchors[0].altitude;
  return anchors[i].altitude + (anchors[i + 1].altitude - anchors[i].altitude) * (f - i);
}

/**
 * Fractional waypoint index for a scroll position: 2.5 means halfway (in eased time) from waypoint 2 to 3.
 * The same eased index drives altitude, the camera's place on the spline and particle morphs.
 */
export function flightIndexAt(scroll: number, anchors: readonly { scroll: number }[]): number {
  if (anchors.length < 2) return 0;
  if (scroll <= anchors[0].scroll) return 0;
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i], b = anchors[i + 1];
    if (scroll <= b.scroll) {
      const t = (scroll - a.scroll) / Math.max(1, b.scroll - a.scroll);
      return i + t * t * (3 - 2 * t);
    }
  }
  return anchors.length - 1;
}
