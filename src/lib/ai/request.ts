/**
 * Shared helpers for the /api/ai/* routes: login check, rate limit,
 * prompt formatting and error responses.
 */
import { createClient } from "@/lib/supabase/server";
import { AiError } from "./gemini";
import type { AiItem } from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(v: unknown): v is string {
  return typeof v === "string" && DATE_RE.test(v);
}

/** The signed-in user's Supabase client and id, or a 401 error. */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) throw new AiError("Please sign in to use AI features.", 401);
  return { supabase, userId };
}

const MOOD_WORDS = ["", "rough", "meh", "okay", "good", "great"];

/** One line per record, e.g. "[abc] 2026-12-03 · task (done) · study · Graduation rehearsal" */
export function formatItems(items: AiItem[]): string {
  return items
    .map((i) => {
      const status = i.done ? " (done)" : i.done === false ? " (not done)" : "";
      const parts = [`[${i.id}] ${i.date}`, i.kind + status];
      if (i.category) parts.push(i.category);
      if (i.mood) parts.push(`mood: ${MOOD_WORDS[i.mood]}`);
      parts.push(i.title);
      return parts.join(" · ");
    })
    .join("\n");
}

// ---- rate limit: N requests per minute per user (in memory) ----
// Phase 9 replaces this with a daily cap stored in the database.
const WINDOW_MS = 60_000;
const LIMIT = 15;
const hits = new Map<string, number[]>();

export function checkRateLimit(userId: string) {
  const now = Date.now();
  // Forget idle users so the map can never grow without limit.
  if (hits.size > 5000) {
    for (const [k, times] of hits) if (!times.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  }
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    throw new AiError("Too many AI requests. Please wait a minute and try again.", 429);
  }
  recent.push(now);
  hits.set(userId, recent);
}

const MAX_BODY_BYTES = 16 * 1024;

/** Read a small JSON body; anything large, malformed or not an object is refused. */
export async function readJsonBody(request: Request, maxBytes = MAX_BODY_BYTES): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new AiError("Request is too large.", 413);
  const text = await request.text();
  if (text.length > maxBytes) throw new AiError("Request is too large.", 413);
  try {
    const value: unknown = JSON.parse(text || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new AiError("Invalid request.", 400);
  }
}

/** Turn any thrown error into a JSON response the page can show. */
export function errorResponse(err: unknown) {
  if (err instanceof AiError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error("[ai] unexpected error:", err);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}
