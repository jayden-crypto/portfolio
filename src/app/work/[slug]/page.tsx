import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Home } from "@/components/Home";
import { PROJECTS, project } from "@/content/projects";

export const dynamicParams = false;

export function generateStaticParams() {
  return PROJECTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = project((await params).slug);
  if (!p) return {};
  return { title: p.name, description: p.card, alternates: { canonical: `/work/${p.slug}` } };
}

/** A shareable case-study URL: the home page with this case study open over the Work section. */
export default async function WorkPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!project(slug)) notFound();
  return <Home initialSlug={slug} />;
}
