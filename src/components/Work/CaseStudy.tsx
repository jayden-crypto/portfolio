"use client";
import { useEffect, useRef } from "react";
import type { Project } from "@/content/projects";
import { lockScroll } from "@/lib/scroll";
import s from "./CaseStudy.module.css";

/**
 * Case-study dialog. Phase 1: appears in place. Phase 5 adds the clip-path open from the card's
 * exact rect and the genie close back into its slot.
 */
export function CaseStudy({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const shell = document.getElementById("shell");
    if (shell) shell.inert = true;
    lockScroll(true);
    titleRef.current?.focus();
    return () => {
      if (shell) shell.inert = false;
      lockScroll(false);
    };
  }, [p.slug]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Tab" && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div ref={ref} className={s.overlay} role="dialog" aria-modal="true" aria-labelledby="case-title" data-lenis-prevent="">
      <div className={s.bar}>
        <button type="button" className={`btn btn--ghost ${s.close}`} onClick={onClose}>
          Close
        </button>
      </div>
      <article className={s.article}>
        <header className={s.header}>
          {p.kind ? <p className={s.meta}>{p.kind}</p> : null}
          <h2 id="case-title" ref={titleRef} tabIndex={-1} className={s.title}>
            {p.name}
          </h2>
          <p className={s.lead}>{p.card}</p>
        </header>

        <div className={s.facts}>
          <div className={s.detail}>
            {p.detail ? <p>{p.detail}</p> : <p><span className="todo">TODO: case-study detail</span></p>}
          </div>
          <dl className={s.dl}>
            {p.role ? (
              <div>
                <dt>Role</dt>
                <dd>{p.role}</dd>
              </div>
            ) : null}
            <div>
              <dt>Stack</dt>
              <dd>
                <ul className={s.stack}>
                  {p.stack.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </dd>
            </div>
            <div>
              <dt>Link</dt>
              <dd>
                {p.link ? (
                  <a className="btn" href={p.link.href} target="_blank" rel="noopener">
                    {p.link.label}
                  </a>
                ) : (
                  <span className="todo">TODO: link</span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        {p.figures.length ? (
          <div className={s.figures}>
            {p.figures.map((f) => (
              <figure key={f.src} className={s.figure}>
                <picture>
                  <source srcSet={`${f.src}.avif`} type="image/avif" />
                  <img src={`${f.src}.webp`} width={f.w} height={f.h} alt={f.alt} loading="lazy" decoding="async" />
                </picture>
                <figcaption>{f.caption}</figcaption>
              </figure>
            ))}
          </div>
        ) : null}
      </article>
    </div>
  );
}
