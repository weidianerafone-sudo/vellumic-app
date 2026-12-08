"use client";

import Link from "next/link";
import { stripMarkdown } from "@/lib/markdown";
import { History } from "lucide-react";
import { fromKey, type DateKey } from "@/lib/dates";
import { memoriesOn, type Memory } from "@/lib/memories";
import { MOODS, type CalEvent, type JournalEntry } from "@/lib/mock-data";
import { useImageUrl } from "@/lib/attachments";
import { useT } from "@/lib/i18n";
import { Card } from "@/components/shell/ui";
import { KIND_ICON } from "@/components/dashboard/EventPill";

/** "On this day, years ago" for Today and the Journal. Renders nothing when there is nothing to remember. */
export function YearsAgo({
  dateKey,
  journal,
  events,
  onPickDay,
  className,
}: {
  dateKey: DateKey;
  journal: Record<DateKey, JournalEntry>;
  events: CalEvent[];
  /** Open a journal day in place (Journal page); otherwise links to /journal?date=. */
  onPickDay?: (k: DateKey) => void;
  className?: string;
}) {
  const { t } = useT();
  const list = memoriesOn(dateKey, journal, events).slice(0, 4);
  if (!list.length) return null;
  return (
    <Card title={t("On this day, years ago")} icon={History} className={className}>
      <ul className="space-y-2">
        {list.map((m) => (
          <li key={`${m.kind}-${m.kind === "item" ? m.item.id : m.date}`}>
            <MemoryRow m={m} onPickDay={onPickDay} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function MemoryRow({ m, onPickDay }: { m: Memory; onPickDay?: (k: DateKey) => void }) {
  const { t, locale } = useT();
  const when = t(m.years === 1 ? "1 year ago" : "{n} years ago", { n: m.years });
  const year = fromKey(m.date).getFullYear();
  const photo = m.kind === "journal" ? m.entry.imagePath : m.item.imagePath;
  const url = useImageUrl(photo);
  const mood = m.kind === "journal" && m.entry.mood ? MOODS.find((x) => x.value === m.entry.mood) : undefined;
  const Icon = m.kind === "item" ? KIND_ICON[m.item.kind] : undefined;
  const text =
    m.kind === "journal" ? (m.entry.excerpt && stripMarkdown(m.entry.excerpt).trim()) || (mood ? t(mood.label) : t("Photo of the day")) : m.item.title;

  const body = (
    <span className="flex items-center gap-3">
      <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-soft text-lg">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed private link, not optimisable
          <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
        ) : mood ? (
          <span aria-hidden>{mood.emoji}</span>
        ) : Icon ? (
          <Icon className="size-5" aria-hidden />
        ) : (
          <History className="size-5" aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">
          {when} · {year.toLocaleString(locale, { useGrouping: false })}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-sm">{text}</span>
      </span>
    </span>
  );

  const cls = "block w-full rounded-2xl bg-panel p-2.5 text-left transition-colors hover:bg-brand-soft";
  if (m.kind === "journal" && onPickDay)
    return (
      <button type="button" onClick={() => onPickDay(m.date)} className={cls}>
        {body}
      </button>
    );
  return (
    <Link href={m.kind === "journal" ? `/journal?date=${m.date}` : "/archive"} className={cls}>
      {body}
    </Link>
  );
}
