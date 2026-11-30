// Where the DOM has text, in screen space, for GL layers that must keep out from behind it.
// Zones are `.panel` elements and anything marked `data-text-zone` (`data-text-zone="fixed"` for
// position: fixed chrome). Geometry is cached in document space and refreshed by ResizeObserver; per
// frame only the scroll offset is applied, so reading zones never forces a layout.
import { useFlight } from "@/lib/store";

/** `pin`: inside a sticky box (the Work pin), so its page top depends on scroll; solved per frame. */
type Pin = { secTop: number; span: number; rel: number };
type Zone = { el: Element; fixed: boolean; top: number; left: number; w: number; h: number; pin: Pin | null };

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
    const sticky = z.el.closest("[data-sticky-pin]");
    const section = sticky?.closest("section");
    if (sticky && section && getComputedStyle(sticky).position === "sticky") {
      const sr = sticky.getBoundingClientRect(), secr = section.getBoundingClientRect();
      z.pin = { secTop: secr.top + sy, span: Math.max(0, secr.height - sr.height), rel: r.top - sr.top };
    } else z.pin = null;
  }
}

/** Viewport top of a zone this frame (no layout read). */
function zoneTop(z: Zone, sy: number) {
  if (z.fixed) return z.top;
  if (z.pin) return z.pin.secTop + Math.min(Math.max(sy - z.pin.secTop, 0), z.pin.span) + z.pin.rel - sy;
  return z.top - sy;
}

/** Start tracking (ref-counted). Returns a stop function. */
export function trackTextZones() {
  if (users++ === 0) collect();
  return () => {
    if (--users === 0) {
      ro?.disconnect();
      ro = null;
      zones.length = 0;
      unsubPin?.();
    }
  };
}

let unsubPin: (() => void) | null = null;

/** (Re)collect the zones: also when the Work pin toggles, which swaps the readout in and out of the DOM. */
function collect() {
  ro?.disconnect();
  unsubPin?.();
  zones.length = 0;
  document.querySelectorAll(".panel, [data-text-zone]").forEach((el) => {
    zones.push({ el, fixed: el.getAttribute("data-text-zone") === "fixed", top: 0, left: 0, w: 0, h: 0, pin: null });
  });
  ro = new ResizeObserver(measure);
  zones.forEach((z) => ro!.observe(z.el));
  ro.observe(document.body);
  void document.fonts.ready.then(measure);
  measure();
  unsubPin = useFlight.subscribe((st, prev) => {
    if (st.workGL !== prev.workGL) requestAnimationFrame(() => requestAnimationFrame(collect));
  });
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
    const top = zoneTop(z, sy);
    if (top + z.h < 0 || top > viewH || z.w === 0) continue;
    out[n * 4] = z.left * dpr;
    out[n * 4 + 1] = (viewH - (top + z.h)) * dpr;
    out[n * 4 + 2] = (z.left + z.w) * dpr;
    out[n * 4 + 3] = (viewH - top) * dpr;
    n++;
  }
  return n;
}

/** On-screen text zones as viewport CSS rects (left, top, right, bottom), for 2D overlays. */
export function zonesCSS(viewH: number) {
  const sy = useFlight.getState().scrollY;
  const out: [number, number, number, number][] = [];
  for (const z of zones) {
    const top = zoneTop(z, sy);
    if (top + z.h < 0 || top > viewH || z.w === 0) continue;
    out.push([z.left, top, z.left + z.w, top + z.h]);
  }
  return out;
}
