"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, FlaskConical, Lightbulb, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { fromKey } from "@/lib/dates";
import { currentLocale, useT } from "@/lib/i18n";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { useLab, type LabStore } from "@/lib/lab-store";
import { isHabitTask, LAB_TAG, plannedEnd, progress, shiftKey, type LabRule } from "@/lib/lab";
import { toast } from "@/lib/toast";

/** "Experiment day 6 of 14 · done 5 times" cards on the Today page. */
export function LabTodayCard({ store }: { store: VellumicStore }) {
  const lab = useLab();
  const { t } = useT();
  const running = useMemo(
    () =>
      (lab?.experiments ?? []).filter(
        (x) => x.status === "active" && x.startDate <= store.todayKey && store.todayKey <= plannedEnd(x),
      ),
    [lab?.experiments, store.todayKey],
  );
  if (!running.length) return null;

  return (
    <section aria-label={t("Life Lab")} className="space-y-2">
      {running.map((x) => {
        const p = progress(x, store.events, store.todayKey);
        const todayTask = store.events.find((e) => e.date === store.todayKey && isHabitTask(x, e));
        return (
          <div key={x.id} className="flex items-center gap-3 rounded-3xl border border-line bg-surface p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
              <FlaskConical className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{x.title}</p>
              <p className="text-xs text-muted">
                {t("Experiment day {day} of {total}", { day: p.day, total: p.total })} ·{" "}
                {t(p.doneDays === 1 ? "done {n} time" : "done {n} times", { n: p.doneDays })}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel" aria-hidden>
                <div className="h-full rounded-full bg-brand" style={{ width: `${(p.day / p.total) * 100}%` }} />
              </div>
            </div>
            {todayTask && (
              <button
                type="button"
                onClick={() => void store.toggleDone(todayTask.id)}
                aria-pressed={!!todayTask.done}
                aria-label={todayTask.done ? t("Mark as not done") : t("Mark as done")}
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-full border transition-colors",
                  todayTask.done ? "border-transparent bg-brand text-on-brand" : "border-line hover:bg-panel",
                )}
              >
                <Check className="size-5" />
              </button>
            )}
            <Link href="/lab" aria-label={t("Open Life Lab")} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink">
              <ArrowRight className="size-4" />
            </Link>
          </div>
        );
      })}
    </section>
  );
}

const NUDGE_KEY = "vellumic-lab-nudged";

function nudgedToday(ruleId: string, todayKey: string) {
  try {
    const map = JSON.parse(localStorage.getItem(NUDGE_KEY) ?? "{}") as Record<string, string>;
    return map[ruleId] === todayKey;
  } catch {
    return false;
  }
}

function markNudged(ruleId: string, todayKey: string) {
  try {
    const map = JSON.parse(localStorage.getItem(NUDGE_KEY) ?? "{}") as Record<string, string>;
    map[ruleId] = todayKey;
    localStorage.setItem(NUDGE_KEY, JSON.stringify(map));
  } catch {
    /* private mode: nudge may show again, which is fine */
  }
}

type Nudge = { rule: LabRule; date: string; title: string };

/**
 * Gentle reminders from "My rulebook": when a task is added to a day that is already
 * over the user's own limit, offer to move one to the next day. At most once a day per rule.
 */
export function RuleNudge() {
  const store = useVellumicData();
  const lab = useLab();
  if (!store || !lab) return null;
  return <RuleNudgeInner store={store} lab={lab} />;
}

function RuleNudgeInner({ store, lab }: { store: VellumicStore; lab: LabStore }) {
  const { t } = useT();
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const prev = useRef<Map<string, number> | null>(null);
  const rule = lab.rules.find((r) => r.kind === "max_tasks" && r.active);

  useEffect(() => {
    const counts = new Map<string, number>();
    const before = prev.current;
    for (const e of store.events) {
      if (e.kind !== "tasks" || e.date < store.todayKey) continue;
      counts.set(e.date, (counts.get(e.date) ?? 0) + 1);
    }
    prev.current = counts;
    if (!before || !rule || nudgedToday(rule.id, store.todayKey)) return;
    // Days that just got exactly one more task (repeats and experiments add many at once: ignored).
    const grown = [...counts].filter(([d, n]) => n === (before.get(d) ?? 0) + 1);
    if (grown.length !== 1) return;
    const [date, n] = grown[0];
    if (n <= rule.value) return;
    const newest = store.events.filter((e) => e.kind === "tasks" && e.date === date && !e.tags?.includes(LAB_TAG)).at(-1);
    if (!newest) return;
    markNudged(rule.id, store.todayKey);
    setNudge({ rule, date, title: newest.title });
  }, [store.events, store.todayKey, rule]);

  if (!nudge) return null;
  const next = shiftKey(nudge.date, 1);
  const nextLabel = nudge.date === store.todayKey ? t("tomorrow") : fromKey(next).toLocaleDateString(currentLocale(), { weekday: "long" });

  function move() {
    if (!nudge) return;
    const task = [...store.events]
      .reverse()
      .find((e) => e.kind === "tasks" && e.date === nudge.date && e.title === nudge.title && !e.id.startsWith("temp-"));
    if (task) {
      void store.moveEvent(task.id, next);
      toast({ message: t("Moved “{title}” to {day}", { title: task.title, day: nextLabel }), tone: "success" });
    }
    setNudge(null);
  }

  return (
    <div
      role="status"
      className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-40 mx-auto max-w-md rounded-3xl border border-line bg-surface p-4 shadow-[0_20px_50px_-15px_rgb(0_0_0/0.45)] lg:top-auto lg:bottom-6 lg:right-6 lg:left-auto lg:mx-0 lg:w-[26rem]"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          <Lightbulb className="size-4" />
        </span>
        <p className="min-w-0 flex-1 text-sm leading-snug">
          {t("From your data, days with more than {n} tasks tend to bring your mood down. Move one to {day}?", {
            n: nudge.rule.value,
            day: nextLabel,
          })}
        </p>
        <button type="button" onClick={() => setNudge(null)} aria-label={t("Dismiss")} className="-m-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-panel">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            void lab.setRuleActive(nudge.rule, false);
            setNudge(null);
            toast({ message: t("Rule turned off. You can turn it on again in Life Lab.") });
          }}
          className="h-9 rounded-full px-3 text-xs font-semibold text-muted hover:bg-panel hover:text-ink"
        >
          {t("Turn off rule")}
        </button>
        <button type="button" onClick={() => setNudge(null)} className="h-9 rounded-full border border-line px-4 text-xs font-semibold hover:bg-panel">
          {t("Ignore")}
        </button>
        <button type="button" onClick={move} className="h-9 rounded-full bg-brand px-4 text-xs font-semibold text-on-brand hover:bg-brand-strong">
          {t("Move “{title}”", { title: nudge.title.length > 24 ? `${nudge.title.slice(0, 23)}…` : nudge.title })}
        </button>
      </div>
    </div>
  );
}
