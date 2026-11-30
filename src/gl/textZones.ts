// Where the DOM has text, in screen space, for GL layers that must keep out from behind it.
// Zones are `.panel` elements and anything marked `data-text-zone` (`data-text-zone="fixed"` for
// position: fixed chrome). Geometry is cached in document space and refreshed by ResizeObserver; per
// frame only the scroll offset is applied, so reading zones never forces a layout.
import { useFlight } from "@/lib/store";

type Zone = { el: Element; fixed: boolean; top: number; left: number; w: number; h: number };

export const MAX_ZONES = 16;
const zones: Zone[] = [];
let ro: ResizeObserver | null = null;
let users = 0;

function measure() {
  const sy = window.scrollY, sx = window.scrollX;
  for (const z of zones) {
    const r = z.el.getBoundingClientRect();
    z.left = r.left + (z.fixed ? 0 : sx);
    z.top = r.top + (z.fixed ? 0 : sy);
    z.w = r.width;
    z.h = r.height;
  }
}

/** Start tracking (ref-counted). Returns a stop function. */
export function trackTextZones() {
  if (users++ === 0) {
    zones.length = 0;
    document.querySelectorAll(".panel, [data-text-zone]").forEach((el) => {
      zones.push({ el, fixed: el.getAttribute("data-text-zone") === "fixed", top: 0, left: 0, w: 0, h: 0 });
    });
    ro = new ResizeObserver(measure);
    zones.forEach((z) => ro!.observe(z.el));
    ro.observe(document.body);
    void document.fonts.ready.then(measure);
    measure();
  }
  return () => {
    if (--users === 0) {
      ro?.disconnect();
      ro = null;
      zones.length = 0;
    }
  };
}

/**
 * Fill `out` (vec4 × MAX_ZONES: minX, minY, maxX, maxY in device pixels, y up, as gl_FragCoord sees
 * them) with the zones currently on screen. Returns how many were written.
 */
export function writeZones(out: Float32Array, viewW: number, viewH: number, dpr: number) {
  const sy = useFlight.getState().scrollY;
  let n = 0;
  for (const z of zones) {
    if (n >= MAX_ZONES) break;
    const top = z.fixed ? z.top : z.top - sy;
    if (top + z.h < 0 || top > viewH || z.w === 0) continue;
    out[n * 4] = z.left * dpr;
    out[n * 4 + 1] = (viewH - (top + z.h)) * dpr;
    out[n * 4 + 2] = (z.left + z.w) * dpr;
    out[n * 4 + 3] = (viewH - top) * dpr;
    n++;
  }
  return n;
}
