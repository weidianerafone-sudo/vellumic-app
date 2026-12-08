/**
 * Browser tab titles in the user's language. Page metadata is English (for search engines);
 * once the app runs, the title is replaced with the translated one.
 */
export const TITLES: [prefix: string, title: string][] = [
  ["/today", "Today"],
  ["/insights", "Insights"],
  ["/journal", "Journal"],
  ["/archive", "Archive"],
  ["/goals", "Habits & Goals"],
  ["/lab", "Life Lab"],
  ["/reminders", "Reminders"],
  ["/search", "Search"],
  ["/settings", "Settings"],
  ["/guide", "Guide"],
  ["/ai", "Ask AI"],
  ["/privacy", "Privacy Policy"],
  ["/login", "Sign in"],
  ["/reset-password", "Choose a new password"],
  ["/auth/mfa", "Two-step sign-in"],
  ["/print/journal", "Journal export"],
];

/** English title for a path ("" = keep the page's own title, e.g. the landing page). */
export function titleKeyFor(pathname: string): string | null {
  if (pathname === "/") return "Calendar";
  if (pathname === "/welcome") return "Calendar, journal and archive in one calm place";
  for (const [prefix, title] of TITLES) if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return title;
  return null;
}

/** "Today · Vellumic"; the landing page puts the brand first. */
export function formatTitle(pathname: string, translated: string) {
  return pathname === "/welcome" ? `Vellumic · ${translated}` : `${translated} · Vellumic`;
}
