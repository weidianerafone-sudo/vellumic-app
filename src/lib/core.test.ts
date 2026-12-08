import { describe, expect, it } from "vitest";
import { addDays, addMonths, daysInMonth, fromKey, monthGrid, toKey } from "./dates";
import { buildIcs } from "./ics";
import { defaultRepeatEnd, MAX_REPEATS, repeatDates, repeatLabel } from "./repeat";
import { currentStreak, firstNameFromEmail, greeting, isOverdue, lastNDays, longestStreak, promptFor, PROMPTS, wordCount } from "./stats";
import { endOf, fromMin, timeRange, toMin } from "./time";
import { translate } from "./i18n-core";
import type { CalEvent, JournalEntry } from "./mock-data";

const ev = (p: Partial<CalEvent>): CalEvent => ({ id: "x", title: "T", date: "2026-12-08", kind: "tasks", category: "work", ...p });

describe("dates", () => {
  it("round-trips keys", () => {
    expect(toKey(fromKey("2026-02-28"))).toBe("2026-02-28");
    expect(toKey(addDays(fromKey("2026-12-31"), 1))).toBe("2027-01-01");
    expect(toKey(addDays(fromKey("2024-03-01"), -1))).toBe("2024-02-29");
  });
  it("counts days in month and moves months", () => {
    expect(daysInMonth(new Date(2024, 1, 1))).toBe(29);
    expect(daysInMonth(new Date(2026, 1, 1))).toBe(28);
    expect(toKey(addMonths(new Date(2026, 0, 31), 1))).toBe("2026-02-01");
  });
  it("builds a month grid of whole weeks starting Sunday", () => {
    const g = monthGrid(new Date(2026, 11, 1));
    expect(g.length % 7).toBe(0);
    expect(g[0].getDay()).toBe(0);
    expect(g.some((d) => toKey(d) === "2026-12-31")).toBe(true);
  });
});

describe("repeat", () => {
  it("daily includes both ends", () => {
    expect(repeatDates("2026-12-08", "daily", "2026-12-10")).toEqual(["2026-12-08", "2026-12-09", "2026-12-10"]);
  });
  it("weekdays skips the weekend", () => {
    // 2026-12-11 is a Friday
    expect(repeatDates("2026-12-11", "weekdays", "2026-12-15")).toEqual(["2026-12-11", "2026-12-14", "2026-12-15"]);
  });
  it("weekly steps 7 days", () => {
    expect(repeatDates("2026-12-08", "weekly", "2026-12-29")).toEqual(["2026-12-08", "2026-12-15", "2026-12-22", "2026-12-29"]);
  });
  it("monthly keeps the 31st as the last day of short months", () => {
    expect(repeatDates("2026-01-31", "monthly", "2026-04-30")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });
  it("caps the number of copies", () => {
    expect(repeatDates("2026-01-01", "daily", "2030-01-01")).toHaveLength(MAX_REPEATS);
  });
  it("returns the start when the end is before it", () => {
    expect(repeatDates("2026-12-08", "daily", "2026-12-01")).toEqual(["2026-12-08"]);
  });
  it("default end is 3 months later, clamped", () => {
    expect(defaultRepeatEnd("2026-11-30")).toBe("2027-02-28");
    expect(defaultRepeatEnd("2026-12-08")).toBe("2027-03-08");
  });
  it("labels the rule", () => {
    const t = (s: string, v?: Record<string, string | number>) => translate("en", s, v);
    expect(repeatLabel("weekly", "2026-12-11", t, "en-US")).toBe("Every week on Friday");
    expect(repeatLabel("monthly", "2026-12-22", t, "en-US")).toBe("Every month on the 22nd");
    expect(repeatLabel("monthly", "2026-12-11", t, "en-US")).toBe("Every month on the 11th");
  });
});

describe("time", () => {
  it("converts minutes", () => {
    expect(toMin("07:30")).toBe(450);
    expect(fromMin(450)).toBe("07:30");
  });
  it("finds the end of an item", () => {
    expect(endOf({ kind: "tasks", time: "09:00" })).toBe("10:00");
    expect(endOf({ kind: "log", time: "09:00" })).toBe("09:30");
    expect(endOf({ kind: "tasks", time: "09:00", endTime: "11:15" })).toBe("11:15");
    expect(endOf({ kind: "tasks", time: "23:30" })).toBe("23:59");
    expect(endOf({ kind: "tasks" })).toBeUndefined();
    expect(timeRange({ kind: "tasks", time: "09:00" })).toBe("09:00 – 10:00");
  });
});

describe("ics", () => {
  it("writes timed and all-day events", () => {
    const out = buildIcs([ev({ id: "a", time: "09:00", title: "Call, team; now" }), ev({ id: "b", title: "All day", kind: "moments" })]);
    expect(out.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(out).toContain("DTSTART:20261208T090000");
    expect(out).toContain("DTEND:20261208T100000");
    expect(out).toContain("SUMMARY:Call\\, team\\; now");
    expect(out).toContain("DTSTART;VALUE=DATE:20261208");
    expect(out).toContain("DTEND;VALUE=DATE:20261209");
    expect(out.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });
  it("marks done tasks and lists checklist steps", () => {
    const out = buildIcs([ev({ done: true, subtasks: [{ id: "1", text: "Step", done: true }] })]);
    expect(out).toContain("SUMMARY:✓ T");
    expect(out).toContain("☑ Step");
  });
  it("folds long lines at 75 bytes", () => {
    const out = buildIcs([ev({ notes: "é".repeat(200) })]);
    for (const line of out.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("never ends before it starts (an end before the start becomes +1h, capped at 23:59)", () => {
    const out = buildIcs([ev({ time: "23:00", endTime: "01:00" })]);
    expect(out).toContain("DTEND:20261208T235900");
  });
});

describe("stats", () => {
  const j = (keys: string[]): Record<string, JournalEntry> => Object.fromEntries(keys.map((k) => [k, { mood: 3 as JournalEntry["mood"] }]));
  it("counts the current streak, allowing today to be empty", () => {
    expect(currentStreak(j(["2026-12-06", "2026-12-07"]), "2026-12-08")).toBe(2);
    expect(currentStreak(j(["2026-12-06", "2026-12-07", "2026-12-08"]), "2026-12-08")).toBe(3);
    expect(currentStreak(j(["2026-12-05"]), "2026-12-08")).toBe(0);
  });
  it("finds the longest streak across months", () => {
    expect(longestStreak(j(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-05"]))).toBe(3);
  });
  it("lists the last n days oldest first", () => {
    expect(lastNDays("2026-12-01", 3)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });
  it("knows what is overdue", () => {
    expect(isOverdue(ev({ date: "2026-12-07" }), "2026-12-08")).toBe(true);
    expect(isOverdue(ev({ date: "2026-12-07", done: true }), "2026-12-08")).toBe(false);
    expect(isOverdue(ev({ date: "2026-12-07", kind: "log" }), "2026-12-08")).toBe(false);
  });
  it("small helpers", () => {
    expect(wordCount("  one two\nthree ")).toBe(3);
    expect(wordCount("")).toBe(0);
    expect(greeting(new Date(2026, 0, 1, 8))).toBe("Good morning");
    expect(greeting(new Date(2026, 0, 1, 20))).toBe("Good evening");
    expect(firstNameFromEmail("weidian.era@x.com")).toBe("Weidian");
    expect(PROMPTS).toContain(promptFor("2026-12-08"));
  });
});
