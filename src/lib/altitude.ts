// Altitude → color theme. Pure, deterministic, unit-tested for WCAG AA at every altitude.
import { contrast, hexToRgb, mixOklab, mixOklch, oklabToRgb, rgbToHex, rgbToOklab, type RGB } from "./color";

export const PALETTE = {
  // Night flight: the climb goes from the last ember of dusk, through deep night blue, to true black.
  dusk: "#1C100B",
  ember: "#130D12",
  night: "#0C1029",
  deep: "#05060F",
  space: "#000000",
  ink: "#15110D",
  paper: "#F2EEE6",
  /** The one accent: the last of the golden hour, and the colour of a hot nav light. */
  accent: "#FF5A1F",
  navRed: "#FF3B30",
  navGreen: "#30D158",
} as const;

/**
 * The brightest colour the sky shader's horizon glow may reach (it clamps to this luminance).
 * Text colours are chosen to stay AA against it too, so the glow can never cost contrast.
 */
export const GLOW_CEILING = "#7A3A1C";

/** Sky stops by altitude. `dir` is the OKLCH hue path *into* that stop. */
const STOPS: { alt: number; hex: string; dir: -1 | 0 | 1 }[] = [
  { alt: 0, hex: PALETTE.dusk, dir: 0 },
  { alt: 2000, hex: PALETTE.ember, dir: 0 },
  { alt: 9000, hex: PALETTE.night, dir: 0 },
  { alt: 35000, hex: PALETTE.deep, dir: 0 },
  { alt: 100000, hex: PALETTE.space, dir: 0 },
];

export function skyAt(altitude: number): RGB {
  const a = Math.max(0, Math.min(STOPS[STOPS.length - 1].alt, altitude));
  for (let i = 0; i < STOPS.length - 1; i++) {
    const s0 = STOPS[i], s1 = STOPS[i + 1];
    if (a <= s1.alt) return mixOklch(s0.hex, s1.hex, (a - s0.alt) / (s1.alt - s0.alt), s1.dir);
  }
  return hexToRgb(STOPS[STOPS.length - 1].hex);
}

export const AA = 4.5;
const TARGET = 4.6; // a little margin over AA so rounding to 8-bit never dips under

export type Theme = {
  /** Sky at the camera's altitude (static-mode section background). */
  sky: string;
  /** The GL sky is a vertical gradient: what you see looking up and down from this altitude. */
  skyTop: string;
  skyBottom: string;
  /** Primary text: ink or paper, whichever has the better worst-case contrast across the gradient. */
  text: string;
  /** Secondary text, still ≥ AA on whatever it sits on. */
  textMuted: string;
  /** Backing behind docked text, shown only when the bare sky can't carry AA (plateOn). */
  plate: string;
  plateOn: boolean;
  dark: boolean;
  /** Which way GL content may move luminance without hurting text: +1 lighter (ink text), -1 darker (paper text). */
  away: 1 | -1;
};

const INK = hexToRgb(PALETTE.ink);
const PAPER = hexToRgb(PALETTE.paper);

/** Half-height of the visible sky gradient, in metres of altitude. */
export const gradientSpread = (altitude: number) => 600 + 0.12 * altitude;

const minContrast = (c: RGB, bgs: RGB[]) => Math.min(...bgs.map((b) => contrast(c, b)));

/**
 * Altitude bands for the slow-changing theme colors: 1 km steps to 10 km (the sky changes fastest near the
 * ground), 3 km to 40 km, 10 km to 100 km. 26 bands for the whole climb.
 */
const BANDS: number[] = [
  ...Array.from({ length: 10 }, (_, i) => i * 1000),
  ...Array.from({ length: 10 }, (_, i) => 10000 + i * 3000),
  ...Array.from({ length: 7 }, (_, i) => 40000 + i * 10000),
];

function bandIndex(altitude: number) {
  for (let i = BANDS.length - 2; i >= 0; i--) if (altitude >= BANDS[i]) return i;
  return 0;
}

const bandCache = new Map<string, { muted: RGB; plate: RGB }>();
const BAND_SAMPLES = 20;

/**
 * Muted text and plate for one altitude band and text side, chosen to stay ≥ TARGET against what the text
 * can sit on at every sampled altitude in the band where that side is in use: the plate where the plate is
 * on, otherwise the sky and both ends of its visible gradient.
 */
function bandColors(band: number, useInk: boolean): { muted: RGB; plate: RGB } {
  const key = `${band}:${useInk ? "ink" : "paper"}`;
  const hit = bandCache.get(key);
  if (hit) return hit;

  const text = useInk ? INK : PAPER;
  const lo = BANDS[band], hi = BANDS[band + 1];
  const center = skyAt((lo + hi) / 2);

  // Plate: the band-centre sky, its OKLab lightness pushed away from the text until AA holds.
  let plate = center;
  if (contrast(text, plate) < TARGET) {
    const lab = rgbToOklab(center);
    for (let k = 1; k <= 250; k++) {
      plate = oklabToRgb({ L: lab.L + (useInk ? 1 : -1) * k * 0.004, a: lab.a, b: lab.b });
      if (contrast(text, plate) >= TARGET) break;
    }
  }

  // Every background this text side meets inside the band, including the horizon glow at its brightest.
  const bgs: RGB[] = [plate, hexToRgb(GLOW_CEILING)];
  let anyPlate = false;
  for (let k = 0; k <= BAND_SAMPLES; k++) {
    const a = lo + ((hi - lo) * k) / BAND_SAMPLES;
    const spread = gradientSpread(a);
    const ends = [skyAt(a), skyAt(a + spread), skyAt(Math.max(0, a - spread))];
    const sideInk = minContrast(INK, ends) >= minContrast(PAPER, ends);
    if (sideInk !== useInk) continue;
    if (minContrast(text, ends) < TARGET) anyPlate = true;
    else bgs.push(...ends);
  }

  // Muted text: as far toward the background as AA allows (capped at 32%), against all of them.
  let muted = text;
  for (let t = 0.32; t > 0; t -= 0.02) {
    const m = mixOklab(text, anyPlate ? plate : center, t);
    if (minContrast(m, bgs) >= TARGET) {
      muted = m;
      break;
    }
  }

  const out = { muted, plate };
  bandCache.set(key, out);
  return out;
}

export function themeAt(altitude: number): Theme {
  const sky = skyAt(altitude);
  const spread = gradientSpread(altitude);
  const top = skyAt(altitude + spread);
  const bottom = skyAt(Math.max(0, altitude - spread));
  const ends = [sky, top, bottom];

  const useInk = minContrast(INK, ends) >= minContrast(PAPER, ends);
  const text = useInk ? INK : PAPER;
  const plateOn = minContrast(text, ends) < TARGET;

  // Muted text and plate are banded by altitude (see bandColors): they change ~26 times per climb instead
  // of every frame, because each change restyles every element that uses them.
  const { muted, plate } = bandColors(bandIndex(altitude), useInk);

  return {
    sky: rgbToHex(sky),
    skyTop: rgbToHex(top),
    skyBottom: rgbToHex(bottom),
    text: rgbToHex(text),
    textMuted: rgbToHex(muted),
    plate: rgbToHex(plate),
    plateOn,
    dark: !useInk,
    away: useInk ? 1 : -1,
  };
}

/** CSS custom properties for a theme. */
export function themeVars(t: Theme, prefix = ""): Record<string, string> {
  return {
    [`--${prefix}sky`]: t.sky,
    [`--${prefix}text`]: t.text,
    [`--${prefix}text-2`]: t.textMuted,
    [`--${prefix}plate`]: t.plate,
    [`--${prefix}plate-a`]: t.plateOn ? "1" : "0",
  };
}
