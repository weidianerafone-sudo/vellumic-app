"use client";

import { timeRange } from "@/lib/time";
import { useState } from "react";
import Link from "next/link";
import { Check, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  CATEGORIES,
  MOODS,
  categoryColor,
  type CalEvent,
  type CategoryId,
  type JournalEntry,
  type Mood,
} from "@/lib/mock-data";
import { KIND_ICON } from "./EventPill";
import { useT } from "@/lib/i18n";
import type { DateKey } from "@/lib/dates";
import { SmartTaskInput, type SmartTask } from "@/components/ui/smart-task-input";

const ARCHIVE_LABEL = { moments: "Moment", projects: "Project", findings: "Finding" } as const;

/** Everything recorded on one day: journal, tasks, log and archive items. */
export function DayDetails({
  events,
  journal,
  onToggleDone,
  onDelete,
  onAddTask,
  onAddLog,
  onSetMood,
  dayKey,
  todayKey,
}: {
  /** The day shown, and today (for words like “tomorrow”). */
  dayKey: DateKey;
  todayKey: DateKey;
  events: CalEvent[];
  journal?: JournalEntry;
  onToggleDone: (id: string) => void;
  onDelete: (id: string) => void;
  onAddTask: (task: SmartTask, category: CategoryId) => void;
  onAddLog: (text: string) => void;
  onSetMood: (m: Mood) => void;
}) {
  const tasks = events.filter((e) => e.kind === "tasks");
  const logs = events
    .filter((e) => e.kind === "log")
    .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const archive = events.filter(
    (e) => e.kind === "moments" || e.kind === "projects" || e.kind === "findings",
  );
  const doneCount = tasks.filter((x) => x.done).length;
  const { t } = useT();

  return (
    <div className="space-y-6">
      {/* Journal */}
      <section className="rounded-2xl border border-line bg-panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold">{t("Journal")}</h3>
          <Link href="/journal" className="text-xs font-semibold text-brand hover:underline">
            {journal?.excerpt ? t("Open entry") : t("Write entry")}
          </Link>
        </div>
        <div className="mb-3 flex justify-between gap-1" role="radiogroup" aria-label={t("Mood")}>
          {MOODS.map((m) => {
            const active = journal?.mood === m.value;
            return (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={active}
                title={t(m.label)}
                aria-label={t(m.label)}
                onClick={() => onSetMood(m.value)}
                className={cn(
                  "grid size-10 place-items-center rounded-xl text-xl transition-all",
                  active
                    ? "scale-110 bg-surface shadow-[0_4px_12px_-4px_rgb(17_24_39/0.25)] ring-2 ring-brand/40"
                    : "opacity-55 grayscale-[40%] hover:opacity-100 hover:grayscale-0",
                )}
              >
                {m.emoji}
              </button>
            );
          })}
        </div>
        <p className="text-[13.5px] leading-relaxed text-muted">
          {journal?.excerpt ?? t("Nothing written yet. How did the day go?")}
        </p>
      </section>

      {/* Tasks */}
      <section>
        <SectionTitle
          title={t("Tasks")}
          meta={tasks.length ? t("{done}/{total} done", { done: doneCount, total: tasks.length }) : undefined}
        />
        <ul className="space-y-1">
          {tasks.map((task) => (
            <li key={task.id} className="group flex items-center rounded-xl hover:bg-panel">
              <button
                type="button"
                role="checkbox"
                aria-checked={!!task.done}
                onClick={() => onToggleDone(task.id)}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 text-left"
              >
                <span
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors",
                    task.done ? "border-transparent text-white" : "border-faint",
                  )}
                  style={task.done ? { backgroundColor: categoryColor(task.category) } : undefined}
                >
                  {task.done && <Check className="size-3" strokeWidth={3.5} />}
                </span>
                <span className={cn("flex-1 text-sm font-medium", task.done && "text-muted line-through")}>
                  {task.title}
                </span>
                {task.time && <span className="shrink-0 text-xs tabular-nums text-muted">{timeRange(task)}</span>}
                <span className="size-2 rounded-full" style={{ backgroundColor: categoryColor(task.category) }} />
              </button>
              <DeleteButton label={task.title} onClick={() => onDelete(task.id)} />
            </li>
          ))}
        </ul>
        <AddTask onAdd={onAddTask} dayKey={dayKey} todayKey={todayKey} />
      </section>

      {/* Daily log */}
      <section>
        <SectionTitle title={t("Daily log")} />
        {logs.length > 0 && (
          <ol className="relative mb-2 ml-2 space-y-3 border-l-2 border-line pl-4">
            {logs.map((l) => (
              <li key={l.id} className="group relative flex items-start gap-2">
                <span className="absolute -left-[23px] top-1 size-3 rounded-full border-2 border-surface bg-brand" />
                <span className="flex-1">
                  <span className="block text-[11px] font-semibold tabular-nums text-muted">{timeRange(l)}</span>
                  <span className="text-sm font-medium">{l.title}</span>
                </span>
                <DeleteButton label={l.title} onClick={() => onDelete(l.id)} />
              </li>
            ))}
          </ol>
        )}
        <QuickInput placeholder={t("What did you work on?")} onSubmit={onAddLog} />
      </section>

      {/* Archive */}
      {archive.length > 0 && (
        <section>
          <SectionTitle title={t("Saved to archive")} />
          <ul className="space-y-2">
            {archive.map((a) => {
              const Icon = KIND_ICON[a.kind]!;
              return (
                <li key={a.id} className="group flex items-center gap-3 rounded-xl border border-line p-3">
                  <span
                    className="grid size-9 place-items-center rounded-lg text-white"
                    style={{ backgroundColor: categoryColor(a.category) }}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="flex-1">
                    <span className="block text-sm font-semibold">{a.title}</span>
                    <span className="block text-xs text-muted">
                      {t(ARCHIVE_LABEL[a.kind as keyof typeof ARCHIVE_LABEL])}
                    </span>
                  </span>
                  <DeleteButton label={a.title} onClick={() => onDelete(a.id)} />
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Small bin icon that appears when hovering a row (always visible on touch screens). */
export function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  const { t } = useT();
  return (
    <button
      type="button"
      aria-label={t("Delete “{name}”", { name: label })}
      title={t("Delete")}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-opacity hover:bg-line/70 hover:text-[var(--ev-health-ink)] focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
    >
      <Trash2 className="size-4" />
    </button>
  );
}

function SectionTitle({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between px-1">
      <h3 className="text-sm font-bold">{title}</h3>
      {meta && <span className="text-xs font-medium text-muted">{meta}</span>}
    </div>
  );
}

function AddTask({ onAdd, dayKey, todayKey }: { onAdd: (task: SmartTask, category: CategoryId) => void; dayKey: DateKey; todayKey: DateKey }) {
  const [category, setCategory] = useState<CategoryId>("work");
  const { t } = useT();
  return (
    <div className="mt-2 space-y-2">
      <SmartTaskInput
        defaultDate={dayKey}
        todayKey={todayKey}
        placeholder={t("Add a task, e.g. “tomorrow 3pm call”")}
        ariaLabel={t("Add a task")}
        onSubmit={(task) => onAdd(task, category)}
      />
      <div className="flex flex-wrap gap-1.5 px-1">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategory(c.id)}
            aria-pressed={category === c.id}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
              category === c.id ? "border-transparent bg-ink text-surface" : "border-line text-muted hover:text-ink",
            )}
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} />
            {t(c.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

function QuickInput({ placeholder, onSubmit }: { placeholder: string; onSubmit: (v: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const v = value.trim();
        if (!v) return;
        onSubmit(v);
        setValue("");
      }}
      className="flex items-center gap-2 rounded-xl border border-dashed border-line px-3 focus-within:border-brand/50 focus-within:bg-panel"
    >
      <Plus className="size-4 text-muted" />
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
      />
    </form>
  );
}
