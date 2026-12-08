"use client";

/** "Export as PDF": pick a date range, then open the printable view in a new tab. */
import { useState } from "react";
import { FileDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, fromKey, toKey, type DateKey } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { hasEntry } from "@/lib/stats";
import type { JournalEntry } from "@/lib/mock-data";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { btnPrimary, btnSecondary } from "@/components/shell/ui";

type Preset = "month" | "30" | "year" | "all";

function rangeFor(p: Preset, todayKey: DateKey, firstKey: DateKey): [DateKey, DateKey] {
  if (p === "month") return [`${todayKey.slice(0, 8)}01`, todayKey];
  if (p === "30") return [toKey(addDays(fromKey(todayKey), -29)), todayKey];
  if (p === "year") return [`${todayKey.slice(0, 4)}-01-01`, todayKey];
  return [firstKey, todayKey];
}

export function JournalExportButton({ journal, todayKey, className }: { journal: Record<DateKey, JournalEntry>; todayKey: DateKey; className?: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t("Export as PDF")} title={t("Export as PDF")} className={className}>
        <FileDown className="size-[18px]" />
      </button>
      {open && <ExportDialog journal={journal} todayKey={todayKey} onClose={() => setOpen(false)} />}
    </>
  );
}

function ExportDialog({ journal, todayKey, onClose }: { journal: Record<DateKey, JournalEntry>; todayKey: DateKey; onClose: () => void }) {
  const { t } = useT();
  const written = Object.keys(journal).filter((k) => hasEntry(journal[k])).sort();
  const firstKey = written[0] ?? todayKey;
  const [preset, setPreset] = useState<Preset | null>("month");
  const [[from, to], setRange] = useState<[DateKey, DateKey]>(() => rangeFor("month", todayKey, firstKey));
  const lo = from <= to ? from : to;
  const hi = from <= to ? to : from;
  const count = written.filter((k) => k >= lo && k <= hi).length;

  const PRESETS: { id: Preset; label: string }[] = [
    { id: "month", label: "This month" },
    { id: "30", label: "Last 30 days" },
    { id: "year", label: "This year" },
    { id: "all", label: "Everything" },
  ];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-surface sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Export journal as PDF")}</DialogTitle>
          <DialogDescription className="text-muted">{t("Opens a clean print view in a new tab. Choose “Save as PDF” in the print window.")}</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label={t("Range")} className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={preset === p.id}
              onClick={() => {
                setPreset(p.id);
                setRange(rangeFor(p.id, todayKey, firstKey));
              }}
              className={cn(
                "min-h-10 rounded-xl border px-2 text-xs font-semibold transition-colors",
                preset === p.id ? "border-transparent bg-brand text-on-brand" : "border-line hover:bg-panel",
              )}
            >
              {t(p.label)}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-muted">{t("From")}</span>
            <DatePicker value={from} todayKey={todayKey} portal={false} onChange={(v) => (setPreset(null), setRange([v, to]))} />
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-muted">{t("To")}</span>
            <DatePicker value={to} todayKey={todayKey} portal={false} onChange={(v) => (setPreset(null), setRange([from, v]))} />
          </div>
        </div>
        <p className="text-sm" aria-live="polite">
          {count ? t(count === 1 ? "{n} entry in this range" : "{n} entries in this range", { n: count }) : <span className="text-muted">{t("No entries in this range.")}</span>}
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className={btnSecondary}>
            {t("Cancel")}
          </button>
          <a
            href={`/print/journal?from=${lo}&to=${hi}`}
            target="_blank"
            rel="noopener"
            onClick={onClose}
            aria-disabled={!count}
            className={cn(btnPrimary, !count && "pointer-events-none opacity-50")}
          >
            <FileDown className="size-4" />
            {t("Open print view")}
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
