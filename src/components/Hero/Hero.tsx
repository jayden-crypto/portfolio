import { Fragment, type ReactNode } from "react";
import { CopyEmail } from "@/components/CopyEmail";
import { Section } from "@/components/Section";
import { SITE } from "@/content/site";
import { FuzzName } from "./FuzzName";
import { LocalTime } from "./LocalTime";
import s from "./Hero.module.css";

const PORTRAIT = (ext: string) => [480, 800, 1200].map((w) => `/assets/me-${w}.${ext} ${w}w`).join(", ");
const SIZES = "(max-width: 860px) calc(100vw - 32px), 30vw";

/** Letters as separate spans so each can lift off on its own (a scroll-driven CSS animation; see Hero.module.css). */
function Letters({ word, start }: { word: string; start: number }) {
  return (
    <span className={s.word} aria-hidden="true">
      {[...word].map((ch, i) => (
        <span key={i} className={s.letter} data-letter="" style={{ ["--i" as string]: start + i }}>
          {ch}
        </span>
      ))}
    </span>
  );
}

/** The headline with its one accent word set in the italic serif. */
function Headline({ text, accent }: { text: string; accent: string }): ReactNode {
  const at = text.indexOf(accent);
  if (at < 0) return text;
  return (
    <Fragment>
      {text.slice(0, at)}
      <span className="serif">{accent}</span>
      {text.slice(at + accent.length)}
    </Fragment>
  );
}

export function Hero() {
  return (
    <Section id="ground" labelledBy="hero-name" className={s.hero}>
      <div className={s.frame}>
        <div className={`${s.meta} mono`} data-text-zone="">
          <span>(WP0) Ground</span>
          <span className={s.status}>
            <span className={s.live} aria-hidden="true" /> Open to software and data roles
          </span>
          <span className={s.metaPlace}>
            <LocalTime place="Patiala, Punjab" />
          </span>
        </div>

        <h1 id="hero-name" className={s.name} tabIndex={-1} aria-label="Karanveer Singh" data-text-zone="">
          <span className={s.line1}>
            <Letters word="Karanveer" start={0} />
          </span>
          <span className={s.line2}>
            <Letters word="Singh" start={9} />
          </span>
        </h1>
        <FuzzName />

        <div className={s.lower}>
          <div className={s.copy} data-text-zone="">
            <p className={s.headline}>
              <Headline text={SITE.headline} accent="quietly" />
            </p>
            <p className={s.support}>{SITE.support}</p>
            <ul className={s.links} aria-label="Contact links">
              <li>
                <a className="btn" href={SITE.github} rel="me noopener" target="_blank">
                  GitHub
                </a>
              </li>
              <li>
                <a className="btn btn--ghost" href={SITE.linkedin} rel="me noopener" target="_blank">
                  LinkedIn
                </a>
              </li>
              <li>
                <CopyEmail />
              </li>
            </ul>
            {/* What recruiters scan for, answered up front. */}
            <ul className={s.facts} aria-label="Availability">
              <li>Graduating May 2027</li>
              <li>Replies within 24 hours</li>
            </ul>
          </div>

          <div className={s.visual}>
            {/* Where the WebGL drone hovers: open sky above the portrait, never behind text. */}
            <div id="drone-anchor" className={s.droneAnchor} aria-hidden="true" />
            {/* The portrait file is the only input: swap public/assets/me.jpg and run `npm run depth` (which also
                writes these sized AVIF/WebP versions). crossOrigin matches three's TextureLoader, and the WebGL
                layer loads img.currentSrc, so the portrait is downloaded once. */}
            <figure className={s.portrait} id="hero-portrait">
              <picture>
                <source type="image/avif" srcSet={PORTRAIT("avif")} sizes={SIZES} />
                <source type="image/webp" srcSet={PORTRAIT("webp")} sizes={SIZES} />
                <img
                  src="/assets/me-800.webp"
                  alt="Portrait of Karanveer Singh"
                  fetchPriority="high"
                  decoding="async"
                  crossOrigin="anonymous"
                />
              </picture>
              <figcaption className={`${s.caption} mono`} aria-hidden="true">
                <span>Sensor view</span>
                <span>Drag to reveal</span>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
      <div className={s.ground} aria-hidden="true" />
    </Section>
  );
}
