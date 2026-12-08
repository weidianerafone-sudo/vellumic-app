"use client";

/** Habit pieces shared by the Habits & Goals page, Today and Insights. */
import Link from "next/link";
import { Check, Flame, Repeat2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, fromKey, toKey, type DateKey } from "@/lib/dates";
import { weekStart as currentWeekStart } from "@/lib/cal-prefs";
import { bestStreak, doneInLast, gridWeeks, habitStreak, ticksOn, type Habit, type HabitChecks } from "@/lib/habits";
import { useGoals } from "@/lib/goals-store";
import { useT } from "@/lib/i18n";
import { Card } from "@/components/shell/ui";

export const CAT_SOLID: Record<Habit["category"], string> = {
  work: "var(--ev-work-solid)",
  personal: "var(--ev-personal-solid)",
  study: "var(--ev-study-solid)",
  health: "var(--ev-health-solid)",
};

const shift = (k: DateKey, n: number) => toKey(addDays(fromKey(k), n));

/** Round tick button for one habit on one day. */
export function TickButton({
  habit,
  date,
  on,
  onToggle,
  size = "md",
  label,
}: {
  habit: Habit;
  date: DateKey;
  on: boolean;
  onToggle: (habitId: string, date: DateKey) => void;
  size?: "sm" | "md";
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={() => onToggle(habit.id, date)}
      style={on ? { background: CAT_SOLID[habit.category] } : undefined}
      className={cn(
        "grid shrink-0 place-items-center rounded-full transition-all active:scale-90",
        size === "sm" ? "size-8" : "size-10",
        on ? "text-white shadow-[0_4px_12px_-4px_rgb(0_0_0/0.45)]" : "bg-panel text-transparent ring-1 ring-line hover:ring-faint",
      )}
    >
      <Check className={size === "sm" ? "size-4" : "size-5"} strokeWidth={3} aria-hidden />
    </button>
  );
}

/** Small "🔥 5" badge. */
export function StreakBadge({ n }: { n: number }) {
  const { t } = useT();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
        n > 0 ? "bg-[var(--ev-health-solid)]/12 text-[var(--ev-health-ink)]" : "bg-panel text-muted",
      )}
      title={t(n === 1 ? "{n} day in a row" : "{n} days in a row", { n })}
    >
      <Flame className="size-3" aria-hidden />
      {n}
      <span className="sr-only">{t(n === 1 ? "{n} day in a row" : "{n} days in a row", { n })}</span>
    </span>
  );
}

/**
 * Streak grid: one column per week, one square per day.
 * For one habit a square is on/off; for several it gets darker the more habits were ticked.
 */
export function HabitGrid({
  habits,
  checks,
  todayKey,
  weeks = 17,
  weekStart = currentWeekStart(),
}: {
  habits: Habit[];
  checks: HabitChecks;
  todayKey: DateKey;
  weeks?: number;
  weekStart?: 0 | 1;
}) {
  const { t, locale } = useT();
  const cols = gridWeeks(todayKey, weeks, weekStart);
  const total = habits.length || 1;
  const single = habits.length === 1 ? habits[0] : null;
  const dayNames = cols[0].map((k, i) =>
    fromKey(k ?? shift(cols[0][0]!, i)).toLocaleDateString(locale, { weekday: "narrow" }),
  );
  const level = (k: DateKey) => {
    const n = ticksOn(habits, checks, k);
    if (!n) return 0;
    return Math.max(1, Math.ceil((n / total) * 4));
  };
  const fill = ["", "opacity-30", "opacity-55", "opacity-80", "opacity-100"];
  const days = cols.flat().filter(Boolean) as DateKey[];
  const active = days.filter((k) => level(k) > 0).length;

  return (
    <div>
      <div
        data-scroll-x
        className="scroll-slim -mx-1 overflow-x-auto px-1 pb-1"
        role="img"
        aria-label={t("{n} of the last {m} days with at least one habit done", { n: active, m: days.length })}
      >
        <div className="flex min-w-max gap-[3px]">
          <div className="mr-1 grid grid-rows-7 gap-[3px] text-[9px] font-semibold leading-none text-muted" aria-hidden>
            {dayNames.map((d, i) => (
              <span key={i} className="grid h-3 place-items-center sm:h-3.5">
                {i % 2 === 0 ? d : ""}
              </span>
            ))}
          </div>
          {cols.map((col, w) => (
            <div key={w} className="grid grid-rows-7 gap-[3px]">
              {col.map((k, d) => {
                if (!k) return <span key={d} className="size-3 sm:size-3.5" />;
                const lv = level(k);
                const label = `${fromKey(k).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })} · ${ticksOn(habits, checks, k)}/${habits.length}`;
                return (
                  <span key={d} title={label} className={cn("relative size-3 overflow-hidden rounded-[3px] bg-panel ring-1 ring-inset ring-line sm:size-3.5", k === todayKey && "ring-2 ring-ink/40")}>
                    {lv > 0 && (
                      <span
                        className={cn("absolute inset-0", fill[lv])}
                        style={{ background: single ? CAT_SOLID[single.category] : "var(--brand)" }}
                      />
                    )}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      {!single && (
        <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-muted" aria-hidden>
          {t("Less")}
          {[0, 1, 2, 3, 4].map((lv) => (
            <span key={lv} className="relative size-2.5 overflow-hidden rounded-[2px] bg-panel ring-1 ring-inset ring-line">
              {lv > 0 && <span className={cn("absolute inset-0 bg-brand", fill[lv])} />}
            </span>
          ))}
          {t("More")}
        </div>
      )}
    </div>
  );
}

/** Today page: tick today's habits. Hidden until the user has a habit. */
export function HabitsTodayCard({ todayKey }: { todayKey: DateKey }) {
  const { t } = useT();
  const goals = useGoals();
  const habits = goals?.habits.filter((h) => !h.archived) ?? [];
  if (!goals || !habits.length) return null;
  const done = ticksOn(habits, goals.checks, todayKey);
  return (
    <Card
      title={t("Habits")}
      icon={Repeat2}
      action={
        <Link href="/goals" className="text-xs font-semibold text-muted hover:text-ink">
          {t("{n}/{m} done", { n: done, m: habits.length })}
        </Link>
      }
    >
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
        {habits.map((h) => {
          const on = !!goals.checks[h.id]?.has(todayKey);
          return (
            <li key={h.id} className="flex items-center gap-3 rounded-2xl bg-panel px-3 py-2">
              <span className="grid size-8 shrink-0 place-items-center text-lg" aria-hidden>
                {h.emoji || "•"}
              </span>
              <span className={cn("min-w-0 flex-1 truncate text-sm font-semibold", on && "text-muted line-through decoration-2")}>{h.name}</span>
              <StreakBadge n={habitStreak(goals.checks[h.id], todayKey)} />
              <TickButton habit={h} date={todayKey} on={on} onToggle={goals.toggleCheck} size="sm" label={on ? t("Mark “{title}” as not done", { title: h.name }) : t("Mark “{title}” as done", { title: h.name })} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Insights page: streak grid plus each habit's streaks and how often it was done in the chosen range. */
export function HabitsInsight({ todayKey, range }: { todayKey: DateKey; range: number }) {
  const { t } = useT();
  const goals = useGoals();
  const habits = goals?.habits.filter((h) => !h.archived) ?? [];
  if (!goals) return null;
  if (!habits.length)
    return (
      <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
        {t("No habits yet.")}{" "}
        <Link href="/goals" className="font-semibold text-ink underline underline-offset-2">
          {t("Add your first habit")}
        </Link>
      </p>
    );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start">
      <HabitGrid habits={habits} checks={goals.checks} todayKey={todayKey} weeks={17} />
      <ul className="space-y-2">
        {habits.map((h) => {
          const set = goals.checks[h.id];
          const done = doneInLast(set, todayKey, range);
          const pct = Math.round((done / range) * 100);
          return (
            <li key={h.id} className="rounded-2xl bg-panel px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span aria-hidden>{h.emoji || "•"}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{h.name}</span>
                <StreakBadge n={habitStreak(set, todayKey)} />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface" aria-hidden>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: CAT_SOLID[h.category] }} />
                </div>
                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-muted">
                  {t("{n} of {m} days", { n: done, m: range })} · {t("Best {n}", { n: bestStreak(set) })}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
