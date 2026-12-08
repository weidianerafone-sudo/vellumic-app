"use client";

/**
 * Smart reviews: AI summaries of the last 7 days or this month.
 * Every review is saved to your account (table `summaries`), so it's still
 * there next time. You can copy it, add it to today's journal, regenerate it
 * or delete it, and look back at earlier reviews.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CalendarRange,
  Check,
  CircleDashed,
  Compass,
  Copy,
  Heart,
  History,
  LoaderCircle,
  NotebookPen,
  RefreshCw,
  Sparkles,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, fromKey, startOfMonth, toKey, type DateKey } from "@/lib/dates";
import { currentLocale, useT, type T } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import type { SummaryPeriod, SummaryResult } from "@/lib/ai/types";

type Review = Required<Pick<SummaryResult, "id" | "period" | "startDate" | "endDate" | "savedAt">> &
  Omit<SummaryResult, "id" | "period" | "startDate" | "endDate" | "savedAt">;

let client: ReturnType<typeof createClient> | null = null;
const sb = () => (client ??= createClient());

const range = (r: { startDate: string; endDate: string }) => {
  const f = (k: string) => fromKey(k).toLocaleDateString(currentLocale(), { month: "short", day: "numeric" });
  return `${f(r.startDate)} – ${f(r.endDate)}`;
};

function ago(iso: string, t: T) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return t("just now");
  if (mins < 60) return t("{n} min ago", { n: mins });
  const h = Math.round(mins / 60);
  if (h < 24) return t("{n}h ago", { n: h });
  const d = Math.round(h / 24);
  return t(d === 1 ? "{n} day ago" : "{n} days ago", { n: d });
}

/** Plain-text version for copying or adding to the journal. */
function asText(r: Review, t: T) {
  const kind = r.period === "week" ? t("Weekly review") : t("Monthly review");
  return [
    `${kind} (${range(r)})`,
    r.headline,
    "",
    r.summary,
    ...(r.highlights.length ? ["", `${t("Highlights")}:`, ...r.highlights.map((h) => `• ${h}`)] : []),
    "",
    `${t("Mood")}: ${r.moodTrend}`,
    `${t("Next focus")}: ${r.nextFocus}`,
  ].join("\n");
}

export function SummaryPanel({
  todayKey,
  onAddToJournal,
  className,
}: {
  todayKey: DateKey;
  /** Append text to today's journal; returns true when saved. */
  onAddToJournal?: (text: string) => Promise<boolean>;
  className?: string;
}) {
  const [period, setPeriod] = useState<SummaryPeriod>("week");
  const { t, lang } = useT();
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"copied" | "journal" | null>(null);

  const currentStart = period === "week" ? toKey(addDays(fromKey(todayKey), -6)) : toKey(startOfMonth(fromKey(todayKey)));

  // Load saved reviews once.
  useEffect(() => {
    let cancelled = false;
    sb()
      .from("summaries")
      .select("*")
      .order("start_date", { ascending: false })
      .limit(40)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setReviews([]);
          return;
        }
        setReviews(
          (data ?? []).map((r) => ({
            id: r.id,
            period: r.period as SummaryPeriod,
            startDate: r.start_date,
            endDate: r.end_date,
            savedAt: r.updated_at,
            headline: r.headline,
            summary: r.summary,
            highlights: r.highlights ?? [],
            moodTrend: r.mood_trend ?? "",
            nextFocus: r.next_focus ?? "",
            itemCount: r.item_count,
          })),
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const ofPeriod = useMemo(() => (reviews ?? []).filter((r) => r.period === period), [reviews, period]);
  const current = ofPeriod.find((r) => r.startDate === currentStart) ?? null;
  const viewing = viewingId ? (reviews ?? []).find((r) => r.id === viewingId) ?? null : current;
  const past = ofPeriod.filter((r) => r.id !== viewing?.id).slice(0, 6);

  const flash = (what: "copied" | "journal") => {
    setDone(what);
    setTimeout(() => setDone(null), 2200);
  };

  const generate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/summary", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ period, today: todayKey, lang }),
      });
      const data = (await res.json().catch(() => ({}))) as SummaryResult & { error?: string };
      if (!res.ok) throw new Error(t(data.error ?? "Something went wrong. Please try again."));
      if (!data.id) {
        // Nothing recorded in this period: show the message without saving.
        setError(data.summary);
        return;
      }
      const review = data as Review;
      setReviews((list) => [review, ...(list ?? []).filter((r) => r.id !== review.id)]);
      setViewingId(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [period, todayKey, lang, t]);

  async function remove(r: Review) {
    setReviews((list) => (list ?? []).filter((x) => x.id !== r.id));
    setViewingId(null);
    await sb().from("summaries").delete().eq("id", r.id);
  }

  const isCurrent = viewing && viewing.startDate === currentStart;

  return (
    <section className={cn("rounded-3xl border border-line bg-surface p-5 shadow-[0_1px_3px_rgb(0_0_0/0.05)] md:p-6", className)}>
      {/* Header: title row, then a full-width period switch */}
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-on-brand">
          <NotebookPen className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-bold leading-tight">{t("Smart reviews")}</h2>
          <p className="truncate text-xs text-muted">{t("AI recaps, saved to your account")}</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 rounded-full bg-panel p-1" role="tablist" aria-label={t("Review period")}>
        {(["week", "month"] as const).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={period === p}
            onClick={() => {
              setPeriod(p);
              setViewingId(null);
              setError(null);
            }}
            className={cn(
              "rounded-full py-2 text-xs font-semibold transition-colors",
              period === p ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {p === "week" ? t("Last 7 days") : t("This month")}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {reviews === null ? (
          <div className="space-y-3">
            <div className="h-5 w-1/2 animate-pulse rounded-full bg-line" />
            <div className="h-3 w-full animate-pulse rounded-full bg-line" />
            <div className="h-3 w-4/5 animate-pulse rounded-full bg-line" />
          </div>
        ) : loading ? (
          <div className="space-y-3 rounded-2xl bg-panel p-5" aria-live="polite">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <LoaderCircle className="size-4 animate-spin" /> {period === "week" ? t("Reading your week…") : t("Reading your month…")}
            </p>
            <div className="h-3 w-full animate-pulse rounded-full bg-line" />
            <div className="h-3 w-5/6 animate-pulse rounded-full bg-line" />
            <div className="h-3 w-2/3 animate-pulse rounded-full bg-line" />
          </div>
        ) : viewing ? (
          <article className="space-y-4" aria-live="polite">
            {viewingId && (
              <button type="button" onClick={() => setViewingId(null)} className="flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
                <ArrowLeft className="size-3.5" /> {t("Back to the latest")}
              </button>
            )}
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                <CalendarRange className="size-3.5" /> {range(viewing)}
                {isCurrent && <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] text-on-brand">{t("Current")}</span>}
              </p>
              <h3 className="mt-1.5 text-lg font-extrabold leading-snug tracking-tight">{viewing.headline}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-ink/85">{viewing.summary}</p>
            </div>
            {viewing.highlights.length > 0 && (
              <ul className="space-y-1.5">
                {viewing.highlights.map((h, i) => (
                  <li key={i} className="flex gap-2 text-sm">
                    <CircleDashed className="mt-0.5 size-4 shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <Tile icon={Heart} label={t("Mood")} text={viewing.moodTrend} />
              <Tile icon={Compass} label={t("Next focus")} text={viewing.nextFocus} />
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              {isCurrent && (
                <ActionButton icon={RefreshCw} onClick={generate}>
                  {t("Regenerate")}
                </ActionButton>
              )}
              <ActionButton
                icon={done === "copied" ? Check : Copy}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(asText(viewing, t));
                    flash("copied");
                  } catch {
                    setError(t("Couldn't copy. Your browser blocked clipboard access."));
                  }
                }}
              >
                {done === "copied" ? t("Copied") : t("Copy")}
              </ActionButton>
              {onAddToJournal && (
                <ActionButton
                  icon={done === "journal" ? Check : BookOpen}
                  onClick={async () => {
                    if (await onAddToJournal(asText(viewing, t))) flash("journal");
                  }}
                >
                  {done === "journal" ? t("Added to journal") : t("Add to journal")}
                </ActionButton>
              )}
              <button
                type="button"
                onClick={() => remove(viewing)}
                aria-label={t("Delete this review")}
                title={t("Delete this review")}
                className="ml-auto grid size-9 place-items-center rounded-full text-muted hover:bg-panel hover:text-[var(--ev-health-ink)]"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
            <p className="text-[11px] text-muted">
              {t("Generated {ago} from {n} records · AI can make mistakes", { ago: ago(viewing.savedAt, t), n: viewing.itemCount })}
            </p>
          </article>
        ) : (
          <div className="rounded-2xl border border-dashed border-line p-6 text-center">
            <div className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl bg-panel">
              <Sparkles className="size-5" />
            </div>
            <p className="text-sm font-semibold">
              {period === "week" ? t("No review for the last 7 days yet") : t("No review for this month yet")}
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted">
              {t("Gemini reads your tasks, logs, journal and archive for this period, writes a short recap and saves it here.")}
            </p>
            <button
              type="button"
              onClick={generate}
              className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <Sparkles className="size-4" /> {t("Generate review")}
            </button>
          </div>
        )}

        {error && !loading && (
          <p role="alert" className="mt-3 rounded-2xl bg-panel px-4 py-3 text-sm">
            {error}
          </p>
        )}
      </div>

      {/* Earlier reviews */}
      {past.length > 0 && !loading && (
        <div className="mt-6 border-t border-line pt-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            <History className="size-3.5" /> {t("Earlier reviews")}
          </p>
          <ul className="space-y-1">
            {past.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setViewingId(r.id)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-panel"
                >
                  <span className="w-24 shrink-0 text-xs tabular-nums text-muted">{range(r)}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.headline}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Tile({ icon: Icon, label, text }: { icon: LucideIcon; label: string; text: string }) {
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

function ActionButton({ icon: Icon, onClick, children }: { icon: LucideIcon; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-xs font-semibold transition-colors hover:bg-brand hover:text-on-brand"
    >
      <Icon className="size-3.5" /> {children}
    </button>
  );
}
