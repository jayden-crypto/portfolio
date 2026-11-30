"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PROJECTS } from "@/content/projects";
import { useFlight } from "@/lib/store";
import { CaseStudy } from "./CaseStudy";
import { Plate } from "./Plate";
import s from "./Work.module.css";

/**
 * Work, Phase 1 form: a horizontal scroll-snap list (this is also the low-tier / recruiter layout).
 * Phase 5 adds the WebGL cylinder on top, mirrored by these same links for focus and screen readers.
 * Case studies are real static routes (/work/<slug>); in-page opens push that URL, Back closes.
 */
export function Work({ initialSlug = null }: { initialSlug?: string | null }) {
  const [open, setOpen] = useState<string | null>(initialSlug);
  const [index, setIndex] = useState(0);
  const pushed = useRef(false);
  const listRef = useRef<HTMLOListElement>(null);
  const linkRefs = useRef(new Map<string, HTMLAnchorElement>());
  const [mounted, setMounted] = useState(false);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- portal target only exists after mount
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    useFlight.setState({ openSlug: open });
  }, [open]);

  // Deep link: start with the Work section in view behind the open case study.
  useEffect(() => {
    if (initialSlug) document.getElementById("work")?.scrollIntoView({ behavior: "instant" as ScrollBehavior });
  }, [initialSlug]);

  const openSlug = useCallback((slug: string) => {
    setOpen(slug);
    history.pushState({ caseStudy: slug }, "", `/work/${slug}`);
    pushed.current = true;
  }, []);

  const close = useCallback(() => {
    if (pushed.current) {
      history.back(); // popstate closes it
    } else {
      history.replaceState(null, "", "/#work");
      setOpen(null);
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      const m = location.pathname.match(/^\/work\/([^/]+)\/?$/);
      if (m) setOpen(m[1]);
      else {
        pushed.current = false;
        setOpen(null);
      }
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);

  // Return focus to the card that opened the case study.
  const lastOpen = useRef<string | null>(null);
  useEffect(() => {
    if (open) lastOpen.current = open;
    else if (lastOpen.current) {
      linkRefs.current.get(lastOpen.current)?.focus({ preventScroll: true });
      lastOpen.current = null;
    }
  }, [open]);

  const go = (dir: -1 | 1) => {
    const list = listRef.current;
    if (!list) return;
    const next = Math.max(0, Math.min(PROJECTS.length - 1, index + dir));
    const card = list.children[next] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", inline: "start", block: "nearest" });
    setIndex(next);
  };

  const onScroll = () => {
    const list = listRef.current;
    if (!list) return;
    const first = list.children[0] as HTMLElement | undefined;
    if (!first) return;
    const step = first.offsetWidth + parseFloat(getComputedStyle(list).columnGap || "0");
    setIndex(Math.round(list.scrollLeft / Math.max(1, step)));
  };

  const project = PROJECTS.find((p) => p.slug === open);

  return (
    <>
      <div className={`panel ${s.head}`}>
        <h2 id="work-title" tabIndex={-1}>
          Work
        </h2>
        <div className={s.controls}>
          <button type="button" className="btn btn--ghost" onClick={() => go(-1)} disabled={index === 0}>
            Previous
          </button>
          <p className={s.count} aria-live="polite">
            {index + 1} of {PROJECTS.length}
          </p>
          <button type="button" className="btn btn--ghost" onClick={() => go(1)} disabled={index === PROJECTS.length - 1}>
            Next
          </button>
        </div>
      </div>

      <ol ref={listRef} className={s.list} aria-label="Projects" onScroll={onScroll} data-lenis-prevent-wheel="">
        {PROJECTS.map((p, i) => (
          <li key={p.slug} className={s.item}>
            <article className={s.card} aria-labelledby={`card-${p.slug}`}>
              <Plate p={p} eager={i < 2} />
              <div className={s.body}>
                {p.kind ? <p className={s.kind}>{p.kind}</p> : null}
                <h3 id={`card-${p.slug}`} className={s.title}>
                  <a
                    ref={(el) => {
                      if (el) linkRefs.current.set(p.slug, el);
                    }}
                    href={`/work/${p.slug}`}
                    className={s.stretched}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                      e.preventDefault();
                      openSlug(p.slug);
                    }}
                  >
                    {p.name}
                  </a>
                </h3>
                <p className={s.line}>{p.card}</p>
              </div>
            </article>
          </li>
        ))}
      </ol>

      {mounted && project ? createPortal(<CaseStudy project={project} onClose={close} />, document.body) : null}
    </>
  );
}
