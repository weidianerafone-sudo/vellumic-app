/**
 * Repeating tasks. One "repeat" setting creates a real task on each day
 * (so every copy can be ticked, moved or deleted on its own) and all copies
 * share a series id.
 */
import { addDays, daysInMonth, fromKey, toKey, type DateKey } from "./dates";
import type { T } from "./i18n-core";

export type Repeat = "daily" | "weekdays" | "weekly" | "monthly";

/** At most this many copies per series (about 4 months of daily tasks). */
export const MAX_REPEATS = 120;

/** Every date from `start` to `until` (both included) that matches the rule. */
export function repeatDates(start: DateKey, rule: Repeat, until: DateKey): DateKey[] {
  const out: DateKey[] = [];
  const first = fromKey(start);
  if (until < start) return [start];

  if (rule === "monthly") {
    for (let i = 0; out.length < MAX_REPEATS; i++) {
      const month = new Date(first.getFullYear(), first.getMonth() + i, 1);
      // The 31st becomes the last day in shorter months.
      const key = toKey(new Date(month.getFullYear(), month.getMonth(), Math.min(first.getDate(), daysInMonth(month))));
      if (key > until) break;
      out.push(key);
    }
    return out;
  }

  const step = rule === "weekly" ? 7 : 1;
  for (let d = first; out.length < MAX_REPEATS; d = addDays(d, step)) {
    const key = toKey(d);
    if (key > until) break;
    if (rule === "weekdays" && (d.getDay() === 0 || d.getDay() === 6)) continue;
    out.push(key);
  }
  return out.length ? out : [start];
}

/** Default end of a repeat: 3 months after the start. */
export function defaultRepeatEnd(start: DateKey): DateKey {
  const d = fromKey(start);
  const month = new Date(d.getFullYear(), d.getMonth() + 3, 1);
  // Nov 30 → Feb 28, not Mar 2.
  return toKey(new Date(month.getFullYear(), month.getMonth(), Math.min(d.getDate(), daysInMonth(month))));
}

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** "Every week on Friday", using the start date. */
export function repeatLabel(rule: Repeat, start: DateKey, t: T, locale: string) {
  const d = fromKey(start);
  switch (rule) {
    case "daily":
      return t("Every day");
    case "weekdays":
      return t("Every weekday (Mon–Fri)");
    case "weekly":
      return t("Every week on {day}", { day: d.toLocaleDateString(locale, { weekday: "long" }) });
    case "monthly":
      return t("Every month on the {date}", { date: locale.startsWith("id") ? String(d.getDate()) : ordinal(d.getDate()) });
  }
}

export const REPEAT_RULES: Repeat[] = ["daily", "weekdays", "weekly", "monthly"];
