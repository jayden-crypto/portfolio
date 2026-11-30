"use client";
import { useState } from "react";
import { Section } from "@/components/Section";
import log from "@/content/buildlog.json";
import shots from "@/content/buildlog-shots.json";
import { SITE } from "@/content/site";
import s from "./BuildLog.module.css";

type Shot = { phase: number; name: string; hash: string; src: Record<string, string> };
type Commit = { sha: string; date: string; message: string };

const SHOTS = shots as Shot[];
const COMMITS = (log as { commits: Commit[] }).commits;
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function BuildLog() {
  const [i, setI] = useState(Math.max(0, SHOTS.length - 1));
  const shot = SHOTS[i];
  const first = COMMITS[0];

  return (
    <Section id="build-log" labelledBy="build-log-title">
      <div className={`section__inner ${s.layout}`}>
        <div className="panel">
          <h2 id="build-log-title" tabIndex={-1}>
            Build log
          </h2>
          <p className={s.intro}>
            I&rsquo;m building this site pair-programming with Claude Code. Drag through the timeline to watch it build itself, phase by phase.
          </p>
          <dl className={s.stats}>
            <div>
              <dt>Commits</dt>
              <dd>{COMMITS.length || "—"}</dd>
            </div>
            <div>
              <dt>Phases</dt>
              <dd>{SHOTS.length || "—"}</dd>
            </div>
            <div>
              <dt>First commit</dt>
              <dd>{first ? <time dateTime={first.date}>{fmt(first.date)}</time> : "—"}</dd>
            </div>
          </dl>
          <a className="btn btn--ghost" href={SITE.repo} target="_blank" rel="noopener">
            Read the source on GitHub
          </a>
        </div>

        {shot ? (
          <div className={`panel ${s.timeline}`}>
            <figure className={s.frame}>
              <picture>
                <source media="(max-width: 700px)" srcSet={shot.src["390"]} />
                <img src={shot.src["1440"]} alt={`The site at the end of phase ${shot.phase}: ${shot.name}`} loading="lazy" decoding="async" />
              </picture>
              <figcaption>
                Phase {shot.phase}: {shot.name}.{" "}
                <a href={`${SITE.repo}/commit/${shot.hash}`} target="_blank" rel="noopener">
                  Commit {shot.hash}
                </a>
              </figcaption>
            </figure>
            <label className={s.scrub}>
              <span className="visually-hidden">Build phase</span>
              <input
                type="range"
                min={0}
                max={SHOTS.length - 1}
                step={1}
                value={i}
                onChange={(e) => setI(Number(e.target.value))}
                aria-valuetext={`Phase ${shot.phase}: ${shot.name}`}
              />
            </label>
          </div>
        ) : null}

        {COMMITS.length ? (
          <ol className={`panel ${s.commits}`} aria-label="Latest commits" reversed>
            {COMMITS.filter((c) => !c.message.startsWith("buildlog:"))
              .slice(-6)
              .reverse()
              .map((c) => (
                <li key={c.sha}>
                  <a href={`${SITE.repo}/commit/${c.sha}`} target="_blank" rel="noopener">
                    {c.message}
                  </a>
                  <time dateTime={c.date}>{fmt(c.date)}</time>
                </li>
              ))}
          </ol>
        ) : null}
      </div>
    </Section>
  );
}
