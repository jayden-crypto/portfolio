"use client";
import { useState } from "react";
import { launch } from "@/lib/scroll";
import { canJump, useFlight } from "@/lib/store";
import s from "./BuildLog.module.css";

export type Shot = { phase: number; name: string; hash: string; src: Record<string, string> };
export type Commit = { sha: string; date: string; message: string };

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Frame({ shot, clip }: { shot: Shot; clip?: string }) {
  return (
    <picture className={s.layer} style={clip ? { clipPath: clip } : undefined}>
      <source media="(max-width: 700px)" srcSet={shot.src["390"]} />
      <img src={shot.src["1440"]} alt="" loading="lazy" decoding="async" />
    </picture>
  );
}

/**
 * Drag through the timeline and the site builds itself, phase by phase. The scrubber is continuous: between
 * two phases, the next frame wipes in over the last at the scrub position. Arrow keys step a whole phase.
 * The commit list follows the scrub. Data arrives as props from the server component (HTML, not JS bundle).
 */
export function Timeline({ shots, commits, repo }: { shots: Shot[]; commits: Commit[]; repo: string }) {
  const LAST = Math.max(0, shots.length - 1);
  const [v, setV] = useState(LAST);
  const [warm, setWarm] = useState(false); // load the other frames once someone starts scrubbing
  const jump = useFlight(canJump);
  const a = Math.floor(v), b = Math.min(LAST, Math.ceil(v)), f = v - a;
  const shot = shots[Math.round(v)];
  const upTo = shot ? commits.findIndex((c) => c.sha === shot.hash) : -1;
  const shown = (upTo >= 0 ? commits.slice(0, upTo + 1) : commits).filter((c) => !c.message.startsWith("buildlog:")).slice(-6).reverse();

  return (
    <>
        {shot ? (
          <div className={`panel ${s.timeline}`}>
            <figure className={s.frame}>
              <div className={s.stack} role="img" aria-label={`The site at the end of phase ${shot.phase}: ${shot.name}`}>
                <Frame shot={shots[a]} />
                {b !== a ? <Frame shot={shots[b]} clip={`inset(0 ${(100 - f * 100).toFixed(2)}% 0 0)`} /> : null}
                {b !== a ? <span className={s.wipe} style={{ left: `${(f * 100).toFixed(2)}%` }} aria-hidden="true" /> : null}
              </div>
              <figcaption>
                Phase {shot.phase}: {shot.name}.{" "}
                <a href={`${repo}/commit/${shot.hash}`} target="_blank" rel="noopener">
                  Commit {shot.hash}
                </a>
              </figcaption>
            </figure>
            <label className={s.scrub}>
              <span className="visually-hidden">Build phase</span>
              <input
                type="range"
                min={0}
                max={LAST}
                step={0.01}
                value={v}
                onPointerDown={() => setWarm(true)}
                onFocus={() => setWarm(true)}
                onChange={(e) => setV(Number(e.target.value))}
                onPointerUp={() => setV((x) => Math.round(x))}
                onKeyDown={(e) => {
                  const dir = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
                  if (!dir) return;
                  e.preventDefault();
                  setV((x) => Math.max(0, Math.min(LAST, dir > 0 ? Math.floor(x + 1e-6) + 1 : Math.ceil(x - 1e-6) - 1)));
                }}
                aria-valuetext={`Phase ${shot.phase} of ${shots[LAST].phase}: ${shot.name}`}
              />
            </label>
            {warm ? (
              <div hidden>
                {shots.map((sh) => (
                  // eslint-disable-next-line @next/next/no-img-element -- preload only
                  <img key={sh.hash} src={sh.src["1440"]} alt="" loading="eager" />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className={s.tail}>
        {commits.length ? (
          <ol className={`panel ${s.commits}`} aria-label={`Commits up to phase ${shot?.phase ?? ""}`} reversed>
            {shown.map((c) => (
                <li key={c.sha}>
                  <a href={`${repo}/commit/${c.sha}`} target="_blank" rel="noopener">
                    {c.message}
                  </a>
                  <time dateTime={c.date}>{fmt(c.date)}</time>
                </li>
              ))}
          </ol>
        ) : null}

        {/* Inline under the phase list: scrolling reaches Contact anyway, so this is a shortcut, not a gate. */}
        <div className={s.launch}>
          <button type="button" className="btn btn--ghost" onClick={() => launch()}>
            {jump ? "Launch to contact" : "Go to contact"}
          </button>
        </div>
        </div>
    </>
  );
}
