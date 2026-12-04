/**
 * Server-side: read the signed-in user's records for the AI.
 * Uses the user's own Supabase session, so row-level security guarantees
 * the AI only ever sees this user's data.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { AiError } from "./gemini";
import type { AiItem } from "./types";

const MAX_ITEMS = 400;

export async function loadAiItems(
  supabase: SupabaseClient<Database>,
  range?: { from: string; to: string },
): Promise<AiItem[]> {
  const from = range?.from ?? "0001-01-01";
  const to = range?.to ?? "9999-12-31";
  const newest = { ascending: false } as const;

  const [tasks, logs, archive, journal] = await Promise.all([
    supabase.from("tasks").select("id, date, title, category, done")
      .gte("date", from).lte("date", to).order("date", newest).limit(MAX_ITEMS),
    supabase.from("log_entries").select("id, date, content, category")
      .gte("date", from).lte("date", to).order("date", newest).limit(MAX_ITEMS),
    supabase.from("archive_items").select("id, date, title, category, type")
      .gte("date", from).lte("date", to).order("date", newest).limit(MAX_ITEMS),
    supabase.from("journal_entries").select("date, mood, content")
      .gte("date", from).lte("date", to).order("date", newest).limit(MAX_ITEMS),
  ]);

  const error = tasks.error ?? logs.error ?? archive.error ?? journal.error;
  if (error) {
    console.error("[ai] could not load records:", error.message);
    throw new AiError("Could not read your records. Please try again.");
  }

  const items: AiItem[] = [
    ...(tasks.data ?? []).map((r) => ({
      id: r.id, date: r.date, kind: "task" as const, title: r.title, category: r.category, done: r.done,
    })),
    ...(logs.data ?? []).map((r) => ({
      id: r.id, date: r.date, kind: "log" as const, title: r.content, category: r.category,
    })),
    ...(archive.data ?? []).map((r) => ({
      id: r.id, date: r.date, kind: r.type, title: r.title, category: r.category,
    })),
    ...(journal.data ?? [])
      .filter((r) => r.content || r.mood)
      .map((r) => ({
        id: `journal-${r.date}`,
        date: r.date,
        kind: "journal" as const,
        title: (r.content ?? "(no text, mood only)").slice(0, 500),
        ...(r.mood ? { mood: r.mood } : {}),
      })),
  ];

  // Newest first, capped so the prompt stays small, then oldest-first for reading.
  return items
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_ITEMS)
    .reverse();
}
