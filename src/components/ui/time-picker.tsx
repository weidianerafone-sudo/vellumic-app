"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { fmtClock } from "@/lib/cal-prefs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

function duration(from: string, to: string) {
  const mins = toMin(to) - toMin(from);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
}

/**
 * A full-width button that opens a scrollable list of times (every 15 minutes).
 * Value is "HH:MM" or "" for no time. Pass `after` to only offer later times
 * (used for the end time) and show how long the event lasts.
 */
export function TimePicker({
  id,
  value,
  onChange,
  placeholder,
  after,
  clearLabel,
  disabled,
  portal = true,
  step = 15,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  after?: string;
  clearLabel?: string;
  disabled?: boolean;
  portal?: boolean;
  step?: number;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const start = after ? toMin(after) + step : 0;
  const options: string[] = [];
  for (let m = start; m < 24 * 60; m += step) options.push(fromMin(m));
  if (after && !options.includes("23:59")) options.push("23:59");

  // When opening, scroll the chosen time (or 08:00 / the first option) into view.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      const target =
        listRef.current?.querySelector<HTMLElement>('[data-selected="true"]') ??
        listRef.current?.querySelector<HTMLElement>(`[data-time="${after ? options[0] : "08:00"}"]`);
      target?.scrollIntoView({ block: "center" });
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          id={id}
          type="button"
          disabled={disabled}
          className="flex h-10 w-full items-center gap-2 rounded-xl border border-input bg-background px-3 text-left text-sm transition-colors hover:border-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45 data-[state=open]:border-brand"
        >
          <Clock className="size-4 shrink-0 text-muted" />
          <span className={cn("min-w-0 flex-1 truncate tabular-nums", value ? "font-semibold" : "text-muted")}>
            {value ? fmtClock(value) : placeholder || t("Pick a time")}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent portal={portal} align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[170px] p-1.5">
        {clearLabel && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            className={cn(
              "mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-accent",
              !value && "font-semibold",
            )}
          >
            <X className="size-3.5 text-muted" /> {clearLabel}
          </button>
        )}
        <div ref={listRef} className="scroll-slim max-h-60 overflow-y-auto overscroll-contain" role="listbox" aria-label={t("Times")}>
          {options.map((time) => {
            const sel = time === value;
            return (
              <button
                key={time}
                type="button"
                role="option"
                aria-selected={sel}
                data-time={time}
                data-selected={sel}
                onClick={() => {
                  onChange(time);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm tabular-nums transition-colors",
                  sel ? "bg-brand font-bold text-on-brand" : "hover:bg-brand-soft",
                  time.endsWith(":00") && !sel && "font-semibold",
                )}
              >
                <span>{fmtClock(time)}</span>
                {after && <span className={cn("text-xs", sel ? "opacity-80" : "text-muted")}>{duration(after, time)}</span>}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
