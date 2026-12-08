import type { CalEvent } from "./mock-data";
import { fmtClock } from "./cal-prefs";

const pad = (n: number) => String(n).padStart(2, "0");
export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMin = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

/** End time of an item: its saved end, or +1h for tasks / +30m for logs. */
export function endOf(e: Pick<CalEvent, "time" | "endTime" | "kind">): string | undefined {
  if (!e.time) return undefined;
  if (e.endTime && e.endTime > e.time) return e.endTime;
  return fromMin(Math.min(toMin(e.time) + (e.kind === "log" ? 30 : 60), 23 * 60 + 59));
}

/** "09:00 – 10:30" (or "9:00 AM – 10:30 AM" with a 12-hour clock), or "" for all-day items. */
export function timeRange(e: Pick<CalEvent, "time" | "endTime" | "kind">): string {
  return e.time ? `${fmtClock(e.time)} – ${fmtClock(endOf(e))}` : "";
}
