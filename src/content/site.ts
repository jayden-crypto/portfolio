// Facts only from PORTFOLIO_BRIEF.md. Missing facts stay as visible TODOs.

export const SITE = {
  name: "Karanveer Singh",
  headline: "I find where software quietly goes wrong.",
  support:
    "Flight software engineer at ARC FLY. My fuzzers found 12 bugs in Python's data engines and 4 issues in local LLM runtimes, and I built the safety layer between a VTOL drone's AI and its flight controller.",
  email: "jayden.dev420@gmail.com",
  github: "https://github.com/jayden-crypto",
  linkedin: "https://www.linkedin.com/in/karanveersingh007",
  repo: "https://github.com/jayden-crypto/portfolio",
  resume: { href: "/resume.pdf", download: "Karanveer_Singh_Resume.pdf" },
  // Set on Vercel (Production); local builds fall back to localhost.
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;

export const BIO: string[] = [
  "I'm a final-year B.E. Robotics & Artificial Intelligence student at Thapar Institute of Engineering & Technology in Patiala.",
  "I work as a flight software engineer at ARC FLY, a UAV startup, and I'm co-founder and CTO of One Mobility.",
  "Most of what I build looks for the places where systems quietly go wrong: differential and conformance fuzzers, a statistical audit of A/B-testing tools, observability for AI agents, a safety layer for a drone and a data pipeline with tests.",
];

export const EDUCATION = {
  degree: "B.E. Robotics & Artificial Intelligence",
  school: "Thapar Institute of Engineering & Technology, Patiala",
  years: "2023 – 2027",
};
