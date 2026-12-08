/**
 * The public address of the site, for links in shared previews, the sitemap and robots.txt.
 * Set NEXT_PUBLIC_SITE_URL for a custom domain; on Vercel the production address is used.
 */
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export const SITE_NAME = "Vellumic";
export const SITE_TAGLINE = "Calendar, journal and archive in one calm place";
export const SITE_DESCRIPTION =
  "Plan your days, write a short daily journal and keep the moments, projects and findings worth remembering. Free, private and works on every device.";

/** Pages that anyone may find through search engines. Everything else is private (behind sign-in). */
export const PUBLIC_PAGES = [
  { path: "/welcome", priority: 1, changeFrequency: "monthly" as const },
  { path: "/privacy", priority: 0.4, changeFrequency: "yearly" as const },
];

/** The share picture (built by src/app/opengraph-image.tsx). */
export const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: `${SITE_NAME} — ${SITE_TAGLINE}` };

/**
 * Full Open Graph + Twitter data for a public page. A page that sets its own `openGraph`
 * replaces the layout's object completely, so everything (incl. the image) is repeated here.
 */
export function shareMeta(path: string, title: string, description: string) {
  return {
    openGraph: {
      type: "website" as const,
      siteName: SITE_NAME,
      url: path,
      title,
      description,
      locale: "en_US",
      alternateLocale: ["id_ID"],
      images: [OG_IMAGE],
    },
    twitter: { card: "summary_large_image" as const, title, description, images: [OG_IMAGE.url] },
  };
}
