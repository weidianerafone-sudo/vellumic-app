/** Habits (daily ticks) and goals (progress from linked tasks): types and pure helpers. */
import { addDays, fromKey, toKey, type DateKey } from "./dates";
import type { CalEvent, CategoryId } from "./mock-data";

export type Habit = {
  id: string;
  name: string;
  emoji?: string;
  category: CategoryId;
  archived: boolean;
  sort: number;
  /** Day it was added (ticks before this day are still allowed). */
  createdOn: DateKey;
};

export type Goal = {
  id: string;
  title: string;
  notes?: string;
  targetDate?: DateKey;
  category: CategoryId;
  /** Set when the goal was marked as reached. */
  doneAt?: string;
  createdAt: string;
};

/** Days a habit was ticked. */
export type HabitChecks = Record<string, Set<DateKey>>;

const shift = (k: DateKey, n: number) => toKey(addDays(fromKey(k), n));

/**
 * Days in a row up to today. If today isn't ticked yet the run up to yesterday still counts,
 * so the streak doesn't look broken in the morning.
 */
export function habitStreak(days: Set<DateKey> | undefined, todayKey: DateKey): number {
  if (!days?.size) return 0;
  let k = days.has(todayKey) ? todayKey : shift(todayKey, -1);
  let n = 0;
  while (days.has(k)) {
    n++;
    k = shift(k, -1);
  }
  return n;
}

/** Longest run of days in a row, ever. */
export function bestStreak(days: Set<DateKey> | undefined): number {
  if (!days?.size) return 0;
  let best = 0;
  for (const k of days) {
    if (days.has(shift(k, -1))) continue; // not the start of a run
    let n = 1;
    let next = shift(k, 1);
    while (days.has(next)) {
      n++;
      next = shift(next, 1);
    }
    best = Math.max(best, n);
  }
  return best;
}

/** Ticked days in the last `n` days (today included). */
export function doneInLast(days: Set<DateKey> | undefined, todayKey: DateKey, n: number): number {
  if (!days?.size) return 0;
  let c = 0;
  for (let i = 0; i < n; i++) if (days.has(shift(todayKey, -i))) c++;
  return c;
}

/**
 * Columns of weeks for a streak grid, oldest first, ending with the week of today.
 * Each column has 7 days starting on `weekStart` (0 = Sunday, 1 = Monday); days after today are null.
 */
export function gridWeeks(todayKey: DateKey, weeks: number, weekStart: 0 | 1 = 1): (DateKey | null)[][] {
  const today = fromKey(todayKey);
  const back = (today.getDay() - weekStart + 7) % 7;
  const firstOfThisWeek = toKey(addDays(today, -back));
  const start = shift(firstOfThisWeek, -7 * (weeks - 1));
  const out: (DateKey | null)[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: (DateKey | null)[] = [];
    for (let d = 0; d < 7; d++) {
      const k = shift(start, w * 7 + d);
      col.push(k > todayKey ? null : k);
    }
    out.push(col);
  }
  return out;
}

/** How many of the given habits were ticked on a day. */
export function ticksOn(habits: Habit[], checks: HabitChecks, k: DateKey): number {
  return habits.reduce((n, h) => n + (checks[h.id]?.has(k) ? 1 : 0), 0);
}

export type GoalProgress = { done: number; total: number; pct: number; tasks: CalEvent[] };

/** Progress of a goal from the tasks linked to it. */
export function goalProgress(goal: Pick<Goal, "id">, events: CalEvent[]): GoalProgress {
  const tasks = events.filter((e) => e.kind === "tasks" && e.goalId === goal.id);
  const done = tasks.filter((e) => e.done).length;
  return { done, total: tasks.length, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0, tasks };
}

/** Days left until the target date (negative when it has passed). */
export function daysLeft(targetDate: DateKey, todayKey: DateKey): number {
  return Math.round((fromKey(targetDate).getTime() - fromKey(todayKey).getTime()) / 86_400_000);
}
