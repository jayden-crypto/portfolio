import type { Project } from "@/content/projects";
import s from "./Work.module.css";

/** The 4:3 visual on a card: a matted chart plate, or a typographic plate for image-less projects. */
export function Plate({ p, eager = false }: { p: Project; eager?: boolean }) {
  if (p.plate) {
    return (
      <div className={s.plate} style={{ background: p.plate.bg }}>
        <picture>
          <source srcSet={`${p.plate.src}.avif`} type="image/avif" />
          <img src={`${p.plate.src}.webp`} width={720} height={540} alt={p.plate.alt} loading={eager ? "eager" : "lazy"} decoding="async" />
        </picture>
      </div>
    );
  }
  const word = p.name.split(":")[0];
  return (
    <div className={`${s.plate} ${s.typePlate}`} aria-hidden="true">
      <span className={s.typeWord}>{word}</span>
      <span className={s.typeStack}>
        {p.stack.slice(0, 4).map((t) => (
          <span key={t}>{t}</span>
        ))}
      </span>
    </div>
  );
}
