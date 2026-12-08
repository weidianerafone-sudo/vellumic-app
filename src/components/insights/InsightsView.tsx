"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  Archive,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  CalendarRange,
  ChartColumn,
  CircleCheck,
  Crown,
  Flame,
  Grid3x3,
  Lightbulb,
  Minus,
  Percent,
  PieChart,
  Smile,
  Sparkles,
  Tag,
  Trophy,
  type LucideIcon,
  Repeat2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, dayOfWeek, fromKey, toKey, weekdays, type DateKey } from "@/lib/dates";
import { currentLocale, useT, type T } from "@/lib/i18n";
import { HabitsInsight } from "@/components/goals/HabitParts";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { CATEGORIES, MOODS, categoryColor, categoryOf, type CalEvent } from "@/lib/mock-data";
import { CHART_CATEGORY_ORDER, currentStreak, hasEntry, lastNDays, longestStreak, startOfWeek } from "@/lib/stats";
import { PageSkeleton } from "@/components/shell/ui";
import { SummaryPanel } from "@/components/ai/SummaryPanel";
import { useAddToJournal } from "@/components/archive/ArchiveView";

export function InsightsView() {
  const store = useVellumicData();
  if (!store) return <PageSkeleton />;
  return <InsightsScreen store={store} />;
}

const RANGES = [7, 30, 90] as const;
type RangeId = (typeof RANGES)[number];

const dayCount = (t: T, n: number) => t(n === 1 ? "{n} day" : "{n} days", { n });

const fmtDay = (k: DateKey) =>
  fromKey(k).toLocaleDateString(currentLocale(), { weekday: "short", month: "short", day: "numeric" });

type PeriodStats = { done: number; total: number; rate: number; avgMood: number; moodDays: number; journalDays: number };

function periodStats(events: CalEvent[], journal: VellumicStore["journal"], days: DateKey[]): PeriodStats {
  const set = new Set(days);
  const tasks = events.filter((e) => e.kind === "tasks" && set.has(e.date));
  const done = tasks.filter((t) => t.done).length;
  const moods = days.map((d) => journal[d]?.mood).filter((m): m is NonNullable<typeof m> => !!m);
  return {
    done,
    total: tasks.length,
    rate: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    avgMood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : 0,
    moodDays: moods.length,
    journalDays: days.filter((d) => hasEntry(journal[d])).length,
  };
}

export function InsightsScreen({ store }: { store: VellumicStore }) {
  const { todayKey, events, journal } = store;
  const [range, setRange] = useState<RangeId>(30);
  const { t } = useT();

  const days = useMemo(() => lastNDays(todayKey, range), [todayKey, range]);
  const prevDays = useMemo(() => lastNDays(toKey(addDays(fromKey(todayKey), -range)), range), [todayKey, range]);
  const inRange = useMemo(() => new Set(days), [days]);
  const now = periodStats(events, journal, days);
  const before = periodStats(events, journal, prevDays);
  const rangeEvents = useMemo(() => events.filter((e) => inRange.has(e.date)), [events, inRange]);
  const addToJournal = useAddToJournal(store);

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 md:px-8">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">{t("Insights")}</h1>
          <p className="mt-1 text-sm text-muted">
            {fmtDay(days[0])} – {fmtDay(days[days.length - 1])} · {t("compared with the {n} days before", { n: range })}
          </p>
        </div>
        <div className="flex rounded-full bg-panel p-1" role="radiogroup" aria-label={t("Time range")}>
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={range === r}
              onClick={() => setRange(r)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                range === r ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {t("{n} days", { n: r })}
            </button>
          ))}
        </div>
      </header>

      <div className="space-y-6 px-4 py-6 md:px-8">
        {/* Headline numbers with change vs the previous period */}
        <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
          <DeltaTile icon={CircleCheck} label="Tasks done" value={String(now.done)} hint={t("of {n} planned", { n: now.total })} delta={now.done - before.done} />
          <DeltaTile icon={Percent} label="Completion" value={`${now.rate}%`} hint="of tasks finished" delta={now.rate - before.rate} unit={t("pts")} />
          <DeltaTile
            icon={Smile}
            label="Average mood"
            value={now.avgMood ? `${MOODS[Math.round(now.avgMood) - 1].emoji} ${now.avgMood.toFixed(1)}` : "–"}
            hint={
              now.moodDays
                ? t(now.moodDays === 1 ? "over {n} day" : "over {n} days", { n: now.moodDays })
                : t("no moods logged")
            }
            delta={now.avgMood && before.avgMood ? Number((now.avgMood - before.avgMood).toFixed(1)) : null}
          />
          <DeltaTile
            icon={BookOpen}
            label="Journaled"
            value={String(now.journalDays)}
            hint={t("of {n} days", { n: range })}
            delta={now.journalDays - before.journalDays}
          />
        </div>

        {/* Charts: two equal columns, equal-height cards */}
        <div className="grid gap-6 xl:grid-cols-2">
          <ChartCard title="Mood" subtitle={t("Last {n} days", { n: range })} icon={Smile}>
            <MoodChart days={days} journal={journal} />
          </ChartCard>
          <ChartCard title="Tasks completed" subtitle="Per week, last 8 weeks" icon={ChartColumn}>
            <WeeklyTasks store={store} />
          </ChartCard>
          <ChartCard title="Weekly rhythm" subtitle="Items per weekday" icon={CalendarRange}>
            <WeekdayPattern events={rangeEvents} />
          </ChartCard>
          <ChartCard title="Where your time went" subtitle="By category" icon={PieChart}>
            <CategoryBars events={rangeEvents} />
          </ChartCard>
          <ChartCard title="Journaling" subtitle="Last 16 weeks" icon={Grid3x3}>
            <JournalHeatmap store={store} />
          </ChartCard>
          <ChartCard title="Highlights" subtitle={t("Last {n} days", { n: range })} icon={Crown}>
            <Highlights store={store} rangeEvents={rangeEvents} days={days} />
          </ChartCard>
          <ChartCard title="Top tags" subtitle={t("Last {n} days", { n: range })} icon={Tag}>
            <TopTags events={rangeEvents} />
          </ChartCard>
          <ChartCard title="Archive" subtitle={t("Saved in the last {n} days", { n: range })} icon={Archive}>
            <ArchiveBreakdown events={events} inRange={inRange} />
          </ChartCard>
          <div className="xl:col-span-2">
            <ChartCard title="Habits" subtitle={t("Streaks and the last {n} days", { n: range })} icon={Repeat2}>
              <HabitsInsight todayKey={todayKey} range={range} />
            </ChartCard>
          </div>
        </div>

        <SummaryPanel todayKey={todayKey} onAddToJournal={addToJournal} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------- layout pieces

function DeltaTile({
  icon: Icon,
  label,
  value,
  hint,
  delta,
  unit = "",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
  delta: number | null;
  unit?: string;
}) {
  const up = delta !== null && delta > 0;
  const down = delta !== null && delta < 0;
  const Arrow = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  const { t } = useT();
  return (
    <div className="flex flex-col rounded-3xl border border-line bg-surface p-4 shadow-[0_1px_3px_rgb(0_0_0/0.05)] md:p-5">
      <div className="mb-3 flex items-center gap-2 text-muted">
        <Icon className="size-4" />
        <span className="truncate text-xs font-semibold uppercase tracking-wider">{t(label)}</span>
      </div>
      <div className="text-[28px] font-extrabold leading-none tracking-tight tabular-nums">{value}</div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
        <span className="text-xs text-muted">{t(hint)}</span>
        {delta !== null && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
              up && "bg-[color-mix(in_oklab,var(--ev-personal)_15%,transparent)] text-[var(--ev-personal-ink)]",
              down && "bg-[color-mix(in_oklab,var(--ev-health)_15%,transparent)] text-[var(--ev-health-ink)]",
              !up && !down && "bg-panel text-muted",
            )}
            title={t("Change compared with the previous period")}
          >
            <Arrow className="size-3" />
            {up ? "+" : ""}
            {delta}
            {unit && ` ${unit}`}
          </span>
        )}
      </div>
    </div>
  );
}

function ChartCard({ title, subtitle, icon: Icon, children }: { title: string; subtitle: string; icon: LucideIcon; children: ReactNode }) {
  const { t } = useT();
  return (
    <section className="flex h-full flex-col rounded-3xl border border-line bg-surface p-5 shadow-[0_1px_3px_rgb(0_0_0/0.05)] md:p-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-xl bg-brand-soft">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold leading-tight">{t(title)}</h2>
          <p className="text-xs text-muted">{t(subtitle)}</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-center">{children}</div>
    </section>
  );
}

function EmptyChart({ children }: { children: string }) {
  const { t } = useT();
  return <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">{t(children)}</p>;
}

// ------------------------------------------------------------- tooltip

type Tip = { left: number; top: number; content: ReactNode } | null;

function ChartFrame({ tip, children }: { tip: Tip; children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      {tip && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-[0_10px_24px_-8px_rgb(0_0_0/0.35)]"
          style={{ left: tip.left, top: tip.top - 8 }}
        >
          {tip.content}
        </div>
      )}
    </div>
  );
}

/** Position a tooltip above the hovered element, inside its chart. */
function tipAt(el: HTMLElement, content: ReactNode): Tip {
  const frame = el.closest("[data-chart]") as HTMLElement | null;
  if (!frame) return null;
  const a = el.getBoundingClientRect();
  const f = frame.getBoundingClientRect();
  return { left: a.left - f.left + a.width / 2, top: a.top - f.top, content };
}

/** Vertical bar chart with a recessive grid, hover tooltips and an accessible table. */
function Bars({
  items,
  height = 160,
  highlightLast,
  caption,
}: {
  items: { key: string; value: number; label: string; tip: ReactNode }[];
  height?: number;
  highlightLast?: boolean;
  caption: string;
}) {
  const [tip, setTip] = useState<Tip>(null);
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ChartFrame tip={tip}>
      <div data-chart className="relative" style={{ height }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: `${i * 50}%` }} />
        ))}
        <span className="absolute -top-1 right-0 -translate-y-full text-[10px] tabular-nums text-muted">{max}</span>
        <div className="absolute inset-0 flex items-end gap-1.5">
          {items.map((it, i) => (
            <div
              key={it.key}
              className="group flex h-full flex-1 items-end justify-center"
              onMouseEnter={(e) => setTip(tipAt(e.currentTarget, it.tip))}
              onMouseLeave={() => setTip(null)}
            >
              <div
                className={cn(
                  "w-full max-w-10 rounded-t-[6px] transition-opacity group-hover:opacity-75",
                  highlightLast && i < items.length - 1 ? "bg-brand/45" : "bg-brand",
                )}
                style={{ height: it.value ? `${(it.value / max) * 100}%` : 3 }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex gap-1.5">
        {items.map((it) => (
          <span key={it.key} className="flex-1 text-center text-[10.5px] font-medium text-muted">
            {it.label}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {items.map((it) => (
            <tr key={it.key}>
              <th scope="row">{it.label}</th>
              <td>{it.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ChartFrame>
  );
}

// ------------------------------------------------------------- charts

function MoodChart({ days, journal }: { days: DateKey[]; journal: VellumicStore["journal"] }) {
  const [tip, setTip] = useState<Tip>(null);
  const logged = days.filter((d) => journal[d]?.mood).length;
  const { t } = useT();
  if (!logged) return <EmptyChart>No moods logged in this period yet. Pick one on the Journal or Today page.</EmptyChart>;
  return (
    <ChartFrame tip={tip}>
      <div data-chart className="flex gap-2">
        <div className="flex h-40 flex-col justify-between py-0.5 text-sm leading-none" aria-hidden>
          {[...MOODS].reverse().map((m) => (
            <span key={m.value} title={t(m.label)}>
              {m.emoji}
            </span>
          ))}
        </div>
        <div className="relative h-40 flex-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: `${i * 25}%` }} />
          ))}
          <div className={cn("absolute inset-0 flex items-end", days.length > 31 ? "gap-px" : "gap-[3px]")}>
            {days.map((d) => {
              const mood = journal[d]?.mood;
              return (
                <div
                  key={d}
                  className="group flex h-full flex-1 items-end"
                  onMouseEnter={(e) =>
                    setTip(
                      tipAt(
                        e.currentTarget,
                        <>
                          <span className="font-semibold">{fmtDay(d)}</span>
                          <br />
                          {mood ? `${MOODS[mood - 1].emoji} ${t(MOODS[mood - 1].label)}` : t("No mood logged")}
                        </>,
                      ),
                    )
                  }
                  onMouseLeave={() => setTip(null)}
                >
                  {mood ? (
                    <div className="w-full rounded-t-[4px] bg-brand transition-opacity group-hover:opacity-75" style={{ height: `${(mood / 5) * 100}%` }} />
                  ) : (
                    <div className="h-[3px] w-full rounded-full bg-line" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mt-2 flex justify-between pl-7 text-[11px] text-muted">
        <span>{fmtDay(days[0])}</span>
        <span>{t("{n} of {total} days logged", { n: logged, total: days.length })}</span>
        <span>{t("Today")}</span>
      </div>
      <table className="sr-only">
        <caption>{t("Mood per day")}</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d}>
              <th scope="row">{d}</th>
              <td>{journal[d]?.mood ? t(MOODS[journal[d]!.mood! - 1].label) : t("none")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ChartFrame>
  );
}

function WeeklyTasks({ store }: { store: VellumicStore }) {
  const { t } = useT();
  const weeks = useMemo(() => {
    const thisWeek = startOfWeek(fromKey(store.todayKey));
    return Array.from({ length: 8 }, (_, i) => {
      const start = addDays(thisWeek, (i - 7) * 7);
      const from = toKey(start);
      const to = toKey(addDays(start, 6));
      const inWeek = store.events.filter((e) => e.kind === "tasks" && e.date >= from && e.date <= to);
      return { from, done: inWeek.filter((x) => x.done).length, total: inWeek.length };
    });
  }, [store.events, store.todayKey]);

  if (!weeks.some((w) => w.total)) return <EmptyChart>No tasks in the last 8 weeks.</EmptyChart>;
  return (
    <Bars
      caption={t("Tasks completed per week")}
      highlightLast
      items={weeks.map((w, i) => ({
        key: w.from,
        value: w.done,
        label: i === weeks.length - 1 ? t("Now") : fromKey(w.from).toLocaleDateString(currentLocale(), { month: "short", day: "numeric" }),
        tip: (
          <>
            <span className="font-semibold">{t("Week of {date}", { date: fmtDay(w.from) })}</span>
            <br />
            {t("{n} done of {total}", { n: w.done, total: w.total })}
          </>
        ),
      }))}
    />
  );
}

function WeekdayPattern({ events }: { events: CalEvent[] }) {
  const { t, locale } = useT();
  const counts = weekdays("short").map((_, i) => events.filter((e) => dayOfWeek(fromKey(e.date)) === i).length);
  if (!counts.some(Boolean)) return <EmptyChart>Nothing recorded in this period.</EmptyChart>;
  const best = counts.indexOf(Math.max(...counts));
  return (
    <>
      <Bars
        caption={t("Items per weekday")}
        items={weekdays("short").map((d, i) => ({
          key: d,
          value: counts[i],
          label: d,
          tip: (
            <>
              <span className="font-semibold">{d}</span>
              <br />
              {t(counts[i] === 1 ? "{n} item" : "{n} items", { n: counts[i] })}
            </>
          ),
        }))}
      />
      <p className="mt-4 text-center text-xs text-muted">
        {t("Your busiest day is")}{" "}
        <span className="font-semibold text-ink">
          {new Date(2023, 0, 1 + best).toLocaleDateString(locale, { weekday: "long" })}
        </span>
        .
      </p>
    </>
  );
}

function CategoryBars({ events }: { events: CalEvent[] }) {
  const { t } = useT();
  const counts = CHART_CATEGORY_ORDER.map((id) => ({
    id,
    label: t(categoryOf(id).label),
    count: events.filter((e) => e.category === id).length,
  }));
  const total = counts.reduce((a, c) => a + c.count, 0);
  if (!total) return <EmptyChart>Nothing recorded in this period.</EmptyChart>;
  const max = Math.max(1, ...counts.map((c) => c.count));
  return (
    <div>
      {/* Stacked share bar, then one labelled row per category */}
      <div className="mb-5 flex h-3 overflow-hidden rounded-full bg-panel" aria-hidden>
        {counts
          .filter((c) => c.count)
          .map((c) => (
            <span key={c.id} className="h-full border-r-2 border-surface last:border-r-0" style={{ width: `${(c.count / total) * 100}%`, backgroundColor: categoryColor(c.id) }} />
          ))}
      </div>
      <ul className="space-y-3.5">
        {counts.map((c) => (
          <li key={c.id}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="flex items-center gap-2 font-semibold">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: categoryColor(c.id) }} />
                {c.label}
              </span>
              <span className="text-muted tabular-nums">
                <span className="font-semibold text-ink">{c.count}</span> · {Math.round((c.count / total) * 100)}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-panel">
              <div className="h-full rounded-full" style={{ width: `${(c.count / max) * 100}%`, backgroundColor: categoryColor(c.id), minWidth: c.count ? 6 : 0 }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const MOOD_STEP = ["", "22%", "38%", "55%", "75%", "100%"];

function JournalHeatmap({ store }: { store: VellumicStore }) {
  const [tip, setTip] = useState<Tip>(null);
  const { journal, todayKey } = store;
  const end = fromKey(todayKey);
  const start = addDays(startOfWeek(end), -15 * 7);
  const cells = Array.from({ length: 16 * 7 }, (_, i) => toKey(addDays(start, Math.floor(i / 7) * 7 + (i % 7))));
  const written = cells.filter((k) => k <= todayKey && hasEntry(journal[k])).length;
  const { t } = useT();

  return (
    <ChartFrame tip={tip}>
      <div data-chart className="flex gap-2">
        <div className="grid grid-rows-7 gap-[3px] text-[10px] leading-none text-muted" aria-hidden>
          {weekdays("narrow").map((d, i) => (
            <span key={i} className="flex h-full items-center">
              {i % 2 ? d : ""}
            </span>
          ))}
        </div>
        <div className="grid flex-1 grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}>
          {cells.map((k) => {
            const j = journal[k];
            const future = k > todayKey;
            const has = hasEntry(j);
            const bg = future ? "transparent" : has ? `color-mix(in oklab, var(--brand) ${MOOD_STEP[j?.mood ?? 2]}, var(--surface))` : "var(--panel)";
            return (
              <div
                key={k}
                className={cn("aspect-square rounded-[4px]", !future && "ring-1 ring-inset ring-line/60")}
                style={{ backgroundColor: bg }}
                onMouseEnter={(e) =>
                  !future &&
                  setTip(
                    tipAt(
                      e.currentTarget,
                      <>
                        <span className="font-semibold">{fmtDay(k)}</span>
                        <br />
                        {has ? (j?.mood ? `${MOODS[j.mood - 1].emoji} ${t(MOODS[j.mood - 1].label)}` : t("Written")) : t("No entry")}
                      </>,
                    ),
                  )
                }
                onMouseLeave={() => setTip(null)}
              />
            );
          })}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
        <span>{t(written === 1 ? "{n} day written" : "{n} days written", { n: written })}</span>
        <span className="flex items-center gap-1.5">
          {t("No entry")}
          <span className="size-3 rounded-[3px] bg-panel ring-1 ring-inset ring-line/60" />
          {[1, 2, 3, 4, 5].map((m) => (
            <span
              key={m}
              className="size-3 rounded-[3px]"
              title={t(MOODS[m - 1].label)}
              style={{ backgroundColor: `color-mix(in oklab, var(--brand) ${MOOD_STEP[m]}, var(--surface))` }}
            />
          ))}
          {t("Better mood")}
        </span>
      </div>
    </ChartFrame>
  );
}

function Highlights({ store, rangeEvents, days }: { store: VellumicStore; rangeEvents: CalEvent[]; days: DateKey[] }) {
  const { journal, todayKey } = store;
  const { t } = useT();
  const doneByDay = new Map<DateKey, number>();
  for (const e of rangeEvents) if (e.kind === "tasks" && e.done) doneByDay.set(e.date, (doneByDay.get(e.date) ?? 0) + 1);
  const bestDay = [...doneByDay.entries()].sort((a, b) => b[1] - a[1])[0];

  const catCounts = CATEGORIES.map((c) => ({ c, n: rangeEvents.filter((e) => e.category === c.id).length })).sort((a, b) => b.n - a.n);
  const topCat = catCounts[0]?.n ? catCounts[0] : null;

  const happiest = days.filter((d) => journal[d]?.mood === 5).length;

  const rows: { icon: LucideIcon; label: string; value: ReactNode }[] = [
    {
      icon: Trophy,
      label: t("Most productive day"),
      value: bestDay ? `${fmtDay(bestDay[0])} · ${t("{n} done", { n: bestDay[1] })}` : "–",
    },
    {
      icon: PieChart,
      label: t("Top category"),
      value: topCat ? (
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ backgroundColor: topCat.c.color }} />
          {t(topCat.c.label)} · {topCat.n}
        </span>
      ) : (
        "–"
      ),
    },
    { icon: Flame, label: t("Current streak"), value: dayCount(t, currentStreak(journal, todayKey)) },
    { icon: Crown, label: t("Longest streak"), value: dayCount(t, longestStreak(journal)) },
    { icon: Smile, label: t("Great days"), value: happiest ? `${happiest} 😄` : "–" },
  ];

  return (
    <ul className="divide-y divide-line">
      {rows.map(({ icon: Icon, label, value }) => (
        <li key={label} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-panel">
            <Icon className="size-4" />
          </span>
          <span className="flex-1 text-sm text-muted">{label}</span>
          <span className="text-right text-sm font-semibold tabular-nums">{value}</span>
        </li>
      ))}
    </ul>
  );
}

function TopTags({ events }: { events: CalEvent[] }) {
  const counts = new Map<string, number>();
  for (const e of events) for (const tag of e.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (!top.length) return <EmptyChart>No tags used yet. Add tags when you create events or archive items.</EmptyChart>;
  const max = top[0][1];
  return (
    <ul className="space-y-3">
      {top.map(([tag, n]) => (
        <li key={tag} className="flex items-center gap-3">
          <span className="w-28 shrink-0 truncate text-sm font-semibold">#{tag}</span>
          <div className="h-2.5 flex-1 rounded-full bg-panel">
            <div className="h-full rounded-full bg-brand" style={{ width: `${(n / max) * 100}%` }} />
          </div>
          <span className="w-8 text-right text-sm tabular-nums text-muted">{n}</span>
        </li>
      ))}
    </ul>
  );
}

function ArchiveBreakdown({ events, inRange }: { events: CalEvent[]; inRange: Set<DateKey> }) {
  const types = [
    { kind: "moments", label: "Moments", icon: Sparkles },
    { kind: "projects", label: "Projects", icon: Trophy },
    { kind: "findings", label: "Findings", icon: Lightbulb },
  ] as const;
  const total = events.filter((e) => e.kind === "moments" || e.kind === "projects" || e.kind === "findings").length;
  const { t } = useT();
  return (
    <div>
      <div className="grid grid-cols-3 gap-3">
        {types.map(({ kind, label, icon: Icon }) => {
          const n = events.filter((e) => e.kind === kind && inRange.has(e.date)).length;
          return (
            <div key={kind} className="rounded-2xl bg-panel p-4 text-center">
              <Icon className="mx-auto mb-2 size-5" />
              <div className="text-2xl font-extrabold tabular-nums">{n}</div>
              <div className="text-xs font-semibold text-muted">{t(label)}</div>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-center text-xs text-muted">
        {t(total === 1 ? "{n} item in your archive in total" : "{n} items in your archive in total", { n: total })}
      </p>
    </div>
  );
}
