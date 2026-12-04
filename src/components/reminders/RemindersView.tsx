"use client";

import { timeRange } from "@/lib/time";
import Link from "next/link";
import { AlarmClock, BellRing, CalendarClock, Flame, Mail } from "lucide-react";
import { addDays, fromKey, toKey, type DateKey } from "@/lib/dates";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { categoryColor, type CalEvent } from "@/lib/mock-data";
import { currentStreak, hasEntry, isOverdue } from "@/lib/stats";
import { DeleteButton } from "@/components/dashboard/DayDetails";
import { Card, EmptyNote, PageHeader, PageSkeleton, btnPrimary } from "@/components/shell/ui";

export function RemindersView() {
  const store = useVellumicData();
  if (!store) return <PageSkeleton />;
  return <Reminders store={store} />;
}

const dayLabel = (key: DateKey, todayKey: DateKey) => {
  if (key === todayKey) return "Today";
  if (key === toKey(addDays(fromKey(todayKey), 1))) return "Tomorrow";
  return fromKey(key).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
};

function Reminders({ store }: { store: VellumicStore }) {
  const { todayKey, events, journal } = store;
  const horizon = toKey(addDays(fromKey(todayKey), 14));

  const overdue = events
    .filter((e) => isOverdue(e, todayKey))
    .sort((a, b) => a.date.localeCompare(b.date));

  const upcoming = events
    .filter((e) => e.kind === "tasks" && !e.done && e.date >= todayKey && e.date <= horizon)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"));

  const byDay = new Map<DateKey, CalEvent[]>();
  for (const e of upcoming) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);

  const streak = currentStreak(journal, todayKey);
  const wroteToday = hasEntry(journal[todayKey]);

  return (
    <div className="scroll-slim h-full overflow-y-auto">
      <PageHeader title="Reminders" subtitle="What needs your attention, and your writing streak." />

      <div className="grid gap-6 px-4 py-6 md:px-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card title={`Overdue (${overdue.length})`} icon={AlarmClock}>
            {overdue.length ? (
              <TaskRows items={overdue} store={store} showDate />
            ) : (
              <EmptyNote>Nothing overdue. Nice work!</EmptyNote>
            )}
          </Card>

          <Card title="Next 14 days" icon={CalendarClock}>
            {byDay.size ? (
              <div className="space-y-5">
                {[...byDay.entries()].map(([day, items]) => (
                  <div key={day}>
                    <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                      {dayLabel(day, todayKey)}
                    </h3>
                    <TaskRows items={items} store={store} />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyNote>No open tasks in the next two weeks.</EmptyNote>
            )}
          </Card>
        </div>

        <aside className="space-y-6">
          <Card title="Journaling streak" icon={Flame}>
            <div className="flex items-end gap-2">
              <span className="text-5xl font-extrabold leading-none">{streak}</span>
              <span className="pb-1 text-sm text-muted">{streak === 1 ? "day" : "days"} in a row</span>
            </div>
            <p className="mt-3 text-sm text-muted">
              {wroteToday
                ? "You've written today. See you tomorrow!"
                : streak
                  ? "Write today to keep your streak going."
                  : "Write a few lines today to start a streak."}
            </p>
            {!wroteToday && (
              <Link href="/journal" className={`${btnPrimary} mt-4 w-full`}>
                <BellRing className="size-4" /> Write today&apos;s entry
              </Link>
            )}
          </Card>

          <Card title="Email reminders" icon={Mail}>
            <p className="text-sm leading-relaxed text-muted">
              A daily email nudge to write is coming soon. It needs an email service (Resend) to be set up first.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function TaskRows({ items, store, showDate }: { items: CalEvent[]; store: VellumicStore; showDate?: boolean }) {
  return (
    <ul className="space-y-1">
      {items.map((t) => (
        <li key={t.id} className="group flex items-center rounded-xl hover:bg-panel">
          <button
            type="button"
            role="checkbox"
            aria-checked={!!t.done}
            onClick={() => store.toggleDone(t.id)}
            className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left"
          >
            <span className="size-5 shrink-0 rounded-full border-2 border-faint" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}</span>
            {showDate && (
              <span className="shrink-0 text-xs font-semibold text-[var(--ev-health)]">
                {fromKey(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
            )}
            {t.time && <span className="shrink-0 text-xs tabular-nums text-muted">{timeRange(t)}</span>}
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: categoryColor(t.category) }} />
          </button>
          <DeleteButton label={t.title} onClick={() => store.deleteEvent(t.id)} />
        </li>
      ))}
    </ul>
  );
}
