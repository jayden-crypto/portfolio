import type { CSSProperties, ReactNode } from "react";
import { themeAt } from "@/lib/altitude";
import { WAYPOINTS, type WaypointId } from "@/lib/waypoints";

/** A waypoint section. Carries its build-time altitude theme for the static (non-flight) modes. */
export function Section({
  id,
  labelledBy,
  className = "",
  children,
}: {
  id: WaypointId;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  const i = WAYPOINTS.findIndex((w) => w.id === id);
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
    <section id={id} data-wp={id} aria-labelledby={labelledBy} className={`section section--${id} ${className}`} style={style}>
      {children}
    </section>
  );
}
