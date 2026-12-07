import { describe, expect, it } from "vitest";
import {
  dateRange,
  dayStats,
  experimentResult,
  isHabitTask,
  LAB_TAG,
  mirror,
  overloadedDates,
  plannedEnd,
  progress,
  shiftKey,
  type Experiment,
} from "./lab";
import type { CalEvent, JournalEntry, Mood } from "./mock-data";

const TODAY = "2026-12-07"; // a Monday
let n = 0;
const task = (date: string, done: boolean, extra: Partial<CalEvent> = {}): CalEvent => ({
  id: `t${++n}`,
  title: `Task ${n}`,
  date,
  kind: "tasks",
  category: "work",
  done,
  ...extra,
});

/** The `count` days before today, oldest first. */
const pastDays = (count: number) => dateRange(shiftKey(TODAY, -count), shiftKey(TODAY, -1));

describe("dates", () => {
  it("lists every day in a range", () => {
    expect(dateRange("2026-11-29", "2026-12-02")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
  });
  it("finds the planned end", () => {
    expect(plannedEnd({ startDate: "2026-12-01", days: 14 })).toBe("2026-12-14");
  });
});

describe("dayStats", () => {
  it("counts tasks, moods, journaling and morning/afternoon tasks", () => {
    const events = [
      task("2026-12-01", true, { time: "09:00", tags: ["Deep work"] }),
      task("2026-12-01", false, { time: "15:00" }),
      task("2026-12-02", true),
    ];
    const journal: Record<string, JournalEntry> = { "2026-12-01": { mood: 4, excerpt: "ok" } };
    const [d1, d2] = dayStats(events, journal, "2026-12-01", "2026-12-02");
    expect(d1).toMatchObject({ tasks: 2, done: 1, mood: 4, journaled: true, tags: ["Deep work"] });
    expect(d1.morning).toEqual({ n: 1, done: 1 });
    expect(d1.afternoon).toEqual({ n: 1, done: 0 });
    expect(d2).toMatchObject({ tasks: 1, done: 1, journaled: false });
  });
});

describe("mirror", () => {
  it("says honestly when there is not enough data", () => {
    const m = mirror([], {}, TODAY, 30);
    expect(m.findings).toEqual([]);
    expect(m.daysWithData).toBe(0);
    expect(m.notEnough).toContain("busy-days");
    expect(m.notEnough).toContain("journal-next-day");
  });

  it("finds that busy days go with a lower mood, and offers a rule", () => {
    const events: CalEvent[] = [];
    const journal: Record<string, JournalEntry> = {};
    pastDays(40).forEach((date, i) => {
      const busy = i % 2 === 0;
      const count = busy ? 8 : 3;
      for (let k = 0; k < count; k++) events.push(task(date, true));
      journal[date] = { mood: (busy ? 2 : 4) as Mood };
    });
    const m = mirror(events, journal, TODAY, 40);
    const busy = m.findings.find((f) => f.id === "busy-days");
    expect(busy).toBeDefined();
    expect(busy!.a.value).toBe(2);
    expect(busy!.b.value).toBe(4);
    expect(busy!.diff).toBe(-2);
    expect(busy!.a.days).toBe(20);
    expect(busy!.rule).toEqual({ kind: "max_tasks", value: busy!.param });
    expect(Number(busy!.param)).toBeGreaterThanOrEqual(3);
    expect(Number(busy!.param)).toBeLessThan(8);
  });

  it("ignores tiny differences", () => {
    const events: CalEvent[] = [];
    const journal: Record<string, JournalEntry> = {};
    pastDays(40).forEach((date, i) => {
      for (let k = 0; k < (i % 2 ? 8 : 2); k++) events.push(task(date, true));
      journal[date] = { mood: 3 };
    });
    expect(mirror(events, journal, TODAY, 40).findings.find((f) => f.id === "busy-days")).toBeUndefined();
  });

  it("finds that journaling goes with more done the next day", () => {
    const events: CalEvent[] = [];
    const journal: Record<string, JournalEntry> = {};
    const days = pastDays(30);
    days.forEach((date, i) => {
      const wroteYesterday = i > 0 && (i - 1) % 2 === 0;
      events.push(task(date, true), task(date, wroteYesterday));
      if (i % 2 === 0) journal[date] = { excerpt: "wrote" };
    });
    const f = mirror(events, journal, TODAY, 30).findings.find((x) => x.id === "journal-next-day");
    expect(f).toBeDefined();
    expect(f!.a.value).toBe(100);
    expect(f!.b.value).toBe(50);
    expect(f!.experiment?.metric).toBe("completion");
  });

  it("finds the best weekday and the better half of the day", () => {
    const events: CalEvent[] = [];
    pastDays(56).forEach((date) => {
      const friday = new Date(`${date}T00:00`).getDay() === 5;
      events.push(task(date, true, { time: "08:00" }), task(date, friday, { time: "16:00" }));
    });
    const m = mirror(events, {}, TODAY, 56);
    const wd = m.findings.find((f) => f.id === "best-weekday");
    expect(wd?.param).toBe(5);
    expect(wd?.a.value).toBe(100);
    const st = m.findings.find((f) => f.id === "start-time");
    expect(st?.param).toBe("morning");
    expect(st!.diff).toBeGreaterThan(0);
  });

  it("compares tags with mood and sorts the clearest finding first", () => {
    const events: CalEvent[] = [];
    const journal: Record<string, JournalEntry> = {};
    pastDays(30).forEach((date, i) => {
      const social = i % 3 === 0;
      events.push(task(date, true, social ? { tags: ["Social"] } : {}));
      journal[date] = { mood: (social ? 5 : 3) as Mood };
    });
    const m = mirror(events, journal, TODAY, 30);
    const tag = m.findings.find((f) => f.key === "tag-mood:Social");
    expect(tag?.diff).toBe(2);
    for (let i = 1; i < m.findings.length; i++) expect(m.findings[i - 1].strength).toBeGreaterThanOrEqual(m.findings[i].strength);
  });

  it("leaves today out because it isn't over", () => {
    const m = mirror([task(TODAY, false)], { [TODAY]: { mood: 1 } }, TODAY, 30);
    expect(m.window.to).toBe(shiftKey(TODAY, -1));
    expect(m.daysWithData).toBe(0);
  });
});

describe("experiments", () => {
  const exp: Experiment = {
    id: "x1",
    title: "Walk 20 minutes",
    metric: "mood",
    startDate: shiftKey(TODAY, -13),
    days: 14,
    status: "active",
  };
  const habit = (date: string, done: boolean) => task(date, done, { title: "Walk 20 minutes", tags: [LAB_TAG] });

  it("recognises its own daily task", () => {
    expect(isHabitTask(exp, habit(TODAY, false))).toBe(true);
    expect(isHabitTask(exp, task(TODAY, false, { title: "Walk 20 minutes" }))).toBe(false);
  });

  it("counts the day and the days it was done", () => {
    const events = [habit(exp.startDate, true), habit(shiftKey(exp.startDate, 1), false), habit(shiftKey(exp.startDate, 2), true)];
    expect(progress(exp, events, shiftKey(exp.startDate, 5))).toMatchObject({ day: 6, total: 14, doneDays: 2, finished: false });
    expect(progress(exp, events, shiftKey(exp.startDate, 30))).toMatchObject({ day: 14, finished: true });
  });

  it("says it helps when habit days have a clearly better mood", () => {
    const events: CalEvent[] = [];
    const journal: Record<string, JournalEntry> = {};
    dateRange(exp.startDate, shiftKey(TODAY, -1)).forEach((date, i) => {
      const did = i % 2 === 0;
      events.push(habit(date, did));
      journal[date] = { mood: (did ? 4 : 3) as Mood };
    });
    const r = experimentResult(exp, events, journal, TODAY);
    expect(r.against).toBe("missed");
    expect(r.done.mood).toBe(4);
    expect(r.missed.mood).toBe(3);
    expect(r.diff).toBe(1);
    expect(r.verdict).toBe("helps");
  });

  it("says there is no clear difference when moods are the same", () => {
    const events: CalEvent[] = [];
    const journal: Record<string, JournalEntry> = {};
    dateRange(exp.startDate, shiftKey(TODAY, -1)).forEach((date, i) => {
      events.push(habit(date, i % 2 === 0));
      journal[date] = { mood: 3 };
    });
    expect(experimentResult(exp, events, journal, TODAY).verdict).toBe("no-difference");
  });

  it("compares with the days before when the habit was never skipped", () => {
    const events: CalEvent[] = [];
    const journal: Record<string, JournalEntry> = {};
    dateRange(shiftKey(exp.startDate, -14), shiftKey(exp.startDate, -1)).forEach((date) => (journal[date] = { mood: 2 }));
    dateRange(exp.startDate, shiftKey(TODAY, -1)).forEach((date) => {
      events.push(habit(date, true));
      journal[date] = { mood: 4 };
    });
    const r = experimentResult(exp, events, journal, TODAY);
    expect(r.against).toBe("before");
    expect(r.diff).toBe(2);
    expect(r.verdict).toBe("helps");
  });

  it("says data is not enough early on", () => {
    const early = { ...exp, startDate: shiftKey(TODAY, -1) };
    const r = experimentResult(early, [habit(shiftKey(TODAY, -1), true)], { [shiftKey(TODAY, -1)]: { mood: 5 } }, TODAY);
    expect(r.verdict).toBe("not-enough");
  });

  it("leaves the habit task out of the completion numbers", () => {
    const x = { ...exp, metric: "completion" as const };
    const events: CalEvent[] = [];
    dateRange(x.startDate, shiftKey(TODAY, -1)).forEach((date, i) => {
      const did = i % 2 === 0;
      events.push(habit(date, did), task(date, true), task(date, did));
    });
    const r = experimentResult(x, events, {}, TODAY);
    expect(r.done.completion).toBe(100);
    expect(r.missed.completion).toBe(50);
    expect(r.verdict).toBe("helps");
  });
});

describe("rules", () => {
  it("finds days with too many tasks, from today on", () => {
    const events = [
      ...Array.from({ length: 7 }, () => task(TODAY, false)),
      ...Array.from({ length: 9 }, () => task(shiftKey(TODAY, -1), false)),
      ...Array.from({ length: 3 }, () => task(shiftKey(TODAY, 1), false)),
    ];
    const over = overloadedDates(events, TODAY, 6);
    expect([...over.keys()]).toEqual([TODAY]);
    expect(over.get(TODAY)).toBe(7);
  });
});

describe("sample data", () => {
  it("contains a few clear patterns", async () => {
    const { labSample } = await import("./lab");
    const { tasks, journal } = labSample(TODAY);
    const events: CalEvent[] = tasks.map((t, i) => ({ id: `s${i}`, kind: "tasks", ...t }));
    const m = mirror(events, journal as Record<string, JournalEntry>, TODAY, 60);
    expect(m.findings.length).toBeGreaterThanOrEqual(3);
    expect(m.findings.some((f) => f.id === "busy-days" && f.rule)).toBe(true);
  });
});
