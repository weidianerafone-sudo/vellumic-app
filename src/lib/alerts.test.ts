import { describe, expect, it } from "vitest";
import {
  alertProblem,
  checkAlerts,
  cleanAlert,
  DEFAULT_VOICE,
  lastOccurrence,
  minutesBetween,
  msUntilNextCheck,
  nextOccurrence,
  occursOn,
  upcoming,
  type ScheduledAlert,
} from "./alerts";

const base = (p: Partial<ScheduledAlert> = {}): ScheduledAlert => ({
  id: "a",
  title: "Exam",
  message: "Bring your ID card.",
  date: "2026-12-13",
  time: "01:00",
  repeat: "none",
  mode: "sound",
  style: "card",
  sound: { kind: "builtin", id: "chime" },
  voice: DEFAULT_VOICE,
  enabled: true,
  lastFired: "2026-12-12T09:00",
  createdAt: 0,
  ...p,
});

describe("occurrences", () => {
  it("knows which days an alert happens", () => {
    expect(occursOn(base(), "2026-12-13")).toBe(true);
    expect(occursOn(base(), "2026-12-14")).toBe(false);
    expect(occursOn(base({ repeat: "daily" }), "2026-12-12")).toBe(false); // before the start
    expect(occursOn(base({ repeat: "daily" }), "2027-01-02")).toBe(true);
    // 2026-12-19 is a Saturday, 2026-12-21 a Monday.
    expect(occursOn(base({ repeat: "weekdays" }), "2026-12-19")).toBe(false);
    expect(occursOn(base({ repeat: "weekdays" }), "2026-12-21")).toBe(true);
    expect(occursOn(base({ repeat: "weekly" }), "2026-12-20")).toBe(true); // also a Sunday
    expect(occursOn(base({ repeat: "weekly" }), "2026-12-21")).toBe(false);
  });

  it("moves a monthly alert on the 31st to the last day of shorter months", () => {
    const a = base({ date: "2027-01-31", repeat: "monthly" });
    expect(occursOn(a, "2027-02-28")).toBe(true);
    expect(occursOn(a, "2027-03-30")).toBe(false);
    expect(occursOn(a, "2027-03-31")).toBe(true);
  });

  it("finds the next and the last occurrence", () => {
    expect(nextOccurrence(base(), "2026-12-12T23:59")).toBe("2026-12-13T01:00");
    expect(nextOccurrence(base(), "2026-12-13T01:00")).toBe("2026-12-13T01:00");
    expect(nextOccurrence(base(), "2026-12-13T01:01")).toBeNull();
    expect(nextOccurrence(base({ repeat: "daily" }), "2026-12-20T08:00")).toBe("2026-12-21T01:00");
    expect(lastOccurrence(base(), "2026-12-13T00:59")).toBeNull();
    expect(lastOccurrence(base(), "2026-12-13T05:00")).toBe("2026-12-13T01:00");
    expect(lastOccurrence(base({ repeat: "weekly" }), "2026-12-26T12:00")).toBe("2026-12-20T01:00");
  });

  it("counts minutes across days", () => {
    expect(minutesBetween("2026-12-12T23:55", "2026-12-13T00:05")).toBe(10);
  });
});

describe("checkAlerts", () => {
  it("fires on time once, and skips alerts that are long past", () => {
    const a = base();
    expect(checkAlerts([a], "2026-12-13T00:59").due).toHaveLength(0);
    expect(checkAlerts([a], "2026-12-13T01:00").due).toEqual([{ alert: a, at: "2026-12-13T01:00" }]);
    expect(checkAlerts([{ ...a, lastFired: "2026-12-13T01:00" }], "2026-12-13T01:03").due).toHaveLength(0);
    const late = checkAlerts([a], "2026-12-13T03:00");
    expect(late.due).toHaveLength(0);
    expect(late.missed).toHaveLength(1);
    expect(checkAlerts([{ ...a, enabled: false }], "2026-12-13T01:00").due).toHaveLength(0);
  });

  it("never fires a time from before the alert was saved", () => {
    const a = base({ repeat: "daily", date: "2026-12-12", time: "08:00", lastFired: "2026-12-12T10:00" });
    expect(checkAlerts([a], "2026-12-12T10:05").due).toHaveLength(0);
    expect(checkAlerts([a], "2026-12-13T08:00").due).toHaveLength(1);
  });
});

describe("snooze", () => {
  it("shows a snoozed alert again at the new time", () => {
    const a = base({ lastFired: "2026-12-13T01:00", snooze: "2026-12-13T01:05" });
    expect(checkAlerts([a], "2026-12-13T01:04").due).toHaveLength(0);
    expect(checkAlerts([a], "2026-12-13T01:05").due).toEqual([{ alert: a, at: "2026-12-13T01:05" }]);
    expect(msUntilNextCheck([a], new Date(2026, 11, 13, 1, 4, 50))).toBe(10_000);
  });
});

describe("upcoming", () => {
  it("skips a time already shown and counts a snooze", () => {
    expect(upcoming(base({ lastFired: "2026-12-12T09:00" }), "2026-12-12T10:00")).toBe("2026-12-13T01:00");
    expect(upcoming(base({ lastFired: "2026-12-13T01:00" }), "2026-12-13T01:00")).toBeNull();
    expect(upcoming(base({ lastFired: "2026-12-13T01:00", snooze: "2026-12-13T01:05" }), "2026-12-13T01:01")).toBe("2026-12-13T01:05");
    expect(upcoming(base({ repeat: "daily", lastFired: "2026-12-13T01:00" }), "2026-12-13T01:00")).toBe("2026-12-14T01:00");
  });
});

describe("msUntilNextCheck", () => {
  it("wakes exactly when the next alert is due, at most a minute away", () => {
    const now = new Date(2026, 11, 13, 0, 59, 30, 0);
    expect(msUntilNextCheck([base()], now)).toBe(30_000);
    expect(msUntilNextCheck([], now)).toBe(30_000);
    expect(msUntilNextCheck([base()], new Date(2026, 11, 12, 10, 0, 0, 0))).toBe(60_000);
  });
});

describe("alertProblem", () => {
  it("checks the form", () => {
    expect(alertProblem(base(), "2026-12-12T10:00")).toBeNull();
    expect(alertProblem(base({ title: "  " }), "2026-12-12T10:00")).toMatch(/title/);
    expect(alertProblem(base(), "2026-12-13T02:00")).toMatch(/passed/);
    expect(alertProblem(base({ repeat: "daily" }), "2026-12-13T02:00")).toBeNull();
    expect(alertProblem(base({ sound: { kind: "none" }, voice: { ...DEFAULT_VOICE, on: false } }), "2026-12-12T10:00")).toMatch(/sound/);
    expect(alertProblem(base({ mode: "visual", sound: { kind: "none" }, voice: { ...DEFAULT_VOICE, on: false } }), "2026-12-12T10:00")).toBeNull();
    expect(alertProblem(base({ time: "25:00" }), "2026-12-12T10:00")).toMatch(/date and time/);
  });
});

describe("cleanAlert", () => {
  it("repairs or drops saved data", () => {
    expect(cleanAlert(null)).toBeNull();
    expect(cleanAlert({ id: "x", title: "T", date: "nope", time: "01:00" })).toBeNull();
    const c = cleanAlert({ id: "x", title: "T", date: "2026-12-13", time: "01:00", style: "weird", voice: { rate: 9 }, sound: { kind: "builtin", id: "boom" } });
    expect(c).toMatchObject({ repeat: "none", mode: "visual", style: "banner", sound: { kind: "none" }, voice: { on: true, rate: 1.5 }, enabled: true });
  });
});
