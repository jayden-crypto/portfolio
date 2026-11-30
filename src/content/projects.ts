// Projects in the brief's order (verified results first). Copy is used as written.
import images from "./images.json";

export type Figure = { src: string; w: number; h: number; alt: string; caption: string };

export type Project = {
  slug: string;
  name: string;
  /** Shown only where it carries information (DCKM). */
  kind?: "Research paper";
  role?: string;
  card: string;
  detail?: string;
  stack: string[];
  link?: { href: string; label: string };
  plate?: { src: string; bg: string; alt: string };
  figures: Figure[];
};

type ImageManifest = Record<string, { plate: { name: string; bg: string } | null; gallery: { name: string; w: number; h: number }[] }>;
const IMG = images as ImageManifest;

const TEXT: Record<string, Record<string, { alt: string; caption: string }>> = {
  framebreaker: {
    "bugs-by-library": {
      alt: "Bar chart of bugs framebreaker found per library: Narwhals, Polars, DuckDB, pandas and Apache Arrow, split into newly found bugs and known bugs it rediscovered.",
      caption: "Bugs found per library, new and rediscovered.",
    },
    pipeline: {
      alt: "Diagram of framebreaker's pipeline: generate a random query, run it 8 ways, check it against oracles, shrink the failure, triage it and write the report.",
      caption: "How framebreaker finds a bug without knowing the right answer.",
    },
    "polars-bug-repro": {
      alt: "A minimal Polars reproducer: two equivalent comparisons return different row counts.",
      caption: "One auto-shrunk reproducer.",
    },
  },
  sametokens: {
    "translation-changed": {
      alt: "Table comparing Qwen2.5 translations of Vietnamese sentences when given correct tokens versus llama.cpp and Ollama tokens. The translations differ.",
      caption: "Same model, same text. Only the tokenizer differs.",
    },
    "ollama-token-inflation": {
      alt: "Bar chart of token counts for accented sentences in decomposed form: Ollama uses more tokens than the official tokenizer for every sentence.",
      caption: "Token counts for the same sentences: official tokenizer vs Ollama.",
    },
    "mismatch-rates": {
      alt: "Bar chart of the share of fuzzed strings each runtime tokenized differently from the official tokenizer, per model.",
      caption: "Tokenization mismatches against each model's official tokenizer.",
    },
  },
  typeone: {
    "false-losers": {
      alt: "Bar chart of A/A tests flagged significant: the absolute test stays near the promised 5%, while GrowthBook's default relative test reaches 10.1% and 8.8%.",
      caption: "False alarms with no real effect: absolute vs relative test.",
    },
    "relative-lift-coverage": {
      alt: "Line chart of interval coverage against the true relative lift: GrowthBook and Fieller stay at 95%, Spotify falls to about 79% at a 100% lift.",
      caption: "Coverage of the true relative lift: Spotify, GrowthBook and Fieller.",
    },
  },
  dckm: {
    "segmentation-kvasir": {
      alt: "Polyp segmentation examples: input image, ground truth, vanilla K-Means and DCKM masks, with Dice scores for each.",
      caption: "Polyp segmentation: input, ground truth, K-Means and DCKM.",
    },
    pipeline: {
      alt: "Diagram of the DCKM pipeline: ResNet-18 features, Gaussian KDE density estimation, inverse-density weights, weighted clustering, segmentation mask and evaluation.",
      caption: "The DCKM pipeline.",
    },
  },
};

function media(slug: string): Pick<Project, "plate" | "figures"> {
  const m = IMG[slug];
  if (!m) return { figures: [] };
  const t = TEXT[slug] ?? {};
  return {
    plate: m.plate
      ? { src: `/assets/projects/${slug}/${m.plate.name}-plate`, bg: m.plate.bg, alt: t[m.plate.name]?.alt ?? "" }
      : undefined,
    figures: m.gallery.map((g) => ({
      src: `/assets/projects/${slug}/${g.name}-full`,
      w: g.w,
      h: g.h,
      alt: t[g.name]?.alt ?? "",
      caption: t[g.name]?.caption ?? "",
    })),
  };
}

const gh = (repo: string) => ({ href: `https://github.com/jayden-crypto/${repo}`, label: "View on GitHub" });

export const PROJECTS: Project[] = [
  {
    slug: "framebreaker",
    name: "framebreaker",
    card: "A differential fuzzer that runs one random query on Polars, pandas, DuckDB and PyArrow and flags where they disagree. Found 12 bugs, 11 previously unreported.",
    detail:
      "105,105 type-checked random queries across 8 engine configurations. One bug was DuckDB silently dropping rows. Each failure is shrunk to a 1–2 row reproducer with an auto-generated bug report.",
    stack: ["Python", "Polars", "pandas", "DuckDB", "PyArrow", "Narwhals", "pytest", "GitHub Actions"],
    link: gh("framebreaker"),
    ...media("framebreaker"),
  },
  {
    slug: "ghostwatch",
    name: "Ghostwatch",
    card: "Records what an AI agent actually did, flags runs that look wrong, and replays them in a sandbox.",
    detail:
      "Tracing, anomaly detection, evidence-based investigation and sandbox replay for AI agents. LLM-generated hypotheses are dropped unless they cite evidence in the recorded trace. Replay blocks any tool with side effects. My part: the FastAPI + PostgreSQL backend and the Python SDK, with 617 backend + 39 SDK tests. Built with Adit.",
    stack: ["Python", "FastAPI", "PostgreSQL", "Alembic", "Docker Compose", "Claude API"],
    link: gh("ghostwatch"),
    ...media("ghostwatch"),
  },
  {
    slug: "sametokens",
    name: "sametokens",
    card: "A conformance fuzzer that checks llama.cpp, Ollama and transformers.js tokenize exactly as 9 popular LLMs were trained. Found 4 new issues.",
    detail:
      "27,000 fuzzed strings per runtime, checked against each model's official tokenizer. On the model Ollama serves, one issue changed Qwen2.5's translations in 15 of 16 sentences across 9 languages.",
    stack: ["Python", "Hugging Face Transformers/Tokenizers", "llama-cpp-python", "Ollama", "transformers.js", "SentencePiece"],
    link: gh("sametokens"),
    ...media("sametokens"),
  },
  {
    slug: "typeone",
    name: "typeone",
    card: "160,000+ simulated A/B tests show GrowthBook's and Spotify's relative intervals miss their promised error rates — and Fieller's interval fixes both.",
    detail:
      "An independent simulation audit. GrowthBook's default test raised 10.1% false alarms (vs ~5% promised) on revenue metrics. Spotify's intervals fell to 78.8% coverage (vs 95% promised) under real effects.",
    stack: ["Python", "NumPy", "SciPy", "pandas", "statsmodels", "matplotlib", "gbstats", "spotify-confidence"],
    link: gh("typeone"),
    ...media("typeone"),
  },
  {
    slug: "one-mobility",
    name: "One Mobility",
    role: "Co-founder & CTO",
    card: "EV motorcycle rentals for gig riders in Delhi NCR. 40 motorcycles, 72 riders, and every ride scored by my nightly telemetry pipeline.",
    detail:
      "Nightly scoring pipeline over CAN and GPS telemetry: 9,741 rides scored in production since August 2026 (as of late Nov 2026). SQL anomaly detectors validated on 8 days of live data, with no false alarms on the healthy fleet. Automated fortnightly fleet report to the manufacturer's CEO. Took the app through Google Play review after a security audit. Built with Adit on a two-person team.",
    stack: ["Flutter", "React/Next.js", "Supabase/PostgreSQL", "TypeScript edge functions (Razorpay)", "GitHub Actions", "Sentry"],
    ...media("one-mobility"),
  },
  {
    slug: "sluice",
    name: "sluice",
    card: "A daily ELT pipeline for OpenAQ air-quality data across North Indian cities, with dbt tests and freshness checks.",
    stack: ["Dagster", "dbt", "DuckDB"],
    ...media("sluice"),
  },
  {
    slug: "dckm",
    name: "DCKM: Density-Corrected K-Means",
    kind: "Research paper",
    card: "A provably debiased K-Means that raised polyp-segmentation Dice by up to 28.5%.",
    detail:
      "Proved that standard K-Means centroids are biased on non-uniform data and fixed it with inverse-density weighting. Improved Dice by 23.6% and 28.5% over K-Means on two medical polyp-segmentation benchmarks.",
    stack: ["Python", "PyTorch", "NumPy", "SciPy"],
    link: { href: "https://github.com/jayden-crypto/dckm-paper", label: "Read the paper" },
    ...media("dckm"),
  },
  {
    slug: "aoi",
    name: "AOI",
    card: "Spots chassis defects on EV bikes with PatchCore anomaly detection, prototyped on MVTec AD.",
    detail: "Aimed at factory deployment. Built with Adit.",
    stack: ["PatchCore", "anomalib"],
    ...media("aoi"),
  },
];

export function project(slug: string): Project | undefined {
  return PROJECTS.find((p) => p.slug === slug);
}
