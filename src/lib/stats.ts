/** Small calculations shared by Today, Journal and Insights. */
import { addDays, fromKey, toKey, weekStartOf, type DateKey } from "./dates";
import type { CalEvent, CategoryId, JournalEntry } from "./mock-data";

export const hasEntry = (j?: JournalEntry) => !!(j && (j.excerpt?.trim() || j.mood || j.imagePath));

/** Days in a row with a journal entry, ending today (or yesterday if today is still empty). */
export function currentStreak(journal: Record<DateKey, JournalEntry>, todayKey: DateKey): number {
  let d = fromKey(todayKey);
  if (!hasEntry(journal[todayKey])) d = addDays(d, -1);
  let n = 0;
  while (hasEntry(journal[toKey(d)])) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function longestStreak(journal: Record<DateKey, JournalEntry>): number {
  const keys = Object.keys(journal).filter((k) => hasEntry(journal[k])).sort();
  let best = 0;
  let run = 0;
  let prev: DateKey | null = null;
  for (const k of keys) {
    run = prev && toKey(addDays(fromKey(prev), 1)) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

/** The last `n` days ending today, oldest first. */
export function lastNDays(todayKey: DateKey, n: number): DateKey[] {
  const today = fromKey(todayKey);
  return Array.from({ length: n }, (_, i) => toKey(addDays(today, i - n + 1)));
}

/** First day of d's week (Monday or Sunday, per the calendar setting). */
export const startOfWeek = (d: Date): Date => weekStartOf(d);

export const isOverdue = (e: CalEvent, todayKey: DateKey) =>
  e.kind === "tasks" && !e.done && e.date < todayKey;

/** Chart order for categories: checked to stay distinguishable for colour-blind readers. */
export const CHART_CATEGORY_ORDER: CategoryId[] = ["personal", "work", "study", "health"];

export function wordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/** "weidian.era" from "weidian.era@gmail.com" → "Weidian" */
export function firstNameFromEmail(email: string): string {
  const raw = email.split("@")[0]?.split(/[._\-+0-9]/)[0] ?? "";
  return raw ? raw[0].toUpperCase() + raw.slice(1) : "there";
}

export const PROMPTS = [
  "What made today worth remembering?",
  "What's one thing you learned today?",
  "What drained your energy, and what gave it back?",
  "Three small wins from today:",
  "What would you tell yourself this morning?",
  "Who or what are you grateful for today?",
  "What's on your mind right now?",
];

/** A writing prompt that changes daily but stays the same all day. */
export function promptFor(dateKey: DateKey): string {
  const n = dateKey.split("-").reduce((a, b) => a + Number(b), 0);
  return PROMPTS[n % PROMPTS.length];
}

/** Ready-made journal structures the user can insert. */
export const JOURNAL_TEMPLATES: { id: string; label: string; text: string }[] = [
  {
    id: "review",
    label: "Daily review",
    text: "What happened today:\n\n\nWhat went well:\n\n\nWhat I'd do differently:\n\n\nTomorrow I want to:\n",
  },
  { id: "wins", label: "3 wins, 1 lesson", text: "Win 1:\nWin 2:\nWin 3:\n\nLesson:\n" },
  { id: "gratitude", label: "Gratitude", text: "Today I'm grateful for:\n1.\n2.\n3.\n\nOne person who made my day better:\n" },
  { id: "feelings", label: "Check-in", text: "Right now I feel:\n\nBecause:\n\nWhat I need:\n" },
];
