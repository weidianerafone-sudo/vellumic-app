"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowUp,
  BookOpen,
  CircleCheck,
  CircleDashed,
  Compass,
  Grid2x2,
  Heart,
  History,
  LayoutList,
  Lightbulb,
  LoaderCircle,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fromKey, type DateKey } from "@/lib/dates";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { CATEGORIES, TAGS, categoryColor, type CalEvent, type CategoryId } from "@/lib/mock-data";
import { buildAiItems } from "@/lib/ai/build-items";
import type { AiItem, AskResult, SummaryPeriod, SummaryResult } from "@/lib/ai/types";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageSkeleton } from "@/components/shell/ui";

type ArchiveKind = "moments" | "projects" | "findings";
type Filter = "all" | ArchiveKind;

const TYPES: {
  kind: ArchiveKind;
  label: string;
  plural: string;
  icon: LucideIcon;
  hint: string;
  placeholder: string;
}[] = [
  { kind: "moments", label: "Moment", plural: "Moments", icon: Sparkles, hint: "Something that happened that you want to remember.", placeholder: "What happened?" },
  { kind: "projects", label: "Project", plural: "Projects", icon: Trophy, hint: "Something you finished and are proud of.", placeholder: "What did you finish?" },
  { kind: "findings", label: "Finding", plural: "Findings", icon: Lightbulb, hint: "Something you learned or discovered.", placeholder: "What did you learn?" },
];
const typeOf = (k: CalEvent["kind"]) => TYPES.find((t) => t.kind === k) ?? TYPES[0];
const isArchiveItem = (e: CalEvent) => e.kind === "moments" || e.kind === "projects" || e.kind === "findings";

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
  if (!store) return <PageSkeleton />;
  return <ArchiveScreen store={store} />;
}

type DialogState = { mode: "new"; kind: ArchiveKind } | { mode: "edit"; item: CalEvent } | null;

export function ArchiveScreen({ store }: { store: VellumicStore }) {
  const { todayKey, events, journal } = store;
  const aiItems = useMemo(() => buildAiItems(events, journal), [events, journal]);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"new" | "old">("new");
  const [view, setView] = useState<"grid" | "timeline">("grid");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [flash, setFlash] = useState<{ id?: string; title: string } | null>(null);

  const all = useMemo(() => events.filter(isArchiveItem), [events]);
  const counts = useMemo(() => {
    const c = { moments: 0, projects: 0, findings: 0 } as Record<ArchiveKind, number>;
    for (const e of all) c[e.kind as ArchiveKind]++;
    return c;
  }, [all]);
  const thisMonth = all.filter((e) => e.date.slice(0, 7) === todayKey.slice(0, 7)).length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter((e) => filter === "all" || e.kind === filter)
      .filter(
        (e) =>
          !q ||
          e.title.toLowerCase().includes(q) ||
          e.notes?.toLowerCase().includes(q) ||
          e.tags?.some((t) => t.toLowerCase().includes(q)),
      )
      .sort((a, b) => (sort === "new" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  }, [all, filter, query, sort]);

  // "On this day": something saved on the same day of an earlier month or year.
  const memory = useMemo(
    () =>
      all
        .filter((e) => e.date < todayKey && e.date.slice(8) === todayKey.slice(8))
        .sort((a, b) => b.date.localeCompare(a.date))[0],
    [all, todayKey],
  );

  // After saving, briefly highlight the new card and scroll it into view.
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 4000);
    if (flash.id) {
      requestAnimationFrame(() =>
        document.getElementById(`archive-${flash.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }),
      );
    }
    return () => clearTimeout(t);
  }, [flash]);

  // When a newly created item gets its real id from the database, follow it.
  const prevIds = useRef(new Set(all.map((e) => e.id)));
  useEffect(() => {
    const fresh = all.find((e) => !prevIds.current.has(e.id) && !e.id.startsWith("temp-"));
    prevIds.current = new Set(all.map((e) => e.id));
    if (fresh && flash && !flash.id && fresh.title === flash.title) setFlash({ id: fresh.id, title: fresh.title });
  }, [all, flash]);

  return (
    <div className="scroll-slim h-full overflow-y-auto">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 md:px-8">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">Archive</h1>
          <p className="mt-1 text-sm text-muted">
            {all.length
              ? `${all.length} saved ${all.length === 1 ? "item" : "items"} · ${thisMonth} this month`
              : "Keep the moments, finished projects and lessons worth remembering."}
          </p>
        </div>
        <Button onClick={() => setDialog({ mode: "new", kind: filter === "all" ? "moments" : filter })}>
          <Plus className="size-4" /> New item
        </Button>
      </header>

      <div className="grid gap-6 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* ---------------- left: your items ---------------- */}
        <div className="min-w-0 space-y-5">
          {/* Type cards */}
          <div className="grid grid-cols-3 gap-3">
            {TYPES.map((t) => {
              const active = filter === t.kind;
              return (
                <div
                  key={t.kind}
                  role="button"
                  tabIndex={0}
                  aria-pressed={active}
                  onClick={() => setFilter(active ? "all" : t.kind)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setFilter(active ? "all" : t.kind)}
                  className={cn(
                    "group relative cursor-pointer rounded-3xl border p-4 transition-all md:p-5",
                    active ? "border-transparent bg-brand text-on-brand shadow-lg" : "border-line bg-surface hover:border-faint hover:shadow-md",
                  )}
                >
                  <t.icon className={cn("mb-3 size-5", active ? "" : "text-muted")} />
                  <div className="text-[26px] font-extrabold leading-none md:text-[30px]">{counts[t.kind]}</div>
                  <div className={cn("mt-1 text-xs font-semibold md:text-sm", active ? "opacity-80" : "text-muted")}>{t.plural}</div>
                  <button
                    type="button"
                    aria-label={`New ${t.label.toLowerCase()}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDialog({ mode: "new", kind: t.kind });
                    }}
                    className={cn(
                      "absolute right-3 top-3 grid size-8 place-items-center rounded-full transition-colors",
                      active ? "bg-surface/15 hover:bg-surface/25" : "bg-panel hover:bg-brand hover:text-on-brand",
                    )}
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Toolbar */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search titles, notes or tags…"
                aria-label="Search the archive"
                className="h-10 w-full rounded-full border border-line bg-panel pl-10 pr-9 text-sm outline-none focus:border-brand focus:bg-surface"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink">
                  <X className="size-4" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-full bg-panel p-1" role="tablist" aria-label="Type">
                {(["all", ...TYPES.map((t) => t.kind)] as Filter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="tab"
                    aria-selected={filter === f}
                    onClick={() => setFilter(f)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                      filter === f ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                    )}
                  >
                    {f === "all" ? "All" : typeOf(f).plural}
                  </button>
                ))}
              </div>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as "new" | "old")}
                aria-label="Sort"
                className="h-9 rounded-full border border-line bg-surface px-3 text-xs font-semibold outline-none"
              >
                <option value="new">Newest</option>
                <option value="old">Oldest</option>
              </select>
              <div className="flex rounded-full border border-line p-0.5">
                {(
                  [
                    ["grid", Grid2x2, "Grid"],
                    ["timeline", LayoutList, "Timeline"],
                  ] as const
                ).map(([v, Icon, label]) => (
                  <button
                    key={v}
                    type="button"
                    aria-label={label}
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={cn("grid size-8 place-items-center rounded-full", view === v ? "bg-brand text-on-brand" : "text-muted hover:text-ink")}
                  >
                    <Icon className="size-4" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {flash && (
            <div role="status" className="flex items-center gap-2 rounded-2xl bg-brand px-4 py-3 text-sm font-semibold text-on-brand animate-in fade-in slide-in-from-top-2">
              <CircleCheck className="size-4" /> Saved “{flash.title}” to your archive
            </div>
          )}

          {memory && !query && filter === "all" && (
            <button
              type="button"
              onClick={() => setDialog({ mode: "edit", item: memory })}
              className="flex w-full items-center gap-4 rounded-3xl border border-line bg-panel p-4 text-left transition-colors hover:border-faint"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-surface">
                <History className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold uppercase tracking-wider text-muted">On this day · {shortDate(memory.date)}</span>
                <span className="block truncate text-[15px] font-semibold">{memory.title}</span>
              </span>
            </button>
          )}

          {all.length === 0 ? (
            <EmptyArchive onNew={(kind) => setDialog({ mode: "new", kind })} />
          ) : shown.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-line p-10 text-center text-sm text-muted">
              No items match. Try another word or type.
            </p>
          ) : view === "grid" ? (
            <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {shown.map((e) => (
                <ItemCard
                  key={e.id}
                  e={e}
                  matched={highlight.has(e.id)}
                  fresh={!!flash?.id && flash.id === e.id}
                  onOpen={() => setDialog({ mode: "edit", item: e })}
                  onDelete={() => store.deleteEvent(e.id)}
                />
              ))}
            </ul>
          ) : (
            <Timeline items={shown} matched={highlight} onOpen={(e) => setDialog({ mode: "edit", item: e })} />
          )}
        </div>

        {/* ---------------- right: AI ---------------- */}
        <aside className="min-w-0 space-y-6">
          <AskPanel items={aiItems} todayKey={todayKey} onMatches={setHighlight} />
          <SummaryPanel todayKey={todayKey} />
        </aside>
      </div>

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
          {dialog && (
            <ItemForm
              key={dialog.mode === "edit" ? dialog.item.id : `new-${dialog.kind}`}
              initial={dialog.mode === "edit" ? dialog.item : undefined}
              defaultKind={dialog.mode === "new" ? dialog.kind : "moments"}
              todayKey={todayKey}
              onCancel={() => setDialog(null)}
              onDelete={
                dialog.mode === "edit"
                  ? () => {
                      store.deleteEvent(dialog.item.id);
                      setDialog(null);
                    }
                  : undefined
              }
              onSave={(date, fields) => {
                if (dialog.mode === "edit") {
                  store.updateEvent(dialog.item.id, { ...fields, date });
                } else {
                  store.addEvent(date, fields);
                  // Show everything so the new item is visible, then highlight it.
                  setFilter("all");
                  setQuery("");
                  setFlash({ title: fields.title });
                }
                setDialog(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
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
        <span className="grid size-10 place-items-center rounded-xl bg-brand text-on-brand">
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
          className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-brand text-on-brand transition-colors hover:bg-brand-strong disabled:opacity-40"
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
                              : "var(--ev-work)",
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
      className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong"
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


// ------------------------------------------------------------------ Item card

function ItemCard({
  e,
  matched,
  fresh,
  onOpen,
  onDelete,
}: {
  e: CalEvent;
  matched: boolean;
  fresh: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const t = typeOf(e.kind);
  const color = categoryColor(e.category);
  const cat = CATEGORIES.find((c) => c.id === e.category)!;
  return (
    <li
      id={`archive-${e.id}`}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-3xl border bg-surface transition-all animate-in fade-in hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-16px_rgb(0_0_0/0.35)]",
        matched || fresh ? "border-brand ring-2 ring-brand/30" : "border-line",
      )}
    >
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col text-left" aria-label={`Open ${e.title}`}>
        <div
          className="relative h-28 overflow-hidden"
          style={{ background: `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 45%, white))` }}
        >
          <t.icon className="absolute -bottom-4 -right-3 size-24 text-white/20" strokeWidth={1.5} />
          <span className="absolute left-4 top-4 flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-black">
            <t.icon className="size-3.5" /> {t.label}
          </span>
          {(matched || fresh) && (
            <span className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-black/80 px-2 py-1 text-[10.5px] font-bold text-white">
              <Sparkles className="size-3" /> {fresh ? "New" : "AI match"}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{shortDate(e.date)}</p>
          <h3 className="mt-1 text-[15px] font-bold leading-snug">{e.title}</h3>
          {e.notes && <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-muted">{e.notes}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
            <span className="flex items-center gap-1.5 rounded-full bg-panel px-2.5 py-1 text-[11px] font-semibold">
              <span className="size-2 rounded-full" style={{ backgroundColor: cat.color }} /> {cat.label}
            </span>
            {e.tags?.map((tag) => (
              <span key={tag} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
                #{tag}
              </span>
            ))}
          </div>
        </div>
      </button>
      <div className="absolute bottom-3 right-3 flex gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100">
        <button type="button" onClick={onOpen} aria-label="Edit" className="grid size-8 place-items-center rounded-full border border-line bg-surface hover:bg-panel">
          <Pencil className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label="Delete"
          className="grid size-8 place-items-center rounded-full border border-line bg-surface text-muted hover:text-[var(--ev-health)]"
        >
          <X className="size-4" />
        </button>
      </div>
    </li>
  );
}

// ------------------------------------------------------------------ Timeline

function Timeline({ items, matched, onOpen }: { items: CalEvent[]; matched: Set<string>; onOpen: (e: CalEvent) => void }) {
  const groups = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const e of items) map.set(e.date.slice(0, 7), [...(map.get(e.date.slice(0, 7)) ?? []), e]);
    return [...map.entries()];
  }, [items]);

  return (
    <div className="space-y-8">
      {groups.map(([month, list]) => (
        <section key={month}>
          <h3 className="mb-3 text-sm font-extrabold tracking-tight">
            {fromKey(`${month}-01`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            <span className="ml-2 text-xs font-semibold text-muted">{list.length}</span>
          </h3>
          <ol className="relative ml-4 space-y-3 border-l-2 border-line pl-6">
            {list.map((e) => {
              const t = typeOf(e.kind);
              return (
                <li key={e.id} id={`archive-${e.id}`} className="relative">
                  <span
                    className="absolute -left-[41px] top-2 grid size-8 place-items-center rounded-full text-white ring-4 ring-surface"
                    style={{ backgroundColor: categoryColor(e.category) }}
                  >
                    <t.icon className="size-4" />
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpen(e)}
                    className={cn(
                      "w-full rounded-2xl border bg-surface p-3.5 text-left transition-colors hover:border-faint",
                      matched.has(e.id) ? "border-brand ring-2 ring-brand/30" : "border-line",
                    )}
                  >
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">
                      {t.label} · {shortDate(e.date)}
                    </span>
                    <span className="mt-0.5 block text-[15px] font-semibold">{e.title}</span>
                    {e.notes && <span className="mt-1 line-clamp-2 block text-sm text-muted">{e.notes}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Empty state

function EmptyArchive({ onNew }: { onNew: (kind: ArchiveKind) => void }) {
  return (
    <div className="rounded-3xl border border-dashed border-line p-6 text-center md:p-10">
      <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-panel">
        <Sparkles className="size-6" />
      </div>
      <h2 className="text-lg font-extrabold tracking-tight">Start your archive</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">
        Save the things worth remembering. Later you can search them, or ask AI questions like “what did I finish this
        month?”
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {TYPES.map((t) => (
          <button
            key={t.kind}
            type="button"
            onClick={() => onNew(t.kind)}
            className="rounded-2xl border border-line bg-surface p-4 text-left transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
          >
            <t.icon className="mb-2 size-5" />
            <span className="block text-sm font-bold">Add a {t.label.toLowerCase()}</span>
            <span className="mt-0.5 block text-xs text-muted">{t.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Create / edit

function ItemForm({
  initial,
  defaultKind,
  todayKey,
  onSave,
  onCancel,
  onDelete,
}: {
  initial?: CalEvent;
  defaultKind: ArchiveKind;
  todayKey: DateKey;
  onSave: (date: DateKey, fields: { kind: ArchiveKind; title: string; category: CategoryId; notes?: string; tags: string[] }) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [kind, setKind] = useState<ArchiveKind>((initial?.kind as ArchiveKind) ?? defaultKind);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [date, setDate] = useState<DateKey>(initial?.date ?? todayKey);
  const [category, setCategory] = useState<CategoryId>(initial?.category ?? "personal");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [error, setError] = useState<string | null>(null);
  const t = typeOf(kind);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("Please give it a title.");
    onSave(date, { kind, title: title.trim(), category, notes: notes.trim() || undefined, tags });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{initial ? `Edit ${t.label.toLowerCase()}` : "Save to your archive"}</DialogTitle>
        <DialogDescription>{t.hint}</DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Type">
        {TYPES.map((x) => (
          <button
            key={x.kind}
            type="button"
            role="radio"
            aria-checked={kind === x.kind}
            onClick={() => setKind(x.kind)}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-2xl border py-3 text-xs font-semibold transition-colors",
              kind === x.kind ? "border-transparent bg-brand text-on-brand" : "border-line hover:border-faint",
            )}
          >
            <x.icon className="size-5" /> {x.label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <label htmlFor="arc-title" className="text-sm font-semibold">
          Title
        </label>
        <input
          id="arc-title"
          autoFocus
          maxLength={300}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setError(null);
          }}
          placeholder={t.placeholder}
          className="h-10 w-full rounded-xl border border-line bg-background px-3 text-sm outline-none focus:border-brand"
        />
      </div>

      <div className="space-y-2">
        <span className="text-sm font-semibold">Date</span>
        <DatePicker value={date} onChange={setDate} todayKey={todayKey} portal={false} />
      </div>

      <div className="space-y-2">
        <span className="text-sm font-semibold">Category</span>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                category === c.id ? "border-transparent bg-brand text-on-brand" : "border-line text-muted hover:text-ink",
              )}
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} /> {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="arc-notes" className="text-sm font-semibold">
          Notes
        </label>
        <textarea
          id="arc-notes"
          rows={3}
          maxLength={20000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Details, why it mattered, links…"
          className="w-full rounded-xl border border-line bg-background px-3 py-2 text-sm outline-none focus:border-brand"
        />
      </div>

      <div className="space-y-2">
        <span className="text-sm font-semibold">Tags</span>
        <div className="flex flex-wrap gap-1.5">
          {TAGS.map((tag) => {
            const on = tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                onClick={() => setTags(on ? tags.filter((x) => x !== tag) : [...tags, tag])}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                  on ? "border-transparent bg-brand text-on-brand" : "border-line text-muted hover:text-ink",
                )}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-[var(--ev-health)]">
          {error}
        </p>
      )}

      <DialogFooter className="pt-1">
        {onDelete && (
          <Button type="button" variant="destructive" onClick={onDelete} className="sm:mr-auto">
            Delete
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">{initial ? "Save" : "Save item"}</Button>
      </DialogFooter>
    </form>
  );
}
