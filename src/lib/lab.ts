/**
 * Life Lab: patterns in the user's own data, small experiments, and their results.
 *
 * Everything here is plain math on data that is already in the browser:
 * nothing is sent anywhere. Findings describe what *tends* to happen together
 * in the user's data; they never claim one thing causes another.
 */
import { addDays, fromKey, toKey, type DateKey } from "./dates";
import type { CalEvent, CategoryId, JournalEntry } from "./mock-data";
import { hasEntry } from "./stats";

// ---------- Thresholds ----------

/** Fewest days a group needs before we compare it with another group. */
export const MIN_DAYS = 5;
/** Fewest days per weekday before weekdays are compared (a 30-day window has 4 of each). */
export const MIN_WEEKDAY_DAYS = 4;
/** Smallest differences worth showing: 0.3 mood points, 10 percentage points. */
export const MIN_MOOD_DIFF = 0.3;
export const MIN_PCT_DIFF = 10;
/** Tag used on the daily task an experiment creates. */
export const LAB_TAG = "Lab";

// ---------- Days ----------

export type DayStat = {
  date: DateKey;
  /** 0 = Sunday. */
  weekday: number;
  tasks: number;
  done: number;
  mood?: number;
  journaled: boolean;
  /** Tags and categories of anything on that day (tasks, logs, archive items). */
  tags: string[];
  categories: CategoryId[];
  /** Tasks with a start time, split at noon. */
  morning: { n: number; done: number };
  afternoon: { n: number; done: number };
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round1 = (x: number) => Math.round(x * 10) / 10;
const pct = (done: number, n: number) => (n ? (done / n) * 100 : 0);

/** Every day from `from` to `to` (both included). */
export function dateRange(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let d = fromKey(from); toKey(d) <= to; d = addDays(d, 1)) out.push(toKey(d));
  return out;
}

export const shiftKey = (key: DateKey, n: number) => toKey(addDays(fromKey(key), n));

/** Whole days from `a` to `b` (b − a). */
export function daysBetween(a: DateKey, b: DateKey): number {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000);
}

/** Per-day numbers for every day in [from, to]. */
export function dayStats(
  events: CalEvent[],
  journal: Record<DateKey, JournalEntry>,
  from: DateKey,
  to: DateKey,
  /** Leave these tasks out (e.g. the experiment's own habit task). */
  skip?: (e: CalEvent) => boolean,
): DayStat[] {
  const days = new Map<DateKey, DayStat>();
  for (const date of dateRange(from, to)) {
    const j = journal[date];
    days.set(date, {
      date,
      weekday: fromKey(date).getDay(),
      tasks: 0,
      done: 0,
      mood: j?.mood,
      journaled: hasEntry(j),
      tags: [],
      categories: [],
      morning: { n: 0, done: 0 },
      afternoon: { n: 0, done: 0 },
    });
  }
  for (const e of events) {
    const d = days.get(e.date);
    if (!d || skip?.(e)) continue;
    if (!d.categories.includes(e.category)) d.categories.push(e.category);
    for (const tag of e.tags ?? []) if (tag !== LAB_TAG && !d.tags.includes(tag)) d.tags.push(tag);
    if (e.kind !== "tasks") continue;
    d.tasks++;
    if (e.done) d.done++;
    if (e.time) {
      const half = e.time < "12:00" ? d.morning : d.afternoon;
      half.n++;
      if (e.done) half.done++;
    }
  }
  return [...days.values()];
}

/** A day "has data" when anything was planned, written or rated. */
export const hasData = (d: DayStat) => d.tasks > 0 || d.mood !== undefined || d.journaled;

// ---------- Mirror (findings) ----------

export type Side = { value: number; days: number };

export type FindingId = "busy-days" | "best-weekday" | "journal-next-day" | "tag-mood" | "category-mood" | "start-time";

export type Finding = {
  /** Unique key, e.g. "tag-mood:Deep work". */
  key: string;
  id: FindingId;
  metric: "mood" | "completion";
  /** The group the finding is about, and the group it is compared with. */
  a: Side;
  b: Side;
  /** a − b, in mood points or percentage points. */
  diff: number;
  /** How clear the difference is (bigger = clearer); used for sorting. */
  strength: number;
  /** Filled in per finding: threshold, weekday, tag, category or half of day. */
  param?: string | number;
  /** A habit to try as an experiment. */
  experiment?: { metric: ExperimentMetric; idea: string };
  /** A rule that can be added to "My rulebook". */
  rule?: { kind: RuleKind; value: number };
};

export type Mirror = {
  findings: Finding[];
  /** Checks that could not run yet because there are too few days. */
  notEnough: FindingId[];
  daysWithData: number;
  window: { from: DateKey; to: DateKey };
};

function strengthOf(diff: number, minDiff: number, a: number, b: number) {
  return (Math.abs(diff) / minDiff) * Math.sqrt(Math.min(a, b) / MIN_DAYS);
}

function compare(
  aVals: number[],
  bVals: number[],
  metric: "mood" | "completion",
  minDays = MIN_DAYS,
): { a: Side; b: Side; diff: number; strength: number } | "not-enough" | null {
  if (aVals.length < minDays || bVals.length < minDays) return "not-enough";
  const a = avg(aVals)!;
  const b = avg(bVals)!;
  const diff = a - b;
  const min = metric === "mood" ? MIN_MOOD_DIFF : MIN_PCT_DIFF;
  if (Math.abs(diff) < min) return null;
  return {
    a: { value: metric === "mood" ? round1(a) : Math.round(a), days: aVals.length },
    b: { value: metric === "mood" ? round1(b) : Math.round(b), days: bVals.length },
    diff: metric === "mood" ? round1(diff) : Math.round(diff),
    strength: strengthOf(diff, min, aVals.length, bVals.length),
  };
}

/** Mood vs how many tasks were planned: finds the task count where mood changes most. */
function busyDays(days: DayStat[]): Finding | "not-enough" | null {
  const rated = days.filter((d) => d.mood !== undefined);
  let best: Finding | null = null;
  let anyEnough = false;
  for (let k = 3; k <= 8; k++) {
    const busy = rated.filter((d) => d.tasks > k).map((d) => d.mood!);
    const light = rated.filter((d) => d.tasks <= k).map((d) => d.mood!);
    const c = compare(busy, light, "mood");
    if (c === "not-enough") continue;
    anyEnough = true;
    if (!c || (best && c.strength <= best.strength)) continue;
    best = {
      key: "busy-days",
      id: "busy-days",
      metric: "mood",
      ...c,
      param: k,
      ...(c.diff < 0 ? { rule: { kind: "max_tasks" as const, value: k }, experiment: { metric: "mood" as const, idea: "light-days" } } : {}),
    };
  }
  return best ?? (anyEnough ? null : "not-enough");
}

/** The weekday where the most planned tasks get done, compared with other days. */
function bestWeekday(days: DayStat[]): Finding | "not-enough" | null {
  const planned = days.filter((d) => d.tasks > 0);
  let best: Finding | null = null;
  let anyEnough = false;
  for (let w = 0; w < 7; w++) {
    const on = planned.filter((d) => d.weekday === w).map((d) => pct(d.done, d.tasks));
    const off = planned.filter((d) => d.weekday !== w).map((d) => pct(d.done, d.tasks));
    if (on.length < MIN_WEEKDAY_DAYS || off.length < MIN_DAYS) continue;
    anyEnough = true;
    const c = compare(on, off, "completion", MIN_WEEKDAY_DAYS);
    if (!c || c === "not-enough" || c.diff <= 0 || (best && c.strength <= best.strength)) continue;
    best = { key: "best-weekday", id: "best-weekday", metric: "completion", ...c, param: w };
  }
  return best ?? (anyEnough ? null : "not-enough");
}

/** Does writing in the journal go with getting more done the next day? */
function journalNextDay(days: DayStat[]): Finding | "not-enough" | null {
  const after: number[] = [];
  const notAfter: number[] = [];
  for (let i = 0; i < days.length - 1; i++) {
    const next = days[i + 1];
    if (!next.tasks) continue;
    (days[i].journaled ? after : notAfter).push(pct(next.done, next.tasks));
  }
  const c = compare(after, notAfter, "completion");
  if (c === "not-enough" || !c) return c;
  return {
    key: "journal-next-day",
    id: "journal-next-day",
    metric: "completion",
    ...c,
    ...(c.diff > 0 ? { experiment: { metric: "completion" as const, idea: "evening-journal" } } : {}),
  };
}

/** Mood on days with a tag (or category) vs days without it. Returns the clearest ones. */
function labelMood(days: DayStat[], field: "tags" | "categories"): Finding[] | "not-enough" {
  const rated = days.filter((d) => d.mood !== undefined);
  const labels = new Set(rated.flatMap((d) => d[field] as string[]));
  const out: Finding[] = [];
  let anyEnough = false;
  for (const label of labels) {
    const withIt = rated.filter((d) => (d[field] as string[]).includes(label)).map((d) => d.mood!);
    const without = rated.filter((d) => !(d[field] as string[]).includes(label)).map((d) => d.mood!);
    const c = compare(withIt, without, "mood");
    if (c === "not-enough") continue;
    anyEnough = true;
    if (!c) continue;
    const id = field === "tags" ? "tag-mood" : "category-mood";
    out.push({ key: `${id}:${label}`, id, metric: "mood", ...c, param: label });
  }
  if (!anyEnough) return "not-enough";
  return out.sort((x, y) => y.strength - x.strength).slice(0, 2);
}

/** Tasks that start in the morning vs the afternoon: which get done more often? */
function startTime(days: DayStat[]): Finding | "not-enough" | null {
  const am = days.filter((d) => d.morning.n > 0).map((d) => pct(d.morning.done, d.morning.n));
  const pm = days.filter((d) => d.afternoon.n > 0).map((d) => pct(d.afternoon.done, d.afternoon.n));
  const c = compare(am, pm, "completion");
  if (c === "not-enough" || !c) return c;
  // Always phrase it as "the better half vs the other half".
  const morningWins = c.diff > 0;
  return {
    key: "start-time",
    id: "start-time",
    metric: "completion",
    a: morningWins ? c.a : c.b,
    b: morningWins ? c.b : c.a,
    diff: Math.abs(c.diff),
    strength: c.strength,
    param: morningWins ? "morning" : "afternoon",
    experiment: { metric: "completion", idea: morningWins ? "morning-start" : "afternoon-start" },
  };
}

/**
 * Patterns in the last `windowDays` days before today (today is left out because it isn't over).
 * Sorted with the clearest difference first.
 */
export function mirror(
  events: CalEvent[],
  journal: Record<DateKey, JournalEntry>,
  todayKey: DateKey,
  windowDays = 60,
): Mirror {
  const to = shiftKey(todayKey, -1);
  const from = shiftKey(todayKey, -windowDays);
  const days = dayStats(events, journal, from, to);
  const findings: Finding[] = [];
  const notEnough: FindingId[] = [];

  const checks: [FindingId, Finding | Finding[] | "not-enough" | null][] = [
    ["busy-days", busyDays(days)],
    ["best-weekday", bestWeekday(days)],
    ["journal-next-day", journalNextDay(days)],
    ["tag-mood", labelMood(days, "tags")],
    ["category-mood", labelMood(days, "categories")],
    ["start-time", startTime(days)],
  ];
  for (const [id, r] of checks) {
    if (r === "not-enough") notEnough.push(id);
    else if (Array.isArray(r)) findings.push(...r);
    else if (r) findings.push(r);
  }
  findings.sort((x, y) => y.strength - x.strength);
  return { findings, notEnough, daysWithData: days.filter(hasData).length, window: { from, to } };
}

// ---------- Experiments ----------

export type ExperimentMetric = "mood" | "completion" | "journal";
export type ExperimentStatus = "active" | "paused" | "ended";
export const EXPERIMENT_LENGTHS = [7, 14, 21] as const;

export type Experiment = {
  id: string;
  title: string;
  metric: ExperimentMetric;
  startDate: DateKey;
  days: number;
  status: ExperimentStatus;
  endedOn?: DateKey;
  source?: string;
  archiveItemId?: string;
  createdAt?: string;
};

export type RuleKind = "max_tasks";
export type LabRule = { id: string; kind: RuleKind; value: number; note: string; active: boolean };

export const plannedEnd = (x: Pick<Experiment, "startDate" | "days">) => shiftKey(x.startDate, x.days - 1);

/** Last day that counts: the planned end, the day it was ended, or today — whichever is first. */
export function lastCountedDay(x: Experiment, todayKey: DateKey): DateKey {
  let end = plannedEnd(x);
  if (x.endedOn && x.endedOn < end) end = x.endedOn;
  if (todayKey < end) end = todayKey;
  return end;
}

/** The daily task that belongs to this experiment. */
export const isHabitTask = (x: Pick<Experiment, "title">, e: CalEvent) =>
  e.kind === "tasks" && !!e.tags?.includes(LAB_TAG) && e.title.trim().toLowerCase() === x.title.trim().toLowerCase();

export type Progress = {
  /** "Day 6 of 14" (1-based, never more than the length). */
  day: number;
  total: number;
  /** Days the habit task was ticked off. */
  doneDays: number;
  finished: boolean;
};

export function progress(x: Experiment, events: CalEvent[], todayKey: DateKey): Progress {
  const end = plannedEnd(x);
  const day = Math.min(x.days, Math.max(0, daysBetween(x.startDate, todayKey) + 1));
  const doneDates = new Set(
    events.filter((e) => isHabitTask(x, e) && e.done && e.date >= x.startDate && e.date <= end).map((e) => e.date),
  );
  return { day, total: x.days, doneDays: doneDates.size, finished: x.status === "ended" || todayKey > end };
}

export type Group = {
  days: number;
  /** Average mood (1–5) on days with a mood. */
  mood: number | null;
  moodDays: number;
  /** Average share of other tasks done, on days with tasks (0–100). */
  completion: number | null;
  completionDays: number;
  /** Share of days with a journal entry (0–100). */
  journal: number | null;
};

export type Verdict = "helps" | "no-difference" | "not-enough";

export type ExperimentResult = {
  done: Group;
  missed: Group;
  before: Group;
  /** Which group the habit days were compared with. */
  against: "missed" | "before" | null;
  /** Difference in the chosen metric (habit days − comparison). */
  diff: number | null;
  verdict: Verdict;
};

function group(days: DayStat[]): Group {
  const moods = days.filter((d) => d.mood !== undefined).map((d) => d.mood!);
  const comp = days.filter((d) => d.tasks > 0).map((d) => pct(d.done, d.tasks));
  const m = avg(moods);
  const c = avg(comp);
  return {
    days: days.length,
    mood: m === null ? null : round1(m),
    moodDays: moods.length,
    completion: c === null ? null : Math.round(c),
    completionDays: comp.length,
    journal: days.length ? Math.round(pct(days.filter((d) => d.journaled).length, days.length)) : null,
  };
}

const metricOf = (g: Group, m: ExperimentMetric) => (m === "mood" ? g.mood : m === "completion" ? g.completion : g.journal);
const daysFor = (g: Group, m: ExperimentMetric) => (m === "mood" ? g.moodDays : m === "completion" ? g.completionDays : g.days);
const minDiffFor = (m: ExperimentMetric) => (m === "mood" ? MIN_MOOD_DIFF : m === "completion" ? MIN_PCT_DIFF : 15);

/**
 * Habit days vs days it was skipped (or, if it was hardly ever skipped,
 * vs the same number of days just before the experiment started).
 * Today only counts once it's over, unless the habit is already ticked off.
 */
export function experimentResult(
  x: Experiment,
  events: CalEvent[],
  journal: Record<DateKey, JournalEntry>,
  todayKey: DateKey,
): ExperimentResult {
  const last = lastCountedDay(x, todayKey);
  const skip = (e: CalEvent) => isHabitTask(x, e);
  const doneDates = new Set(events.filter((e) => isHabitTask(x, e) && e.done).map((e) => e.date));
  const during = x.startDate <= last ? dayStats(events, journal, x.startDate, last, skip) : [];
  const counted = during.filter((d) => d.date < todayKey || doneDates.has(d.date));
  const doneDays = counted.filter((d) => doneDates.has(d.date));
  const missedDays = counted.filter((d) => !doneDates.has(d.date));
  const beforeDays = dayStats(events, journal, shiftKey(x.startDate, -x.days), shiftKey(x.startDate, -1), skip);

  const done = group(doneDays);
  const missed = group(missedDays);
  const before = group(beforeDays);

  const need = 3;
  const m = x.metric;
  const against =
    daysFor(done, m) < need ? null : daysFor(missed, m) >= need ? "missed" : daysFor(before, m) >= need ? "before" : null;
  const a = metricOf(done, m);
  const b = against ? metricOf(against === "missed" ? missed : before, m) : null;
  if (!against || a === null || b === null) return { done, missed, before, against: null, diff: null, verdict: "not-enough" };
  const diff = m === "mood" ? round1(a - b) : Math.round(a - b);
  return { done, missed, before, against, diff, verdict: diff >= minDiffFor(m) ? "helps" : "no-difference" };
}

// ---------- Rules ----------

/** Dates (today or later) where adding one more task would break the "max tasks" rule. */
export function overloadedDates(events: CalEvent[], todayKey: DateKey, max: number): Map<DateKey, number> {
  const counts = new Map<DateKey, number>();
  for (const e of events) if (e.kind === "tasks" && e.date >= todayKey) counts.set(e.date, (counts.get(e.date) ?? 0) + 1);
  return new Map([...counts].filter(([, n]) => n > max));
}

// ---------- Database rows ----------

export type ExperimentRow = {
  id: string;
  title: string;
  metric: string;
  start_date: string;
  days: number;
  status: string;
  ended_on: string | null;
  source: string | null;
  archive_item_id: string | null;
  created_at: string;
};

export const experimentFromRow = (r: ExperimentRow): Experiment => ({
  id: r.id,
  title: r.title,
  metric: (["mood", "completion", "journal"].includes(r.metric) ? r.metric : "mood") as ExperimentMetric,
  startDate: r.start_date,
  days: r.days,
  status: (["active", "paused", "ended"].includes(r.status) ? r.status : "active") as ExperimentStatus,
  endedOn: r.ended_on ?? undefined,
  source: r.source ?? undefined,
  archiveItemId: r.archive_item_id ?? undefined,
  createdAt: r.created_at,
});

// ---------- Sample data ----------

const SAMPLE_TASKS = [
  "Reply to emails",
  "Plan the week",
  "Gym session",
  "Read 20 pages",
  "Team sync",
  "Groceries",
  "Write project notes",
  "Call a friend",
];
const SAMPLE_NOTES = [
  "Calm day, got the important things done.",
  "Too much on my plate today.",
  "Good focus in the morning.",
  "Tired, but a walk helped.",
  "Nice evening with friends.",
];

export type SampleTask = { date: DateKey; title: string; time?: string; done: boolean; category: CategoryId; tags: string[] };

/**
 * Six weeks of example tasks and moods that contain a few clear patterns
 * (busy days → lower mood, mornings get done, journaling → better next day),
 * so the Lab has something to show before the user has enough data of their own.
 */
export function labSample(todayKey: DateKey): { tasks: SampleTask[]; journal: Record<DateKey, { mood: number; excerpt?: string }> } {
  const tasks: SampleTask[] = [];
  const journal: Record<DateKey, { mood: number; excerpt?: string }> = {};
  const days = dateRange(shiftKey(todayKey, -42), shiftKey(todayKey, -1));
  let wroteYesterday = false;
  days.forEach((date, i) => {
    const count = ((i * 5 + 3) % 7) + 2; // 2..8
    const busy = count > 6;
    const deep = i % 4 === 1;
    for (let k = 0; k < count; k++) {
      const morning = k % 2 === 0;
      const missed = (busy && k >= count - 3) || (!wroteYesterday && k === count - 1) || (!morning && k === 1 && i % 3 === 0);
      tasks.push({
        date,
        title: SAMPLE_TASKS[(i + k) % SAMPLE_TASKS.length],
        time: `${String(morning ? 7 + k / 2 : 13 + (k - 1) / 2).padStart(2, "0")}:00`,
        done: !missed,
        category: (["work", "personal", "health", "study"] as const)[k % 4],
        tags: deep && k === 0 ? ["Deep work"] : [],
      });
    }
    const writes = i % 3 !== 2;
    const mood = Math.max(1, Math.min(5, (busy ? 2 : count <= 4 ? 4 : 3) + (deep ? 1 : 0)));
    journal[date] = { mood, ...(writes ? { excerpt: SAMPLE_NOTES[i % SAMPLE_NOTES.length] } : {}) };
    wroteYesterday = writes;
  });
  return { tasks, journal };
}
