"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PROJECTS } from "@/content/projects";
import { useFlight } from "@/lib/store";
import { CaseStudy, type Rect } from "./CaseStudy";
import { Plate } from "./Plate";
import s from "./Work.module.css";

const N = PROJECTS.length;
const rectOf = (el: Element | null | undefined): Rect | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/**
 * Work: the particle index. A plain list of the projects on the left; pointing at or focusing one makes
 * it the active project (`workIndex`). With the WebGL stage up, the particle cloud re-forms into that
 * project's image on the right (src/gl/particles/workTargets.ts; `workGL` once it can); without it, the
 * right column shows the image itself. Scrolling is never taken over. Rows are real links to the static
 * case-study routes (/work/<slug>); in-page opens push that URL and Back closes. Up/Down move between rows.
 */
export function Work({ initialSlug = null }: { initialSlug?: string | null }) {
  const [open, setOpen] = useState<string | null>(initialSlug);
  const [closing, setClosing] = useState(false);
  const [from, setFrom] = useState<Rect | null>(null);
  const index = useFlight((st) => st.workIndex);
  const gl = useFlight((st) => st.workGL);
  const pushed = useRef(false);
  const rowRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [mounted, setMounted] = useState(false);
  // With WebGL, the real image resolves over the particles once they've formed (the particles fly, the
  // picture is what you read). Without it, the image is simply there.
  const [shown, setShown] = useState(-1);
  useEffect(() => {
    if (!gl) return;
    const t = window.setTimeout(() => setShown(index), 900);
    return () => window.clearTimeout(t);
  }, [gl, index]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- portal target only exists after mount
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    useFlight.setState({ openSlug: open });
  }, [open]);

  // Deep link: start with the Work section in view behind the open case study, its row active.
  useEffect(() => {
    if (!initialSlug) return;
    document.getElementById("work")?.scrollIntoView({ behavior: "instant" as ScrollBehavior });
    const i = PROJECTS.findIndex((p) => p.slug === initialSlug);
    if (i >= 0) useFlight.setState({ workIndex: i });
  }, [initialSlug]);

  const rowRect = useCallback((i: number) => rectOf(rowRefs.current[i]?.closest("li")), []);

  const openSlug = useCallback(
    (slug: string) => {
      const i = PROJECTS.findIndex((p) => p.slug === slug);
      useFlight.setState({ workIndex: i });
      setFrom(rowRect(i));
      setClosing(false);
      setOpen(slug);
      history.pushState({ caseStudy: slug }, "", `/work/${slug}`);
      pushed.current = true;
    },
    [rowRect],
  );

  // Closing is a request: the case study animates home, then calls onExited.
  const close = useCallback(() => {
    if (pushed.current) history.back(); // popstate starts the close
    else {
      history.replaceState(null, "", "/#work");
      setClosing(true);
    }
  }, []);

  const onExited = useCallback(() => {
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
      } else {
        pushed.current = false;
        setClosing(true);
      }
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);

  // Return focus to the row that opened the case study.
  const lastOpen = useRef<string | null>(null);
  useEffect(() => {
    if (open) lastOpen.current = open;
    else if (lastOpen.current) {
      const i = PROJECTS.findIndex((p) => p.slug === lastOpen.current);
      rowRefs.current[i]?.focus({ preventScroll: true });
      lastOpen.current = null;
    }
  }, [open]);

  const activate = (i: number) => {
    if (i !== useFlight.getState().workIndex) useFlight.setState({ workIndex: i });
  };

  // Up/Down (and Home/End) move between rows; Tab still works as usual.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
    const at = rowRefs.current.findIndex((a) => a === document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    const to = e.key === "Home" ? 0 : e.key === "End" ? N - 1 : Math.max(0, Math.min(N - 1, at + (e.key === "ArrowDown" ? 1 : -1)));
    rowRefs.current[to]?.focus();
  };

  const project = PROJECTS.find((p) => p.slug === open);
  // Stable identity: the close animation must not restart when this component re-renders.
  const targetRect = useCallback(() => rowRect(PROJECTS.findIndex((p) => p.slug === open)), [rowRect, open]);
  const active = PROJECTS[index] ?? PROJECTS[0];

  return (
    <>
      <div className={s.layout}>
        <div className={`panel ${s.side}`}>
          <p className="mono eyebrow" aria-hidden="true">
            <span>(WP4)</span>
            <span>9,000 m</span>
          </p>
          <h2 id="work-title" tabIndex={-1}>
            Work
          </h2>
          <ol id="work-cards" className={s.index} aria-label="Projects" onKeyDown={onKeyDown}>
            {PROJECTS.map((p, i) => (
              <li key={p.slug} className={s.row} data-active={i === index || undefined}>
                <article aria-labelledby={`row-${p.slug}`}>
                  <p className={`mono ${s.num}`} aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </p>
                  <h3 id={`row-${p.slug}`} className={s.name}>
                    <a
                      ref={(el) => void (rowRefs.current[i] = el)}
                      href={`/work/${p.slug}`}
                      className={s.link}
                      onPointerEnter={() => activate(i)}
                      onFocus={() => activate(i)}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        openSlug(p.slug);
                      }}
                    >
                      {p.name}
                    </a>
                  </h3>
                  {p.kind ? <p className={`mono ${s.kind}`}>{p.kind}</p> : null}
                  <p className={s.line}>{p.card}</p>
                </article>
              </li>
            ))}
          </ol>
        </div>

        {/* The active project: its image (with WebGL, the particles form it first, then it resolves in) and
            its line. Rows never change height, so the list under the pointer never moves. */}
        <div className={s.view} aria-hidden="true">
          <div id="work-shape" className={s.shape}>
            {!gl || (active.plate && shown === index) ? (
              <div className={s.preview} key={active.slug}>
                <Plate p={active} eager={false} />
              </div>
            ) : null}
          </div>
          <div className={`panel ${s.about}`} key={`a-${active.slug}`}>
            <p className={`mono ${s.aboutKind}`}>
              {String(index + 1).padStart(2, "0")} / {String(N).padStart(2, "0")}
              {active.kind ? <span> {active.kind}</span> : null}
            </p>
            <p className={s.aboutLine}>{active.card}</p>
          </div>
        </div>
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
