"use client";

import { useMemo, useState } from "react";
import { stripMarkdown } from "@/lib/markdown";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { BookOpen, CircleCheck, Search as SearchIcon, Sparkles, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { fromKey } from "@/lib/dates";
import { currentLocale, useT } from "@/lib/i18n";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { MOODS, categoryColor, type CategoryId } from "@/lib/mock-data";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { EmptyNote, PageHeader, PageSkeleton } from "@/components/shell/ui";

export function SearchView() {
  const store = useVellumicData();
  if (!store) return <PageSkeleton />;
  return <SearchPage store={store} />;
}

type Kind = "all" | "tasks" | "log" | "journal" | "archive";
const FILTERS: { id: Kind; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "tasks", label: "Tasks" },
  { id: "log", label: "Daily log" },
  { id: "journal", label: "Journal" },
  { id: "archive", label: "Archive" },
];

type Result = {
  id: string;
  kind: Exclude<Kind, "all">;
  title: string;
  date: string;
  href: string;
  icon: LucideIcon;
  category?: CategoryId;
  meta: string;
  /** Notes / description, also searched. */
  body?: string;
  tags?: string[];
};

const LIMIT = 100;

/** Does the result match the query in its title, notes or tags? */
function matches(r: Result, q: string) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return (
    r.title.toLowerCase().includes(needle) ||
    !!r.body?.toLowerCase().includes(needle) ||
    !!r.tags?.some((tag) => tag.toLowerCase().includes(needle))
  );
}

/** Wrap matches of `q` in <mark>. */
function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-brand-soft px-0.5 text-brand">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/** Show the part of a long text around the match. */
function snippet(text: string, q: string, size = 140) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (text.length <= size || i < 0) return text.length > size ? `${text.slice(0, size)}…` : text;
  const start = Math.max(0, i - 40);
  return `${start ? "…" : ""}${text.slice(start, start + size)}${start + size < text.length ? "…" : ""}`;
}

function SearchPage({ store }: { store: VellumicStore }) {
  // /search?q=… (from the command palette) starts with that search.
  const params = useSearchParams();
  const [q, setQ] = useState(() => params.get("q")?.slice(0, 200) ?? "");
  const [kind, setKind] = useState<Kind>("all");
  const { t } = useT();
  const query = q.trim();

  const all = useMemo<Result[]>(() => {
    const items: Result[] = store.events.map((e) => {
      const isArchive = e.kind === "moments" || e.kind === "projects" || e.kind === "findings";
      return {
        id: e.id,
        kind: e.kind === "tasks" ? "tasks" : e.kind === "log" ? "log" : "archive",
        title: e.title,
        date: e.date,
        href: isArchive ? "/archive" : "/",
        icon: e.kind === "tasks" ? CircleCheck : KIND_ICON[e.kind]!,
        category: e.category,
        body: e.notes,
        tags: e.tags,
        meta:
          e.kind === "tasks"
            ? e.done ? t("Task · done") : t("Task")
            : e.kind === "log" ? t("Daily log")
            : t(e.kind === "moments" ? "Moment" : e.kind === "projects" ? "Project" : "Finding"),
      };
    });
    for (const [date, j] of Object.entries(store.journal)) {
      if (!j.excerpt) continue;
      items.push({
        id: `journal-${date}`,
        kind: "journal",
        title: stripMarkdown(j.excerpt),
        date,
        href: `/journal?date=${date}`,
        icon: BookOpen,
        meta: `${t("Journal")}${j.mood ? ` · ${MOODS[j.mood - 1].emoji}` : ""}`,
      });
    }
    return items.sort((a, b) => b.date.localeCompare(a.date));
  }, [store.events, store.journal, t]);

  const results = all.filter((r) => (kind === "all" || r.kind === kind) && matches(r, query));

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      <PageHeader title="Search" subtitle="Find anything in your tasks, logs, journal and archive." />
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 md:px-8">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            data-search-input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search by word, e.g. “portfolio” or “run”")}
            aria-label={t("Search")}
            className="h-14 w-full rounded-full border border-line bg-surface pl-14 pr-5 text-[15px] shadow-[0_1px_3px_rgb(16_24_40/0.05)] outline-none transition-colors placeholder:text-muted focus:border-brand/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={kind === f.id}
              onClick={() => setKind(f.id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                kind === f.id ? "border-transparent bg-ink text-surface" : "border-line text-muted hover:text-ink",
              )}
            >
              {t(f.label)}
            </button>
          ))}
          <Link
            href="/archive"
            className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
          >
            <Sparkles className="size-3.5" /> {t("Ask AI instead")}
          </Link>
        </div>

        <p className="text-xs text-muted" aria-live="polite">
          {query
            ? t(results.length === 1 ? "{n} result for “{q}”" : "{n} results for “{q}”", { n: results.length, q: query })
            : t(results.length === 1 ? "{n} item, newest first" : "{n} items, newest first", { n: results.length })}
        </p>

        {results.length ? (
          <ul className="space-y-2">
            {results.slice(0, LIMIT).map((r) => {
              const Icon = r.icon;
              const inTitle = !query || r.title.toLowerCase().includes(query.toLowerCase());
              const inBody = !!query && !inTitle && !!r.body?.toLowerCase().includes(query.toLowerCase());
              const tag = query && !inTitle && !inBody ? r.tags?.find((x) => x.toLowerCase().includes(query.toLowerCase())) : undefined;
              return (
                <li key={r.id}>
                  <Link
                    href={r.href}
                    className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 transition-colors hover:border-brand/30 hover:bg-panel"
                  >
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-xl text-white"
                      style={{ backgroundColor: r.category ? categoryColor(r.category) : "var(--ev-work)" }}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug">
                        <Highlight text={snippet(r.title, query)} q={query} />
                      </span>
                      {inBody && r.body && (
                        <span className="mt-0.5 block text-[13px] leading-snug text-muted">
                          <Highlight text={snippet(r.body, query)} q={query} />
                        </span>
                      )}
                      <span className="mt-0.5 block text-xs text-muted">
                        {r.meta}
                        {tag ? ` · #${tag}` : ""} ·{" "}
                        {fromKey(r.date).toLocaleDateString(currentLocale(), { month: "short", day: "numeric", year: "numeric" })}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
        {results.length > LIMIT && (
          <p className="text-center text-xs text-muted">
            {t("Showing the newest {n}. Type more words to narrow it down.", { n: LIMIT })}
          </p>
        )}
        {results.length ? null : (
          <EmptyNote>{query ? t("No matches. Try another word, or ask AI.") : t("Nothing saved yet.")}</EmptyNote>
        )}
      </div>
    </div>
  );
}
