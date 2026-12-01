"use client";
import gsap from "gsap";
import { useEffect } from "react";
import { MODE_KEY } from "@/lib/store";

const CHARS = "$#@&%+*01<>"; // input-ish glyphs that exist in the display face
const MS = 650; // whole name locked by then
const SWAP_MS = 55; // how often an unlocked letter changes glyph (every frame reads as flicker)

/**
 * The hero's one entrance: the name "fuzzes" into place, each letter cycling through random input
 * characters and locking left to right, once, on load. It runs on the existing letter spans, so the
 * scroll lift-off still works afterwards. The real letter keeps its box (it only turns transparent while
 * a scramble glyph is drawn over it in ::after), so nothing reflows. The h1 carries aria-label, so
 * assistive tech never hears the noise. Skipped in recruiter mode and under reduced motion.
 * Driven by gsap.ticker: the site's one clock.
 */
export function FuzzName() {
  useEffect(() => {
    let recruiter = false;
    try {
      recruiter = sessionStorage.getItem(MODE_KEY) === "recruiter";
    } catch {
      /* storage blocked */
    }
    if (recruiter || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const letters = [...document.querySelectorAll<HTMLElement>("#hero-name [data-letter]")];
    if (!letters.length) return;
    const start = performance.now();
    let lastSwap = -1;
    const tick = () => {
      const t = performance.now() - start;
      const p = Math.min(1, t / MS);
      const locked = Math.floor(p * (letters.length + 1));
      const swap = Math.floor(t / SWAP_MS) !== lastSwap;
      if (swap) lastSwap = Math.floor(t / SWAP_MS);
      letters.forEach((el, i) => {
        if (i < locked) {
          if (el.dataset.g !== undefined) delete el.dataset.g;
          if (el.dataset.next !== undefined) delete el.dataset.next;
        } else {
          if (swap) el.dataset.g = CHARS[(Math.random() * CHARS.length) | 0];
          if (i === locked) el.dataset.next = "";
        }
      });
      if (p >= 1) gsap.ticker.remove(tick);
    };
    tick();
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      letters.forEach((el) => {
        delete el.dataset.g;
        delete el.dataset.next;
      });
    };
  }, []);
  return null;
}
