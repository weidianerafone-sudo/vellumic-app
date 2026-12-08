"use client";

import { YearsAgo } from "@/components/journal/YearsAgo";
import { HabitsTodayCard } from "@/components/goals/HabitParts";
import { usePeriodShortcuts } from "@/lib/shortcuts";
import { TagChip } from "@/components/ui/tag-chip";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlarmClock,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  Flame,
  PenLine,
  Plus,
  Smile,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, formatLongDay, fromKey, toKey, weekStartOf, weekdays, type DateKey } from "@/lib/dates";
import { currentLocale, useT } from "@/lib/i18n";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { MOODS, categoryColor, categoryOf, type CalEvent } from "@/lib/mock-data";
import { currentStreak, firstNameFromEmail, greeting, hasEntry, isOverdue, lastNDays, promptFor } from "@/lib/stats";
import { endOf, timeRange, toMin } from "@/lib/time";
import { fmtHour, zonedNow } from "@/lib/cal-prefs";
import { DayDetails } from "@/components/dashboard/DayDetails";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { EventMeta } from "@/components/ui/event-meta";
import { GetStarted } from "@/components/today/GetStarted";
import { FocusTimer } from "@/components/today/FocusTimer";
import { smartToNewEvent } from "@/components/ui/smart-task-input";

import { LabTodayCard } from "@/components/lab/LabWidgets";
import { Card, EmptyNote, PageSkeleton, StatTile, btnPrimary, btnSecondary } from "@/components/shell/ui";

export function TodayView() {
  const store = useVellumicData();
  if (!store) return <PageSkeleton />;
  return <Today store={store} />;
}

const shortDay = (key: string) =>
  fromKey(key).toLocaleDateString(currentLocale(), { weekday: "short", month: "short", day: "numeric" });

function nowTime() {
  const d = zonedNow();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function Today({ store }: { store: VellumicStore }) {
  const { todayKey, events, journal, user } = store;
  const { t } = useT();
  const [dayKey, setDayKey] = useState<DateKey>(todayKey);
  usePeriodShortcuts({
    prev: () => setDayKey(toKey(addDays(fromKey(dayKey), -1))),
    next: () => setDayKey(toKey(addDays(fromKey(dayKey), 1))),
    today: () => setDayKey(todayKey),
  });
  const [taskTab, setTaskTab] = useState<"open" | "done">("open");
  const isToday = dayKey === todayKey;
  const name = user.name || firstNameFromEmail(user.email);

  const dayEvents = useMemo(
    () => events.filter((e) => e.date === dayKey).sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99")),
    [events, dayKey],
  );
  const dayTasks = dayEvents.filter((e) => e.kind === "tasks");
  const openTasks = dayTasks.filter((t) => !t.done);
  const doneTasks = dayTasks.filter((t) => t.done);
  const dayTags = [...new Set(dayEvents.flatMap((e) => e.tags ?? []))];
  const important = openTasks.some(
    (t) => t.priority === "high" || t.tags?.includes("Important") || t.tags?.includes("Urgent"),
  );

  const today = fromKey(todayKey);
  const overdue = events.filter((e) => isOverdue(e, todayKey)).sort((a, b) => b.date.localeCompare(a.date));
  const weekEnd = toKey(addDays(today, 7));
  const upcoming = events
    .filter((e) => e.kind === "tasks" && !e.done && e.date > todayKey && e.date <= weekEnd)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"));
  const recentArchive = events
    .filter((e) => (e.kind === "moments" || e.kind === "projects" || e.kind === "findings") && e.date <= todayKey)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  const week = new Set(lastNDays(todayKey, 7));
  const doneThisWeek = events.filter((e) => e.kind === "tasks" && e.done && week.has(e.date)).length;
  const streak = currentStreak(journal, todayKey);
  const mood = journal[dayKey]?.mood ? MOODS[journal[dayKey]!.mood! - 1] : undefined;
  const wroteToday = !!journal[todayKey]?.excerpt;

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      {/* Greeting */}
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 md:px-8">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <p className="text-sm text-muted">{t(greeting())} · {formatLongDay(today)}</p>
          <h1 className="mt-0.5 text-[26px] font-extrabold tracking-tight md:text-[32px]">
            {t("Hello, {name}", { name })} <span aria-hidden>👋</span>
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/" className={btnSecondary}>
            <CalendarDays className="size-4" /> {t("Calendar")}
          </Link>
          <Link href="/journal" className={btnPrimary}>
            <PenLine className="size-4" />
            {wroteToday ? t("Continue journal") : t("Write journal")}
          </Link>
        </div>
      </header>

      <div className="grid gap-6 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {/* ---------------- left column ---------------- */}
        <div className="min-w-0 space-y-6">
          <GetStarted store={store} />
          <LabTodayCard store={store} />
          <HabitsTodayCard todayKey={todayKey} />
          <YearsAgo dateKey={todayKey} journal={journal} events={events} />
          {/* Manage your day */}
          <section>
            <h2 className="mb-3 text-lg font-extrabold tracking-tight">{t("Manage your day")}</h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["open", "To do", openTasks.length],
                  ["done", "Done", doneTasks.length],
                ] as const
              ).map(([id, label, n]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={taskTab === id}
                  onClick={() => setTaskTab(id)}
                  className={cn(
                    "flex items-center justify-between rounded-full border py-1.5 pl-5 pr-1.5 text-sm font-semibold transition-colors",
                    taskTab === id ? "border-transparent bg-brand text-on-brand" : "border-line hover:border-faint",
                  )}
                >
                  {t(label)}
                  <span
                    className={cn(
                      "grid size-10 place-items-center rounded-full text-base font-bold",
                      taskTab === id ? "bg-surface text-ink" : "bg-panel",
                    )}
                  >
                    {n}
                  </span>
                </button>
              ))}
            </div>

            {/* Hero card */}
            <div className="mt-3 rounded-3xl border border-line bg-surface p-5 md:p-6">
              <div className="mb-3 flex items-center justify-between text-xs text-muted">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="size-3.5" />
                  {fromKey(dayKey).toLocaleDateString(currentLocale(), { day: "numeric", weekday: "short" })}
                </span>
                <Link
                  href="/"
                  aria-label={t("Open calendar")}
                  className="grid size-10 place-items-center rounded-full bg-brand text-on-brand transition-transform hover:scale-105"
                >
                  <Plus className="size-5" />
                </Link>
              </div>
              <p className="text-xs font-semibold text-muted">{isToday ? t("Current tasks") : t("Tasks on this day")}</p>
              <p className="mt-1 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">
                {taskTab === "open" ? (
                  openTasks.length ? (
                    <>
                      {t(openTasks.length === 1 ? "You have {n} task" : "You have {n} tasks", { n: openTasks.length })}{" "}
                      {important && (
                        <span className="mx-0.5 inline-flex -translate-y-1 items-center rounded-full bg-[var(--ev-health-solid)] px-2.5 py-0.5 align-middle text-xs font-bold text-white">
                          {t("High")} →
                        </span>
                      )}{" "}
                      {isToday ? t("for today") : t("left")}
                    </>
                  ) : (
                    <>{isToday ? t("All clear for today") : t("All clear on this day")} ✨</>
                  )
                ) : (
                  <>
                    {t(doneTasks.length === 1 ? "{n} task done" : "{n} tasks done", { n: doneTasks.length })}
                    {doneTasks.length ? " 🎉" : ""}
                  </>
                )}
              </p>
              <ul className="mt-4 space-y-1">
                {(taskTab === "open" ? openTasks : doneTasks).slice(0, 4).map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={!!t.done}
                      onClick={() => store.toggleDone(t.id)}
                      className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-panel"
                    >
                      <span
                        className={cn(
                          "grid size-5 shrink-0 place-items-center rounded-full border-2",
                          t.done ? "border-transparent text-white" : "border-faint",
                        )}
                        style={t.done ? { backgroundColor: categoryColor(t.category) } : undefined}
                      >
                        {t.done && <Check className="size-3" strokeWidth={3.5} />}
                      </span>
                      <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", t.done && "text-muted line-through")}>
                        {t.title}
                      </span>
                      <EventMeta e={t} />
                      {t.time && <span className="shrink-0 text-xs tabular-nums text-muted">{timeRange(t)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {dayTags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-xs text-muted">
                  {dayTags.map((tag) => (
                    <TagChip key={tag} name={tag} variant="hash" />
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Week strip + timeline */}
          <section className="rounded-3xl border border-line bg-surface p-4 md:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold tracking-tight">{t("Schedule")}</h2>
              {!isToday && (
                <button type="button" onClick={() => setDayKey(todayKey)} className="text-xs font-semibold hover:underline">
                  {t("Back to today")}
                </button>
              )}
            </div>
            <WeekStrip todayKey={todayKey} dayKey={dayKey} onPick={setDayKey} events={events} journal={journal} />
            <Timeline events={dayEvents} isToday={isToday} onToggle={store.toggleDone} />
          </section>
        </div>

        {/* ---------------- right column ---------------- */}
        <div className="min-w-0 space-y-6">
          <div className="grid grid-cols-3 gap-3">
            <StatTile icon={Flame} label="Streak" value={streak} hint={streak === 1 ? t("day") : t("days")} />
            <StatTile
              icon={Smile}
              label="Mood"
              value={mood ? <span title={t(mood.label)}>{mood.emoji}</span> : <span className="text-muted">–</span>}
              hint={mood ? t(mood.label) : t("not set")}
            />
            <StatTile icon={CalendarClock} label="Week" value={doneThisWeek} hint={doneThisWeek === 1 ? "task done" : "tasks done"} />
          </div>

          <FocusTimer key={todayKey} todayKey={todayKey} />

          <Card title={isToday ? t("Today's sheet") : shortDay(dayKey)} icon={Sparkles}>
            <DayDetails
              dayKey={dayKey}
              todayKey={todayKey}
              events={dayEvents}
              journal={journal[dayKey]}
              onToggleDone={store.toggleDone}
              onDelete={store.deleteEvent}
              onAddTask={(task, category) => store.addEvent(task.date, smartToNewEvent(task, category))}
              onAddLog={(title) => store.addEvent(dayKey, { title, category: "work", kind: "log", time: nowTime() })}
              onSetMood={(m) => store.setMood(dayKey, m)}
            />
          </Card>

          <Card title="Journal prompt" icon={BookOpen}>
            <p className="text-[15px] font-semibold leading-snug">{t(promptFor(todayKey))}</p>
            <Link href="/journal" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold hover:underline">
              {wroteToday ? t("Keep writing") : t("Start writing")} <ArrowRight className="size-4" />
            </Link>
          </Card>

          {overdue.length > 0 && (
            <Card title={t("Overdue ({n})", { n: overdue.length })} icon={AlarmClock}>
              <TaskList items={overdue.slice(0, 5)} onToggle={store.toggleDone} />
              {overdue.length > 5 && (
                <Link href="/reminders" className="mt-2 block text-xs font-semibold hover:underline">
                  {t("See all {n}", { n: overdue.length })}
                </Link>
              )}
            </Card>
          )}

          <Card
            title="Coming up"
            icon={CalendarClock}
            action={
              <Link href="/reminders" className="text-xs font-semibold hover:underline">
                {t("All")}
              </Link>
            }
          >
            {upcoming.length ? (
              <TaskList items={upcoming.slice(0, 5)} onToggle={store.toggleDone} />
            ) : (
              <EmptyNote>Nothing planned for the next 7 days.</EmptyNote>
            )}
          </Card>

          <Card
            title="Recently saved"
            icon={Sparkles}
            action={
              <Link href="/archive" className="text-xs font-semibold hover:underline">
                {t("Archive")}
              </Link>
            }
          >
            {recentArchive.length ? (
              <ul className="space-y-2">
                {recentArchive.map((a) => {
                  const Icon = KIND_ICON[a.kind]!;
                  return (
                    <li key={a.id}>
                      <Link
                        href="/archive"
                        className="group flex items-center gap-3 rounded-2xl p-1.5 transition-colors hover:bg-panel"
                      >
                        <span
                          className="grid size-10 shrink-0 place-items-center rounded-xl text-white"
                          style={{ backgroundColor: categoryColor(a.category) }}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{a.title}</span>
                          <span className="block text-xs text-muted">{shortDay(a.date)}</span>
                        </span>
                        <span className="grid size-8 place-items-center rounded-full border border-line opacity-0 transition-opacity group-hover:opacity-100">
                          <ArrowUpRight className="size-4" />
                        </span>
                      </Link>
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
  );
}

/** Seven date circles (this week); the selected day is solid, days with entries get a dot. */
function WeekStrip({
  todayKey,
  dayKey,
  onPick,
  events,
  journal,
}: {
  todayKey: DateKey;
  dayKey: DateKey;
  onPick: (k: DateKey) => void;
  events: CalEvent[];
  journal: VellumicStore["journal"];
}) {
  const { t } = useT();
  const sel = fromKey(dayKey);
  const start = weekStartOf(sel);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const busy = new Set(events.map((e) => e.date));

  return (
    <div className="mb-5 flex items-center gap-1">
      <button
        type="button"
        aria-label={t("Previous week")}
        onClick={() => onPick(toKey(addDays(sel, -7)))}
        className="hidden size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink sm:grid"
      >
        ‹
      </button>
      <div className="grid flex-1 grid-cols-7 gap-1 text-center">
        {days.map((d, i) => {
          const k = toKey(d);
          const isSel = k === dayKey;
          const isToday = k === todayKey;
          return (
            <button
              key={k}
              type="button"
              onClick={() => onPick(k)}
              aria-pressed={isSel}
              aria-label={d.toLocaleDateString(currentLocale(), { dateStyle: "full" })}
              className="group flex flex-col items-center gap-1.5"
            >
              <span className="text-[11px] font-semibold text-muted">{weekdays("narrow")[i]}</span>
              <span
                className={cn(
                  "relative grid size-8 place-items-center rounded-full text-[13px] font-bold transition-colors min-[400px]:size-9 sm:size-10 sm:text-sm md:size-11",
                  isSel ? "bg-brand text-on-brand" : "bg-panel group-hover:bg-brand-soft",
                  isToday && !isSel && "ring-2 ring-inset ring-brand",
                )}
              >
                {d.getDate()}
                {(busy.has(k) || hasEntry(journal[k])) && (
                  <span className={cn("absolute bottom-1 size-1 rounded-full", isSel ? "bg-on-brand" : "bg-brand")} />
                )}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label={t("Next week")}
        onClick={() => onPick(toKey(addDays(sel, 7)))}
        className="hidden size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink sm:grid"
      >
        ›
      </button>
    </div>
  );
}

/** Hour-by-hour list for one day; events are pills with their start – end time. */
function Timeline({
  events,
  isToday,
  onToggle,
}: {
  events: CalEvent[];
  isToday: boolean;
  onToggle: (id: string) => void;
}) {
  const { t } = useT();
  const timed = events.filter((e) => e.time);
  const allDay = events.filter((e) => !e.time);
  const nowRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => zonedNow().getHours() * 60 + zonedNow().getMinutes());

  useEffect(() => {
    const id = setInterval(() => setNow(zonedNow().getHours() * 60 + zonedNow().getMinutes()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Show 06:00–22:00, widened to include any earlier/later events.
  const firstHour = Math.min(6, ...timed.map((e) => Math.floor(toMin(e.time!) / 60)));
  const lastHour = Math.max(22, ...timed.map((e) => Math.floor(toMin(endOf(e)!) / 60)));
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i);
  const nowHour = Math.floor(now / 60);

  return (
    <div>
      {allDay.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {allDay.map((e) => (
            <Pill key={e.id} e={e} onToggle={onToggle} />
          ))}
        </div>
      )}
      <ol className="relative">
        {hours.map((h) => {
          const starting = timed.filter((e) => Math.floor(toMin(e.time!) / 60) === h);
          const showNow = isToday && h === nowHour;
          return (
            <li key={h} className="relative flex min-h-12 gap-3 border-t border-dashed border-line py-1.5">
              <span className="w-12 shrink-0 pt-1 text-right text-[11px] font-medium tabular-nums text-muted">
                {fmtHour(h)}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {showNow && (
                  <div ref={nowRef} className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[var(--ev-health-ink)]">
                    <span className="size-2 rounded-full bg-[var(--ev-health)]" />
                    {t("Now")}
                    <span className="h-px flex-1 bg-[var(--ev-health)]" />
                  </div>
                )}
                {starting.map((e) => (
                  <Pill key={e.id} e={e} onToggle={onToggle} />
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      {events.length === 0 && (
        <p className="mt-2 text-center text-sm text-muted">
          {t("Nothing scheduled.")}{" "}
          <Link href="/" className="font-semibold text-ink hover:underline">
            {t("Plan something")}
          </Link>
        </p>
      )}
    </div>
  );
}

/** Rounded event pill: type badge, title, and a time-range chip on the right. */
function Pill({ e, onToggle }: { e: CalEvent; onToggle: (id: string) => void }) {
  const Icon = KIND_ICON[e.kind];
  const cat = categoryOf(e.category);
  const { t } = useT();
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2.5 rounded-full border-2 bg-surface py-1 pl-1 pr-1.5 shadow-sm transition-shadow hover:shadow-md",
        e.done && "opacity-60",
      )}
      style={{ borderColor: cat.color }}
    >
      {e.kind === "tasks" ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={!!e.done}
          aria-label={e.done ? t("Mark as not done") : t("Mark as done")}
          onClick={() => onToggle(e.id)}
          className="grid size-8 shrink-0 place-items-center rounded-full text-white"
          style={{ backgroundColor: cat.color }}
        >
          {e.done ? <Check className="size-4" strokeWidth={3} /> : <span className="size-2.5 rounded-full bg-white/90" />}
        </button>
      ) : (
        <span className="grid size-8 shrink-0 place-items-center rounded-full text-white" style={{ backgroundColor: cat.color }}>
          {Icon ? <Icon className="size-4" /> : <Sparkles className="size-4" />}
        </span>
      )}
      <span className={cn("min-w-0 flex-1 truncate text-sm font-semibold", e.done && "line-through")}>{e.title}</span>
      <EventMeta e={e} className="hidden sm:inline-flex" />
      {e.time ? (
        <span className="shrink-0 rounded-full bg-brand px-3 py-1 text-[11px] font-semibold tabular-nums text-on-brand">
          {timeRange(e)}
        </span>
      ) : (
        <span className="shrink-0 rounded-full bg-panel px-3 py-1 text-[11px] font-semibold text-muted">{t("All day")}</span>
      )}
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
            <span className="size-[18px] shrink-0 rounded-full border-2 border-faint" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}</span>
            <EventMeta e={t} />
            <span className="shrink-0 text-xs text-muted">{shortDay(t.date)}</span>
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: categoryColor(t.category) }} />
          </button>
        </li>
      ))}
    </ul>
  );
}
