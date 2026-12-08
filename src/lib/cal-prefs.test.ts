import { describe, expect, it } from "vitest";
import { cleanPrefs, fmtClock, fmtHour, localeUses12h, localeWeekStart, uses12h, weekStart, zonedNow } from "./cal-prefs";
import { dayOfWeek, monthGrid, toKey, weekStartOf, weekdays, weekdayNames } from "./dates";

const P = (p: Partial<{ weekStart: "auto" | 0 | 1; clock: "auto" | "12" | "24"; timeZone: string }>) => cleanPrefs({ ...p });

describe("calendar preferences", () => {
  it("cleans stored values", () => {
    expect(cleanPrefs(null)).toEqual({ weekStart: "auto", clock: "auto", timeZone: "auto" });
    expect(cleanPrefs({ weekStart: 1, clock: "12", timeZone: "Asia/Jakarta" })).toEqual({ weekStart: 1, clock: "12", timeZone: "Asia/Jakarta" });
    expect(cleanPrefs({ weekStart: 3, clock: "13", timeZone: "Mars/Base" })).toEqual({ weekStart: "auto", clock: "auto", timeZone: "auto" });
  });

  it("resolves automatic values from the region", () => {
    expect(localeWeekStart("en-GB")).toBe(1);
    expect(localeWeekStart("de-DE")).toBe(1);
    expect(localeWeekStart("en-US")).toBe(0);
    expect(localeWeekStart("")).toBe(0);
    expect(localeUses12h("en-US")).toBe(true);
    expect(localeUses12h("id-ID")).toBe(false);
    expect(localeUses12h("")).toBe(false);
    expect(weekStart(P({}), "en-GB")).toBe(1);
    expect(weekStart(P({ weekStart: 0 }), "en-GB")).toBe(0);
    expect(uses12h(P({}), "en-US")).toBe(true);
    expect(uses12h(P({ clock: "24" }), "en-US")).toBe(false);
  });

  it("formats clock times", () => {
    expect(fmtClock("09:05", false)).toBe("09:05");
    expect(fmtClock("09:05", true)).toBe("9:05 AM");
    expect(fmtClock("00:30", true)).toBe("12:30 AM");
    expect(fmtClock("12:00", true)).toBe("12:00 PM");
    expect(fmtClock("23:59", true)).toBe("11:59 PM");
    expect(fmtClock(undefined, true)).toBe("");
    expect(fmtHour(0, true)).toBe("12 AM");
    expect(fmtHour(13, true)).toBe("1 PM");
    expect(fmtHour(7, false)).toBe("07");
  });

  it("shows the wall clock of the chosen zone", () => {
    const instant = new Date(Date.UTC(2026, 11, 8, 20, 15)); // 20:15 UTC
    const jkt = zonedNow(instant, P({ timeZone: "Asia/Jakarta" })); // UTC+7 → 03:15 next day
    expect(toKey(jkt)).toBe("2026-12-09");
    expect([jkt.getHours(), jkt.getMinutes()]).toEqual([3, 15]);
    expect(zonedNow(instant, P({}))).toBe(instant);
  });
});

describe("week start in dates", () => {
  const wed = new Date(2026, 11, 9); // Wednesday 9 Dec 2026
  it("finds the first day of the week", () => {
    expect(toKey(weekStartOf(wed, 1))).toBe("2026-12-07");
    expect(toKey(weekStartOf(wed, 0))).toBe("2026-12-06");
    expect(dayOfWeek(new Date(2026, 11, 6), 1)).toBe(6); // Sunday is last with Monday start
  });
  it("lays out the month grid", () => {
    const mon = monthGrid(new Date(2026, 11, 1), 1); // Dec 2026 starts on Tuesday
    expect(toKey(mon[0])).toBe("2026-11-30");
    expect(mon.length % 7).toBe(0);
    const sun = monthGrid(new Date(2026, 11, 1), 0);
    expect(toKey(sun[0])).toBe("2026-11-29");
  });
  it("rotates weekday names", () => {
    expect(weekdays("short", 1)[0]).toBe(weekdayNames("short")[1]);
    expect(weekdays("short", 1)[6]).toBe(weekdayNames("short")[0]);
    expect(weekdays("short", 0)).toEqual(weekdayNames("short"));
  });
});
