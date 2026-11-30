"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PROJECTS } from "@/content/projects";
import { useFlight } from "@/lib/store";
import { goToWork, refreshWork } from "@/lib/scroll";
import { type Rect, workBridge } from "@/lib/workBridge";
import { CaseStudy } from "./CaseStudy";
import { Plate } from "./Plate";
import s from "./Work.module.css";

const N = PROJECTS.length;
const rectOf = (el: Element | null | undefined): Rect | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/**
 * Work. The DOM is always a list of real links (the low-tier / recruiter / reduced-motion layout). When the
 * WebGL cylinder is ready (`workGL`), the list stays in place as an invisible, focusable mirror: the same
 * links, in the same order, driving the same index, so keyboard and screen readers work identically.
 * Case studies are real static routes (/work/<slug>); in-page opens push that URL, Back closes.
 */
export function Work({ initialSlug = null }: { initialSlug?: string | null }) {
  const [open, setOpen] = useState<string | null>(initialSlug);
  const [closing, setClosing] = useState(false);
  const [from, setFrom] = useState<Rect | null>(null);
  const index = useFlight((st) => st.workIndex);
  const gl = useFlight((st) => st.workGL);
  const pushed = useRef(false);
  const listRef = useRef<HTMLOListElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [mounted, setMounted] = useState(false);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- portal target only exists after mount
  useEffect(() => setMounted(true), []);

  // While the WebGL turntable is up, pin the section: it grows tall and its content sticks, so scrolling
  // turns the turntable (src/lib/scroll.ts maps the scroll position to the angle).
  useEffect(() => {
    const section = document.getElementById("work");
    section?.toggleAttribute("data-pin", gl);
    refreshWork();
  }, [gl]);

  useEffect(() => {
    useFlight.setState({ openSlug: open });
  }, [open]);

  // Deep link: start with the Work section in view behind the open case study, its card at the front.
  useEffect(() => {
    if (!initialSlug) return;
    document.getElementById("work")?.scrollIntoView({ behavior: "instant" as ScrollBehavior });
    const i = PROJECTS.findIndex((p) => p.slug === initialSlug);
    if (i >= 0) useFlight.setState({ workIndex: i });
  }, [initialSlug]);

  /** Where card i is on screen right now: on the cylinder if GL draws it, else its DOM card. */
  const cardRect = useCallback((i: number): Rect | null => {
    if (workBridge.active && workBridge.cardRect) return workBridge.cardRect(i);
    return rectOf(listRef.current?.children[i]?.querySelector("article"));
  }, []);

  const openSlug = useCallback(
    (slug: string) => {
      const i = PROJECTS.findIndex((p) => p.slug === slug);
      useFlight.setState({ workIndex: i });
      setFrom(cardRect(i));
      setClosing(false);
      setOpen(slug);
      workBridge.hidden = i;
      history.pushState({ caseStudy: slug }, "", `/work/${slug}`);
      pushed.current = true;
    },
    [cardRect],
  );

  // Closing is a request: the case study animates home (genie or clip-path), then calls onExited.
  const close = useCallback(() => {
    if (pushed.current) history.back(); // popstate starts the close
    else {
      history.replaceState(null, "", "/#work");
      setClosing(true);
    }
  }, []);

  const onExited = useCallback(() => {
    workBridge.hidden = -1;
    setClosing(false);
    setOpen(null);
  }, []);

  useEffect(() => {
    const onPop = () => {
      const m = location.pathname.match(/^\/work\/([^/]+)\/?$/);
      if (m) {
        setClosing(false);
        setFrom(null);
        setOpen(m[1]);
        const i = PROJECTS.findIndex((p) => p.slug === m[1]);
        useFlight.setState({ workIndex: i });
        workBridge.hidden = i;
      } else {
        pushed.current = false;
        setClosing(true);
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
      const i = PROJECTS.findIndex((p) => p.slug === lastOpen.current);
      linkRefs.current[i]?.focus({ preventScroll: true });
      lastOpen.current = null;
    }
  }, [open]);

  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Bring card i into view: turn the turntable (GL: by scrolling the pinned section), or scroll the list. */
  const show = useCallback(
    (i: number) => {
      const next = gl ? goToWork(i) : Math.max(0, Math.min(N - 1, i));
      if (!gl) {
        useFlight.setState({ workIndex: next });
        const card = listRef.current?.children[next] as HTMLElement | undefined;
        card?.scrollIntoView({ behavior: reduce() ? "auto" : "smooth", inline: "start", block: "nearest" });
      }
      return next;
    },
    [gl],
  );

  const onScroll = () => {
    const list = listRef.current;
    if (!list || gl) return;
    const first = list.children[0] as HTMLElement | undefined;
    if (!first) return;
    const step = first.offsetWidth + parseFloat(getComputedStyle(list).columnGap || "0");
    const i = Math.round(list.scrollLeft / Math.max(1, step));
    if (i !== useFlight.getState().workIndex) useFlight.setState({ workIndex: i });
  };

  // Arrow keys move between cards (roving focus); in GL mode the cylinder follows the focus around.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    const at = linkRefs.current.findIndex((a) => a === document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    const target = e.key === "Home" ? 0 : e.key === "End" ? N - 1 : at + (e.key === "ArrowRight" ? 1 : -1);
    const i = show(target);
    linkRefs.current[i]?.focus({ preventScroll: gl });
  };

  const project = PROJECTS.find((p) => p.slug === open);
  // Stable identity: the close animation must not restart when this component re-renders.
  const targetRect = useCallback(() => cardRect(PROJECTS.findIndex((p) => p.slug === open)), [cardRect, open]);

  return (
    <>
      <div className={gl ? s.pinned : undefined} data-sticky-pin={gl || undefined}>
      {gl ? (
        <Readout index={index} onOpen={(slug) => openSlug(slug)} onStep={(d) => show(index + d)} />
      ) : (
        <div className={`panel ${s.head}`}>
          <p className="mono eyebrow" aria-hidden="true">
            <span>(WP4)</span>
            <span>9,000 m</span>
          </p>
          <h2 id="work-title" tabIndex={-1}>
            Work
          </h2>
          <div className={s.controls}>
            <button type="button" className="btn btn--ghost" onClick={() => show(index - 1)} disabled={index === 0}>
              Previous
            </button>
            <p className={s.count} aria-live="polite">
              {index + 1} of {N}
            </p>
            <button type="button" className="btn btn--ghost" onClick={() => show(index + 1)} disabled={index === N - 1}>
              Next
            </button>
          </div>
        </div>
      )}

      <ol
        ref={listRef}
        id="work-cards"
        className={s.list}
        aria-label="Projects"
        aria-roledescription={gl ? "carousel" : undefined}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
        data-gl={gl || undefined}
        data-lenis-prevent-wheel=""
      >
        {PROJECTS.map((p, i) => (
          <li key={p.slug} className={s.item} aria-roledescription={gl ? "slide" : undefined}>
            <article className={s.card} aria-labelledby={`card-${p.slug}`}>
              <Plate p={p} eager={i < 2} />
              <div className={s.body}>
                {p.kind ? <p className={s.kind}>{p.kind}</p> : null}
                <h3 id={`card-${p.slug}`} className={s.title}>
                  <a
                    ref={(el) => void (linkRefs.current[i] = el)}
                    href={`/work/${p.slug}`}
                    className={s.stretched}
                    onFocus={() => {
                      workBridge.focused = i;
                      if (gl) show(i);
                    }}
                    onBlur={() => (workBridge.focused = -1)}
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
      </div>

      {mounted && project
        ? createPortal(
            <CaseStudy
              key={project.slug}
              project={project}
              from={from}
              closing={closing}
              target={targetRect}
              onClose={close}
              onExited={onExited}
            />,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * GL mode: the turntable carries the images; this readout carries the words. It swaps to whichever card is at
 * the front (Theo-Nolan-style sync), so the cards can be all image.
 */
function Readout({ index, onOpen, onStep }: { index: number; onOpen: (slug: string) => void; onStep: (d: -1 | 1) => void }) {
  const p = PROJECTS[index];
  return (
    <div className={`panel ${s.readout}`}>
      <p className="mono eyebrow" aria-hidden="true">
        <span>(WP4)</span>
        <span>9,000 m</span>
      </p>
      <h2 id="work-title" tabIndex={-1}>
        Work
      </h2>
      <div className={s.now} aria-live="polite">
        <p className={`mono ${s.nowIndex}`}>
          <span className={s.nowNum}>{String(index + 1).padStart(2, "0")}</span> / {String(N).padStart(2, "0")}
          {p.kind ? <span className={s.nowKind}>{p.kind}</span> : null}
        </p>
        <h3 className={s.nowName} key={p.slug}>
          {p.name}
        </h3>
        <p className={s.nowLine}>{p.card}</p>
        <p className={`mono ${s.nowStack}`}>{p.stack.slice(0, 5).join("  /  ")}</p>
      </div>
      <div className={s.nowActions}>
        <button type="button" className="btn" onClick={() => onOpen(p.slug)}>
          Read the case study
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => onStep(-1)} disabled={index === 0} aria-label="Previous project">
          Previous
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => onStep(1)} disabled={index === N - 1} aria-label="Next project">
          Next
        </button>
      </div>
      <p className={`mono ${s.hint}`} aria-hidden="true">
        Scroll to turn, drag, or use arrow keys
      </p>
    </div>
  );
}
