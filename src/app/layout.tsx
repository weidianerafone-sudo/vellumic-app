import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { THEME_INIT_SCRIPT } from "@/lib/theme-script";
import { AppBoot } from "@/components/shell/AppBoot";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, shareMeta, siteUrl } from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: ["calendar", "journal", "diary", "archive", "habit tracker", "planner", "kalender", "jurnal harian"],
  creator: SITE_NAME,
  ...shareMeta("/", `${SITE_NAME} · ${SITE_TAGLINE}`, SITE_DESCRIPTION),
  // Private app pages: not for search engines (the public pages opt back in).
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Vellumic", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f2" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the theme script may add data-theme before React loads.
    <html lang="en" className={`${jakarta.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="h-full font-sans">
        <AppBoot />
        {children}
      </body>
    </html>
  );
}
