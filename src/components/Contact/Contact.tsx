import { CopyEmail } from "@/components/CopyEmail";
import { Section } from "@/components/Section";
import { SITE } from "@/content/site";
import s from "./Contact.module.css";

export function Contact() {
  return (
    <Section id="contact" labelledBy="contact-title" className={s.contact}>
      <div className={`section__inner ${s.inner}`} data-text-zone="">
        <p className="mono eyebrow" aria-hidden="true">
          <span>(WP7)</span>
          <span>100 km</span>
        </p>
        <h2 id="contact-title" tabIndex={-1} className={s.title}>
          Get in <span className="serif">touch</span>
        </h2>
        <p className={s.email}>
          <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
        </p>
        <div className={s.actions}>
          <CopyEmail className="btn" />
          <a className="btn btn--ghost" href={SITE.linkedin} target="_blank" rel="me noopener">
            LinkedIn
          </a>
          <a className="btn btn--ghost" href={SITE.github} target="_blank" rel="me noopener">
            GitHub
          </a>
        </div>
        <p className={s.resume}>
          <a className="link-quiet" href={SITE.resume.href} download={SITE.resume.download}>
            Download resume
          </a>
        </p>
        <footer className={s.footer}>
          <p>Built with Claude Code.</p>
          <a className="link-quiet" href={SITE.repo} target="_blank" rel="noopener">
            Source on GitHub
          </a>
        </footer>
      </div>
    </Section>
  );
}
