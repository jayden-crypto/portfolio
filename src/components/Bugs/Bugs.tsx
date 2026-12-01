import { Section } from "@/components/Section";
import { BUGS, REDISCOVERED } from "@/content/bugs";
import s from "./Bugs.module.css";

const slug = (lib: string) => lib.toLowerCase().replace(/[^a-z]/g, "");
const LIBS = [...new Set(BUGS.map((b) => b.lib))];

/**
 * The bug ledger: every bug the fuzzers found, with a link to its write-up and reproducer. All are drafts;
 * none is filed upstream yet, and the ledger says so. The library filter is radio buttons and CSS (:has),
 * so it costs no JavaScript and works with it off.
 */
export function Bugs() {
  return (
    <Section id="bugs" theme="flight-log" labelledBy="bugs-title">
      <div className={`section__inner ${s.layout}`}>
        <div className={`panel ${s.head}`}>
          <h2 id="bugs-title" tabIndex={-1}>
            Bug <span className="serif">ledger</span>
          </h2>
          <p className={s.intro}>
            {BUGS.length} bugs my fuzzers found in Python&apos;s data engines and local LLM runtimes. Each is written up
            with a runnable reproducer. None is filed upstream yet.
          </p>
          <p className={`mono ${s.tally}`} aria-hidden="true">
            {"|".repeat(BUGS.length).replace(/(\|{5})/g, "$1 ")}
          </p>
        </div>

        <div className={`panel ${s.ledger}`}>
          <fieldset className={s.filters}>
            <legend className={s.legend}>Show bugs in</legend>
            <label className={s.filter}>
              <input type="radio" name="bug-lib" value="all" defaultChecked />
              <span>All {BUGS.length}</span>
            </label>
            {LIBS.map((lib) => (
              <label key={lib} className={s.filter}>
                <input type="radio" name="bug-lib" value={slug(lib)} />
                <span>
                  {lib} {BUGS.filter((b) => b.lib === lib).length}
                </span>
              </label>
            ))}
          </fieldset>

          <ol className={s.rows}>
            {BUGS.map((b) => (
              <li key={b.file} className={s.row} data-lib={slug(b.lib)}>
                <p className={`mono ${s.lib}`}>{b.lib}</p>
                <p className={s.text}>
                  {b.text}
                  {b.note ? <span className={s.note}> {b.note}</span> : null}
                </p>
                <p className={`mono ${s.status}`}>Drafted, not yet filed</p>
                <a className={s.link} href={b.file} target="_blank" rel="noopener">
                  Read the write-up<span className="visually-hidden"> for this {b.lib} bug (opens GitHub)</span>
                </a>
              </li>
            ))}
          </ol>

          <p className={s.known}>
            framebreaker also found {REDISCOVERED.length} bugs that were already known:{" "}
            {REDISCOVERED.map((r, i) => (
              <span key={r.href}>
                <a href={r.href} target="_blank" rel="noopener">
                  {r.label}
                </a>
                {i < REDISCOVERED.length - 1 ? ", " : "."}
              </span>
            ))}
          </p>
        </div>
      </div>
    </Section>
  );
}
