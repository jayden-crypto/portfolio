// Pure color math: sRGB ↔ OKLab/OKLCH, WCAG relative luminance and contrast.
// No DOM, no three — unit-tested.

export type RGB = { r: number; g: number; b: number }; // 0..1 gamma-encoded sRGB
export type Lab = { L: number; a: number; b: number };
export type LCh = { L: number; C: number; h: number }; // h in degrees

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function rgbToHex({ r, g, b }: RGB): string {
  const to = (x: number) => Math.round(clamp01(x) * 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function rgbToOklab({ r, g, b }: RGB): Lab {
  const lr = toLinear(r), lg = toLinear(g), lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export function oklabToRgb({ L, a, b }: Lab): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: clamp01(toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    g: clamp01(toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    b: clamp01(toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  };
}

export function oklabToLch({ L, a, b }: Lab): LCh {
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L, C, h };
}

export function lchToOklab({ L, C, h }: LCh): Lab {
  const r = (h * Math.PI) / 180;
  return { L, a: C * Math.cos(r), b: C * Math.sin(r) };
}

/** Interpolate two colors in OKLCH. `dir` forces the hue path: +1 increasing, -1 decreasing, 0 shortest. */
export function mixOklch(fromHex: string, toHex: string, t: number, dir: -1 | 0 | 1 = 0): RGB {
  const A = oklabToLch(rgbToOklab(hexToRgb(fromHex)));
  const B = oklabToLch(rgbToOklab(hexToRgb(toHex)));
  // Achromatic endpoints (black) have no meaningful hue: borrow the other end's.
  if (A.C < 0.002) A.h = B.h;
  if (B.C < 0.002) B.h = A.h;
  let dh = B.h - A.h;
  if (dir === 0) dh = ((dh + 540) % 360) - 180;
  else if (dir === 1 && dh < 0) dh += 360;
  else if (dir === -1 && dh > 0) dh -= 360;
  return oklabToRgb(
    lchToOklab({ L: A.L + (B.L - A.L) * t, C: A.C + (B.C - A.C) * t, h: (A.h + dh * t + 360) % 360 }),
  );
}

export function mixOklab(a: RGB, b: RGB, t: number): RGB {
  const A = rgbToOklab(a), B = rgbToOklab(b);
  return oklabToRgb({ L: A.L + (B.L - A.L) * t, a: A.a + (B.a - A.a) * t, b: A.b + (B.b - A.b) * t });
}

export function luminance({ r, g, b }: RGB): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrast(x: RGB, y: RGB): number {
  const a = luminance(x), b = luminance(y);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
