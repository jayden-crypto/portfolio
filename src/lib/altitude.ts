// Altitude → color theme. Pure, deterministic, unit-tested for WCAG AA at every altitude.
import { contrast, hexToRgb, mixOklab, mixOklch, oklabToRgb, rgbToHex, rgbToOklab, type RGB } from "./color";

export const PALETTE = {
  golden: "#F3A35C",
  haze: "#F6D7C3",
  ozone: "#5E8BD6",
  indigo: "#1B1F4A",
  space: "#000000",
  ink: "#15110D",
  paper: "#F5F1EA",
  navRed: "#FF3B30",
  navGreen: "#30D158",
} as const;

/** Sky stops by altitude. `dir` is the OKLCH hue path *into* that stop. */
const STOPS: { alt: number; hex: string; dir: -1 | 0 | 1 }[] = [
  { alt: 0, hex: PALETTE.golden, dir: 0 },
  { alt: 2000, hex: PALETTE.haze, dir: 0 },
  // Haze (~55°) → ozone (~262°) the long way round, through magenta: the real twilight band,
  // not the grey you get by mixing in sRGB.
  { alt: 9000, hex: PALETTE.ozone, dir: -1 },
  { alt: 35000, hex: PALETTE.indigo, dir: 0 },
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

export function themeAt(altitude: number): Theme {
  const sky = skyAt(altitude);
  const spread = gradientSpread(altitude);
  const top = skyAt(altitude + spread);
  const bottom = skyAt(Math.max(0, altitude - spread));
  const ends = [sky, top, bottom];

  const useInk = minContrast(INK, ends) >= minContrast(PAPER, ends);
  const text = useInk ? INK : PAPER;
  const plateOn = minContrast(text, ends) < TARGET;

  // Plate: push the sky's OKLab lightness away from the text until AA holds.
  let plate = sky;
  if (plateOn) {
    const lab = rgbToOklab(sky);
    for (let k = 1; k <= 200; k++) {
      plate = oklabToRgb({ L: lab.L + (useInk ? 1 : -1) * k * 0.004, a: lab.a, b: lab.b });
      if (contrast(text, plate) >= TARGET) break;
    }
  }
  const bgs = plateOn ? [plate] : ends;

  // Muted text: as far toward the background as AA allows, capped at 32%.
  let muted = text;
  for (let t = 0.32; t > 0; t -= 0.02) {
    const m = mixOklab(text, plateOn ? plate : sky, t);
    if (minContrast(m, bgs) >= TARGET) { muted = m; break; }
  }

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
