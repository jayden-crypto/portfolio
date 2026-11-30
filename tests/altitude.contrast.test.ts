import { describe, expect, it } from "vitest";
import { AA, GLOW_CEILING, PALETTE, themeAt, skyAt } from "@/lib/altitude";
import { contrast, hexToRgb, rgbToHex } from "@/lib/color";
import { MAX_ALTITUDE, WAYPOINTS, altitudeAt, formatAltitude } from "@/lib/waypoints";

// Sweep the whole climb. Dense near the ground where the sky changes fastest per metre.
const altitudes = Array.from({ length: 1001 }, (_, i) => MAX_ALTITUDE * (i / 1000) ** 2);

describe("altitude color system", () => {
  it("hits the palette stops exactly", () => {
    expect(rgbToHex(skyAt(0))).toBe("#1C100B");
    expect(rgbToHex(skyAt(9000))).toBe("#0C1029");
    expect(rgbToHex(skyAt(100000))).toBe("#000000");
  });

  // What text actually sits on: the plate when it's on, otherwise any point of the GL sky gradient.
  const backgrounds = (t: ReturnType<typeof themeAt>) => (t.plateOn ? [t.plate] : [t.sky, t.skyTop, t.skyBottom]).map(hexToRgb);

  it("body text is AA on its background at every altitude", () => {
    for (const a of altitudes) {
      const t = themeAt(a);
      for (const bg of backgrounds(t))
        expect(contrast(hexToRgb(t.text), bg), `text @ ${a.toFixed(0)} m`).toBeGreaterThanOrEqual(AA);
    }
  });

  it("muted text is AA on its background at every altitude", () => {
    for (const a of altitudes) {
      const t = themeAt(a);
      for (const bg of backgrounds(t))
        expect(contrast(hexToRgb(t.textMuted), bg), `muted @ ${a.toFixed(0)} m`).toBeGreaterThanOrEqual(AA);
    }
  });

  it("focus ring (text color) is ≥ 3:1 against the bare sky gradient at every altitude", () => {
    for (const a of altitudes) {
      const t = themeAt(a);
      for (const bg of [t.sky, t.skyTop, t.skyBottom])
        expect(contrast(hexToRgb(t.text), hexToRgb(bg)), `ring @ ${a.toFixed(0)} m`).toBeGreaterThanOrEqual(3);
    }
  });

  it("text and muted text stay AA over the horizon glow at its brightest", () => {
    for (const a of altitudes) {
      const t = themeAt(a);
      expect(contrast(hexToRgb(t.text), hexToRgb(GLOW_CEILING)), `glow text @ ${a.toFixed(0)} m`).toBeGreaterThanOrEqual(AA);
      expect(contrast(hexToRgb(t.textMuted), hexToRgb(GLOW_CEILING)), `glow muted @ ${a.toFixed(0)} m`).toBeGreaterThanOrEqual(AA);
    }
  });

  it("the accent is AA as large text on every sky, and ink on the accent is AA", () => {
    for (const a of altitudes) expect(contrast(hexToRgb(PALETTE.accent), hexToRgb(themeAt(a).sky))).toBeGreaterThanOrEqual(3);
    expect(contrast(hexToRgb(PALETTE.ink), hexToRgb(PALETTE.accent))).toBeGreaterThanOrEqual(AA);
  });

  it("GL content may only move away from the text color", () => {
    for (const a of altitudes) {
      const t = themeAt(a);
      expect(t.away).toBe(t.dark ? -1 : 1);
    }
  });

  it("each waypoint's static section theme is AA", () => {
    for (const w of WAYPOINTS) {
      const t = themeAt(w.altitude);
      for (const bg of backgrounds(t)) expect(contrast(hexToRgb(t.text), bg)).toBeGreaterThanOrEqual(AA);
    }
  });
});

describe("altitudeAt", () => {
  const anchors = [
    { scroll: 0, altitude: 0 },
    { scroll: 1000, altitude: 3000 },
    { scroll: 3000, altitude: 9000 },
  ];
  it("docks exactly at anchors and clamps at the ends", () => {
    expect(altitudeAt(-50, anchors)).toBe(0);
    expect(altitudeAt(1000, anchors)).toBe(3000);
    expect(altitudeAt(9999, anchors)).toBe(9000);
  });
  it("is monotonic between anchors", () => {
    let prev = -1;
    for (let s = 0; s <= 3000; s += 10) {
      const a = altitudeAt(s, anchors);
      expect(a).toBeGreaterThanOrEqual(prev);
      prev = a;
    }
  });
  it("formats altitude", () => {
    expect(formatAltitude(0)).toBe("0 m");
    expect(formatAltitude(2154)).toBe("2,150 m");
    expect(formatAltitude(100000)).toBe("100 km");
  });
});
