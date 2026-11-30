// The single table of mission waypoints. Altitude, sky, nav label and (later) spline knots
// and particle targets all key off this. Don't hard-code these values anywhere else.

export type WaypointId = "ground" | "takeoff" | "flight-log" | "work" | "hangar" | "build-log" | "contact";

export type Waypoint = {
  id: WaypointId;
  /** Nav label. Takeoff is a transition, not a destination, so it has none. */
  label: string | null;
  /** Altitude in metres the section docks at. */
  altitude: number;
};

export const WAYPOINTS: readonly Waypoint[] = [
  { id: "ground", label: "Ground", altitude: 0 },
  { id: "takeoff", label: null, altitude: 1500 },
  { id: "flight-log", label: "Flight log", altitude: 3000 },
  { id: "work", label: "Work", altitude: 9000 },
  { id: "hangar", label: "Hangar", altitude: 20000 },
  { id: "build-log", label: "Build log", altitude: 35000 },
  { id: "contact", label: "Contact", altitude: 100000 },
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
  if (scroll <= anchors[0].scroll) return anchors[0].altitude;
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i], b = anchors[i + 1];
    if (scroll <= b.scroll) {
      const t = (scroll - a.scroll) / Math.max(1, b.scroll - a.scroll);
      const s = t * t * (3 - 2 * t);
      return a.altitude + (b.altitude - a.altitude) * s;
    }
  }
  return anchors[anchors.length - 1].altitude;
}
