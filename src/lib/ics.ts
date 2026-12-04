/**
 * Calendar export (.ics), readable by Google Calendar, Apple Calendar and Outlook.
 * Times are written as "floating" local times, so 09:00 stays 09:00 wherever it is opened.
 */
import { addDays, fromKey, toKey } from "./dates";
import { endOf } from "./time";
import type { CalEvent } from "./mock-data";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/[,;]/g, (m) => `\\${m}`);

/** Lines may be at most 75 bytes; longer ones continue on the next line after a space. */
function fold(line: string) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let curBytes = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (curBytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      curBytes = 0;
    }
    cur += ch;
    curBytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const day = (k: string) => k.replaceAll("-", "");
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

/** Build an .ics file from calendar items (tasks, logs and archive items). */
export function buildIcs(events: CalEvent[], calendarName = "Vellumic") {
  const now = stamp();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vellumic//Calendar export//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(calendarName)}`,
  ];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.id}@vellumic.app`, `DTSTAMP:${now}`);
    if (e.time) {
      const end = endOf(e)!;
      // An end before the start means it runs past midnight.
      const endDay = end <= e.time ? toKey(addDays(fromKey(e.date), 1)) : e.date;
      lines.push(`DTSTART:${day(e.date)}T${e.time.replace(":", "")}00`, `DTEND:${day(endDay)}T${end.replace(":", "")}00`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(toKey(addDays(fromKey(e.date), 1)))}`);
    }
    lines.push(`SUMMARY:${esc(e.kind === "tasks" && e.done ? `✓ ${e.title}` : e.title)}`);
    const notes = [e.notes, e.subtasks?.length ? e.subtasks.map((s) => `${s.done ? "☑" : "☐"} ${s.text}`).join("\n") : ""]
      .filter(Boolean)
      .join("\n\n");
    if (notes) lines.push(`DESCRIPTION:${esc(notes)}`);
    const cats = [e.category, ...(e.tags ?? [])];
    lines.push(`CATEGORIES:${cats.map(esc).join(",")}`);
    // Done tasks keep CONFIRMED (CANCELLED would hide them); the title shows a ✓.
    if (e.kind === "tasks") lines.push("STATUS:CONFIRMED", "TRANSP:OPAQUE");
    else lines.push("TRANSP:TRANSPARENT");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Save the .ics file to the device. */
export function downloadIcs(events: CalEvent[], filename: string) {
  const blob = new Blob([buildIcs(events)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
