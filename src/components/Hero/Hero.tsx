import { CopyEmail } from "@/components/CopyEmail";
import { Section } from "@/components/Section";
import { SITE } from "@/content/site";
import s from "./Hero.module.css";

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
          {/* The portrait file is the only input: swap public/assets/me.jpg and run `npm run depth`.
              crossOrigin matches three's TextureLoader, so the WebGL portrait reuses this download. */}
          <figure className={s.portrait} id="hero-portrait">
            {/* eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized by CSS */}
            <img src="/assets/me.jpg" alt="Portrait of Karanveer Singh" fetchPriority="high" decoding="async" crossOrigin="anonymous" />
          </figure>
        </div>
      </div>
      <div className={s.ground} aria-hidden="true" />
    </Section>
  );
}
