// The seam between the Work section's DOM (always present, accessible) and its WebGL cylinder (lazy,
// optional). No three.js here: this ships in the initial bundle. The GL side registers its functions when
// it's ready and unregisters on unmount; the DOM checks `active` and falls back to its own behaviour.

export type Rect = { left: number; top: number; width: number; height: number };

export const workBridge = {
  /** True while the GL cylinder is mounted, textured and drawing the cards. */
  active: false,
  /** Card index the cylinder should hide (it's open as a case study, or genie-ing home). */
  hidden: -1,
  /** Card index whose DOM link has keyboard focus (-1 if none). The GL draws the focus ring. */
  focused: -1,
  /** Screen rect of card i if it's on the cylinder's front, else null. */
  cardRect: null as null | ((i: number) => Rect | null),
  /** Plays the genie from `panel` (the open case study) into `to`. Resolves when the card is home. */
  genie: null as null | ((panel: HTMLElement, to: Rect) => Promise<void>),
};

/** Circular index: the GL cylinder wraps around, the DOM list doesn't. */
export const wrap = (i: number, n: number) => ((i % n) + n) % n;
