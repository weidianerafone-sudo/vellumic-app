"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  AlarmClock,
  BellRing,
  CalendarClock,
  CalendarPlus,
  Check,
  CircleCheck,
  Flame,
  MoveRight,
  PenLine,
  Plus,
  RotateCcw,
  Sun,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { AlertsCard } from "@/components/alerts/AlertsCard";
import { addDays, fromKey, toKey, type DateKey } from "@/lib/dates";
import { currentLocale, useT, type T } from "@/lib/i18n";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { CATEGORIES, categoryColor, categoryOf, type CalEvent, type CategoryId } from "@/lib/mock-data";
import { currentStreak, hasEntry, lastNDays } from "@/lib/stats";
import { endOf, fromMin, timeRange, toMin } from "@/lib/time";
import { zonedNow } from "@/lib/cal-prefs";
import {
  askNotificationPermission,
  notificationPermission,
  saveReminders,
  showNotification,
  useReminderSettings,
  type NotifyPermission,
} from "@/lib/reminders";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { Card, PageSkeleton } from "@/components/shell/ui";
import { EventMeta } from "@/components/ui/event-meta";
import { PushReminders } from "./PushReminders";

export function RemindersView() {
  const store = useVellumicData();
  if (!store) return <PageSkeleton />;
  return <RemindersScreen store={store} />;
}

const DAY_MS = 86_400_000;
const daysBetween = (a: DateKey, b: DateKey) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / DAY_MS);

function relativeDay(key: DateKey, todayKey: DateKey, t: T) {
  const d = daysBetween(todayKey, key);
  if (d === 0) return t("Today");
  if (d === 1) return t("Tomorrow");
  if (d === -1) return t("Yesterday");
  if (d < 0) return t("{n} days ago", { n: -d });
  if (d < 7) return fromKey(key).toLocaleDateString(currentLocale(), { weekday: "long" });
  return t("In {n} days", { n: d });
}

/** "in 2h 15m", "now", "ended" for a task today. */
function relativeTime(e: CalEvent, nowMin: number, t: T) {
  if (!e.time) return t("Any time");
  const start = toMin(e.time);
  const end = toMin(endOf(e)!);
  if (nowMin >= start && nowMin < end) return t("Happening now");
  if (nowMin >= end) return t("Time passed");
  const diff = start - nowMin;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return t("In {time}", { time: `${h ? `${h}h ` : ""}${m ? `${m}m` : ""}`.trim() });
}

function minutesNow() {
  const d = zonedNow();
  return d.getHours() * 60 + d.getMinutes();
}

export function RemindersScreen({ store }: { store: VellumicStore }) {
  const { todayKey, events, journal } = store;
  const { t } = useT();
  const [nowMin, setNowMin] = useState(minutesNow);
  // Keep "In 2h 15m" / "Happening now" fresh while the page stays open.
  useEffect(() => {
    const id = window.setInterval(() => setNowMin(minutesNow()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const tomorrowKey = toKey(addDays(fromKey(todayKey), 1));
  const horizon = toKey(addDays(fromKey(todayKey), 14));
  const weekEnd = toKey(addDays(fromKey(todayKey), 7));

  const tasks = useMemo(() => events.filter((e) => e.kind === "tasks"), [events]);
  const byTime = (a: CalEvent, b: CalEvent) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99");

  const overdue = tasks.filter((x) => !x.done && x.date < todayKey).sort(byTime);
  const today = tasks.filter((x) => !x.done && x.date === todayKey).sort(byTime);
  const upcoming = tasks.filter((x) => !x.done && x.date > todayKey && x.date <= horizon).sort(byTime);
  const thisWeek = tasks.filter((x) => !x.done && x.date > todayKey && x.date <= weekEnd).length;
  const recentDone = tasks
    .filter((x) => x.done && x.date <= todayKey && x.date >= toKey(addDays(fromKey(todayKey), -7)))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const upcomingByDay = useMemo(() => {
    const map = new Map<DateKey, CalEvent[]>();
    for (const x of upcoming) map.set(x.date, [...(map.get(x.date) ?? []), x]);
    return [...map.entries()];
  }, [upcoming]);

  const streak = currentStreak(journal, todayKey);
  const moveTo = (id: string, date: DateKey) => store.updateEvent(id, { date });

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 md:px-8">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">{t("Reminders")}</h1>
          <p className="mt-1 text-sm text-muted">
            {overdue.length + today.length + thisWeek === 0
              ? t("You're all caught up.")
              : [
                  overdue.length && t("{n} overdue", { n: overdue.length }),
                  today.length && t("{n} today", { n: today.length }),
                  thisWeek && t("{n} this week", { n: thisWeek }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
          </p>
        </div>
        <Link href="/" className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold hover:bg-panel">
          <CalendarClock className="size-4" /> {t("Open calendar")}
        </Link>
      </header>

      <div className="grid gap-6 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* ---------------- left ---------------- */}
        <div className="min-w-0 space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile icon={AlarmClock} label={t("Overdue")} value={overdue.length} tone={overdue.length ? "alert" : undefined} />
            <Tile icon={Sun} label={t("Today")} value={today.length} />
            <Tile icon={CalendarClock} label={t("Next 7 days")} value={thisWeek} />
            <Tile icon={Flame} label={t("Streak")} value={streak} suffix={streak === 1 ? t("day") : t("days")} />
          </div>

          <QuickAdd todayKey={todayKey} onAdd={(date, input) => store.addEvent(date, input)} />

          <AlertsCard todayKey={todayKey} />

          {overdue.length > 0 && (
            <Section icon={AlarmClock} title={t("Overdue")} count={overdue.length} tone="alert">
              {overdue.map((x) => (
                <Row key={x.id} t={x} store={store} meta={<span className="font-semibold text-[var(--ev-health-ink)]">{relativeDay(x.date, todayKey, t)}</span>}>
                  <ActionButton onClick={() => moveTo(x.id, todayKey)} label={t("Move to today")} icon={MoveRight}>
                    {t("Today")}
                  </ActionButton>
                </Row>
              ))}
            </Section>
          )}

          <Section icon={Sun} title={t("Today")} count={today.length}>
            {today.length ? (
              today.map((x) => (
                <Row
                  key={x.id}
                  t={x}
                  store={store}
                  meta={
                    <span className={cn(relativeTime(x, nowMin, t) === t("Happening now") && "font-semibold text-ink")}>
                      {relativeTime(x, nowMin, t)}
                    </span>
                  }
                >
                  <ActionButton onClick={() => moveTo(x.id, tomorrowKey)} label={t("Snooze to tomorrow")} icon={RotateCcw}>
                    {t("Tomorrow")}
                  </ActionButton>
                </Row>
              ))
            ) : (
              <Empty>{t("Nothing left for today. Enjoy it ✨")}</Empty>
            )}
          </Section>

          <Section icon={CalendarClock} title={t("Next 14 days")} count={upcoming.length}>
            {upcomingByDay.length ? (
              <div className="space-y-4">
                {upcomingByDay.map(([day, list]) => (
                  <div key={day}>
                    <p className="mb-1 px-1 text-xs font-bold uppercase tracking-wider text-muted">
                      {relativeDay(day, todayKey, t)} ·{" "}
                      {fromKey(day).toLocaleDateString(currentLocale(), { month: "short", day: "numeric" })}
                    </p>
                    {list.map((x) => (
                      <Row key={x.id} t={x} store={store}>
                        <ActionButton onClick={() => moveTo(x.id, toKey(addDays(fromKey(x.date), 1)))} label={t("Push one day")} icon={RotateCcw}>
                          {t("+1 day")}
                        </ActionButton>
                      </Row>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <Empty>{t("No open tasks in the next two weeks.")}</Empty>
            )}
          </Section>

          {recentDone.length > 0 && (
            <Section icon={CircleCheck} title={t("Done this week")} count={recentDone.length}>
              {recentDone.map((x) => (
                <Row key={x.id} t={x} store={store} meta={relativeDay(x.date, todayKey, t)} />
              ))}
            </Section>
          )}
        </div>

        {/* ---------------- right ---------------- */}
        <aside className="min-w-0 space-y-6">
          <StreakCard journal={journal} todayKey={todayKey} streak={streak} />
          <BrowserReminders />
          <Card title={t("Reminders on your phone")} icon={CalendarPlus}>
            <p className="text-sm leading-relaxed text-muted">
              {t("Want reminders even when Vellumic is closed? Export your tasks to Google Calendar and let your phone remind you.")}
            </p>
            <Link
              href="/settings#connections"
              className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-line text-sm font-semibold hover:bg-panel"
            >
              {t("Export to Google Calendar")} <MoveRight className="size-4" />
            </Link>
          </Card>
        </aside>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function Tile({
  icon: Icon,
  label,
  value,
  suffix,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  suffix?: string;
  tone?: "alert";
}) {
  return (
    <div
      className={cn(
        "rounded-3xl border p-4",
        tone === "alert" ? "border-transparent bg-[var(--ev-health-solid)] text-white" : "border-line bg-surface",
      )}
    >
      <div className={cn("mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider", tone ? "text-white/85" : "text-muted")}>
        <Icon className="size-4" /> {label}
      </div>
      <div className="text-[28px] font-extrabold leading-none">
        {value}
        {suffix && <span className={cn("ml-1 text-sm font-semibold", tone ? "text-white/85" : "text-muted")}>{suffix}</span>}
      </div>
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  count,
  tone,
  children,
}: {
  icon: LucideIcon;
  title: string;
  count: number;
  tone?: "alert";
  children: ReactNode;
}) {
  return (
    <section className={cn("rounded-3xl border bg-surface p-4 md:p-5", tone === "alert" ? "border-[color-mix(in_oklab,var(--ev-health)_40%,transparent)]" : "border-line")}>
      <div className="mb-3 flex items-center gap-2.5 px-1">
        <span
          className={cn(
            "grid size-8 place-items-center rounded-lg",
            tone === "alert" ? "bg-[var(--ev-health-solid)] text-white" : "bg-brand-soft",
          )}
        >
          <Icon className="size-4" />
        </span>
        <h2 className="flex-1 text-[15px] font-bold">{title}</h2>
        <span className="rounded-full bg-panel px-2.5 py-0.5 text-xs font-semibold text-muted">{count}</span>
      </div>
      <div className="space-y-1">{children}</div>
    </section>
  );
}

function Row({ t: task, store, meta, children }: { t: CalEvent; store: VellumicStore; meta?: ReactNode; children?: ReactNode }) {
  const { t } = useT();
  const cat = categoryOf(task.category);
  return (
    <div className="group flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-panel">
      <button
        type="button"
        role="checkbox"
        aria-checked={!!task.done}
        aria-label={task.done ? t("Mark as not done") : t("Mark as done")}
        onClick={() => store.toggleDone(task.id)}
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors",
          task.done ? "border-transparent text-white" : "border-faint hover:border-ink",
        )}
        style={task.done ? { backgroundColor: cat.color } : undefined}
      >
        {task.done && <Check className="size-3.5" strokeWidth={3.5} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-semibold", task.done && "text-muted line-through")}>{task.title}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full" style={{ backgroundColor: cat.color }} /> {t(cat.label)}
          </span>
          {task.time && <span className="tabular-nums">{timeRange(task)}</span>}
          {meta && <span>· {meta}</span>}
          <EventMeta e={task} />
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
        {children}
        <button
          type="button"
          onClick={() => store.deleteEvent(task.id)}
          aria-label={t("Delete “{name}”", { name: task.title })}
          className="grid size-8 place-items-center rounded-full text-muted hover:bg-line hover:text-[var(--ev-health-ink)]"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}

function ActionButton({
  onClick,
  label,
  icon: Icon,
  children,
}: {
  onClick: () => void;
  label: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold hover:bg-brand hover:text-on-brand"
    >
      <Icon className="size-3.5" /> {children}
    </button>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

/** Add a task with a date and time in one line. */
function QuickAdd({
  todayKey,
  onAdd,
}: {
  todayKey: DateKey;
  onAdd: (date: DateKey, t: { title: string; kind: "tasks"; category: CategoryId; time?: string; endTime?: string }) => void;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState<DateKey>(todayKey);
  const [time, setTime] = useState("");
  const [category, setCategory] = useState<CategoryId>("work");
  const [added, setAdded] = useState<string | null>(null);
  const { t } = useT();

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = title.trim();
    if (!text) return;
    onAdd(date, {
      title: text,
      kind: "tasks",
      category,
      ...(time ? { time, endTime: fromMin(Math.min(toMin(time) + 30, 23 * 60 + 59)) } : {}),
    });
    setTitle("");
    setAdded(text);
    setTimeout(() => setAdded(null), 2500);
  }

  return (
    <form onSubmit={submit} className="rounded-3xl border border-line bg-panel p-4 md:p-5">
      <div className="mb-3 flex items-center gap-2">
        <CalendarPlus className="size-4" />
        <h2 className="text-[15px] font-bold">{t("Add a reminder")}</h2>
        {added && <span className="ml-auto text-xs font-semibold animate-in fade-in">{t("Added “{title}”", { title: added })} ✓</span>}
      </div>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={300}
        placeholder={t("Remind me to…")}
        aria-label={t("Reminder title")}
        className="h-11 w-full rounded-xl border border-line bg-surface px-4 text-sm outline-none focus:border-brand"
      />
      <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <DatePicker value={date} onChange={setDate} todayKey={todayKey} />
        <TimePicker value={time} onChange={setTime} placeholder={t("Any time")} clearLabel={t("Any time")} />
        <Button type="submit" disabled={!title.trim()} className="h-10">
          <Plus className="size-4" /> {t("Add")}
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
              category === c.id ? "border-transparent bg-brand text-on-brand" : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: categoryColor(c.id) }} />
            {t(c.label)}
          </button>
        ))}
      </div>
    </form>
  );
}

function StreakCard({ journal, todayKey, streak }: { journal: VellumicStore["journal"]; todayKey: DateKey; streak: number }) {
  const days = lastNDays(todayKey, 7);
  const wroteToday = hasEntry(journal[todayKey]);
  const { t } = useT();
  return (
    <Card title={t("Journaling streak")} icon={Flame}>
      <div className="flex items-end gap-2">
        <span className="text-5xl font-extrabold leading-none">{streak}</span>
        <span className="pb-1 text-sm text-muted">{streak === 1 ? t("day in a row") : t("days in a row")}</span>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
        {days.map((k) => {
          const done = hasEntry(journal[k]);
          return (
            <div key={k} className="space-y-1">
              <div
                className={cn(
                  "mx-auto grid size-9 place-items-center rounded-full text-xs font-bold",
                  done ? "bg-brand text-on-brand" : "bg-panel text-muted",
                  k === todayKey && !done && "ring-2 ring-inset ring-brand",
                )}
                title={done ? t("Written") : t("No entry")}
              >
                {done ? <Check className="size-4" strokeWidth={3} /> : fromKey(k).getDate()}
              </div>
              <div className="text-[10px] font-semibold text-muted">
                {fromKey(k).toLocaleDateString(currentLocale(), { weekday: "narrow" })}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-muted">
        {wroteToday
          ? t("You've written today. See you tomorrow!")
          : streak
            ? t("Write today to keep your streak going.")
            : t("Write a few lines today to start a streak.")}
      </p>
      {!wroteToday && (
        <Link href="/journal" className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-on-brand hover:bg-brand-strong">
          <PenLine className="size-4" /> {t("Write today's entry")}
        </Link>
      )}
    </Card>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-brand" : "bg-line")}
    >
      <span
        className={cn(
          "absolute left-0 top-0.5 size-5 rounded-full bg-surface shadow transition-transform",
          checked ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

/** Browser notification settings (saved on this device). */
function BrowserReminders() {
  const settings = useReminderSettings();
  const [permission, setPermission] = useState<NotifyPermission>(() => notificationPermission());
  const [tested, setTested] = useState(false);
  const { t } = useT();

  async function enable(patch: Partial<typeof settings>) {
    let p = permission;
    if ((patch.journal || patch.tasks) && p === "default") {
      p = await askNotificationPermission();
      setPermission(p);
    }
    saveReminders(patch);
  }

  const blocked = permission === "denied";
  const unsupported = permission === "unsupported";

  return (
    <Card title={t("Browser notifications")} icon={BellRing}>
      <p className="mb-4 text-sm text-muted">{t("Pop-up reminders on this device: while Vellumic is open, and also when it is closed if you turn that on below.")}</p>

      {unsupported ? (
        <p className="rounded-2xl bg-panel p-3 text-sm">{t("This browser doesn't support notifications.")}</p>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t("Daily journal nudge")}</p>
              <p className="text-xs text-muted">{t("Only if you haven't written yet that day.")}</p>
            </div>
            <Switch checked={settings.journal} label={t("Daily journal nudge")} onChange={(v) => enable({ journal: v })} />
          </div>
          {settings.journal && (
            <div className="flex items-center gap-2 pl-0.5">
              <span className="text-xs font-semibold text-muted">{t("At")}</span>
              <div className="w-36">
                <TimePicker value={settings.journalTime} onChange={(v) => v && saveReminders({ journalTime: v })} step={30} />
              </div>
            </div>
          )}

          <div className="flex items-start gap-3 border-t border-line pt-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t("Before timed tasks")}</p>
              <p className="text-xs text-muted">{t("A heads-up before tasks that have a start time.")}</p>
            </div>
            <Switch checked={settings.tasks} label={t("Before timed tasks")} onChange={(v) => enable({ tasks: v })} />
          </div>
          {settings.tasks && (
            <div className="flex flex-wrap items-center gap-1.5 pl-0.5">
              {[5, 10, 15, 30].map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={settings.taskLead === m}
                  onClick={() => saveReminders({ taskLead: m })}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-semibold",
                    settings.taskLead === m ? "border-transparent bg-brand text-on-brand" : "border-line text-muted hover:text-ink",
                  )}
                >
                  {t("{n} min", { n: m })}
                </button>
              ))}
            </div>
          )}

          {blocked && (
            <p className="rounded-2xl bg-[color-mix(in_oklab,var(--ev-health)_12%,transparent)] p-3 text-xs font-medium text-[var(--ev-health-ink)]">
              {t("Notifications are blocked for this site. Allow them in your browser's site settings, then reload.")}
            </p>
          )}

          {permission === "granted" && (settings.journal || settings.tasks) && (
            <button
              type="button"
              onClick={() => setTested(showNotification(t("Vellumic reminders are on 🔔"), t("This is how your reminders will look."), "vellumic-test"))}
              className="text-xs font-semibold underline-offset-2 hover:underline"
            >
              {tested ? t("Test sent ✓") : t("Send a test notification")}
            </button>
          )}

          <PushReminders Switch={Switch} />
        </div>
      )}
    </Card>
  );
}
