import type { MetadataRoute } from "next";
import { PROJECTS } from "@/content/projects";
import { SITE } from "@/content/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE.url}/`, priority: 1 },
    ...PROJECTS.map((p) => ({ url: `${SITE.url}/work/${p.slug}`, priority: 0.7 })),
  ];
}
