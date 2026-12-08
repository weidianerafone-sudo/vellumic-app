import type { MetadataRoute } from "next";
import { PUBLIC_PAGES, siteUrl } from "@/lib/site";

/** /sitemap.xml — the public pages (the app itself is private, behind sign-in). */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return PUBLIC_PAGES.map((p) => ({
    url: `${base}${p.path}`,
    lastModified: new Date("2026-12-08"),
    changeFrequency: p.changeFrequency,
    priority: p.priority,
    alternates: { languages: { en: `${base}${p.path}`, id: `${base}${p.path}` } },
  }));
}
