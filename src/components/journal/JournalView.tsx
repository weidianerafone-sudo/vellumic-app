"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CloudAlert,
  Flame,
  LoaderCircle,
  NotebookPen,
  Trophy,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, formatLongDay, fromKey, toKey, type DateKey } from "@/lib/dates";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { MOODS, categoryColor } from "@/lib/mock-data";
import { currentStreak, hasEntry, longestStreak, promptFor, wordCount } from "@/lib/stats";
import { Card, EmptyNote, PageHeader, PageSkeleton } from "@/components/shell/ui";

export function JournalView() {
  const store = useVellumicData();
  const params = useSearchParams();
  if (!store) return <PageSkeleton />;
  // /journal?date=2026-12-01 opens that day (used by Search). Future dates fall back to today.
  const asked = params.get("date");
  const initial = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= store.todayKey ? asked : store.todayKey;
  return <Journal key={initial} store={store} initialDate={initial} />;
}

const circleBtn =
  "grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink/80 transition-colors hover:bg-panel hover:text-ink disabled:opacity-40";

function Journal({ store, initialDate }: { store: VellumicStore; initialDate: DateKey }) {
  const { todayKey, journal, events } = store;
  const [dateKey, setDateKey] = useState<DateKey>(initialDate);
  const date = fromKey(dateKey);
  const isToday = dateKey === todayKey;
  const entry = journal[dateKey];

  const go = (delta: number) => setDateKey(toKey(addDays(date, delta)));

  const dayEvents = events
    .filter((e) => e.date === dateKey)
    .sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));

  const recent = Object.keys(journal)
    .filter((k) => hasEntry(journal[k]) && k <= todayKey)
    .sort()
    .reverse()
    .slice(0, 12);

  return (
    <div className="scroll-slim h-full overflow-y-auto">
      <PageHeader
        title="Journal"
        subtitle={isToday ? `Today · ${formatLongDay(date)}` : formatLongDay(date)}
        actions={
          <>
            <button type="button" aria-label="Previous day" onClick={() => go(-1)} className={circleBtn}>
              <ChevronLeft className="size-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setDateKey(todayKey)}
              disabled={isToday}
              className="h-10 rounded-full border border-line bg-surface px-4 text-sm font-semibold transition-colors hover:bg-panel disabled:opacity-40"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => go(1)}
              disabled={isToday}
              className={circleBtn}
            >
              <ChevronRight className="size-[18px]" />
            </button>
            <label className="relative">
              <span className="sr-only">Pick a date</span>
              <input
                type="date"
                value={dateKey}
                max={todayKey}
                onChange={(e) => e.target.value && setDateKey(e.target.value)}
                className="h-10 rounded-full border border-line bg-surface px-3 text-sm font-medium outline-none focus:border-brand/50"
              />
            </label>
          </>
        }
      />

      <div className="grid gap-6 px-4 py-6 md:px-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {/* Mood */}
          <Card>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-bold">How did {isToday ? "today" : "this day"} feel?</span>
              <div className="ml-auto flex gap-1.5" role="radiogroup" aria-label="Mood">
                {MOODS.map((m) => {
                  const active = entry?.mood === m.value;
                  return (
                    <button
                      key={m.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={m.label}
                      onClick={() => store.setMood(dateKey, m.value)}
                      className={cn(
                        "grid size-11 place-items-center rounded-2xl text-2xl transition-all",
                        active
                          ? "scale-110 bg-brand-soft ring-2 ring-brand/40"
                          : "opacity-50 grayscale-[40%] hover:opacity-100 hover:grayscale-0",
                      )}
                    >
                      {m.emoji}
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* Writing area: remounts per day so each day has its own draft */}
          <JournalEditor
            key={dateKey}
            dateKey={dateKey}
            initial={entry?.excerpt ?? ""}
            prompt={promptFor(dateKey)}
            onEdit={store.editJournalText}
            onSave={store.saveJournalText}
          />
        </div>

        <aside className="space-y-6">
          <StreakCard store={store} />

          <Card title={isToday ? "Today in your calendar" : "That day in your calendar"} icon={CalendarDays}>
            {dayEvents.length ? (
              <ul className="space-y-2">
                {dayEvents.map((e) => (
                  <li key={e.id} className="flex items-center gap-2.5 text-sm">
                    {e.kind === "tasks" ? (
                      <CircleCheck className={cn("size-4 shrink-0", e.done ? "text-brand" : "text-faint")} />
                    ) : e.kind === "log" ? (
                      <NotebookPen className="size-4 shrink-0 text-muted" />
                    ) : (
                      <Trophy className="size-4 shrink-0 text-muted" />
                    )}
                    <span className={cn("min-w-0 flex-1 truncate", e.done && "text-muted line-through")}>
                      {e.title}
                    </span>
                    {e.time && <span className="text-xs text-muted">{e.time}</span>}
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: categoryColor(e.category) }} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyNote>Nothing on the calendar for this day.</EmptyNote>
            )}
          </Card>

          <Card title="Past entries" icon={BookOpen}>
            {recent.length ? (
              <ul className="-mx-2 space-y-1">
                {recent.map((k) => {
                  const j = journal[k]!;
                  const mood = j.mood ? MOODS[j.mood - 1] : undefined;
                  return (
                    <li key={k}>
                      <button
                        type="button"
                        onClick={() => setDateKey(k)}
                        aria-current={k === dateKey ? "date" : undefined}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left transition-colors",
                          k === dateKey ? "bg-brand-soft" : "hover:bg-panel",
                        )}
                      >
                        <span className="w-6 text-center text-lg leading-6">{mood?.emoji ?? "·"}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-bold text-muted">
                            {fromKey(k).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                          </span>
                          <span className="line-clamp-2 text-sm">{j.excerpt || <i className="text-muted">Mood only</i>}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyNote>Your entries will show up here.</EmptyNote>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

type SaveState = "idle" | "saving" | "saved" | "error";

function JournalEditor({
  dateKey,
  initial,
  prompt,
  onEdit,
  onSave,
}: {
  dateKey: DateKey;
  initial: string;
  prompt: string;
  onEdit: (date: DateKey, text: string) => void;
  onSave: (date: DateKey, text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<SaveState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    if (pending.current === null) return;
    const value = pending.current;
    pending.current = null;
    setStatus("saving");
    const ok = await onSave(dateKey, value);
    setStatus(ok ? "saved" : "error");
  }, [dateKey, onSave]);

  // Save anything still waiting when switching days, leaving the page or hiding the tab.
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush]);

  function change(value: string) {
    setText(value);
    onEdit(dateKey, value);
    pending.current = value;
    setStatus("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 900);
  }

  const words = wordCount(text);

  return (
    <Card>
      <p className="mb-3 text-[15px] font-semibold text-brand">{prompt}</p>
      <textarea
        value={text}
        onChange={(e) => change(e.target.value)}
        onBlur={() => void flush()}
        maxLength={50000}
        placeholder="Start writing… it saves automatically."
        aria-label="Journal entry"
        className="min-h-[340px] w-full resize-y rounded-2xl border border-line bg-panel p-4 text-[15px] leading-relaxed outline-none transition-colors placeholder:text-muted focus:border-brand/40 focus:bg-surface md:min-h-[420px]"
      />
      <div className="mt-3 flex items-center justify-between text-xs text-muted">
        <span>
          {words} {words === 1 ? "word" : "words"}
        </span>
        <span className="flex items-center gap-1.5" aria-live="polite">
          {status === "saving" && (
            <>
              <LoaderCircle className="size-3.5 animate-spin" /> Saving…
            </>
          )}
          {status === "saved" && (
            <>
              <Check className="size-3.5 text-brand" /> Saved
            </>
          )}
          {status === "error" && (
            <span className="flex items-center gap-1.5 text-[var(--ev-health)]">
              <CloudAlert className="size-3.5" /> Not saved, keep typing to retry
            </span>
          )}
        </span>
      </div>
    </Card>
  );
}

function StreakCard({ store }: { store: VellumicStore }) {
  const { journal, todayKey } = store;
  const streak = currentStreak(journal, todayKey);
  const best = longestStreak(journal);
  const total = Object.values(journal).filter(hasEntry).length;
  return (
    <div className="grid grid-cols-3 gap-3">
      {[
        { label: "Streak", value: streak, icon: Flame },
        { label: "Best", value: best, icon: Trophy },
        { label: "Entries", value: total, icon: BookOpen },
      ].map(({ label, value, icon: Icon }) => (
        <div key={label} className="rounded-2xl border border-line bg-surface p-3 text-center">
          <Icon className="mx-auto mb-1 size-4 text-brand" />
          <div className="text-xl font-extrabold">{value}</div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</div>
        </div>
      ))}
    </div>
  );
}
