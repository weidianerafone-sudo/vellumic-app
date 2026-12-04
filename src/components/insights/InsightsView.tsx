"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  Archive,
  CalendarRange,
  ChartColumn,
  CircleCheck,
  Grid3x3,
  Percent,
  PieChart,
  Smile,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, fromKey, toKey, type DateKey } from "@/lib/dates";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { CATEGORIES, MOODS, categoryColor } from "@/lib/mock-data";
import { CHART_CATEGORY_ORDER, lastNDays, startOfWeek } from "@/lib/stats";
import { Card, PageHeader, PageSkeleton, StatTile } from "@/components/shell/ui";
import { SummaryPanel } from "@/components/archive/ArchiveView";

export function InsightsView() {
  const store = useVellumicData();
  if (!store) return <PageSkeleton />;
  return <Insights store={store} />;
}

const fmtDay = (k: DateKey) =>
  fromKey(k).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

type RangeId = 30 | 90;

function Insights({ store }: { store: VellumicStore }) {
  const { todayKey, events, journal } = store;
  const [range, setRange] = useState<RangeId>(30);

  const days = useMemo(() => lastNDays(todayKey, range), [todayKey, range]);
  const inRange = useMemo(() => new Set(days), [days]);

  const tasks = events.filter((e) => e.kind === "tasks" && inRange.has(e.date));
  const done = tasks.filter((t) => t.done).length;
  const rate = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const moods = days.map((d) => journal[d]?.mood).filter((m): m is NonNullable<typeof m> => !!m);
  const avgMood = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : 0;
  const archiveCount = events.filter((e) => e.kind === "moments" || e.kind === "projects" || e.kind === "findings").length;

  return (
    <div className="scroll-slim h-full overflow-y-auto">
      <PageHeader
        title="Insights"
        subtitle="Patterns from your calendar, journal and archive."
        actions={
          <div className="flex rounded-full bg-panel p-1" role="radiogroup" aria-label="Time range">
            {([30, 90] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={range === r}
                onClick={() => setRange(r)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  range === r ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                Last {r} days
              </button>
            ))}
          </div>
        }
      />

      <div className="space-y-6 px-4 py-6 md:px-8">
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          <StatTile icon={CircleCheck} label="Tasks done" value={done} hint={`of ${tasks.length} in ${range} days`} />
          <StatTile icon={Percent} label="Completion" value={`${rate}%`} hint="tasks finished" />
          <StatTile
            icon={Smile}
            label="Average mood"
            value={avgMood ? MOODS[Math.round(avgMood) - 1].emoji : <span className="text-muted">–</span>}
            hint={avgMood ? `${avgMood.toFixed(1)} / 5 over ${moods.length} days` : "no moods logged yet"}
          />
          <StatTile icon={Archive} label="Archive" value={archiveCount} hint="moments, projects & findings" />
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <Card title={`Mood, last ${range} days`} icon={Smile}>
            <MoodChart days={days} journal={journal} />
          </Card>
          <Card title="Tasks completed per week" icon={ChartColumn}>
            <WeeklyTasks store={store} />
          </Card>
          <Card title={`Where your time went, last ${range} days`} icon={PieChart}>
            <CategoryBars store={store} inRange={inRange} />
          </Card>
          <Card title="Journaling, last 16 weeks" icon={Grid3x3}>
            <JournalHeatmap store={store} />
          </Card>
        </div>

        <SummaryPanel todayKey={todayKey} />
      </div>
    </div>
  );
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
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-[0_10px_24px_-8px_rgb(17_24_39/0.35)]"
          style={{ left: tip.left, top: tip.top - 8 }}
        >
          {tip.content}
        </div>
      )}
    </div>
  );
}

/** Position a tooltip above the hovered element, inside its chart. */
function tipAt(el: HTMLElement | SVGElement, content: ReactNode): Tip {
  const frame = el.closest("[data-chart]") as HTMLElement | null;
  if (!frame) return null;
  const a = el.getBoundingClientRect();
  const f = frame.getBoundingClientRect();
  return { left: a.left - f.left + a.width / 2, top: a.top - f.top, content };
}

// ------------------------------------------------------------- mood

function MoodChart({ days, journal }: { days: DateKey[]; journal: VellumicStore["journal"] }) {
  const [tip, setTip] = useState<Tip>(null);
  const logged = days.filter((d) => journal[d]?.mood).length;
  return (
    <ChartFrame tip={tip}>
      <div data-chart className="flex gap-2">
        {/* y axis: the five moods */}
        <div className="flex h-40 flex-col justify-between py-0.5 text-sm leading-none" aria-hidden>
          {[...MOODS].reverse().map((m) => (
            <span key={m.value} title={m.label}>
              {m.emoji}
            </span>
          ))}
        </div>
        <div className="relative h-40 flex-1">
          {/* recessive grid */}
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: `${i * 25}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]">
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
                          {mood ? `${MOODS[mood - 1].emoji} ${MOODS[mood - 1].label}` : "No mood logged"}
                        </>,
                      ),
                    )
                  }
                  onMouseLeave={() => setTip(null)}
                >
                  {mood ? (
                    <div
                      className="w-full rounded-t-[4px] bg-brand transition-opacity group-hover:opacity-80"
                      style={{ height: `${(mood / 5) * 100}%` }}
                    />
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
        <span>{logged} of {days.length} days logged</span>
        <span>Today</span>
      </div>
      <table className="sr-only">
        <caption>Mood per day</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d}>
              <th scope="row">{d}</th>
              <td>{journal[d]?.mood ? MOODS[journal[d]!.mood! - 1].label : "none"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ChartFrame>
  );
}

// ------------------------------------------------------------- weekly tasks

function WeeklyTasks({ store }: { store: VellumicStore }) {
  const [tip, setTip] = useState<Tip>(null);
  const weeks = useMemo(() => {
    const thisWeek = startOfWeek(fromKey(store.todayKey));
    return Array.from({ length: 8 }, (_, i) => {
      const start = addDays(thisWeek, (i - 7) * 7);
      const from = toKey(start);
      const to = toKey(addDays(start, 6));
      const inWeek = store.events.filter((e) => e.kind === "tasks" && e.date >= from && e.date <= to);
      return { from, done: inWeek.filter((t) => t.done).length, total: inWeek.length };
    });
  }, [store.events, store.todayKey]);
  const max = Math.max(1, ...weeks.map((w) => w.done));
  const latest = weeks[weeks.length - 1];

  return (
    <ChartFrame tip={tip}>
      <div data-chart className="relative h-40">
        {[0, 1, 2].map((i) => (
          <div key={i} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: `${i * 50}%` }} />
        ))}
        <span className="absolute -top-0.5 right-0 text-[10px] text-muted">{max}</span>
        <div className="absolute inset-0 flex items-end gap-[2px] px-1">
          {weeks.map((w, i) => (
            <div
              key={w.from}
              className="group flex h-full flex-1 items-end justify-center px-[12%]"
              onMouseEnter={(e) =>
                setTip(
                  tipAt(
                    e.currentTarget,
                    <>
                      <span className="font-semibold">Week of {fmtDay(w.from)}</span>
                      <br />
                      {w.done} done of {w.total}
                    </>,
                  ),
                )
              }
              onMouseLeave={() => setTip(null)}
            >
              <div
                className={cn(
                  "w-full rounded-t-[4px] transition-opacity group-hover:opacity-80",
                  i === weeks.length - 1 ? "bg-brand" : "bg-brand/55",
                )}
                style={{ height: w.done ? `${(w.done / max) * 100}%` : 3 }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted">
        <span>8 weeks ago</span>
        <span>
          This week: <span className="font-semibold text-ink">{latest.done}</span> done
        </span>
      </div>
      <table className="sr-only">
        <caption>Tasks completed per week</caption>
        <tbody>
          {weeks.map((w) => (
            <tr key={w.from}>
              <th scope="row">Week of {w.from}</th>
              <td>{w.done} of {w.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ChartFrame>
  );
}

// ------------------------------------------------------------- categories

function CategoryBars({ store, inRange }: { store: VellumicStore; inRange: Set<DateKey> }) {
  const counts = CHART_CATEGORY_ORDER.map((id) => ({
    id,
    label: CATEGORIES.find((c) => c.id === id)!.label,
    count: store.events.filter((e) => e.category === id && inRange.has(e.date)).length,
  }));
  const max = Math.max(1, ...counts.map((c) => c.count));
  const total = counts.reduce((a, c) => a + c.count, 0);

  return (
    <div>
      <ul className="space-y-3.5">
        {counts.map((c) => (
          <li key={c.id}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="flex items-center gap-2 font-semibold">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: categoryColor(c.id) }} />
                {c.label}
              </span>
              <span className="text-muted">
                <span className="font-semibold text-ink">{c.count}</span>
                {total ? ` · ${Math.round((c.count / total) * 100)}%` : ""}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-panel">
              <div
                className="h-full rounded-full"
                style={{ width: `${(c.count / max) * 100}%`, backgroundColor: categoryColor(c.id), minWidth: c.count ? 6 : 0 }}
              />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted">
        <CalendarRange className="size-3.5" /> Counts tasks, logs and archive items by category.
      </p>
    </div>
  );
}

// ------------------------------------------------------------- heatmap

const MOOD_STEP = ["", "22%", "38%", "55%", "75%", "100%"];

function JournalHeatmap({ store }: { store: VellumicStore }) {
  const [tip, setTip] = useState<Tip>(null);
  const { journal, todayKey } = store;
  const end = fromKey(todayKey);
  const start = addDays(startOfWeek(end), -15 * 7);
  const weeks = Array.from({ length: 16 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => toKey(addDays(start, w * 7 + d))),
  );

  return (
    <ChartFrame tip={tip}>
      <div data-chart className="flex gap-2">
        <div className="grid grid-rows-7 gap-[3px] text-[10px] leading-none text-muted" aria-hidden>
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
            <span key={i} className="flex h-full items-center">
              {i % 2 ? d : ""}
            </span>
          ))}
        </div>
        <div className="grid flex-1 grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}>
          {weeks.flat().map((k) => {
            const j = journal[k];
            const future = k > todayKey;
            const written = !!(j?.excerpt || j?.mood);
            const bg = future
              ? "transparent"
              : written
                ? `color-mix(in oklab, var(--brand) ${MOOD_STEP[j?.mood ?? 2]}, var(--surface))`
                : "var(--panel)";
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
                        {written ? (j?.mood ? `${MOODS[j.mood - 1].emoji} ${MOODS[j.mood - 1].label}` : "Written") : "No entry"}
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
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-muted">
        <span>No entry</span>
        <span className="size-3 rounded-[3px] bg-panel ring-1 ring-inset ring-line/60" />
        {[1, 2, 3, 4, 5].map((m) => (
          <span
            key={m}
            className="size-3 rounded-[3px]"
            title={MOODS[m - 1].label}
            style={{ backgroundColor: `color-mix(in oklab, var(--brand) ${MOOD_STEP[m]}, var(--surface))` }}
          />
        ))}
        <span>Better mood</span>
      </div>
    </ChartFrame>
  );
}
