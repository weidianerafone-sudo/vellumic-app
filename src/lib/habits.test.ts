import { describe, expect, it } from "vitest";
import { bestStreak, daysLeft, doneInLast, goalProgress, gridWeeks, habitStreak, ticksOn, type Habit } from "./habits";
import type { CalEvent } from "./mock-data";

const T = "2026-12-08"; // Tuesday
const set = (...k: string[]) => new Set(k);

describe("habit streaks", () => {
  it("counts days in a row up to today", () => {
    expect(habitStreak(set("2026-12-06", "2026-12-07", "2026-12-08"), T)).toBe(3);
  });
  it("keeps yesterday's run when today isn't ticked yet", () => {
    expect(habitStreak(set("2026-12-06", "2026-12-07"), T)).toBe(2);
  });
  it("is 0 after a missed day", () => {
    expect(habitStreak(set("2026-12-05", "2026-12-06"), T)).toBe(0);
    expect(habitStreak(undefined, T)).toBe(0);
  });
  it("runs across months", () => {
    expect(habitStreak(set("2026-11-30", "2026-12-01"), "2026-12-01")).toBe(2);
  });
  it("best streak and recent count", () => {
    const d = set("2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-12-07", "2026-12-08");
    expect(bestStreak(d)).toBe(4);
    expect(bestStreak(set())).toBe(0);
    expect(doneInLast(d, T, 7)).toBe(2);
  });
});

describe("streak grid", () => {
  it("ends with this week, Monday first", () => {
    const g = gridWeeks(T, 2, 1);
    expect(g).toHaveLength(2);
    expect(g[0][0]).toBe("2026-11-30");
    expect(g[1][0]).toBe("2026-12-07");
    expect(g[1][1]).toBe(T);
    expect(g[1][2]).toBeNull(); // future
  });
  it("Sunday first", () => {
    expect(gridWeeks(T, 1, 0)[0][0]).toBe("2026-12-06");
  });
  it("counts ticks on a day", () => {
    const habits = [{ id: "a" }, { id: "b" }] as Habit[];
    expect(ticksOn(habits, { a: set(T), b: set() }, T)).toBe(1);
  });
});

describe("goals", () => {
  const ev = (id: string, goalId: string | undefined, done: boolean, kind: CalEvent["kind"] = "tasks") =>
    ({ id, goalId, done, kind, date: T, title: id, category: "work" }) as CalEvent;
  it("progress comes from linked tasks", () => {
    const p = goalProgress({ id: "g" }, [ev("1", "g", true), ev("2", "g", false), ev("3", "g", true), ev("4", "x", true), ev("5", undefined, true)]);
    expect(p).toMatchObject({ done: 2, total: 3, pct: 67 });
  });
  it("is 0% with no tasks", () => {
    expect(goalProgress({ id: "g" }, [])).toMatchObject({ done: 0, total: 0, pct: 0 });
  });
  it("days left", () => {
    expect(daysLeft("2026-12-31", T)).toBe(23);
    expect(daysLeft("2026-12-01", T)).toBe(-7);
    expect(daysLeft("2027-04-01", "2027-03-20")).toBe(12); // across a DST change
  });
});
