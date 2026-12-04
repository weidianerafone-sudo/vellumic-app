"use client";

import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  PanelLeft,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { formatMonth } from "@/lib/dates";

const VIEWS = [
  { id: "month", label: "Month", ready: true },
  { id: "week", label: "Week", ready: false },
  { id: "day", label: "Day", ready: false },
] as const;

const circleBtn =
  "grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink/80 shadow-[0_1px_2px_rgb(16_24_40/0.05)] transition-colors hover:bg-panel hover:text-ink";

export function CalendarHeader({
  month,
  isCurrentMonth,
  onPrev,
  onNext,
  onToday,
  onOpenSidebar,
  query,
  onQueryChange,
}: {
  month: Date;
  isCurrentMonth: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onOpenSidebar: () => void;
  query: string;
  onQueryChange: (q: string) => void;
}) {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <header className="border-b border-line px-4 py-4 md:px-6 lg:px-8 lg:py-5">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open calendar panel"
          className={cn(circleBtn, "lg:hidden")}
        >
          <PanelLeft className="size-[18px]" />
        </button>

        <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">
          {formatMonth(month)}
        </h1>

        <button
          type="button"
          onClick={onToday}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors",
            isCurrentMonth
              ? "bg-brand-soft text-brand"
              : "border border-line text-muted hover:bg-brand-soft hover:text-brand",
          )}
        >
          <span className="size-1.5 rounded-full bg-current" />
          Today
        </button>

        <div className="ml-1 flex items-center gap-2 md:ml-4">
          <button type="button" onClick={onPrev} aria-label="Previous month" className={circleBtn}>
            <ChevronLeft className="size-[18px]" />
          </button>
          <button type="button" onClick={onNext} aria-label="Next month" className={circleBtn}>
            <ChevronRight className="size-[18px]" />
          </button>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <ViewSelect />
          <button
            type="button"
            aria-label={searchOpen ? "Close search" : "Search calendar"}
            aria-expanded={searchOpen}
            onClick={() => {
              if (searchOpen) onQueryChange("");
              setSearchOpen((o) => !o);
            }}
            className={cn(circleBtn, searchOpen && "border-brand/40 bg-brand-soft text-brand")}
          >
            {searchOpen ? <X className="size-[18px]" /> : <Search className="size-[18px]" />}
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onQueryChange("");
                setSearchOpen(false);
              }
            }}
            placeholder="Filter tasks, logs, moments…"
            className="h-11 w-full rounded-full border border-line bg-panel pl-11 pr-4 text-sm outline-none transition-colors placeholder:text-muted focus:border-brand/50 focus:bg-surface"
          />
        </div>
      )}
    </header>
  );
}

function ViewSelect() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-10 items-center gap-2 rounded-full border border-line bg-surface pl-3.5 pr-3 text-sm font-semibold shadow-[0_1px_2px_rgb(16_24_40/0.05)] transition-colors hover:bg-panel"
      >
        <CalendarDays className="size-4 text-ink/70" />
        <span className="hidden sm:inline">Month</span>
        <ChevronDown className={cn("size-4 text-ink/70 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute right-0 z-20 mt-2 w-44 rounded-2xl border border-line bg-surface p-1.5 shadow-[0_16px_40px_-12px_rgb(17_24_39/0.25)]"
        >
          {VIEWS.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                role="option"
                aria-selected={v.id === "month"}
                disabled={!v.ready}
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium enabled:hover:bg-panel disabled:text-muted"
              >
                <span className="flex-1">{v.label}</span>
                {v.id === "month" && <Check className="size-4 text-brand" />}
                {!v.ready && (
                  <span className="rounded-full bg-line px-1.5 py-0.5 text-[10px] font-semibold">
                    Soon
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
