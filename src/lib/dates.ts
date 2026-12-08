import { currentLocale } from "./i18n-core";
import { weekStart } from "./cal-prefs";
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

/** Position of a day inside its week (0 = first day of the week, per the week-start setting). */
export function dayOfWeek(d: Date, ws = weekStart()): number {
  return (d.getDay() - ws + 7) % 7;
}

/** The first day of the week that contains d (Monday or Sunday, per the setting). */
export function weekStartOf(d: Date, ws = weekStart()): Date {
  return addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -dayOfWeek(d, ws));
}

/** All days shown in a month view, 5 or 6 full weeks starting on the chosen week start. */
export function monthGrid(month: Date, ws = weekStart()): Date[] {
  const first = startOfMonth(month);
  const lead = dayOfWeek(first, ws);
  const start = addDays(first, -lead);
  const cells = Math.ceil((lead + daysInMonth(month)) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(start, i));
}

/** Weekday names, Sunday first (index = Date.getDay()), in the chosen language. */
export function weekdayNames(style: "short" | "narrow" | "long"): string[] {
  const locale = currentLocale();
  // 2023-01-01 was a Sunday.
  return Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(locale, { weekday: style }));
}

/** Weekday names in calendar order: starting on Monday or Sunday, per the setting. */
export function weekdays(style: "short" | "narrow", ws = weekStart()): string[] {
  const names = weekdayNames(style);
  return [...names.slice(ws), ...names.slice(0, ws)];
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
