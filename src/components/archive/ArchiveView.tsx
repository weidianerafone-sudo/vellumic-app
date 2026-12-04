"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowUp,
  BookOpen,
  CircleCheck,
  Grid2x2,
  History,
  LayoutList,
  List,
  LoaderCircle,
  NotebookPen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fromKey, type DateKey } from "@/lib/dates";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { CATEGORIES, TAGS, categoryColor, type CalEvent, type CategoryId } from "@/lib/mock-data";
import { buildAiItems } from "@/lib/ai/build-items";
import type { AiItem, AskResult } from "@/lib/ai/types";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { SummaryPanel } from "@/components/ai/SummaryPanel";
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

// Kept so other pages can import the panel from here too.
export { SummaryPanel };

type ArchiveKind = "moments" | "projects" | "findings";
type Filter = "all" | ArchiveKind;
type View = "grid" | "list" | "timeline";

const TYPES: { kind: ArchiveKind; label: string; plural: string; hint: string; placeholder: string }[] = [
  { kind: "moments", label: "Moment", plural: "Moments", hint: "Something that happened that you want to remember.", placeholder: "What happened?" },
  { kind: "projects", label: "Project", plural: "Projects", hint: "Something you finished and are proud of.", placeholder: "What did you finish?" },
  { kind: "findings", label: "Finding", plural: "Findings", hint: "Something you learned or discovered.", placeholder: "What did you learn?" },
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

/** Append text to today's journal and save it. Used by "Add to journal" on reviews. */
export function useAddToJournal(store: VellumicStore) {
  return async (text: string) => {
    const current = store.journal[store.todayKey]?.excerpt ?? "";
    const next = current.trim() ? `${current.replace(/\s+$/, "")}\n\n${text}` : text;
    store.editJournalText(store.todayKey, next);
    return store.saveJournalText(store.todayKey, next);
  };
}

type DialogState = { mode: "new"; kind: ArchiveKind } | { mode: "edit"; item: CalEvent } | null;

export function ArchiveScreen({ store }: { store: VellumicStore }) {
  const { todayKey, events, journal } = store;
  const aiItems = useMemo(() => buildAiItems(events, journal), [events, journal]);
  const addToJournal = useAddToJournal(store);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"new" | "old" | "az">("new");
  const [view, setView] = useState<View>("grid");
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
      .filter((e) => !q || e.title.toLowerCase().includes(q) || e.notes?.toLowerCase().includes(q) || e.tags?.some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) =>
        sort === "az" ? a.title.localeCompare(b.title) : sort === "new" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
      );
  }, [all, filter, query, sort]);
  const pinned = shown.filter((e) => e.pinned);
  const rest = shown.filter((e) => !e.pinned);

  // "On this day": something saved on the same day of an earlier month or year.
  const memory = useMemo(
    () => all.filter((e) => e.date < todayKey && e.date.slice(8) === todayKey.slice(8)).sort((a, b) => b.date.localeCompare(a.date))[0],
    [all, todayKey],
  );

  // After saving, briefly highlight the new item and scroll it into view.
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 4000);
    if (flash.id) requestAnimationFrame(() => document.getElementById(`archive-${flash.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    return () => clearTimeout(t);
  }, [flash]);

  // When the new item gets its real id from the database, follow it.
  const prevIds = useRef(new Set(all.map((e) => e.id)));
  useEffect(() => {
    const fresh = all.find((e) => !prevIds.current.has(e.id) && !e.id.startsWith("temp-"));
    prevIds.current = new Set(all.map((e) => e.id));
    if (fresh && flash && !flash.id && fresh.title === flash.title) setFlash({ id: fresh.id, title: fresh.title });
  }, [all, flash]);

  const cardProps = (e: CalEvent) => ({
    e,
    matched: highlight.has(e.id),
    fresh: !!flash?.id && flash.id === e.id,
    onOpen: () => setDialog({ mode: "edit", item: e }),
    onDelete: () => store.deleteEvent(e.id),
    onPin: () => store.updateEvent(e.id, { pinned: !e.pinned }),
  });

  const renderItems = (items: CalEvent[]) =>
    view === "grid" ? (
      <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {items.map((e) => (
          <ItemCard key={e.id} {...cardProps(e)} />
        ))}
      </ul>
    ) : view === "list" ? (
      <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
        {items.map((e) => (
          <ItemRow key={e.id} {...cardProps(e)} />
        ))}
      </ul>
    ) : (
      <Timeline items={items} matched={highlight} onOpen={(e) => setDialog({ mode: "edit", item: e })} />
    );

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
          {/* Overview strip: also the type filter */}
          <div className="grid grid-cols-4 divide-x divide-line overflow-hidden rounded-3xl border border-line bg-surface" role="tablist" aria-label="Type">
            {([["all", "All", all.length], ...TYPES.map((t) => [t.kind, t.plural, counts[t.kind]] as const)] as const).map(([id, label, n]) => {
              const active = filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(id as Filter)}
                  className={cn("relative px-3 py-4 text-left transition-colors md:px-5", active ? "bg-panel" : "hover:bg-panel/60")}
                >
                  <span className="block text-[26px] font-extrabold leading-none tabular-nums md:text-[30px]">{n}</span>
                  <span className={cn("mt-1.5 block truncate text-xs font-semibold", active ? "text-ink" : "text-muted")}>{label}</span>
                  <span className={cn("absolute inset-x-3 bottom-0 h-0.5 rounded-full transition-colors md:inset-x-5", active ? "bg-brand" : "bg-transparent")} />
                </button>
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
            <div className="flex items-center gap-2">
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                aria-label="Sort"
                className="h-10 rounded-full border border-line bg-surface px-3.5 text-xs font-semibold outline-none"
              >
                <option value="new">Newest first</option>
                <option value="old">Oldest first</option>
                <option value="az">Title A–Z</option>
              </select>
              <div className="flex rounded-full border border-line p-0.5" role="radiogroup" aria-label="View">
                {(
                  [
                    ["grid", Grid2x2, "Grid"],
                    ["list", List, "List"],
                    ["timeline", LayoutList, "Timeline"],
                  ] as const
                ).map(([v, Icon, label]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={view === v}
                    aria-label={label}
                    title={label}
                    onClick={() => setView(v)}
                    className={cn("grid size-9 place-items-center rounded-full", view === v ? "bg-brand text-on-brand" : "text-muted hover:text-ink")}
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
              className="flex w-full items-center gap-4 rounded-3xl border border-line bg-panel px-5 py-4 text-left transition-colors hover:border-faint"
            >
              <History className="size-5 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">On this day · {shortDate(memory.date)}</span>
                <span className="block truncate text-[15px] font-semibold">{memory.title}</span>
              </span>
            </button>
          )}

          {all.length === 0 ? (
            <EmptyArchive onNew={(kind) => setDialog({ mode: "new", kind })} />
          ) : shown.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-line p-10 text-center text-sm text-muted">No items match. Try another word or type.</p>
          ) : (
            <div className="space-y-6">
              {pinned.length > 0 && (
                <section className="space-y-3">
                  <SectionLabel icon={Pin} label="Pinned" count={pinned.length} />
                  {renderItems(pinned)}
                </section>
              )}
              {rest.length > 0 && (
                <section className="space-y-3">
                  {pinned.length > 0 && <SectionLabel label="Everything else" count={rest.length} />}
                  {renderItems(rest)}
                </section>
              )}
            </div>
          )}
        </div>

        {/* ---------------- right: AI ---------------- */}
        <aside className="min-w-0 space-y-6">
          <AskPanel items={aiItems} todayKey={todayKey} onMatches={setHighlight} />
          <SummaryPanel todayKey={todayKey} onAddToJournal={addToJournal} />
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

function SectionLabel({ icon: Icon, label, count }: { icon?: LucideIcon; label: string; count: number }) {
  return (
    <p className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-muted">
      {Icon && <Icon className="size-3.5" />} {label} <span className="font-semibold">· {count}</span>
    </p>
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


// ------------------------------------------------------------------ Items

type ItemProps = {
  e: CalEvent;
  matched: boolean;
  fresh: boolean;
  onOpen: () => void;
  onDelete: () => void;
  onPin: () => void;
};

function ItemActions({ e, onOpen, onDelete, onPin }: Pick<ItemProps, "e" | "onOpen" | "onDelete" | "onPin">) {
  const btn = "grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-panel hover:text-ink";
  return (
    <div className="flex items-center gap-0.5">
      <button type="button" onClick={onPin} aria-label={e.pinned ? "Unpin" : "Pin to top"} title={e.pinned ? "Unpin" : "Pin to top"} className={cn(btn, e.pinned && "text-ink")}>
        {e.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
      </button>
      <button type="button" onClick={onOpen} aria-label="Edit" title="Edit" className={btn}>
        <Pencil className="size-4" />
      </button>
      <button type="button" onClick={onDelete} aria-label="Delete" title="Delete" className={cn(btn, "hover:text-[var(--ev-health)]")}>
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

function Badge({ children, tone }: { children: ReactNode; tone?: "strong" }) {
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider", tone === "strong" ? "bg-brand text-on-brand" : "bg-panel text-muted")}>
      {children}
    </span>
  );
}

/** Editorial card: a thin category line, type and date, title, notes, tags. */
function ItemCard({ e, matched, fresh, onOpen, onDelete, onPin }: ItemProps) {
  const t = typeOf(e.kind);
  const cat = CATEGORIES.find((c) => c.id === e.category)!;
  return (
    <li
      id={`archive-${e.id}`}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-3xl border bg-surface transition-all animate-in fade-in hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_rgb(0_0_0/0.35)]",
        matched || fresh ? "border-brand ring-2 ring-brand/25" : "border-line",
      )}
    >
      <span className="h-1 w-full" style={{ backgroundColor: cat.color }} aria-hidden />
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col p-5 text-left" aria-label={`Open ${e.title}`}>
        <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted">
          {t.label}
          <span className="size-1 rounded-full bg-faint" />
          {shortDate(e.date)}
          {e.pinned && <Pin className="ml-auto size-3.5 text-ink" />}
        </span>
        <span className="mt-2 text-[17px] font-bold leading-snug tracking-tight">{e.title}</span>
        {e.notes && <span className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{e.notes}</span>}
        {!!e.tags?.length && (
          <span className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {e.tags.map((tag) => (
              <span key={tag}>#{tag.toLowerCase().replace(/\s+/g, "")}</span>
            ))}
          </span>
        )}
      </button>
      <div className="flex items-center justify-between border-t border-line px-5 py-2.5">
        <span className="flex items-center gap-2 text-xs font-semibold">
          <span className="size-2 rounded-full" style={{ backgroundColor: cat.color }} />
          {cat.label}
          {fresh && <Badge tone="strong">New</Badge>}
          {matched && !fresh && <Badge tone="strong">Match</Badge>}
        </span>
        <div className="opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <ItemActions e={e} onOpen={onOpen} onDelete={onDelete} onPin={onPin} />
        </div>
      </div>
    </li>
  );
}

/** Compact row for the list view. */
function ItemRow({ e, matched, fresh, onOpen, onDelete, onPin }: ItemProps) {
  const t = typeOf(e.kind);
  const cat = CATEGORIES.find((c) => c.id === e.category)!;
  return (
    <li id={`archive-${e.id}`} className={cn("group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-panel md:px-5", (matched || fresh) && "bg-brand-soft")}>
      <span className="h-10 w-1 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} aria-hidden />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[15px] font-semibold">
          {e.pinned && <Pin className="mr-1.5 inline size-3.5 -translate-y-px" />}
          {e.title}
        </span>
        <span className="block truncate text-xs text-muted">
          {t.label} · {shortDate(e.date)} · {cat.label}
          {e.notes ? ` · ${e.notes}` : ""}
        </span>
      </button>
      <div className="shrink-0 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
        <ItemActions e={e} onOpen={onOpen} onDelete={onDelete} onPin={onPin} />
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
          <h3 className="mb-3 flex items-baseline gap-2 text-sm font-extrabold tracking-tight">
            {fromKey(`${month}-01`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            <span className="text-xs font-semibold text-muted">{list.length}</span>
          </h3>
          <ol className="relative ml-1.5 space-y-3 border-l-2 border-line pl-6">
            {list.map((e) => {
              const t = typeOf(e.kind);
              return (
                <li key={e.id} id={`archive-${e.id}`} className="relative">
                  <span className="absolute -left-[31px] top-4 size-3.5 rounded-full ring-4 ring-surface" style={{ backgroundColor: categoryColor(e.category) }} />
                  <button
                    type="button"
                    onClick={() => onOpen(e)}
                    className={cn("w-full rounded-2xl border bg-surface p-4 text-left transition-colors hover:border-faint", matched.has(e.id) ? "border-brand ring-2 ring-brand/25" : "border-line")}
                  >
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">
                      {t.label} · {shortDate(e.date)}
                    </span>
                    <span className="mt-1 block text-[15px] font-semibold">{e.title}</span>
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
    <div className="rounded-3xl border border-dashed border-line p-6 md:p-10">
      <h2 className="text-center text-lg font-extrabold tracking-tight">Start your archive</h2>
      <p className="mx-auto mt-1 max-w-md text-center text-sm text-muted">
        Save the things worth remembering. Later you can search them, or ask AI questions like “what did I finish this month?”
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {TYPES.map((t) => (
          <button
            key={t.kind}
            type="button"
            onClick={() => onNew(t.kind)}
            className="rounded-2xl border border-line bg-surface p-5 text-left transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{t.label}</span>
            <span className="mt-1 block text-sm font-semibold leading-snug">{t.hint}</span>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold">
              <Plus className="size-3.5" /> Add one
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Create / edit

type ItemFields = { kind: ArchiveKind; title: string; category: CategoryId; notes?: string; tags: string[]; pinned: boolean };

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
  onSave: (date: DateKey, fields: ItemFields) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [kind, setKind] = useState<ArchiveKind>((initial?.kind as ArchiveKind) ?? defaultKind);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [date, setDate] = useState<DateKey>(initial?.date ?? todayKey);
  const [category, setCategory] = useState<CategoryId>(initial?.category ?? "personal");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [pinned, setPinned] = useState(!!initial?.pinned);
  const [error, setError] = useState<string | null>(null);
  const t = typeOf(kind);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("Please give it a title.");
    onSave(date, { kind, title: title.trim(), category, notes: notes.trim() || undefined, tags, pinned });
  }

  const chip = (on: boolean) =>
    cn("rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors", on ? "border-transparent bg-brand text-on-brand" : "border-line text-muted hover:text-ink");

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{initial ? `Edit ${t.label.toLowerCase()}` : "Save to your archive"}</DialogTitle>
        <DialogDescription>{t.hint}</DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-3 rounded-full bg-panel p-1" role="radiogroup" aria-label="Type">
        {TYPES.map((x) => (
          <button
            key={x.kind}
            type="button"
            role="radio"
            aria-checked={kind === x.kind}
            onClick={() => setKind(x.kind)}
            className={cn("rounded-full py-2 text-xs font-semibold transition-colors", kind === x.kind ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}
          >
            {x.label}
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
            <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)} className={cn(chip(category === c.id), "flex items-center gap-1.5")}>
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
              <button key={tag} type="button" aria-pressed={on} onClick={() => setTags(on ? tags.filter((x) => x !== tag) : [...tags, tag])} className={chip(on)}>
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
        <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="size-4 accent-[var(--brand)]" />
        Pin to the top of the archive
      </label>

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
