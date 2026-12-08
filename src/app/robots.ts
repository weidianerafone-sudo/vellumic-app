import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** /robots.txt — only the landing page and the privacy policy are meant for search engines. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/welcome", "/privacy", "/opengraph-image"],
      disallow: ["/api/", "/auth/", "/print/", "/reset-password", "/login", "/today", "/journal", "/archive", "/goals", "/insights", "/lab", "/reminders", "/search", "/settings", "/guide", "/ai"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
    host: siteUrl(),
  };
}
