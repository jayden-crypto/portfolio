import type { CSSProperties, ReactNode } from "react";
import { themeAt } from "@/lib/altitude";
import { WAYPOINTS, type WaypointId } from "@/lib/waypoints";

/**
 * A section. Carries its build-time altitude theme for the static (non-flight) modes: its own waypoint's, or,
 * for a section that isn't a waypoint (the bug ledger), the theme of the waypoint it sits under.
 */
export function Section({
  id,
  theme,
  labelledBy,
  className = "",
  children,
}: {
  id: WaypointId | (string & {});
  theme?: WaypointId;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  const wp = theme ?? (id as WaypointId);
  const i = WAYPOINTS.findIndex((w) => w.id === wp);
  const t = themeAt(WAYPOINTS[i].altitude);
  const next = themeAt(WAYPOINTS[Math.min(i + 1, WAYPOINTS.length - 1)].altitude);
  const style = {
    "--s-sky": t.sky,
    "--s-text": t.text,
    "--s-text-2": t.textMuted,
    "--s-plate": t.plate,
    "--s-plate-a": t.plateOn ? 1 : 0,
    "--s-sky-next": next.sky,
  } as CSSProperties;
  return (
    <section id={id} data-wp={wp} aria-labelledby={labelledBy} className={`section section--${id} ${className}`} style={style}>
      {children}
    </section>
  );
}
