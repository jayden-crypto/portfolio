import { Section } from "@/components/Section";
import { STACK } from "@/content/stack";
import s from "./Hangar.module.css";

/** Phase 1: the stack as text. Phase 6 turns these into physical tokens around the PID-held drone. */
export function Hangar() {
  return (
    <Section id="hangar" labelledBy="hangar-title">
      <div className={`section__inner ${s.layout}`}>
        <div className={`panel ${s.layout}`}>
          <div>
            <h2 id="hangar-title" tabIndex={-1}>
              Hangar
            </h2>
            <p className={s.intro}>The tools I build with.</p>
          </div>
          <ul className={s.tokens} aria-label="Stack">
          {STACK.map((t, i) => (
            <li key={t} className={s.token} style={{ ["--i" as string]: i }}>
              {t}
            </li>
          ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}
