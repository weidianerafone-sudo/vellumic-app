"use client";

/**
 * /print/journal?from=YYYY-MM-DD&to=YYYY-MM-DD — journal days in a clean, printable layout.
 * "Save as PDF" uses the browser's print dialog, so every language and emoji comes out right.
 */
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { fromKey, type DateKey } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { useVellumicData } from "@/lib/data-store";
import { useImageUrl } from "@/lib/attachments";
import { hasEntry } from "@/lib/stats";
import { stripMarkdown } from "@/lib/markdown";
import { MOODS, type JournalEntry } from "@/lib/mock-data";
import { RichText } from "./RichText";

const KEY = /^\d{4}-\d{2}-\d{2}$/;

export function JournalPrint() {
  const { t, locale } = useT();
  const store = useVellumicData();
  const params = useSearchParams();
  const today = store?.todayKey ?? "";
  let from = params.get("from") ?? "";
  let to = params.get("to") ?? "";
  if (!KEY.test(from)) from = "0000-01-01";
  if (!KEY.test(to)) to = today || "9999-12-31";
  if (from > to) [from, to] = [to, from];

  if (!store) return <p className="p-8 text-sm text-muted">{t("Loading…")}</p>;

  const days = Object.keys(store.journal)
    .filter((k) => k >= from && k <= to && hasEntry(store.journal[k]))
    .sort();
  const fmt = (k: DateKey, long = false) =>
    fromKey(k).toLocaleDateString(locale, long ? { weekday: "long", day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "long", year: "numeric" });
  const first = days[0];
  const last = days.at(-1);
  const words = days.reduce((n, k) => n + stripMarkdown(store.journal[k]!.excerpt ?? "").split(/\s+/).filter(Boolean).length, 0);

  return (
    <div className="min-h-full bg-canvas print:bg-white">
      {/* Toolbar (not printed) */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-surface/90 px-4 py-3 backdrop-blur print:hidden">
        <Link href="/journal" className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-panel">
          <ArrowLeft className="size-4" />
          {t("Back to journal")}
        </Link>
        <p className="hidden flex-1 text-xs text-muted sm:block">{t("In the print window, choose “Save as PDF” as the printer.")}</p>
        <button
          type="button"
          onClick={() => window.print()}
          disabled={!days.length}
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand disabled:opacity-50"
        >
          <Printer className="size-4" />
          {t("Print / Save as PDF")}
        </button>
      </div>

      <article className="mx-auto max-w-[720px] bg-surface px-6 py-10 text-ink sm:my-6 sm:rounded-3xl sm:border sm:border-line sm:px-12 print:my-0 print:max-w-none print:rounded-none print:border-0 print:bg-white print:px-0 print:py-0 print:text-black">
        <header className="mb-8 border-b border-line pb-6 print:border-black/20">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted print:text-black/60">Vellumic · {t("Journal")}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{store.user.name || t("My journal")}</h1>
          <p className="mt-1 text-sm text-muted print:text-black/70">
            {first && last ? `${fmt(first)} – ${fmt(last)}` : t("No entries in this range.")}
            {days.length > 0 && ` · ${t(days.length === 1 ? "{n} entry" : "{n} entries", { n: days.length })} · ${t(words === 1 ? "{n} word" : "{n} words", { n: words })}`}
          </p>
        </header>

        {days.map((k) => (
          <Entry key={k} date={fmt(k, true)} entry={store.journal[k]!} />
        ))}
      </article>
    </div>
  );
}

function Entry({ date, entry }: { date: string; entry: JournalEntry }) {
  const { t } = useT();
  const mood = entry.mood ? MOODS[entry.mood - 1] : undefined;
  const url = useImageUrl(entry.imagePath);
  return (
    <section className="mb-10 break-inside-avoid-page [&:not(:last-child)]:border-b [&:not(:last-child)]:border-line [&:not(:last-child)]:pb-8 print:[&:not(:last-child)]:border-black/15">
      <h2 className="flex flex-wrap items-baseline gap-x-3 text-lg font-bold">
        {date}
        {mood && (
          <span className="text-sm font-semibold text-muted print:text-black/70">
            {mood.emoji} {t(mood.label)}
          </span>
        )}
      </h2>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- private signed link; must load before printing
        <img src={url} alt="" className="mt-4 max-h-[320px] w-full rounded-2xl object-cover print:rounded-none" />
      )}
      {entry.excerpt?.trim() && <RichText text={entry.excerpt} className="mt-4 text-[15px] leading-[1.75]" />}
    </section>
  );
}
