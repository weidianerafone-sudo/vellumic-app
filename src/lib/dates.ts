import { currentLocale } from "./i18n-core";
/** A calendar day written as "YYYY-MM-DD" (local time). */
export type DateKey = string;

const pad = (n: number) => String(n).padStart(2, "0");

export function toKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

export function daysInMonth(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

/** All days shown in a month view (weeks start on Sunday), 5 or 6 full weeks. */
export function monthGrid(month: Date): Date[] {
  const first = startOfMonth(month);
  const start = addDays(first, -first.getDay());
  const cells = Math.ceil((first.getDay() + daysInMonth(month)) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(start, i));
}

/** Weekday names, Sunday first, in the chosen language ("short" = Sun, "narrow" = S). */
export function weekdays(style: "short" | "narrow"): string[] {
  const locale = currentLocale();
  // 2023-01-01 was a Sunday.
  return Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(locale, { weekday: style }));
}

export function formatMonth(d: Date): string {
  return d.toLocaleDateString(currentLocale(), { month: "long", year: "numeric" });
}

export function formatLongDay(d: Date): string {
  return d.toLocaleDateString(currentLocale(), {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
