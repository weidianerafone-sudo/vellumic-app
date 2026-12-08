/**
 * Convert database rows into the shapes the calendar UI uses (and back).
 */
import type { TableRow } from "./supabase/database.types";
import type { DateKey } from "./dates";
import type { CalEvent, EventKind, JournalEntry, Mood, Priority, Subtask } from "./mock-data";
import type { Repeat } from "./repeat";
import type { Json } from "./supabase/database.types";

const PRIORITY_IDS = ["low", "medium", "high"];
const REPEAT_IDS = ["daily", "weekdays", "weekly", "monthly"];

/** Checklist from the database, ignoring anything malformed. */
function readSubtasks(v: Json): Subtask[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    if (!x || typeof x !== "object" || Array.isArray(x)) return [];
    const { id, text, done } = x as Record<string, unknown>;
    return typeof id === "string" && typeof text === "string" ? [{ id, text, done: done === true }] : [];
  });
}

export type ArchiveKind = "moments" | "projects" | "findings";

export const ARCHIVE_TYPE = {
  moments: "moment",
  projects: "project",
  findings: "finding",
} as const satisfies Record<ArchiveKind, TableRow<"archive_items">["type"]>;

const KIND_FROM_TYPE = {
  moment: "moments",
  project: "projects",
  finding: "findings",
} as const satisfies Record<TableRow<"archive_items">["type"], ArchiveKind>;

export const isArchiveKind = (k: EventKind): k is ArchiveKind =>
  k === "moments" || k === "projects" || k === "findings";

/** "09:30:00" → "09:30" */
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : undefined);

export function taskToEvent(r: TableRow<"tasks">): CalEvent {
  return {
    id: r.id,
    title: r.title,
    date: r.date,
    time: hhmm(r.time),
    endTime: hhmm(r.end_time),
    notes: r.notes ?? undefined,
    tags: r.tags ?? [],
    kind: "tasks",
    category: r.category,
    done: r.done,
    priority: r.priority && PRIORITY_IDS.includes(r.priority) ? (r.priority as Priority) : undefined,
    subtasks: readSubtasks(r.subtasks),
    seriesId: r.series_id ?? undefined,
    repeat: r.repeat && REPEAT_IDS.includes(r.repeat) ? (r.repeat as Repeat) : undefined,
    goalId: r.goal_id ?? undefined,
  };
}

export function logToEvent(r: TableRow<"log_entries">): CalEvent {
  return {
    id: r.id,
    title: r.content,
    date: r.date,
    time: hhmm(r.time),
    endTime: hhmm(r.end_time),
    notes: r.notes ?? undefined,
    tags: r.tags ?? [],
    kind: "log",
    category: r.category,
  };
}

export function archiveToEvent(r: TableRow<"archive_items">): CalEvent {
  return {
    id: r.id,
    title: r.title,
    date: r.date,
    notes: r.description ?? undefined,
    tags: r.tags ?? [],
    pinned: r.pinned,
    imagePath: r.image_path ?? undefined,
    kind: KIND_FROM_TYPE[r.type],
    category: r.category,
  };
}

/** The columns to write when an event changes, per table. */
export function taskColumns(e: Partial<CalEvent>) {
  return {
    ...(e.title !== undefined && { title: e.title }),
    ...(e.date !== undefined && { date: e.date }),
    ...("time" in e && { time: e.time ?? null }),
    ...("endTime" in e && { end_time: e.endTime ?? null }),
    ...("notes" in e && { notes: e.notes || null }),
    ...(e.tags !== undefined && { tags: e.tags }),
    ...(e.category !== undefined && { category: e.category }),
    ...(e.done !== undefined && { done: e.done }),
    ...("priority" in e && { priority: e.priority ?? null }),
    ...(e.subtasks !== undefined && { subtasks: e.subtasks as unknown as Json }),
    ...("seriesId" in e && { series_id: e.seriesId ?? null }),
    ...("repeat" in e && { repeat: e.repeat ?? null }),
    ...("goalId" in e && { goal_id: e.goalId ?? null }),
  };
}

export function logColumns(e: Partial<CalEvent>) {
  return {
    ...(e.title !== undefined && { content: e.title }),
    ...(e.date !== undefined && { date: e.date }),
    ...("time" in e && { time: e.time ?? null }),
    ...("endTime" in e && { end_time: e.endTime ?? null }),
    ...("notes" in e && { notes: e.notes || null }),
    ...(e.tags !== undefined && { tags: e.tags }),
    ...(e.category !== undefined && { category: e.category }),
  };
}

export function archiveColumns(e: Partial<CalEvent>) {
  return {
    ...(e.title !== undefined && { title: e.title }),
    ...(e.date !== undefined && { date: e.date }),
    ...(e.pinned !== undefined && { pinned: e.pinned }),
    ...("imagePath" in e && { image_path: e.imagePath ?? null }),
    ...("notes" in e && { description: e.notes || null }),
    ...(e.tags !== undefined && { tags: e.tags }),
    ...(e.category !== undefined && { category: e.category }),
  };
}

export function journalRowsToMap(rows: TableRow<"journal_entries">[]) {
  const map: Record<DateKey, JournalEntry> = {};
  for (const r of rows) {
    map[r.date] = {
      ...(r.mood ? { mood: r.mood as Mood } : {}),
      ...(r.content ? { excerpt: r.content } : {}),
      ...(r.image_path ? { imagePath: r.image_path } : {}),
    };
  }
  return map;
}
