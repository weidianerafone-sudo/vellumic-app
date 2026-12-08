"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  BookMarked,
  Download,
  FlaskConical,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  Plus,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fromKey, weekdayNames, type DateKey } from "@/lib/dates";
import { currentLocale, useT, type T } from "@/lib/i18n";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { useLab, type LabStore } from "@/lib/lab-store";
import { CATEGORIES, MOODS, type CategoryId } from "@/lib/mock-data";
import {
  EXPERIMENT_LENGTHS,
  experimentResult,
  lastCountedDay,
  mirror,
  plannedEnd,
  progress,
  shiftKey,
  type Experiment,
  type ExperimentMetric,
  type ExperimentResult,
  type Finding,
  type FindingId,
  type Group,
  type LabRule,
} from "@/lib/lab";
import { downloadResultCard, type CardSize } from "@/lib/lab-card";
import { toast } from "@/lib/toast";
import { Card, PageSkeleton, btnPrimary, btnSecondary } from "@/components/shell/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TimePicker } from "@/components/ui/time-picker";

export function LabView() {
  const store = useVellumicData();
  const lab = useLab();
  if (!store || !lab) return <PageSkeleton />;
  return <LabScreen store={store} lab={lab} />;
}

const WINDOWS = [30, 60, 90] as const;

const fmtDay = (k: DateKey) => fromKey(k).toLocaleDateString(currentLocale(), { month: "short", day: "numeric" });
const moodText = (v: number | null) => (v === null ? "–" : `${MOODS[Math.min(4, Math.max(0, Math.round(v) - 1))].emoji} ${v.toFixed(1)}`);
const pctText = (v: number | null) => (v === null ? "–" : `${v}%`);
const dayCount = (t: T, n: number) => t(n === 1 ? "{n} day" : "{n} days", { n });

type Draft = { title: string; metric: ExperimentMetric; days: number; start: "today" | "tomorrow"; time: string; category: CategoryId; source?: string };

const emptyDraft = (over: Partial<Draft> = {}): Draft => ({
  title: "",
  metric: "mood",
  days: 14,
  start: "today",
  time: "",
  category: "personal",
  ...over,
});

export function LabScreen({ store, lab }: { store: VellumicStore; lab: LabStore }) {
  const { t } = useT();
  const [windowDays, setWindowDays] = useState<(typeof WINDOWS)[number]>(60);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const m = useMemo(() => mirror(store.events, store.journal, store.todayKey, windowDays), [store.events, store.journal, store.todayKey, windowDays]);

  const running = lab.experiments.filter((x) => x.status !== "ended" && store.todayKey <= plannedEnd(x));
  const finished = lab.experiments.filter((x) => !running.includes(x));
  const empty = m.daysWithData < 7 && lab.experiments.length === 0;

  async function sample() {
    setBusy(true);
    const ok = await lab.loadSample();
    setBusy(false);
    if (ok) toast({ message: t("Sample data added. You can delete it any time in Settings."), tone: "success" });
  }

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 md:px-8">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <h1 className="flex items-center gap-2 text-[24px] font-extrabold tracking-tight md:text-[30px]">
            {t("Life Lab")}
            <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand">{t("New")}</span>
          </h1>
          <p className="mt-1 text-sm text-muted">{t("Notice your patterns, test small changes, keep what works for you.")}</p>
        </div>
        <button type="button" onClick={() => setDraft(emptyDraft())} className={btnPrimary}>
          <Plus className="size-4" />
          {t("New experiment")}
        </button>
      </header>

      <div className="space-y-6 px-4 py-6 md:px-8">
        {empty && <EmptyLab onSample={sample} busy={busy} onNew={() => setDraft(emptyDraft())} />}

        {/* 1. Mirror */}
        <Card
          title="Mirror"
          icon={ScanSearch}
          action={
            <div className="flex rounded-full bg-panel p-1" role="radiogroup" aria-label={t("Time range")}>
              {WINDOWS.map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={windowDays === w}
                  onClick={() => setWindowDays(w)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                    windowDays === w ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  {t("{n}d", { n: w })}
                </button>
              ))}
            </div>
          }
        >
          <p className="-mt-2 mb-4 text-sm text-muted">
            {t("Patterns in your last {n} days ({from} – {to}), {d} of them with data. These show what tends to go together, not what causes what.", {
              n: windowDays,
              from: fmtDay(m.window.from),
              to: fmtDay(m.window.to),
              d: m.daysWithData,
            })}
          </p>
          {m.findings.length > 0 ? (
            <ul className="grid gap-3 lg:grid-cols-2">
              {m.findings.map((f) => (
                <FindingCard
                  key={f.key}
                  f={f}
                  hasRule={lab.rules.some((r) => f.rule && r.kind === f.rule.kind && r.value === f.rule.value)}
                  onExperiment={(d) => setDraft(emptyDraft(d))}
                  onRule={async () => {
                    if (!f.rule) return;
                    const ok = await lab.addRule(f.rule.kind, f.rule.value, `busy-days:${f.a.value}:${f.b.value}`);
                    if (ok) toast({ message: t("Added to your rulebook"), tone: "success" });
                  }}
                />
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
              {t("Not enough data yet to spot clear patterns. Keep adding tasks and moods for a few weeks, it gets better every day.")}
            </p>
          )}
          {m.notEnough.length > 0 && m.findings.length > 0 && (
            <p className="mt-4 text-xs text-muted">
              {t("Not enough data yet for: {list}.", { list: m.notEnough.map((id) => t(CHECK_NAME[id])).join(", ") })}
            </p>
          )}
        </Card>

        {/* 2. Experiments + 3. Results */}
        <Card title="Experiments" icon={FlaskConical}>
          {lab.loading ? (
            <div className="h-24 animate-pulse rounded-2xl bg-panel" />
          ) : lab.experiments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
              <p>{t("Pick one small habit, try it for 7, 14 or 21 days, and see what your own data says.")}</p>
              <button type="button" onClick={() => setDraft(emptyDraft())} className={cn(btnSecondary, "mt-4")}>
                <Plus className="size-4" />
                {t("New experiment")}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {[...running, ...finished].map((x) => (
                <ExperimentCard key={x.id} x={x} store={store} lab={lab} />
              ))}
            </div>
          )}
        </Card>

        {/* 4. Rulebook */}
        <Rulebook store={store} lab={lab} />

        <p className="flex items-start gap-2 rounded-2xl bg-panel px-4 py-3 text-xs leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          <span>
            {t("Privacy: patterns and results are calculated in your browser from your own data. Nothing is sent anywhere unless you tap “AI summary”, which sends only the numbers (never your entries) to Google Gemini.")}{" "}
            <Link href="/privacy" className="font-semibold underline">
              {t("Privacy policy")}
            </Link>
          </span>
        </p>
      </div>

      <ExperimentDialog draft={draft} setDraft={setDraft} store={store} lab={lab} />
    </div>
  );
}

const CHECK_NAME: Record<FindingId, string> = {
  "busy-days": "busy days and mood",
  "best-weekday": "best weekday",
  "journal-next-day": "journaling and the next day",
  "tag-mood": "tags and mood",
  "category-mood": "categories and mood",
  "start-time": "start time",
};

function EmptyLab({ onSample, onNew, busy }: { onSample: () => void; onNew: () => void; busy: boolean }) {
  const { t } = useT();
  const steps: [typeof ScanSearch, string, string][] = [
    [ScanSearch, "Mirror", "Spots patterns in your tasks, moods and journal."],
    [FlaskConical, "Experiment", "Try one small habit for 7–21 days."],
    [Sparkles, "Result", "See honestly whether it made a difference."],
    [BookMarked, "Rulebook", "Keep what works and get gentle nudges."],
  ];
  return (
    <section className="overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-brand-soft to-surface p-5 md:p-8">
      <h2 className="text-xl font-extrabold tracking-tight md:text-2xl">{t("Your life, as a lab")}</h2>
      <p className="mt-1 max-w-xl text-sm text-muted">
        {t("Life Lab looks at the data you already keep and helps you test what really works for you. It needs about a week of tasks and moods to start.")}
      </p>
      <ol className="mt-5 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {steps.map(([Icon, title, text], i) => (
          <li key={title} className="rounded-2xl border border-line bg-surface p-4">
            <span className="flex items-center gap-2 text-sm font-bold">
              <span className="grid size-7 place-items-center rounded-lg bg-brand text-xs text-on-brand">{i + 1}</span>
              <Icon className="size-4 text-brand" />
              {t(title)}
            </span>
            <p className="mt-2 text-xs text-muted">{t(text)}</p>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={onSample} disabled={busy} className={btnPrimary}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          {t("Try it with sample data")}
        </button>
        <button type="button" onClick={onNew} className={btnSecondary}>
          {t("Start an experiment")}
        </button>
      </div>
    </section>
  );
}

// ---------- Findings ----------

function findingText(f: Finding, t: T): { text: string; a: string; b: string } {
  const p = String(f.param ?? "");
  switch (f.id) {
    case "busy-days":
      return {
        text: t(f.diff < 0 ? "On days with more than {n} tasks, your mood tends to be lower." : "On days with more than {n} tasks, your mood tends to be higher.", { n: p }),
        a: t("More than {n} tasks", { n: p }),
        b: t("{n} or fewer", { n: p }),
      };
    case "best-weekday": {
      const day = weekdayNames("short")[Number(p)] ?? p;
      const long = new Date(2023, 0, 1 + Number(p)).toLocaleDateString(currentLocale(), { weekday: "long" });
      return { text: t("You tend to finish more of your tasks on {day}.", { day: long }), a: day, b: t("Other days") };
    }
    case "journal-next-day":
      return {
        text: t(f.diff > 0 ? "After a day you journal, you tend to finish more tasks the next day." : "After a day you journal, you tend to finish fewer tasks the next day."),
        a: t("After journaling"),
        b: t("After no journal"),
      };
    case "tag-mood":
      return {
        text: t(f.diff > 0 ? "Days with “{tag}” tend to come with a better mood." : "Days with “{tag}” tend to come with a lower mood.", { tag: p }),
        a: t("With “{tag}”", { tag: p }),
        b: t("Without"),
      };
    case "category-mood": {
      const cat = t(CATEGORIES.find((c) => c.id === p)?.label ?? p);
      return {
        text: t(f.diff > 0 ? "Days with {category} items tend to come with a better mood." : "Days with {category} items tend to come with a lower mood.", { category: cat }),
        a: t("With {category}", { category: cat }),
        b: t("Without"),
      };
    }
    case "start-time":
      return {
        text: t(p === "morning" ? "Tasks that start before noon get done more often." : "Tasks that start after noon get done more often."),
        a: t(p === "morning" ? "Before noon" : "After noon"),
        b: t(p === "morning" ? "After noon" : "Before noon"),
      };
  }
}

/** A habit to try, based on a finding (or null when there's no sensible one). */
function experimentIdea(f: Finding, t: T): Partial<Draft> | null {
  const p = String(f.param ?? "");
  const base = { source: f.key.slice(0, 80) };
  if (f.id === "busy-days" && f.diff < 0) return { ...base, title: t("Plan {n} tasks or fewer", { n: p }), metric: "mood" };
  if (f.id === "journal-next-day" && f.diff > 0) return { ...base, title: t("Write a few lines in my journal"), metric: "completion" };
  if (f.id === "start-time") return { ...base, title: t(p === "morning" ? "Start my most important task before noon" : "Do my most important task after lunch"), metric: "completion" };
  if (f.id === "tag-mood" && f.diff > 0) return { ...base, title: t("Make time for “{tag}”", { tag: p }), metric: "mood" };
  if (f.id === "category-mood" && f.diff > 0) {
    const cat = CATEGORIES.find((c) => c.id === p);
    return { ...base, title: t("Do one {category} thing", { category: t(cat?.label ?? p).toLowerCase() }), metric: "mood", category: (cat?.id ?? "personal") as CategoryId };
  }
  return null;
}

function FindingCard({
  f,
  hasRule,
  onExperiment,
  onRule,
}: {
  f: Finding;
  hasRule: boolean;
  onExperiment: (d: Partial<Draft>) => void;
  onRule: () => void;
}) {
  const { t } = useT();
  const { text, a, b } = findingText(f, t);
  const idea = experimentIdea(f, t);
  const fmt = (v: number) => (f.metric === "mood" ? moodText(v) : `${v}%`);
  const max = f.metric === "mood" ? 5 : 100;
  const clear = f.strength >= 3;
  return (
    <li className="flex flex-col rounded-2xl border border-line p-4">
      <div className="flex items-start gap-2">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand" />
        <p className="flex-1 text-sm font-semibold leading-snug">{text}</p>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider", clear ? "bg-brand text-on-brand" : "bg-panel text-muted")}>
          {t(clear ? "Strong" : "Possible")}
        </span>
      </div>
      <div className="mt-3 space-y-2">
        {[
          [a, f.a],
          [b, f.b],
        ].map(([label, side], i) => {
          const s = side as Finding["a"];
          return (
            <div key={i} className="text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-muted">{label as string}</span>
                <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">
                  {fmt(s.value)} <span className="font-normal text-muted">· {dayCount(t, s.days)}</span>
                </span>
              </div>
              <span className="mt-1 block h-2 overflow-hidden rounded-full bg-panel">
                <span className={cn("block h-full rounded-full", i === 0 ? "bg-brand" : "bg-muted/50")} style={{ width: `${Math.max(4, (s.value / max) * 100)}%` }} />
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted">
        {f.metric === "mood"
          ? t("Difference: {d} mood points", { d: (f.diff > 0 ? "+" : "") + f.diff })
          : t("Difference: {d} percentage points of tasks done", { d: (f.diff > 0 ? "+" : "") + f.diff })}
      </p>
      {(idea || f.rule) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {idea && (
            <button type="button" onClick={() => onExperiment(idea)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-3 text-xs font-semibold text-on-brand hover:bg-brand-strong">
              <FlaskConical className="size-3.5" />
              {t("Make it an experiment")}
            </button>
          )}
          {f.rule && (
            <button
              type="button"
              onClick={onRule}
              disabled={hasRule}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold hover:bg-panel disabled:opacity-60"
            >
              <BookMarked className="size-3.5" />
              {hasRule ? t("In your rulebook") : t("Add as a rule")}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

// ---------- Experiment form ----------

const METRICS: { id: ExperimentMetric; label: string; hint: string }[] = [
  { id: "mood", label: "Mood", hint: "Average mood" },
  { id: "completion", label: "Tasks done", hint: "% of other tasks finished" },
  { id: "journal", label: "Journaling", hint: "Days with a journal entry" },
];

function Segmented<V extends string | number>({ value, options, onChange, label }: { value: V; options: { id: V; label: string }[]; onChange: (v: V) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-panel p-1">
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn("min-h-10 rounded-xl px-2 text-sm font-semibold transition-colors", value === o.id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ExperimentDialog({
  draft,
  setDraft,
  store,
  lab,
}: {
  draft: Draft | null;
  setDraft: (d: Draft | null) => void;
  store: VellumicStore;
  lab: LabStore;
}) {
  const { t } = useT();
  const [saving, setSaving] = useState(false);
  const d = draft ?? emptyDraft();
  const set = (patch: Partial<Draft>) => setDraft({ ...d, ...patch });
  const start = d.start === "today" ? store.todayKey : shiftKey(store.todayKey, 1);

  async function save() {
    if (!d.title.trim()) return;
    setSaving(true);
    const ok = await lab.createExperiment({ title: d.title, metric: d.metric, days: d.days, startDate: start, time: d.time || undefined, category: d.category, source: d.source });
    setSaving(false);
    if (ok) {
      setDraft(null);
      toast({ message: t("Experiment started. Tick “{title}” off each day you do it.", { title: d.title.trim() }), tone: "success" });
    }
  }

  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto bg-surface">
        <DialogHeader>
          <DialogTitle>{t("New experiment")}</DialogTitle>
          <DialogDescription className="text-muted">
            {t("A daily task is added to your calendar. Tick it off on days you do it; Life Lab compares those days with the rest.")}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{t("Habit to try")}</span>
            <input
              autoFocus
              value={d.title}
              maxLength={120}
              onChange={(e) => set({ title: e.target.value })}
              placeholder={t("e.g. Walk 20 minutes after lunch")}
              className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-base outline-none focus:border-brand sm:text-sm"
            />
          </label>
          <div>
            <span className="mb-1.5 block text-sm font-semibold">{t("How long")}</span>
            <Segmented label={t("How long")} value={d.days} onChange={(v) => set({ days: v })} options={EXPERIMENT_LENGTHS.map((n) => ({ id: n, label: t("{n} days", { n }) }))} />
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-semibold">{t("What to watch")}</span>
            <Segmented label={t("What to watch")} value={d.metric} onChange={(v) => set({ metric: v })} options={METRICS.map((x) => ({ id: x.id, label: t(x.label) }))} />
            <p className="mt-1.5 text-xs text-muted">{t(METRICS.find((x) => x.id === d.metric)!.hint)}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-sm font-semibold">{t("Start")}</span>
              <Segmented label={t("Start")} value={d.start} onChange={(v) => set({ start: v })} options={[{ id: "today" as const, label: t("Today") }, { id: "tomorrow" as const, label: t("Tomorrow") }]} />
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-semibold">{t("Reminder time (optional)")}</span>
              <TimePicker value={d.time} onChange={(v) => set({ time: v })} placeholder={t("No reminder")} clearLabel={t("No reminder")} portal={false} />
            </div>
          </div>
          <p className="text-xs text-muted">
            {t("Runs {from} – {to}. Turn on task reminders in Reminders to get a notification.", { from: fmtDay(start), to: fmtDay(shiftKey(start, d.days - 1)) })}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setDraft(null)} className={btnSecondary}>
              {t("Cancel")}
            </button>
            <button type="submit" disabled={!d.title.trim() || saving} className={btnPrimary}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <FlaskConical className="size-4" />}
              {t("Start experiment")}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Experiment card + result ----------

const VERDICT: Record<ExperimentResult["verdict"], { label: string; tone: "good" | "neutral" | "unknown"; cls: string }> = {
  helps: { label: "Seems to help", tone: "good", cls: "bg-[var(--ev-study-solid)] text-white" },
  "no-difference": { label: "No clear difference", tone: "neutral", cls: "bg-[var(--ev-personal-solid)] text-white" },
  "not-enough": { label: "Not enough data yet", tone: "unknown", cls: "bg-panel text-muted" },
};

function ExperimentCard({ x, store, lab }: { x: Experiment; store: VellumicStore; lab: LabStore }) {
  const { t, lang } = useT();
  const p = progress(x, store.events, store.todayKey);
  const r = useMemo(() => experimentResult(x, store.events, store.journal, store.todayKey), [x, store.events, store.journal, store.todayKey]);
  const [ai, setAi] = useState<{ loading: boolean; text?: string; error?: string }>({ loading: false });
  const notStarted = store.todayKey < x.startDate;
  const ended = x.status === "ended" || p.finished;
  const v = VERDICT[r.verdict];
  const compare = r.against === "before" ? r.before : r.missed;
  const compareLabel = r.against === "before" ? t("{n} days before", { n: x.days }) : t("Days you skipped");

  const statusLabel = notStarted
    ? t("Starts {date}", { date: fmtDay(x.startDate) })
    : ended
      ? t("Finished · {from} – {to}", { from: fmtDay(x.startDate), to: fmtDay(lastCountedDay(x, store.todayKey)) })
      : x.status === "paused"
        ? t("Paused")
        : t("Experiment day {day} of {total}", { day: p.day, total: p.total });

  async function summarize() {
    setAi({ loading: true });
    try {
      const res = await fetch("/api/ai/lab", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: x.title, metric: x.metric, verdict: r.verdict, against: r.against, done: r.done, compare, lang }),
      });
      const data = (await res.json().catch(() => ({}))) as { summary?: string; error?: string };
      if (!res.ok) throw new Error(t(data.error ?? "Something went wrong. Please try again."));
      setAi({ loading: false, text: data.summary });
    } catch (e) {
      setAi({ loading: false, error: (e as Error).message });
    }
  }

  function download(size: CardSize) {
    const val = (g: Group) => (x.metric === "mood" ? moodText(g.mood) : x.metric === "completion" ? pctText(g.completion) : pctText(g.journal));
    const days = (g: Group) => dayCount(t, x.metric === "mood" ? g.moodDays : x.metric === "completion" ? g.completionDays : g.days);
    downloadResultCard(
      {
        kicker: t("Life Lab · result"),
        title: x.title,
        verdict: t(v.label),
        tone: v.tone,
        metric: t(METRICS.find((mm) => mm.id === x.metric)!.hint),
        left: { label: t("Days you did it"), value: val(r.done), days: days(r.done) },
        right: { label: compareLabel, value: val(compare), days: days(compare) },
        footer: `${t("{n} days", { n: x.days })} · ${t(p.doneDays === 1 ? "done {n} time" : "done {n} times", { n: p.doneDays })} · ${fmtDay(x.startDate)} – ${fmtDay(plannedEnd(x))}`,
        brand: t("Made with Vellumic · vellumic-app.vercel.app"),
      },
      size,
      `vellumic-lab-${size}.png`,
    );
  }

  async function saveFinding() {
    const sign = r.diff !== null && r.diff > 0 ? "+" : "";
    const unit = x.metric === "mood" ? t("mood points") : t("percentage points");
    const desc = [
      t("Life Lab experiment, {n} days ({from} – {to}).", { n: x.days, from: fmtDay(x.startDate), to: fmtDay(plannedEnd(x)) }),
      `${t(v.label)}: ${sign}${r.diff ?? "–"} ${unit} (${t("Days you did it")}: ${dayCount(t, r.done.days)}; ${compareLabel}: ${dayCount(t, compare.days)}).`,
      ai.text ?? "",
    ]
      .filter(Boolean)
      .join("\n");
    const ok = await lab.saveFinding(x, t("{habit}: {verdict}", { habit: x.title, verdict: t(v.label).toLowerCase() }), desc);
    if (ok) toast({ message: t("Saved to your Archive as a finding"), tone: "success" });
  }

  return (
    <article className="rounded-2xl border border-line p-4 md:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", ended ? "bg-panel text-muted" : "bg-brand text-on-brand")}>
          <FlaskConical className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-bold">{x.title}</h3>
          <p className="text-xs text-muted">
            {statusLabel} · {t(p.doneDays === 1 ? "done {n} time" : "done {n} times", { n: p.doneDays })} · {t(METRICS.find((mm) => mm.id === x.metric)!.label)}
          </p>
        </div>
        <div className="-my-1 flex shrink-0 justify-end gap-1 max-sm:-mt-2 max-sm:w-full max-sm:border-t max-sm:border-line max-sm:pt-1">
          {!ended && (
            <IconBtn label={x.status === "paused" ? t("Resume") : t("Pause")} onClick={() => void lab.setStatus(x, x.status === "paused" ? "active" : "paused")}>
              {x.status === "paused" ? <Play className="size-4" /> : <Pause className="size-4" />}
            </IconBtn>
          )}
          {!ended && (
            <IconBtn
              label={t("End early")}
              onClick={() => {
                if (window.confirm(t("End “{title}” now? Days so far still count.", { title: x.title }))) void lab.setStatus(x, "ended");
              }}
            >
              <Square className="size-4" />
            </IconBtn>
          )}
          <IconBtn label={t("Delete")} onClick={() => lab.removeExperiment(x)}>
            <Trash2 className="size-4" />
          </IconBtn>
        </div>
      </div>

      {!notStarted && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-panel" aria-hidden>
          <div className="h-full rounded-full bg-brand" style={{ width: `${(p.day / p.total) * 100}%` }} />
        </div>
      )}

      {!notStarted && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("rounded-full px-3 py-1 text-xs font-bold", v.cls)}>{t(v.label)}</span>
            {r.diff !== null && (
              <span className="text-xs text-muted">
                {x.metric === "mood"
                  ? t("{d} mood points vs {what}", { d: (r.diff > 0 ? "+" : "") + r.diff, what: compareLabel.toLowerCase() })
                  : t("{d} percentage points vs {what}", { d: (r.diff > 0 ? "+" : "") + r.diff, what: compareLabel.toLowerCase() })}
              </span>
            )}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <ResultCol title={t("Days you did it")} g={r.done} highlight metric={x.metric} />
            <ResultCol title={t("Days you skipped")} g={r.missed} metric={x.metric} />
            <ResultCol title={t("{n} days before", { n: x.days })} g={r.before} metric={x.metric} />
          </div>
          {r.verdict === "not-enough" && (
            <p className="mt-2 text-xs text-muted">{t("Results need at least 3 days with the habit and 3 days to compare with (days you skipped, or the days before you started).")}</p>
          )}

          {ai.text && <p className="mt-3 rounded-xl bg-brand-soft px-3 py-2 text-sm leading-relaxed">{ai.text}</p>}
          {ai.error && <p className="mt-3 text-sm text-[var(--ev-health-ink)]">{ai.error}</p>}

          <div className="mt-3 flex flex-wrap gap-2">
            <SmallBtn onClick={summarize} disabled={ai.loading || r.verdict === "not-enough"}>
              {ai.loading ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
              {t("AI summary")}
            </SmallBtn>
            <SmallBtn onClick={() => download("story")} disabled={r.verdict === "not-enough"}>
              <Download className="size-3.5" />
              {t("Story image")}
            </SmallBtn>
            <SmallBtn onClick={() => download("square")} disabled={r.verdict === "not-enough"}>
              <Download className="size-3.5" />
              {t("Square image")}
            </SmallBtn>
            {ended && r.verdict !== "not-enough" && (
              x.archiveItemId ? (
                <Link href="/archive" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-panel px-3 text-xs font-semibold">
                  <BookMarked className="size-3.5" />
                  {t("Saved in Archive")}
                </Link>
              ) : (
                <SmallBtn onClick={saveFinding} primary>
                  <BookMarked className="size-3.5" />
                  {t("Save to my rulebook")}
                </SmallBtn>
              )
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function ResultCol({ title, g, metric, highlight }: { title: string; g: Group; metric: ExperimentMetric; highlight?: boolean }) {
  const { t } = useT();
  const rows: [ExperimentMetric, string, string][] = [
    ["mood", t("Mood"), moodText(g.mood)],
    ["completion", t("Tasks done"), pctText(g.completion)],
    ["journal", t("Journaled"), pctText(g.journal)],
  ];
  return (
    <div className={cn("rounded-xl border p-3", highlight ? "border-brand bg-brand-soft" : "border-line")}>
      <p className="text-xs font-semibold text-muted">
        {title} · {dayCount(t, g.days)}
      </p>
      <dl className="mt-2 space-y-1">
        {rows.map(([id, label, value]) => (
          <div key={id} className={cn("flex items-center justify-between gap-2 text-sm", id === metric ? "font-bold" : "text-muted")}>
            <dt>{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-panel hover:text-ink">
      {children}
    </button>
  );
}

function SmallBtn({ onClick, disabled, primary, children }: { onClick: () => void; disabled?: boolean; primary?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors disabled:opacity-50",
        primary ? "bg-brand text-on-brand hover:bg-brand-strong" : "border border-line hover:bg-panel",
      )}
    >
      {children}
    </button>
  );
}

// ---------- Rulebook ----------

function Rulebook({ store, lab }: { store: VellumicStore; lab: LabStore }) {
  const { t } = useT();
  const [max, setMax] = useState(6);
  const proven = lab.experiments.filter((x) => x.archiveItemId);
  const findings = store.events.filter((e) => e.kind === "findings" && proven.some((x) => x.archiveItemId === e.id));
  const hasMaxRule = lab.rules.some((r) => r.kind === "max_tasks");

  return (
    <Card title="My rulebook" icon={BookMarked}>
      <p className="-mt-2 mb-4 text-sm text-muted">{t("What your own data has shown. Active rules give you a gentle nudge, at most once a day.")}</p>
      <div className="space-y-2">
        {lab.rules.map((r) => (
          <RuleRow key={r.id} rule={r} lab={lab} />
        ))}
        {findings.map((f) => (
          <Link key={f.id} href="/archive" className="flex items-start gap-3 rounded-2xl border border-line p-3 transition-colors hover:bg-panel">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{f.title}</span>
              {f.notes && <span className="line-clamp-2 text-xs text-muted">{f.notes}</span>}
            </span>
          </Link>
        ))}
        {!lab.rules.length && !findings.length && (
          <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">
            {t("Nothing here yet. Add a rule from a finding above, or save a finished experiment.")}
          </p>
        )}
      </div>
      {!hasMaxRule && (
        <form
          className="mt-4 flex flex-wrap items-center gap-2 text-sm"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await lab.addRule("max_tasks", max, "manual")) toast({ message: t("Added to your rulebook"), tone: "success" });
          }}
        >
          <span className="text-muted">{t("Nudge me when a day has more than")}</span>
          <input
            type="number"
            min={1}
            max={30}
            value={max}
            onChange={(e) => setMax(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
            aria-label={t("Tasks per day")}
            className="h-10 w-16 rounded-xl border border-line bg-surface px-2 text-center text-base outline-none focus:border-brand sm:text-sm"
          />
          <span className="text-muted">{t("tasks")}</span>
          <button type="submit" className={cn(btnSecondary, "h-10")}>
            <Plus className="size-4" />
            {t("Add rule")}
          </button>
        </form>
      )}
    </Card>
  );
}

function RuleRow({ rule, lab }: { rule: LabRule; lab: LabStore }) {
  const { t } = useT();
  const [, a, b] = rule.note.split(":");
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
      <BookMarked className={cn("size-4 shrink-0", rule.active ? "text-brand" : "text-muted")} />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-semibold", !rule.active && "text-muted")}>{t("Keep days to {n} tasks or fewer", { n: rule.value })}</p>
        <p className="text-xs text-muted">
          {a && b ? t("From your data: mood {a} on busier days vs {b} on lighter days.", { a, b }) : t("Your own rule.")}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={rule.active}
        aria-label={t("Rule on")}
        onClick={() => void lab.setRuleActive(rule, !rule.active)}
        className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", rule.active ? "bg-brand" : "bg-line")}
      >
        <span className={cn("absolute top-1 size-5 rounded-full bg-surface shadow transition-all", rule.active ? "left-6" : "left-1")} />
      </button>
      <button type="button" onClick={() => void lab.removeRule(rule)} aria-label={t("Delete rule")} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink">
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
