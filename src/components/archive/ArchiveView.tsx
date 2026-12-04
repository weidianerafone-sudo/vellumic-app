"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowUp,
  BookOpen,
  CircleCheck,
  CircleDashed,
  Compass,
  Heart,
  LoaderCircle,
  NotebookPen,
  Plus,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fromKey } from "@/lib/dates";
import { useVellumicData, type NewEvent, type VellumicStore } from "@/lib/data-store";
import { CATEGORIES, categoryColor, type CalEvent, type CategoryId } from "@/lib/mock-data";
import { buildAiItems } from "@/lib/ai/build-items";
import type { AiItem, AskResult, SummaryPeriod, SummaryResult } from "@/lib/ai/types";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { DeleteButton } from "@/components/dashboard/DayDetails";

const ARCHIVE_KINDS = [
  { id: "all", label: "All" },
  { id: "moments", label: "Moments" },
  { id: "projects", label: "Projects" },
  { id: "findings", label: "Findings" },
] as const;
type ArchiveFilter = (typeof ARCHIVE_KINDS)[number]["id"];

const KIND_LABEL: Record<AiItem["kind"], string> = {
  task: "Task",
  log: "Daily log",
  journal: "Journal",
  moment: "Moment",
  project: "Project",
  finding: "Finding",
};

const AI_KIND_ICON: Record<AiItem["kind"], LucideIcon> = {
  task: CircleCheck,
  log: NotebookPen,
  journal: BookOpen,
  moment: KIND_ICON.moments!,
  project: KIND_ICON.projects!,
  finding: KIND_ICON.findings!,
};

const EXAMPLES = [
  "When did I finish my portfolio?",
  "What did I learn this month?",
  "What happy moments did I have recently?",
  "Which tasks haven't I finished?",
];

const shortDate = (key: string) =>
  fromKey(key).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data as T;
}

export function ArchiveView() {
  const store = useVellumicData();
  if (!store) {
    return <div className="h-full animate-pulse bg-surface" />;
  }
  return <Archive />;
}

function Archive() {
  const store = useVellumicData()!;
  const { todayKey, events, journal } = store;
  const aiItems = useMemo(() => buildAiItems(events, journal), [events, journal]);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());

  return (
    <div className="scroll-slim h-full overflow-y-auto">
      <header className="border-b border-line px-4 py-5 md:px-8">
        <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">Archive</h1>
        <p className="mt-1 text-sm text-muted">
          Your moments, finished projects and findings. Ask questions or get a summary with AI.
        </p>
      </header>

      <div className="space-y-8 px-4 py-6 md:px-8">
        <div className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
          <AskPanel items={aiItems} todayKey={todayKey} onMatches={setHighlight} />
          <SummaryPanel todayKey={todayKey} />
        </div>
        <Gallery
          events={events}
          highlight={highlight}
          todayKey={todayKey}
          onAdd={store.addEvent}
          onDelete={store.deleteEvent}
        />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Ask

function AskPanel({
  items,
  todayKey,
  onMatches,
}: {
  items: AiItem[];
  todayKey: string;
  onMatches: (ids: Set<string>) => void;
}) {
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [result, setResult] = useState<AskResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  async function ask(q: string) {
    const text = q.trim();
    if (!text || loading) return;
    setQuestion(text);
    setAsked(text);
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      // The server reads your records from the database itself; we only send the question.
      const r = await postJson<AskResult>("/api/ai/ask", { question: text, today: todayKey });
      setResult(r);
      onMatches(new Set(r.matchIds));
    } catch (e) {
      setError((e as Error).message);
      onMatches(new Set());
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    ask(question);
  }

  return (
    <section className="rounded-3xl border border-line bg-surface p-5 shadow-[0_1px_3px_rgb(16_24_40/0.05)] md:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-[#6d64ff] to-brand text-white">
          <Sparkles className="size-5" />
        </span>
        <div>
          <h2 className="text-[16px] font-bold">Ask your archive</h2>
          <p className="text-xs text-muted">Search everything in plain language</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="relative">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          placeholder="e.g. When did I finish my portfolio?"
          aria-label="Ask a question about your archive"
          className="h-12 w-full rounded-full border border-line bg-panel pl-5 pr-14 text-sm outline-none transition-colors placeholder:text-muted focus:border-brand/50 focus:bg-surface"
        />
        <button
          type="submit"
          disabled={!question.trim() || loading}
          aria-label="Ask"
          className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-brand text-white transition-colors hover:bg-brand-strong disabled:opacity-40"
        >
          {loading ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            disabled={loading}
            onClick={() => ask(ex)}
            className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-brand/40 hover:bg-brand-soft hover:text-brand disabled:opacity-50"
          >
            {ex}
          </button>
        ))}
      </div>

      {(loading || result || error) && (
        <div className="mt-5 rounded-2xl bg-panel p-4" aria-live="polite">
          <p className="mb-2 text-xs font-semibold text-muted">“{asked}”</p>
          {loading && (
            <div className="space-y-2">
              <div className="h-3 w-11/12 animate-pulse rounded-full bg-line" />
              <div className="h-3 w-2/3 animate-pulse rounded-full bg-line" />
            </div>
          )}
          {error && <p className="text-sm font-medium text-[var(--ev-health)]">{error}</p>}
          {result && (
            <>
              <p className="text-[14.5px] leading-relaxed">{result.answer}</p>
              {result.matchIds.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {result.matchIds.map((id) => {
                    const item = byId.get(id);
                    if (!item) return null;
                    const Icon = AI_KIND_ICON[item.kind];
                    return (
                      <li key={id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
                        <span
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-white"
                          style={{
                            backgroundColor: item.category
                              ? categoryColor(item.category as CategoryId)
                              : "var(--brand)",
                          }}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{item.title}</span>
                          <span className="block text-xs text-muted">
                            {KIND_LABEL[item.kind]} · {shortDate(item.date)}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-3 text-[11px] text-muted">AI answers can be wrong. Check the linked records.</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ Summary

export function SummaryPanel({ todayKey }: { todayKey: string }) {
  const [period, setPeriod] = useState<SummaryPeriod>("week");
  const [results, setResults] = useState<Partial<Record<SummaryPeriod, SummaryResult>>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const result = results[period];

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const r = await postJson<SummaryResult>("/api/ai/summary", { period, today: todayKey });
      setResults((prev) => ({ ...prev, [period]: r }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-3xl border border-line bg-surface p-5 shadow-[0_1px_3px_rgb(16_24_40/0.05)] md:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
          <NotebookPen className="size-5" />
        </span>
        <div className="flex-1">
          <h2 className="text-[16px] font-bold">Smart summary</h2>
          <p className="text-xs text-muted">A short reflection on your recent days</p>
        </div>
        <div className="flex rounded-full bg-panel p-1" role="tablist">
          {(["week", "month"] as const).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={period === p}
              onClick={() => {
                setPeriod(p);
                setError(null);
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                period === p ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {p === "week" ? "This week" : "This month"}
            </button>
          ))}
        </div>
      </div>

      {!result && !loading && (
        <div className="rounded-2xl border border-dashed border-line p-6 text-center">
          <p className="mb-4 text-sm text-muted">
            Gemini reads your tasks, logs, journal and archive for {period === "week" ? "the last 7 days" : "this month"}{" "}
            and writes a short recap.
          </p>
          <GenerateButton onClick={generate} label="Generate summary" />
        </div>
      )}

      {loading && (
        <div className="space-y-3 rounded-2xl bg-panel p-5" aria-live="polite">
          <div className="h-5 w-1/2 animate-pulse rounded-full bg-line" />
          <div className="h-3 w-full animate-pulse rounded-full bg-line" />
          <div className="h-3 w-5/6 animate-pulse rounded-full bg-line" />
          <div className="h-3 w-2/3 animate-pulse rounded-full bg-line" />
        </div>
      )}

      {error && !loading && <p className="mt-3 text-sm font-medium text-[var(--ev-health)]">{error}</p>}

      {result && !loading && (
        <div className="space-y-4" aria-live="polite">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight">{result.headline}</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink/85">{result.summary}</p>
          </div>
          {result.highlights.length > 0 && (
            <ul className="space-y-1.5">
              {result.highlights.map((h, i) => (
                <li key={i} className="flex gap-2 text-sm">
                  <CircleDashed className="mt-0.5 size-4 shrink-0 text-brand" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <InfoTile icon={Heart} label="Mood" text={result.moodTrend} />
            <InfoTile icon={Compass} label="Next focus" text={result.nextFocus} />
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-muted">Based on {result.itemCount} records · AI can make mistakes</span>
            <button type="button" onClick={generate} className="text-xs font-semibold text-brand hover:underline">
              Regenerate
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function GenerateButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-strong"
    >
      <Sparkles className="size-4" />
      {label}
    </button>
  );
}

function InfoTile({ icon: Icon, label, text }: { icon: LucideIcon; label: string; text: string }) {
  return (
    <div className="rounded-2xl bg-panel p-3">
      <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
        <Icon className="size-3.5" />
        {label}
      </p>
      <p className="text-[13px] leading-snug">{text}</p>
    </div>
  );
}

// ------------------------------------------------------------------ New item

const NEW_TYPES = [
  { kind: "moments", label: "Moment" },
  { kind: "projects", label: "Project" },
  { kind: "findings", label: "Finding" },
] as const;

function NewItemForm({
  todayKey,
  onSave,
  onCancel,
}: {
  todayKey: string;
  onSave: (date: string, item: NewEvent) => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<(typeof NEW_TYPES)[number]["kind"]>("moments");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayKey);
  const [category, setCategory] = useState<CategoryId>("personal");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const t = title.trim();
        if (!t || !date) return;
        onSave(date, { kind, title: t, category });
      }}
      className="mb-5 space-y-4 rounded-2xl border border-line bg-panel p-4 md:p-5"
    >
      <div className="flex flex-wrap gap-2">
        {NEW_TYPES.map((t) => {
          const Icon = KIND_ICON[t.kind]!;
          return (
            <button
              key={t.kind}
              type="button"
              aria-pressed={kind === t.kind}
              onClick={() => setKind(t.kind)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                kind === t.kind ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Icon className="size-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <input
          autoFocus
          required
          maxLength={300}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === "moments" ? "What happened?" : kind === "projects" ? "What did you finish?" : "What did you learn?"}
          aria-label="Title"
          className="h-11 rounded-xl border border-line bg-surface px-4 text-sm outline-none focus:border-brand/50"
        />
        <input
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Date"
          className="h-11 rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-brand/50"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategory(c.id)}
            aria-pressed={category === c.id}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
              category === c.id ? "border-transparent bg-ink text-surface" : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} />
            {c.label}
          </button>
        ))}
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={onCancel} className="h-9 rounded-full px-4 text-sm font-semibold text-muted hover:text-ink">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className="h-9 rounded-full bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-strong disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </div>
    </form>
  );
}

// ------------------------------------------------------------------ Gallery

function Gallery({
  events,
  highlight,
  todayKey,
  onAdd,
  onDelete,
}: {
  events: CalEvent[];
  highlight: Set<string>;
  todayKey: string;
  onAdd: VellumicStore["addEvent"];
  onDelete: (id: string) => void;
}) {
  const [filter, setFilter] = useState<ArchiveFilter>("all");
  const [adding, setAdding] = useState(false);
  const archive = events
    .filter((e) => e.kind === "moments" || e.kind === "projects" || e.kind === "findings")
    .filter((e) => filter === "all" || e.kind === filter)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-lg font-extrabold tracking-tight">Saved items</h2>
        <div className="flex flex-wrap gap-1.5">
          {ARCHIVE_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={filter === k.id}
              onClick={() => setFilter(k.id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                filter === k.id ? "border-transparent bg-ink text-surface" : "border-line text-muted hover:text-ink",
              )}
            >
              {k.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAdding((a) => !a)}
          aria-expanded={adding}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-strong"
        >
          <Plus className="size-4" />
          New item
        </button>
      </div>

      {adding && (
        <NewItemForm
          todayKey={todayKey}
          onCancel={() => setAdding(false)}
          onSave={async (date, item) => {
            setAdding(false);
            await onAdd(date, item);
          }}
        />
      )}

      {archive.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">
          Nothing saved here yet.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {archive.map((e) => {
            const Icon = KIND_ICON[e.kind]!;
            const matched = highlight.has(e.id);
            return (
              <li
                key={e.id}
                className={cn(
                  "group overflow-hidden rounded-2xl border bg-surface transition-shadow hover:shadow-[0_10px_30px_-12px_rgb(17_24_39/0.25)]",
                  matched ? "border-brand ring-2 ring-brand/25" : "border-line",
                )}
              >
                <div
                  className="relative h-24"
                  style={{
                    background: `linear-gradient(135deg, ${categoryColor(e.category)}, color-mix(in oklab, ${categoryColor(e.category)} 55%, white))`,
                  }}
                >
                  <Icon className="absolute bottom-3 left-4 size-7 text-white/90" />
                  {matched && (
                    <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10.5px] font-bold text-brand">
                      <Sparkles className="size-3" /> AI match
                    </span>
                  )}
                </div>
                <div className="flex items-start gap-2 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      {e.kind === "moments" ? "Moment" : e.kind === "projects" ? "Project" : "Finding"} · {shortDate(e.date)}
                    </p>
                    <h3 className="mt-1 text-[15px] font-bold leading-snug">{e.title}</h3>
                  </div>
                  <DeleteButton label={e.title} onClick={() => onDelete(e.id)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
