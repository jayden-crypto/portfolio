import { Section } from "@/components/Section";
import { STACK } from "@/content/stack";
import { HangarLab } from "./HangarLab";
import s from "./Hangar.module.css";

/**
 * Hangar: the stack, and a small quadcopter held in a hover by a real control loop. With WebGL the stack
 * becomes physical tokens in a Rapier playground around the drone; without it, the stack is this list and
 * the same controller flies a 2D side view. The list always stays in the document for screen readers.
 */
export function Hangar() {
  return (
    <Section id="hangar" labelledBy="hangar-title">
      <div className={`section__inner ${s.layout}`}>
        <div className={`panel ${s.head}`}>
          <p className="mono eyebrow" aria-hidden="true">
            <span>(WP5)</span>
            <span>20,000 m</span>
          </p>
          <h2 id="hangar-title" tabIndex={-1}>
            Hangar
          </h2>
          <p className={s.intro}>The tools I build with, and a drone held level by a real control loop.</p>
          <ul className={s.tokens} aria-label="Stack">
            {STACK.map((t, i) => (
              <li key={t} className={s.token} style={{ ["--i" as string]: i }}>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <HangarLab />
      </div>
    </Section>
  );
}
