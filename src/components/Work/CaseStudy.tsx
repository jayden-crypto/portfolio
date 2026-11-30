"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { Project } from "@/content/projects";
import { lockScroll } from "@/lib/scroll";
import { type Rect, workBridge } from "@/lib/workBridge";
import s from "./CaseStudy.module.css";

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** clip-path that shows only `r` (viewport px) of a full-screen element. */
const insetOf = (r: Rect, radius: number) =>
  `inset(${r.top}px ${innerWidth - r.left - r.width}px ${innerHeight - r.top - r.height}px ${r.left}px round ${radius}px)`;

/**
 * Case-study dialog.
 * Open: the panel expands from the card's exact screen rect to full screen (clip-path, FLIP-style).
 * Close: the WebGL genie folds it back into the card's slot; without GL, the clip-path runs in reverse;
 * under reduced motion both are a short crossfade. Closing is requested by the parent (`closing`), and
 * `onExited` fires once the panel has gone home.
 */
export function CaseStudy({
  project: p,
  from,
  closing,
  target,
  onClose,
  onExited,
}: {
  project: Project;
  from: Rect | null;
  closing: boolean;
  target: () => Rect | null;
  onClose: () => void;
  onExited: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Open: expand from the card.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (from && !reduced()) {
      el.dataset.flip = "";
      el.animate([{ clipPath: insetOf(from, 10) }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], { duration: 620, easing: EASE_OUT });
      el.querySelector("article")?.animate(
        [{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }],
        { duration: 520, delay: 160, easing: EASE_OUT, fill: "backwards" },
      );
    }
    // Only on mount: `from` is where this open started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close: genie (GL), reverse clip-path (list), or crossfade (reduced motion).
  useEffect(() => {
    if (!closing) return;
    const el = ref.current;
    if (!el) return onExited();
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        onExited();
      }
    };
    const to = target();
    if (reduced() || !to) {
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: "forwards" }).finished.then(finish, finish);
    } else if (workBridge.active && workBridge.genie) {
      workBridge.genie(el, to).then(finish, finish);
    } else {
      el.animate([{ clipPath: "inset(0px 0px 0px 0px round 0px)" }, { clipPath: insetOf(to, 10) }], {
        duration: 460,
        easing: "cubic-bezier(0.5, 0, 0.75, 0)",
        fill: "forwards",
      }).finished.then(finish, finish);
    }
    // Safety net: never leave a dead overlay on screen.
    const t = window.setTimeout(finish, 2500);
    return () => window.clearTimeout(t);
  }, [closing, target, onExited]);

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
        if (!closing) onClose();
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
  }, [onClose, closing]);

  return (
    <div ref={ref} className={s.overlay} role="dialog" aria-modal="true" aria-labelledby="case-title" data-lenis-prevent="" data-closing={closing || undefined}>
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
