import type { DateKey } from "@/lib/dates";
import type { CalEvent, EventKind, JournalEntry } from "@/lib/mock-data";
import type { AiItem, AiItemKind } from "./types";

const KIND: Record<EventKind, AiItemKind> = {
  tasks: "task",
  log: "log",
  moments: "moment",
  projects: "project",
  findings: "finding",
};

/** Turn calendar events and journal entries into the compact list the AI reads. */
export function buildAiItems(
  events: CalEvent[],
  journal: Record<DateKey, JournalEntry>,
): AiItem[] {
  const items: AiItem[] = events.map((e) => ({
    id: e.id,
    date: e.date,
    kind: KIND[e.kind],
    title: e.title,
    category: e.category,
    ...(e.kind === "tasks" ? { done: !!e.done } : {}),
  }));

  for (const [date, entry] of Object.entries(journal)) {
    if (!entry.excerpt && !entry.mood) continue;
    items.push({
      id: `journal-${date}`,
      date,
      kind: "journal",
      title: entry.excerpt ?? "(no text, mood only)",
      ...(entry.mood ? { mood: entry.mood } : {}),
    });
  }

  return items.sort((a, b) => a.date.localeCompare(b.date));
}
