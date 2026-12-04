/**
 * Only allow redirects to a path on this site, e.g. "/archive".
 * Blocks other websites: "https://…", "//evil.com", "/\evil.com" (browsers treat
 * a backslash like a slash) and anything with control characters.
 */
export function safeNext(raw: string | null | undefined, fallback = "/"): string {
  if (!raw) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  if (raw.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw.length > 512 ? fallback : raw;
}
