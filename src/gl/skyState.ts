// Per-frame sky colors for every GL material, derived from the same themeAt() the DOM uses,
// so GL and text can never disagree about the sky. Updated once per frame by <SkySync />.
import { Color } from "three";
import { themeAt } from "@/lib/altitude";

const cache = new Map<number, ReturnType<typeof themeAt>>();
/** themeAt is cheap but not free: memoise in 25 m buckets (≤ 4,000 entries for the whole climb). */
export function themeCached(altitude: number) {
  const k = Math.round(altitude / 25) * 25;
  let t = cache.get(k);
  if (!t) {
    t = themeAt(k);
    cache.set(k, t);
  }
  return t;
}

export const sky = {
  top: { value: new Color() },
  bottom: { value: new Color() },
  /** +1: GL may only lighten (ink text). −1: only darken (paper text). Smoothed through the flip. */
  away: { value: 1 },
  /** Cloud color: always further from the text color than the sky behind it. */
  cloud: { value: new Color() },
  sun: { value: 1 },
  stars: { value: 0 },
  time: { value: 0 },
};
