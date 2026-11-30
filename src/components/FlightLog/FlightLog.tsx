import { Section } from "@/components/Section";
import { EXPERIENCE } from "@/content/experience";
import { BIO, EDUCATION } from "@/content/site";
import s from "./FlightLog.module.css";

export function FlightLog() {
  return (
    <Section id="flight-log" labelledBy="flight-log-title">
      <div className={`section__inner ${s.layout}`}>
        <div className={`panel ${s.intro}`}>
          <p className="mono eyebrow" aria-hidden="true">
            <span>(WP3)</span>
            <span>3,000 m</span>
          </p>
          <h2 id="flight-log-title" tabIndex={-1}>
            Flight log
          </h2>
          <div className={s.bio}>
            {BIO.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </div>

        <div className={`panel ${s.logWrap}`}>
          <h3 className={s.subhead}>Experience</h3>
          <ol className={s.log}>
            {EXPERIENCE.map((r) => (
              <li key={r.org} className={s.row}>
                <p className={s.when}>
                  <time dateTime={r.start}>{r.startLabel}</time> – present
                </p>
                <div>
                  <p className={s.role}>
                    {r.role}, <span className={s.org}>{r.org}</span>
                  </p>
                  {r.orgNote ? <p className={s.note}>{r.orgNote}</p> : null}
                  <p className={s.summary}>
                    {r.summary}
                    {r.workSlug ? (
                      <>
                        {" "}
                        <a href={`/work/${r.workSlug}`}>Read the case study</a>.
                      </>
                    ) : null}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <h3 className={s.subhead}>Education</h3>
          <div className={s.row}>
            <p className={s.when}>{EDUCATION.years}</p>
            <div>
              <p className={s.role}>{EDUCATION.degree}</p>
              <p className={s.summary}>{EDUCATION.school}</p>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
