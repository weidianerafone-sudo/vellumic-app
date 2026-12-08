/**
 * Sample data for the front-end preview.
 * Everything here is replaced by real Supabase data in later phases.
 * Dates are generated around "today" so the calendar always looks filled in.
 */
import {
  addMonths,
  daysInMonth,
  fromKey,
  startOfMonth,
  toKey,
  type DateKey,
} from "./dates";
import type { Repeat } from "./repeat";

export type ScheduleId =
  | "tasks"
  | "log"
  | "journal"
  | "moments"
  | "projects"
  | "findings";

export type EventKind = Exclude<ScheduleId, "journal">;
export type CategoryId = "work" | "personal" | "study" | "health";
export type Mood = 1 | 2 | 3 | 4 | 5;

export type CalEvent = {
  id: string;
  title: string;
  date: DateKey;
  /** Start time "HH:MM"; no time = all-day item. */
  time?: string;
  /** End time "HH:MM" (tasks and logs). */
  endTime?: string;
  /** Description / notes. */
  notes?: string;
  tags?: string[];
  /** Archive items only: kept at the top of the archive. */
  pinned?: boolean;
  kind: EventKind;
  category: CategoryId;
  done?: boolean;
  /** Tasks only. */
  priority?: Priority;
  /** Tasks only: checklist steps. */
  subtasks?: Subtask[];
  /** Tasks only: copies made by one repeat setting share this id. */
  seriesId?: string;
  repeat?: Repeat;
  /** Tasks only: the goal it counts towards. */
  goalId?: string;
  /** Archive items: photo in the private storage bucket. */
  imagePath?: string;
};

export type Priority = "low" | "medium" | "high";
export type Subtask = { id: string; text: string; done: boolean };

export const PRIORITIES: { id: Priority; label: string; color: string }[] = [
  { id: "low", label: "Low", color: "var(--ev-personal)" },
  { id: "medium", label: "Medium", color: "var(--ev-study)" },
  { id: "high", label: "High", color: "var(--ev-health)" },
];

/** Tags offered in the event editor and filters. */
export const TAGS = ["Important", "Urgent", "Meeting", "Deep work", "Errand", "Social"];

export type JournalEntry = { mood?: Mood; excerpt?: string; /** Photo in the private storage bucket. */ imagePath?: string };

export const SCHEDULES: { id: ScheduleId; label: string }[] = [
  { id: "tasks", label: "Tasks" },
  { id: "log", label: "Daily Log" },
  { id: "journal", label: "Journal" },
  { id: "moments", label: "Moments" },
  { id: "projects", label: "Projects" },
  { id: "findings", label: "Findings" },
];

export const CATEGORIES: { id: CategoryId; label: string; color: string }[] = [
  { id: "work", label: "Work", color: "var(--ev-work)" },
  { id: "personal", label: "Personal", color: "var(--ev-personal)" },
  { id: "study", label: "Study", color: "var(--ev-study)" },
  { id: "health", label: "Health", color: "var(--ev-health)" },
];

/** The category's label and colour (falls back to the first one, never throws). */
export const categoryOf = (id: CategoryId) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];

export const categoryColor = (id: CategoryId) => categoryOf(id).color;

export const MOODS: { value: Mood; emoji: string; label: string; color: string }[] = [
  { value: 1, emoji: "😞", label: "Rough", color: "#f43f5e" },
  { value: 2, emoji: "😕", label: "Meh", color: "#f59e0b" },
  { value: 3, emoji: "😐", label: "Okay", color: "#a3a3a3" },
  { value: 4, emoji: "🙂", label: "Good", color: "#22c55e" },
  { value: 5, emoji: "😄", label: "Great", color: "#15803d" },
];

// [month offset from today, day of month, title, kind, category, time?]
type Template = [number, number, string, EventKind, CategoryId, string?];

const TEMPLATES: Template[] = [
  [-1, 3, "Plan monthly goals", "tasks", "work", "09:00"],
  [-1, 8, "Weekend hike at the lake", "moments", "personal"],
  [-1, 12, "Client report v2", "tasks", "work", "14:00"],
  [-1, 18, "Read 2 research papers", "tasks", "study"],
  [-1, 22, "Launched recipe blog", "projects", "personal"],
  [-1, 27, "Yoga class", "tasks", "health", "07:00"],
  [0, 1, "Monthly planning session", "tasks", "work", "09:00"],
  [0, 2, "Lunch with Sam", "moments", "personal", "12:30"],
  [0, 3, "Graduation rehearsal", "tasks", "study", "10:00"],
  [0, 3, "Morning run 5 km", "tasks", "health", "06:30"],
  [0, 5, "Fixed login bug", "log", "work", "11:20"],
  [0, 6, "Job hunting time", "tasks", "work", "13:00"],
  [0, 9, "Weekly review", "tasks", "work", "16:00"],
  [0, 10, "Spaced repetition really works", "findings", "study"],
  [0, 12, "Interview with SaaS company", "tasks", "work", "10:30"],
  [0, 14, "Sleep 8 hours", "tasks", "health"],
  [0, 15, "Team meeting", "tasks", "work", "09:30"],
  [0, 15, "Drafted onboarding doc", "log", "work", "15:00"],
  [0, 17, "Jogging to prepare for marathon", "tasks", "health", "06:00"],
  [0, 19, "Family dinner", "moments", "personal", "19:00"],
  [0, 20, "Finished portfolio website", "projects", "work"],
  [0, 22, "Gym: leg day", "tasks", "health", "18:00"],
  [0, 22, "Read chapter 4", "tasks", "study"],
  [0, 22, "Call grandma", "tasks", "personal", "20:00"],
  [0, 22, "Batch-cook for the week", "tasks", "personal"],
  [0, 24, "Client meeting", "tasks", "work", "14:00"],
  [0, 26, "Coffee before deep work helps", "findings", "personal"],
  [0, 28, "Game night with friends", "moments", "personal", "20:00"],
  [0, 31, "Month retrospective", "tasks", "work", "17:00"],
  [1, 2, "Kickoff: new side project", "tasks", "work", "10:00"],
  [1, 7, "Dentist appointment", "tasks", "health", "08:30"],
  [1, 14, "Exam prep sprint", "tasks", "study"],
];

const EXCERPTS = [
  "Slow morning, then a really focused afternoon.",
  "Felt scattered today. Tomorrow: one thing at a time.",
  "Great talk with the team about next quarter.",
  "Long walk after dinner, cleared my head.",
  "Finally cracked the bug that's been bugging me.",
  "Tired but proud of what got done.",
  "Tried a new café. Wrote three pages.",
];

export function makeMockData(todayKey: DateKey) {
  const today = fromKey(todayKey);
  const thisMonth = startOfMonth(today);
  let n = 0;
  const id = () => `ev-${++n}`;

  const events: CalEvent[] = TEMPLATES.map(([offset, day, title, kind, category, time]) => {
    const month = addMonths(thisMonth, offset);
    const date = new Date(
      month.getFullYear(),
      month.getMonth(),
      Math.min(day, daysInMonth(month)),
    );
    const key = toKey(date);
    return {
      id: id(),
      title,
      date: key,
      time,
      kind,
      category,
      done: kind === "tasks" ? key < todayKey : undefined,
    };
  });

  // A few things on today itself so the "today" panel isn't empty.
  events.push(
    { id: id(), title: "Write today's journal", date: todayKey, time: "21:00", kind: "tasks", category: "personal" },
    { id: id(), title: "Review pull requests", date: todayKey, time: "10:00", kind: "tasks", category: "work" },
    { id: id(), title: "Morning standup notes", date: todayKey, time: "09:15", kind: "log", category: "work" },
    { id: id(), title: "Sketched Vellumic dashboard", date: todayKey, time: "11:40", kind: "log", category: "work" },
  );

  // Journal entries on most past days of this month and last month.
  const journal: Record<DateKey, JournalEntry> = {};
  for (const offset of [-1, 0]) {
    const month = addMonths(thisMonth, offset);
    for (let day = 1; day <= daysInMonth(month); day++) {
      const key = toKey(new Date(month.getFullYear(), month.getMonth(), day));
      if (key >= todayKey) break;
      if ((day * 7) % 10 < 7) {
        journal[key] = {
          mood: (((day * 3) % 5) + 1) as Mood,
          excerpt: EXCERPTS[day % EXCERPTS.length],
        };
      }
    }
  }

  return { events, journal };
}
