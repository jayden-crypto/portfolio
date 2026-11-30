"use client";
import { useSyncExternalStore } from "react";
import { setMode, useFlight } from "@/lib/store";
import s from "./Chrome.module.css";

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const noop = () => () => {};

/** "Skip the flight" (recruiter mode) and the command-palette trigger. Real HTML, first thing in the tab order. */
export function TopBar() {
  const mode = useFlight((st) => st.mode);
  const mac = useSyncExternalStore(noop, isMac, () => false);
  return (
    <div className={s.topbar}>
      <a className={s.skipContent} href="#main">
        Skip to content
      </a>
      <button
        type="button"
        className={s.skip}
        onClick={() => setMode(mode === "flight" ? "recruiter" : "flight")}
        aria-pressed={mode === "recruiter"}
      >
        {mode === "flight" ? "Skip the flight" : "Take the flight"}
      </button>
      <button type="button" className={s.jump} onClick={() => useFlight.setState({ paletteOpen: true })} aria-keyshortcuts="Control+K Meta+K">
        Jump to <kbd className={s.kbd}>{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
    </div>
  );
}
