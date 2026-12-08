"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowUp,
  BookOpen,
  CircleCheck,
  Flame,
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
  Shuffle,
  Sparkles,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fromKey } from "@/lib/dates";
import { currentLocale, getLang, translate, useT } from "@/lib/i18n";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { categoryColor, categoryOf, type CalEvent, type CategoryId } from "@/lib/mock-data";
import { buildAiItems } from "@/lib/ai/build-items";
import { categoryCounts, monthlyCounts, saveStreak, topTags } from "@/lib/archive-stats";
import { stripMarkdown } from "@/lib/markdown";
import type { AiItem, AskResult } from "@/lib/ai/types";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { SummaryPanel } from "@/components/ai/SummaryPanel";
import { Button } from "@/components/ui/button";
import { EventEditor, draftFromEvent, draftToFields, newDraft, type Draft } from "@/components/ui/event-editor";
import { StoredImage } from "@/components/ui/photo-field";
import { PageSkeleton } from "@/components/shell/ui";
import { TagChip } from "@/components/ui/tag-chip";

// Kept so other pages can import the panel from here too.
export { SummaryPanel };

type ArchiveKind = "moments" | "projects" | "findings";
const ARCHIVE_KINDS: ArchiveKind[] = ["moments", "projects", "findings"];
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
  fromKey(key).toLocaleDateString(currentLocale(), { month: "short", day: "numeric", year: "numeric" });

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(translate(getLang(), data.error ?? "Something went wrong. Please try again."));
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

export function ArchiveScreen({ store }: { store: VellumicStore }) {
  const { todayKey, events, journal } = store;
  const aiItems = useMemo(() => buildAiItems(events, journal), [events, journal]);
  const addToJournal = useAddToJournal(store);
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<"new" | "old" | "az">("new");
  const [view, setView] = useState<View>("grid");
  const [draft, setDraft] = useState<Draft | null>(null);
  const openNew = (kind: ArchiveKind) => setDraft(newDraft(todayKey, undefined, kind));
  const openEdit = (e: CalEvent) => setDraft(draftFromEvent(e));
  const [flash, setFlash] = useState<{ id?: string; title: string } | null>(null);
  const { t } = useT();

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
      .filter((e) => !cat || e.category === cat)
      .filter((e) => !tag || e.tags?.some((x) => x.toLowerCase() === tag.toLowerCase()))
      .filter((e) => !q || e.title.toLowerCase().includes(q) || e.notes?.toLowerCase().includes(q) || e.tags?.some((tag) => tag.toLowerCase().includes(q)))
      .sort((a, b) =>
        sort === "az" ? a.title.localeCompare(b.title) : sort === "new" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
      );
  }, [all, filter, query, sort, cat, tag]);
  const tags = useMemo(() => topTags(all, 8), [all]);
  const cats = useMemo(() => categoryCounts(all), [all]);
  const narrowed = !!(query || cat || tag);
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
    const timer = setTimeout(() => setFlash(null), 4000);
    if (flash.id) requestAnimationFrame(() => document.getElementById(`archive-${flash.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    return () => clearTimeout(timer);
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
    onOpen: () => openEdit(e),
    onDelete: () => store.deleteEvent(e.id),
    onPin: () => store.updateEvent(e.id, { pinned: !e.pinned }),
  });

  const renderItems = (items: CalEvent[]) =>
    view === "grid" ? (
      <ul className="columns-1 gap-4 sm:columns-2 2xl:columns-3">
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
      <Timeline items={items} matched={highlight} onOpen={(e) => openEdit(e)} />
    );

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 md:px-8">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">{t("Archive")}</h1>
          <p className="mt-1 text-sm text-muted">
            {all.length
              ? `${t(all.length === 1 ? "{n} saved item" : "{n} saved items", { n: all.length })} · ${t("{n} this month", { n: thisMonth })}`
              : t("Keep the moments, finished projects and lessons worth remembering.")}
          </p>
        </div>
        <Button onClick={() => openNew(filter === "all" ? "moments" : filter)}>
          <Plus className="size-4" /> {t("New item")}
        </Button>
      </header>

      <div className="grid gap-6 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* ---------------- left: your items ---------------- */}
        <div className="min-w-0 space-y-5">
          {/* Overview strip: also the type filter */}
          <div className="grid grid-cols-4 divide-x divide-line overflow-hidden rounded-3xl border border-line bg-surface" role="tablist" aria-label={t("Type")}>
            {([["all", "All", all.length], ...TYPES.map((x) => [x.kind, x.plural, counts[x.kind]] as const)] as const).map(([id, label, n]) => {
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
                  <span className={cn("mt-1.5 block truncate text-xs font-semibold", active ? "text-ink" : "text-muted")}>{t(label)}</span>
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
                placeholder={t("Search titles, notes or tags…")}
                aria-label={t("Search the archive")}
                className="h-10 w-full rounded-full border border-line bg-panel pl-10 pr-9 text-sm outline-none focus:border-brand focus:bg-surface"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label={t("Clear search")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink">
                  <X className="size-4" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                aria-label={t("Sort")}
                className="h-10 rounded-full border border-line bg-surface px-3.5 text-xs font-semibold outline-none"
              >
                <option value="new">{t("Newest first")}</option>
                <option value="old">{t("Oldest first")}</option>
                <option value="az">{t("Title A–Z")}</option>
              </select>
              <div className="flex rounded-full border border-line p-0.5" role="radiogroup" aria-label={t("View")}>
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
                    aria-label={t(label)}
                    title={t(label)}
                    onClick={() => setView(v)}
                    className={cn("grid size-9 place-items-center rounded-full", view === v ? "bg-brand text-on-brand" : "text-muted hover:text-ink")}
                  >
                    <Icon className="size-4" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(cats.length > 1 || tags.length > 0) && (
            <div
              className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
              aria-label={t("Filter by category or tag")}
            >
              {cats.length > 1 &&
                cats.map((c) => {
                  const on = cat === c.category;
                  return (
                    <button
                      key={c.category}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setCat(on ? null : (c.category as CategoryId))}
                      className={cn(
                        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                        on ? "border-transparent bg-ink text-surface" : "border-line text-muted hover:text-ink",
                      )}
                    >
                      <span className="size-2 rounded-full" style={{ backgroundColor: categoryColor(c.category as CategoryId) }} />
                      {t(categoryOf(c.category as CategoryId).label)}
                    </button>
                  );
                })}
              {cats.length > 1 && tags.length > 0 && <span className="my-1.5 w-px shrink-0 bg-line" aria-hidden />}
              {tags.map((x) => {
                const on = tag?.toLowerCase() === x.tag.toLowerCase();
                return (
                  <button
                    key={x.tag}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setTag(on ? null : x.tag)}
                    className={cn(
                      "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                      on ? "border-transparent bg-ink text-surface" : "border-line text-muted hover:text-ink",
                    )}
                  >
                    <TagChip name={x.tag} variant="hash" />
                    <span className={cn("tabular-nums", on ? "opacity-70" : "text-faint")}>{x.count}</span>
                  </button>
                );
              })}
              {(cat || tag) && (
                <button
                  type="button"
                  onClick={() => {
                    setCat(null);
                    setTag(null);
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold text-brand hover:underline"
                >
                  <X className="size-3.5" /> {t("Clear filters")}
                </button>
              )}
            </div>
          )}

          {flash && (
            <div role="status" className="flex items-center gap-2 rounded-2xl bg-brand px-4 py-3 text-sm font-semibold text-on-brand animate-in fade-in slide-in-from-top-2">
              <CircleCheck className="size-4" /> {t("Saved “{title}” to your archive", { title: flash.title })}
            </div>
          )}

          {memory && !narrowed && filter === "all" && (
            <button
              type="button"
              onClick={() => openEdit(memory)}
              className="flex w-full items-center gap-4 rounded-3xl border border-line bg-panel px-5 py-4 text-left transition-colors hover:border-faint"
            >
              <History className="size-5 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">
                  {t("On this day")} · {shortDate(memory.date)}
                </span>
                <span className="block truncate text-[15px] font-semibold">{memory.title}</span>
              </span>
            </button>
          )}

          {all.length === 0 ? (
            <EmptyArchive onNew={openNew} />
          ) : shown.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line p-10 text-center text-sm text-muted">
              <p>{t("No items match. Try another word or type.")}</p>
              {narrowed && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCat(null);
                    setTag(null);
                  }}
                  className="mt-3 font-semibold text-brand hover:underline"
                >
                  {t("Clear filters")}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {pinned.length > 0 && (
                <section className="space-y-3">
                  <SectionLabel icon={Pin} label={t("Pinned")} count={pinned.length} />
                  {renderItems(pinned)}
                </section>
              )}
              {rest.length > 0 && (
                <section className="space-y-3">
                  {pinned.length > 0 && <SectionLabel label={t("Everything else")} count={rest.length} />}
                  {renderItems(rest)}
                </section>
              )}
            </div>
          )}
        </div>

        {/* ---------------- right: AI ---------------- */}
        <aside className="min-w-0 space-y-6">
          <ArchiveOverview
            all={all}
            todayKey={todayKey}
            onOpen={openEdit}
            onPickCategory={(c) => {
              setFilter("all");
              setCat(c);
              setTag(null);
            }}
          />
          <AskPanel items={aiItems} todayKey={todayKey} onMatches={setHighlight} />
          <SummaryPanel todayKey={todayKey} onAddToJournal={addToJournal} />
        </aside>
      </div>

      <EventEditor
        draft={draft}
        setDraft={setDraft}
        todayKey={todayKey}
        kinds={ARCHIVE_KINDS}
        onClose={() => setDraft(null)}
        onDelete={
          draft?.id
            ? () => {
                store.deleteEvent(draft.id!);
                setDraft(null);
              }
            : undefined
        }
        onSave={(d) => {
          const fields = draftToFields(d);
          if (d.id) {
            store.updateEvent(d.id, { ...fields, date: d.date });
          } else {
            store.addEvent(d.date, fields);
            setFilter("all");
            setQuery("");
            setCat(null);
            setTag(null);
            setFlash({ title: fields.title });
          }
          setDraft(null);
        }}
      />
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
  const { t, lang } = useT();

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
      const r = await postJson<AskResult>("/api/ai/ask", { question: text, today: todayKey, lang });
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
          <h2 className="text-[16px] font-bold">{t("Ask your archive")}</h2>
          <p className="text-xs text-muted">{t("Search everything in plain language")}</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="relative">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          placeholder={t("e.g. When did I finish my portfolio?")}
          aria-label={t("Ask a question about your archive")}
          className="h-12 w-full rounded-full border border-line bg-panel pl-5 pr-14 text-sm outline-none transition-colors placeholder:text-muted focus:border-brand/50 focus:bg-surface"
        />
        <button
          type="submit"
          disabled={!question.trim() || loading}
          aria-label={t("Ask")}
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
            onClick={() => ask(t(ex))}
            className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-brand/40 hover:bg-brand-soft hover:text-brand disabled:opacity-50"
          >
            {t(ex)}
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
          {error && <p className="text-sm font-medium text-[var(--ev-health-ink)]">{error}</p>}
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
                            {t(KIND_LABEL[item.kind])} · {shortDate(item.date)}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-3 text-[11px] text-muted">{t("AI answers can be wrong. Check the linked records.")}</p>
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
  const { t } = useT();
  const pinLabel = e.pinned ? t("Unpin") : t("Pin to top");
  return (
    <div className="flex items-center gap-0.5">
      <button type="button" onClick={onPin} aria-label={pinLabel} title={pinLabel} className={cn(btn, e.pinned && "text-ink")}>
        {e.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
      </button>
      <button type="button" onClick={onOpen} aria-label={t("Edit")} title={t("Edit")} className={btn}>
        <Pencil className="size-4" />
      </button>
      <button type="button" onClick={onDelete} aria-label={t("Delete")} title={t("Delete")} className={cn(btn, "hover:text-[var(--ev-health-ink)]")}>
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

/** Soft background and readable text colour for a category. */
const tintOf = (color: string) => `color-mix(in oklab, ${color} 14%, transparent)`;
const inkOf = (color: string) => color.replace(/\)$/, "-ink)");

/** Card for the grid: type and date, title, notes, tags; photo on top when there is one. */
function ItemCard({ e, matched, fresh, onOpen, onDelete, onPin }: ItemProps) {
  const type = typeOf(e.kind);
  const cat = categoryOf(e.category);
  const Icon = KIND_ICON[e.kind] ?? Sparkles;
  const { t } = useT();
  return (
    <li
      id={`archive-${e.id}`}
      className={cn(
        "group relative mb-4 break-inside-avoid rounded-[22px] border bg-surface p-1.5 transition-[border-color,box-shadow] animate-in fade-in hover:border-faint hover:shadow-[0_16px_36px_-24px_rgb(0_0_0/0.55)]",
        matched || fresh ? "border-brand ring-2 ring-brand/20" : "border-line",
      )}
    >
      {e.imagePath && (
        <button type="button" onClick={onOpen} tabIndex={-1} aria-hidden className="block w-full overflow-hidden rounded-2xl">
          <StoredImage path={e.imagePath} alt="" className="aspect-[4/3] w-full transition-transform duration-500 group-hover:scale-[1.03]" />
        </button>
      )}
      <button type="button" onClick={onOpen} className="block w-full px-3.5 pb-2 pt-3 text-left" aria-label={t("Open {name}", { name: e.title })}>
        <span className="flex items-center gap-2 text-xs text-muted">
          <span className="grid size-6 shrink-0 place-items-center rounded-lg" style={{ background: tintOf(cat.color), color: inkOf(cat.color) }}>
            <Icon className="size-3.5" />
          </span>
          <span className="font-semibold text-ink">{t(type.label)}</span>
          <span aria-hidden>·</span>
          <span className="truncate">{shortDate(e.date)}</span>
          {e.pinned && <Pin className="ml-auto size-3.5 shrink-0 text-ink" aria-label={t("Pinned")} />}
        </span>
        <span className="mt-2.5 block text-[16px] font-bold leading-snug tracking-tight">{e.title}</span>
        {e.notes && <span className="mt-1.5 line-clamp-4 block whitespace-pre-line text-sm leading-relaxed text-muted">{stripMarkdown(e.notes)}</span>}
        {!!e.tags?.length && (
          <span className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-muted">
            {e.tags.map((tag) => (
              <TagChip key={tag} name={tag} variant="hash" />
            ))}
          </span>
        )}
      </button>
      <div className="flex min-h-9 items-center justify-between gap-2 pl-3.5 pr-1">
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold" style={{ color: inkOf(cat.color) }}>
          <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} />
          <span className="truncate">{t(cat.label)}</span>
          {fresh && <Badge tone="strong">{t("New")}</Badge>}
          {matched && !fresh && <Badge tone="strong">{t("Match")}</Badge>}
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
  const type = typeOf(e.kind);
  const cat = categoryOf(e.category);
  const { t } = useT();
  return (
    <li id={`archive-${e.id}`} className={cn("group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-panel md:px-5", (matched || fresh) && "bg-brand-soft")}>
      {e.imagePath ? (
        <StoredImage path={e.imagePath} alt="" className="size-12 shrink-0 rounded-xl ring-2 ring-offset-2 ring-offset-surface" />
      ) : (
        <span className="h-10 w-1 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} aria-hidden />
      )}
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[15px] font-semibold">
          {e.pinned && <Pin className="mr-1.5 inline size-3.5 -translate-y-px" />}
          {e.title}
        </span>
        <span className="block truncate text-xs text-muted">
          {t(type.label)} · {shortDate(e.date)} · {t(cat.label)}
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
  const { t } = useT();

  return (
    <div className="space-y-8">
      {groups.map(([month, list]) => (
        <section key={month}>
          <h3 className="mb-3 flex items-baseline gap-2 text-sm font-extrabold tracking-tight">
            {fromKey(`${month}-01`).toLocaleDateString(currentLocale(), { month: "long", year: "numeric" })}
            <span className="text-xs font-semibold text-muted">{list.length}</span>
          </h3>
          <ol className="relative ml-1.5 space-y-3 border-l-2 border-line pl-6">
            {list.map((e) => {
              const type = typeOf(e.kind);
              return (
                <li key={e.id} id={`archive-${e.id}`} className="relative">
                  <span className="absolute -left-[31px] top-4 size-3.5 rounded-full ring-4 ring-surface" style={{ backgroundColor: categoryColor(e.category) }} />
                  <button
                    type="button"
                    onClick={() => onOpen(e)}
                    className={cn("w-full rounded-2xl border bg-surface p-4 text-left transition-colors hover:border-faint", matched.has(e.id) ? "border-brand ring-2 ring-brand/25" : "border-line")}
                  >
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">
                      {t(type.label)} · {shortDate(e.date)}
                    </span>
                    <span className="mt-1 block text-[15px] font-semibold">{e.title}</span>
                    {e.notes && <span className="mt-1 line-clamp-2 block text-sm text-muted">{e.notes}</span>}
                    {e.imagePath && <StoredImage path={e.imagePath} alt="" className="mt-3 h-36 w-full rounded-xl" />}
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
  const { t } = useT();
  return (
    <div className="rounded-3xl border border-dashed border-line p-6 md:p-10">
      <h2 className="text-center text-lg font-extrabold tracking-tight">{t("Start your archive")}</h2>
      <p className="mx-auto mt-1 max-w-md text-center text-sm text-muted">
        {t("Save the things worth remembering. Later you can search them, or ask AI questions like “what did I finish this month?”")}
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {TYPES.map((type) => (
          <button
            key={type.kind}
            type="button"
            onClick={() => onNew(type.kind)}
            className="rounded-2xl border border-line bg-surface p-5 text-left transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{t(type.label)}</span>
            <span className="mt-1 block text-sm font-semibold leading-snug">{t(type.hint)}</span>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold">
              <Plus className="size-3.5" /> {t("Add one")}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Overview

/** Right column: how the archive grows, a streak, the busiest category and "surprise me". */
function ArchiveOverview({
  all,
  todayKey,
  onOpen,
  onPickCategory,
}: {
  all: CalEvent[];
  todayKey: string;
  onOpen: (e: CalEvent) => void;
  onPickCategory: (c: CategoryId) => void;
}) {
  const { t } = useT();
  const months = useMemo(() => monthlyCounts(all, todayKey, 12), [all, todayKey]);
  const cats = useMemo(() => categoryCounts(all), [all]);
  const streak = useMemo(() => saveStreak(all, todayKey), [all, todayKey]);
  const max = Math.max(1, ...months.map((m) => m.count));
  const year = all.filter((e) => e.date.slice(0, 4) === todayKey.slice(0, 4)).length;
  const monthName = (k: string, style: "short" | "long") => fromKey(`${k}-01`).toLocaleDateString(currentLocale(), { month: style, year: style === "long" ? "numeric" : undefined });
  if (!all.length) return null;

  return (
    <section className="rounded-3xl border border-line bg-surface p-5" aria-label={t("Your archive at a glance")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold tracking-tight">{t("Your archive at a glance")}</h2>
          <p className="mt-0.5 text-xs text-muted">{t("Saved in the last 12 months")}</p>
        </div>
        <button
          type="button"
          onClick={() => onOpen(all[Math.floor(Math.random() * all.length)])}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold transition-colors hover:bg-panel"
        >
          <Shuffle className="size-3.5" /> {t("Surprise me")}
        </button>
      </div>

      <div className="mt-4 flex h-20 items-end gap-1" role="img" aria-label={t("Items saved per month")}>
        {months.map((m, i) => (
          <div key={m.month} className="flex h-full flex-1 flex-col justify-end" title={`${monthName(m.month, "long")}: ${m.count}`}>
            <div
              className={cn("w-full rounded-[5px] transition-[height]", i === months.length - 1 ? "bg-brand" : m.count ? "bg-faint" : "bg-panel")}
              style={{ height: m.count ? `${Math.max(14, (m.count / max) * 100)}%` : "4px" }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px] font-medium text-faint">
        <span>{monthName(months[0].month, "short")}</span>
        <span>{monthName(months[months.length - 1].month, "short")}</span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-panel px-3.5 py-3">
          <dt className="text-[11px] font-semibold text-muted">{t("This year")}</dt>
          <dd className="mt-0.5 text-xl font-extrabold tabular-nums">{year}</dd>
        </div>
        <div className="rounded-2xl bg-panel px-3.5 py-3">
          <dt className="flex items-center gap-1 text-[11px] font-semibold text-muted">
            <Flame className="size-3" /> {t("Day streak")}
          </dt>
          <dd className="mt-0.5 text-xl font-extrabold tabular-nums">{streak}</dd>
        </div>
      </dl>

      <div className="mt-4">
        <p className="text-[11px] font-semibold text-muted">{t("By category")}</p>
        <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-panel">
          {cats.map((c) => (
            <span key={c.category} style={{ width: `${(c.count / all.length) * 100}%`, backgroundColor: categoryColor(c.category as CategoryId) }} />
          ))}
        </div>
        <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5">
          {cats.map((c) => (
            <li key={c.category}>
              <button
                type="button"
                onClick={() => onPickCategory(c.category as CategoryId)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-ink"
              >
                <span className="size-2 rounded-full" style={{ backgroundColor: categoryColor(c.category as CategoryId) }} />
                {t(categoryOf(c.category as CategoryId).label)} <span className="tabular-nums text-faint">{c.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
