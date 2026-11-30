import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { BIO, EDUCATION, SITE } from "@/content/site";
import { themeAt } from "@/lib/altitude";
import { MODE_KEY } from "@/lib/store";
import "./globals.css";

const bricolage = localFont({
  src: "../fonts/bricolage-grotesque-var.woff2",
  variable: "--font-sans",
  weight: "200 800",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "75% 100%" }],
  fallback: ["ui-sans-serif", "system-ui", "Helvetica Neue", "Arial"],
});

/** One italic serif for single accent words ("quietly"). */
const serif = localFont({
  src: "../fonts/instrument-serif-italic.woff2",
  variable: "--font-serif",
  weight: "400",
  style: "italic",
  display: "swap",
  fallback: ["Georgia", "serif"],
});

/** Instrument labels: altitude, coordinates, counters, metadata. Never for prose. */
const mono = localFont({
  src: [
    { path: "../fonts/geist-mono-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/geist-mono-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
  preload: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — flight software and fuzzing`, template: `%s — ${SITE.name}` },
  description: SITE.support,
  alternates: { canonical: "/" },
  openGraph: {
    type: "profile",
    title: SITE.name,
    description: SITE.headline,
    url: "/",
    // Rendered from the live hero scene by `npm run og`.
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: `${SITE.name}: ${SITE.headline}` }],
  },
  twitter: { card: "summary_large_image", title: SITE.name, description: SITE.headline, images: ["/og.jpg"] },
};

export const viewport: Viewport = {
  themeColor: themeAt(0).sky,
  width: "device-width",
  initialScale: 1,
};

// Runs before first paint: picks flight vs recruiter mode (remembered for the visit) and respects
// reduced motion, so the first frame is already in the right layout.
const MODE_SCRIPT = `(function(){var d=document.documentElement,m;try{m=sessionStorage.getItem(${JSON.stringify(MODE_KEY)})}catch(e){}
var r=matchMedia('(prefers-reduced-motion: reduce)').matches;d.dataset.mode=m==='recruiter'?'recruiter':'flight';
d.dataset.motion=r?'reduce':'full';if(d.dataset.mode==='flight'&&!r)d.classList.add('flying')})()`;

const personLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: SITE.name,
  url: SITE.url,
  email: `mailto:${SITE.email}`,
  jobTitle: "Flight Software Engineer",
  worksFor: { "@type": "Organization", name: "ARC FLY" },
  alumniOf: { "@type": "CollegeOrUniversity", name: EDUCATION.school },
  description: BIO.join(" "),
  sameAs: [SITE.github, SITE.linkedin],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MODE_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd) }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
