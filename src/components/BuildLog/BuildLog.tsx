import { Section } from "@/components/Section";
import log from "@/content/buildlog.json";
import shots from "@/content/buildlog-shots.json";
import { SITE } from "@/content/site";
import { type Commit, type Shot, Timeline } from "./Timeline";
import s from "./BuildLog.module.css";

const SHOTS = shots as Shot[];
const COMMITS = (log as { commits: Commit[] }).commits;
/** The list shows the site's own changes; commits about the tooling it was built with stay in the repo only. */
const LISTED = COMMITS.filter((c) => !/claude/i.test(c.message));
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Server component: stats and links are plain HTML; only the scrubber is client code. */
export function BuildLog() {
  const first = COMMITS[0];
  return (
    <Section id="build-log" labelledBy="build-log-title">
      <div className={`section__inner ${s.layout}`}>
        <div className="panel">
          <p className="mono eyebrow" aria-hidden="true">
            <span>(WP6)</span>
            <span>35,000 m</span>
          </p>
          <h2 id="build-log-title" tabIndex={-1}>
            Build log
          </h2>
          <p className={s.intro}>
            Drag through the timeline to watch this site build itself, phase by phase.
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
        <Timeline shots={SHOTS} commits={LISTED} repo={SITE.repo} />
      </div>
    </Section>
  );
}
