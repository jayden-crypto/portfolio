import { CopyEmail } from "@/components/CopyEmail";
import { Section } from "@/components/Section";
import { SITE } from "@/content/site";
import s from "./Hero.module.css";

const PORTRAIT = (ext: string) => [480, 800, 1200].map((w) => `/assets/me-${w}.${ext} ${w}w`).join(", ");
const SIZES = "(max-width: 860px) calc(100vw - 32px), 40vw";

export function Hero() {
  return (
    <Section id="ground" labelledBy="hero-name" className={s.hero}>
      <div className={s.grid}>
        <div className={s.copy} data-text-zone="">
          <h1 id="hero-name" className={s.name} tabIndex={-1}>
            <span>Karanveer</span> <span>Singh</span>
          </h1>
          <p className={s.headline}>{SITE.headline}</p>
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
          </figure>
        </div>
      </div>
      <div className={s.ground} aria-hidden="true" />
    </Section>
  );
}
