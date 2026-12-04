"use client";

import Link from "next/link";
import {
  AlarmClock,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CircleCheck,
  Flame,
  PenLine,
  Smile,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, formatLongDay, fromKey, toKey } from "@/lib/dates";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { MOODS, categoryColor, type CalEvent } from "@/lib/mock-data";
import {
  currentStreak,
  firstNameFromEmail,
  greeting,
  isOverdue,
  lastNDays,
  promptFor,
} from "@/lib/stats";
import { DayDetails } from "@/components/dashboard/DayDetails";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { Card, EmptyNote, PageHeader, PageSkeleton, StatTile, btnPrimary } from "@/components/shell/ui";

export function TodayView() {
  const store = useVellumicData();
  if (!store) return <PageSkeleton />;
  return <Today store={store} />;
}

const shortDay = (key: string) =>
  fromKey(key).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function Today({ store }: { store: VellumicStore }) {
  const { todayKey, events, journal, user } = store;
  const today = fromKey(todayKey);

  const todays = events
    .filter((e) => e.date === todayKey)
    .sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));
  const todayTasks = todays.filter((e) => e.kind === "tasks");
  const doneToday = todayTasks.filter((t) => t.done).length;

  const overdue = events
    .filter((e) => isOverdue(e, todayKey))
    .sort((a, b) => b.date.localeCompare(a.date));

  const weekEnd = toKey(addDays(today, 7));
  const upcoming = events
    .filter((e) => e.kind === "tasks" && !e.done && e.date > todayKey && e.date <= weekEnd)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"));

  const recentArchive = events
    .filter((e) => (e.kind === "moments" || e.kind === "projects" || e.kind === "findings") && e.date <= todayKey)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);

  const week = new Set(lastNDays(todayKey, 7));
  const doneThisWeek = events.filter((e) => e.kind === "tasks" && e.done && week.has(e.date)).length;
  const streak = currentStreak(journal, todayKey);
  const mood = journal[todayKey]?.mood ? MOODS[journal[todayKey]!.mood! - 1] : undefined;
  const wroteToday = !!journal[todayKey]?.excerpt;

  return (
    <div className="scroll-slim h-full overflow-y-auto">
      <PageHeader
        title={`${greeting()}, ${firstNameFromEmail(user.email)}`}
        subtitle={formatLongDay(today)}
        actions={
          <Link href="/journal" className={btnPrimary}>
            <PenLine className="size-4" />
            {wroteToday ? "Continue journal" : "Write today's journal"}
          </Link>
        }
      />

      <div className="space-y-6 px-4 py-6 md:px-8">
        {/* Headline numbers */}
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          <StatTile
            icon={CircleCheck}
            label="Today"
            value={
              <>
                {doneToday}
                <span className="text-lg text-muted">/{todayTasks.length}</span>
              </>
            }
            hint={todayTasks.length ? "tasks done" : "no tasks yet"}
          />
          <StatTile
            icon={Flame}
            label="Streak"
            value={
              <>
                {streak}
                <span className="text-lg text-muted"> {streak === 1 ? "day" : "days"}</span>
              </>
            }
            hint={streak ? "of journaling in a row" : "write today to start one"}
          />
          <StatTile
            icon={Smile}
            label="Mood"
            value={mood ? <span title={mood.label}>{mood.emoji}</span> : <span className="text-muted">–</span>}
            hint={mood ? mood.label : "set it below"}
          />
          <StatTile icon={CalendarClock} label="This week" value={doneThisWeek} hint="tasks completed" />
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          {/* Today's day sheet: journal mood, tasks, daily log, archive */}
          <Card title="Today's sheet" icon={Sparkles}>
            <DayDetails
              events={todays}
              journal={journal[todayKey]}
              onToggleDone={store.toggleDone}
              onDelete={store.deleteEvent}
              onAddTask={(title, category) => store.addEvent(todayKey, { title, category, kind: "tasks" })}
              onAddLog={(title) => store.addEvent(todayKey, { title, category: "work", kind: "log", time: nowTime() })}
              onSetMood={(m) => store.setMood(todayKey, m)}
            />
          </Card>

          <div className="space-y-6">
            <Card title="Journal prompt" icon={BookOpen}>
              <p className="text-[15px] font-semibold leading-snug">{promptFor(todayKey)}</p>
              <Link
                href="/journal"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
              >
                {wroteToday ? "Keep writing" : "Start writing"} <ArrowRight className="size-4" />
              </Link>
            </Card>

            {overdue.length > 0 && (
              <Card title={`Overdue (${overdue.length})`} icon={AlarmClock}>
                <TaskList items={overdue.slice(0, 5)} onToggle={store.toggleDone} />
                {overdue.length > 5 && (
                  <Link href="/reminders" className="mt-2 block text-xs font-semibold text-brand hover:underline">
                    See all {overdue.length}
                  </Link>
                )}
              </Card>
            )}

            <Card
              title="Coming up"
              icon={CalendarClock}
              action={
                <Link href="/" className="text-xs font-semibold text-brand hover:underline">
                  Calendar
                </Link>
              }
            >
              {upcoming.length ? (
                <TaskList items={upcoming.slice(0, 6)} onToggle={store.toggleDone} />
              ) : (
                <EmptyNote>Nothing planned for the next 7 days.</EmptyNote>
              )}
            </Card>

            <Card
              title="Recently saved"
              icon={Sparkles}
              action={
                <Link href="/archive" className="text-xs font-semibold text-brand hover:underline">
                  Archive
                </Link>
              }
            >
              {recentArchive.length ? (
                <ul className="space-y-2">
                  {recentArchive.map((a) => {
                    const Icon = KIND_ICON[a.kind]!;
                    return (
                      <li key={a.id} className="flex items-center gap-3">
                        <span
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-white"
                          style={{ backgroundColor: categoryColor(a.category) }}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{a.title}</span>
                          <span className="block text-xs text-muted">{shortDay(a.date)}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyNote>Save moments, projects and findings in the Archive.</EmptyNote>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function TaskList({ items, onToggle }: { items: CalEvent[]; onToggle: (id: string) => void }) {
  return (
    <ul className="space-y-1">
      {items.map((t) => (
        <li key={t.id}>
          <button
            type="button"
            role="checkbox"
            aria-checked={!!t.done}
            onClick={() => onToggle(t.id)}
            className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-panel"
          >
            <span className={cn("grid size-[18px] shrink-0 place-items-center rounded-full border-2 border-faint")} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}</span>
            <span className="shrink-0 text-xs text-muted">{shortDay(t.date)}</span>
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: categoryColor(t.category) }} />
          </button>
        </li>
      ))}
    </ul>
  );
}
