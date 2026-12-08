/** "On this day, years ago": journal days and archive items from the same date in earlier years. */
import type { DateKey } from "./dates";
import type { CalEvent, JournalEntry } from "./mock-data";
import { hasEntry } from "./stats";

export type Memory =
  | { kind: "journal"; date: DateKey; years: number; entry: JournalEntry }
  | { kind: "item"; date: DateKey; years: number; item: CalEvent };

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Same month and day; on 28 Feb of a non-leap year, 29 Feb counts too. */
function sameDay(key: DateKey, todayKey: DateKey) {
  const md = key.slice(5);
  const today = todayKey.slice(5);
  if (md === today) return true;
  return today === "02-28" && md === "02-29" && !isLeap(Number(todayKey.slice(0, 4)));
}

export function memoriesOn(todayKey: DateKey, journal: Record<DateKey, JournalEntry>, events: CalEvent[]): Memory[] {
  const year = Number(todayKey.slice(0, 4));
  const out: Memory[] = [];
  for (const [date, entry] of Object.entries(journal)) {
    if (date < todayKey && date.slice(0, 4) !== todayKey.slice(0, 4) && sameDay(date, todayKey) && hasEntry(entry)) {
      out.push({ kind: "journal", date, years: year - Number(date.slice(0, 4)), entry });
    }
  }
  for (const e of events) {
    if (e.kind !== "moments" && e.kind !== "projects" && e.kind !== "findings") continue;
    if (e.date < todayKey && e.date.slice(0, 4) !== todayKey.slice(0, 4) && sameDay(e.date, todayKey)) {
      out.push({ kind: "item", date: e.date, years: year - Number(e.date.slice(0, 4)), item: e });
    }
  }
  // Closest year first; within a year the journal day first.
  return out.sort((a, b) => a.years - b.years || (a.kind === b.kind ? 0 : a.kind === "journal" ? -1 : 1));
}
