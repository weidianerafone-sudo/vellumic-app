"use client";

/**
 * Automatic error reports.
 *
 * When something breaks in a signed-in user's browser, a short report
 * (message, stack, page path, browser) is written to the `client_errors`
 * table. Users can only add reports, never read them; the owner reads them in
 * Supabase → Table Editor → client_errors. No entry content is ever sent.
 * Limited to 5 reports per page load, and the same error is sent once.
 */
import { createClient } from "./supabase/client";

const MAX_PER_LOAD = 5;
let sent = 0;
const seen = new Set<string>();
let installed = false;

/** Errors from browser extensions, network drops and the like are noise. */
const IGNORE = [
  /ResizeObserver loop/i,
  /Failed to fetch/i,
  /NetworkError/i,
  /Load failed/i,
  /AbortError/i,
  /chrome-extension:\/\//i,
  /moz-extension:\/\//i,
  /Non-Error promise rejection/i,
];

export async function reportError(error: unknown, context?: string) {
  try {
    const err = error instanceof Error ? error : new Error(typeof error === "string" ? error : JSON.stringify(error));
    const message = `${context ? `[${context}] ` : ""}${err.message || "Unknown error"}`.slice(0, 1000);
    const stack = (err.stack ?? "").slice(0, 4000);
    if (IGNORE.some((re) => re.test(message) || re.test(stack))) return;
    const key = message + stack.slice(0, 200);
    if (seen.has(key) || sent >= MAX_PER_LOAD) return;
    seen.add(key);
    sent++;

    const sb = createClient();
    const { data } = await sb.auth.getSession();
    if (!data.session) return; // only signed-in users can write reports
    await sb.from("client_errors").insert({
      message,
      stack: stack || null,
      // Path only: query strings can hold private values.
      url: window.location.pathname.slice(0, 500),
      user_agent: navigator.userAgent.slice(0, 300),
    });
  } catch {
    /* never let error reporting cause another error */
  }
}

/** Listen for uncaught errors once per page load. */
export function installErrorReporting() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => void reportError(e.error ?? e.message, "window"));
  window.addEventListener("unhandledrejection", (e) => void reportError(e.reason, "promise"));
}
