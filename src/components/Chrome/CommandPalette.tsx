"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { copyText } from "@/components/CopyEmail";
import { SITE } from "@/content/site";
import { flyTo } from "@/lib/scroll";
import { setMode, useFlight } from "@/lib/store";
import { NAV_WAYPOINTS } from "@/lib/waypoints";
import s from "./Chrome.module.css";

type Action = { id: string; label: string; hint?: string; run: () => void | Promise<void>; keepOpen?: boolean };

/** Cmd/Ctrl+K: jump to any waypoint, copy email, download resume, open profiles. Combobox + listbox pattern. */
export function CommandPalette() {
  const open = useFlight((st) => st.paletteOpen);
  const mode = useFlight((st) => st.mode);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  const actions = useMemo<Action[]>(
    () => [
      ...NAV_WAYPOINTS.map((w) => ({ id: `wp-${w.id}`, label: `Fly to ${w.label.toLowerCase()}`, run: () => flyTo(w.id) })),
      {
        id: "copy",
        label: "Copy email",
        hint: SITE.email,
        keepOpen: true,
        run: async () => setStatus((await copyText(SITE.email)) ? "Copied" : "Couldn't copy"),
      },
      {
        id: "resume",
        label: "Download resume",
        run: () => {
          const a = document.createElement("a");
          a.href = SITE.resume.href;
          a.download = SITE.resume.download;
          a.click();
        },
      },
      { id: "github", label: "Open GitHub", run: () => void window.open(SITE.github, "_blank", "noopener") },
      { id: "linkedin", label: "Open LinkedIn", run: () => void window.open(SITE.linkedin, "_blank", "noopener") },
      {
        id: "mode",
        label: mode === "flight" ? "Skip the flight" : "Take the flight",
        run: () => setMode(mode === "flight" ? "recruiter" : "flight"),
      },
    ],
    [mode],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? actions.filter((a) => a.label.toLowerCase().includes(q) || a.hint?.toLowerCase().includes(q)) : actions;
  }, [actions, query]);

  // Global shortcut.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        useFlight.setState((st) => ({ paletteOpen: !st.paletteOpen }));
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const shell = document.getElementById("shell");
    if (shell) shell.inert = open;
    if (open) {
      returnTo.current = document.activeElement as HTMLElement | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset on open
      setQuery("");
      setActive(0);
      setStatus("");
      requestAnimationFrame(() => input.current?.focus());
    } else {
      returnTo.current?.focus?.({ preventScroll: true });
    }
  }, [open]);

  if (!open) return null;

  const close = () => useFlight.setState({ paletteOpen: false });
  const run = async (a: Action) => {
    if (!a.keepOpen) close();
    await a.run();
  };

  return (
    <div className={s.scrim} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className={s.palette} role="dialog" aria-modal="true" aria-label="Jump to">
        <input
          ref={input}
          className={s.paletteInput}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={results[active] ? `pal-${results[active].id}` : undefined}
          aria-autocomplete="list"
          placeholder="Jump to…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % Math.max(1, results.length)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i - 1 + results.length) % Math.max(1, results.length)); }
            else if (e.key === "Enter" && results[active]) { e.preventDefault(); void run(results[active]); }
            else if (e.key === "Escape") { e.preventDefault(); close(); }
            else if (e.key === "Tab") e.preventDefault();
          }}
        />
        <ul id="palette-list" role="listbox" className={s.paletteList} aria-label="Actions">
          {results.map((a, i) => (
            <li
              key={a.id}
              id={`pal-${a.id}`}
              role="option"
              aria-selected={i === active}
              className={s.option}
              onMouseMove={() => setActive(i)}
              onClick={() => void run(a)}
            >
              <span>{a.label}</span>
              {a.hint ? <span className={s.hint}>{a.hint}</span> : null}
            </li>
          ))}
          {results.length === 0 ? <li className={s.empty}>Nothing matches “{query}”.</li> : null}
        </ul>
        <p className={s.status} aria-live="polite">
          {status ? (
            <>
              <span className={s.statusDot} aria-hidden="true" /> {status}
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}
