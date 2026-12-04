"use client";

import { useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  addDays,
  addMonths,
  formatMonth,
  fromKey,
  isSameMonth,
  monthGrid,
  startOfMonth,
  toKey,
  weekdays,
  type DateKey,
} from "@/lib/dates";
import { currentLocale, useT } from "@/lib/i18n";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** A full-width button that opens a small month calendar. Value is "YYYY-MM-DD". */
export function DatePicker({
  id,
  value,
  onChange,
  todayKey,
  portal = true,
  className,
  trigger,
  align = "start",
}: {
  id?: string;
  value: DateKey;
  onChange: (v: DateKey) => void;
  todayKey: DateKey;
  portal?: boolean;
  className?: string;
  /** Custom trigger content (e.g. a page title). Replaces the default input-style button. */
  trigger?: React.ReactNode;
  align?: "start" | "center" | "end";
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => startOfMonth(fromKey(value || todayKey)));
  const selected = value ? fromKey(value) : null;

  function pick(key: DateKey) {
    onChange(key);
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setMonth(startOfMonth(fromKey(value || todayKey)));
      }}
    >
      <PopoverTrigger asChild>
        {trigger ? (
          <button id={id} type="button" className={className}>
            {trigger}
          </button>
        ) : (
        <button
          id={id}
          type="button"
          className={cn(
            "flex h-10 w-full items-center gap-2 rounded-xl border border-input bg-background px-3 text-left text-sm transition-colors hover:border-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:border-brand",
            className,
          )}
        >
          <CalendarDays className="size-4 shrink-0 text-muted" />
          <span className="min-w-0 flex-1 truncate font-medium">
            {selected
              ? selected.toLocaleDateString(currentLocale(), { weekday: "short", month: "short", day: "numeric", year: "numeric" })
              : t("Pick a date")}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted" />
        </button>
        )}
      </PopoverTrigger>
      <PopoverContent portal={portal} align={align} className="w-[296px] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-bold">{formatMonth(month)}</span>
          <div className="flex gap-1">
            <button
              type="button"
              aria-label={t("Previous month")}
              onClick={() => setMonth((m) => addMonths(m, -1))}
              className="grid size-8 place-items-center rounded-full hover:bg-accent"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              aria-label={t("Next month")}
              onClick={() => setMonth((m) => addMonths(m, 1))}
              className="grid size-8 place-items-center rounded-full hover:bg-accent"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {weekdays("narrow").map((d, i) => (
            <span key={i} className="pb-1 text-[11px] font-semibold text-muted">
              {d}
            </span>
          ))}
          {monthGrid(month).map((day) => {
            const key = toKey(day);
            const isSel = key === value;
            const isToday = key === todayKey;
            return (
              <button
                key={key}
                type="button"
                onClick={() => pick(key)}
                aria-pressed={isSel}
                aria-label={day.toDateString()}
                className={cn(
                  "mx-auto grid size-9 place-items-center rounded-full text-[13px] font-medium transition-colors",
                  !isSameMonth(day, month) && "text-faint",
                  isSel ? "bg-brand font-bold text-on-brand" : "hover:bg-brand-soft",
                  isToday && !isSel && "ring-1 ring-inset ring-brand",
                )}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-line pt-3">
          {[
            ["Today", todayKey],
            ["Tomorrow", toKey(addDays(fromKey(todayKey), 1))],
            ["Next week", toKey(addDays(fromKey(todayKey), 7))],
          ].map(([label, key]) => (
            <button
              key={label}
              type="button"
              onClick={() => pick(key)}
              className="rounded-full border border-line py-1.5 text-xs font-semibold transition-colors hover:bg-brand hover:text-on-brand"
            >
              {t(label)}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
