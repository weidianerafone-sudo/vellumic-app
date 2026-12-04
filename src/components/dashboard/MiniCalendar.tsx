"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import {
  addMonths,
  formatMonth,
  isSameMonth,
  monthGrid,
  toKey,
  weekdays,
  type DateKey,
} from "@/lib/dates";

export function MiniCalendar({
  month,
  onMonthChange,
  todayKey,
  selectedKey,
  markedKeys,
  onSelect,
}: {
  month: Date;
  onMonthChange: (m: Date) => void;
  todayKey: DateKey;
  selectedKey: DateKey;
  markedKeys: Set<DateKey>;
  onSelect: (d: Date) => void;
}) {
  const { t } = useT();
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[15px] font-bold">{formatMonth(month)}</h3>
        <div className="flex items-center gap-1 text-muted">
          <button
            type="button"
            aria-label={t("Previous month")}
            onClick={() => onMonthChange(addMonths(month, -1))}
            className="grid size-7 place-items-center rounded-full hover:bg-line/70 hover:text-ink"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t("Next month")}
            onClick={() => onMonthChange(addMonths(month, 1))}
            className="grid size-7 place-items-center rounded-full hover:bg-line/70 hover:text-ink"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center">
        {weekdays("narrow").map((d, i) => (
          <div key={i} className="pb-1 text-[11.5px] font-semibold text-ink/80">
            {d}
          </div>
        ))}
        {monthGrid(month).map((day) => {
          const key = toKey(day);
          const inMonth = isSameMonth(day, month);
          const isToday = key === todayKey;
          const isSelected = key === selectedKey && !isToday;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(day)}
              aria-label={day.toDateString()}
              aria-pressed={key === selectedKey}
              className={cn(
                "relative mx-auto grid size-8 place-items-center rounded-full text-[12.5px] font-medium transition-colors",
                !inMonth && "text-faint",
                inMonth && !isToday && "text-ink/80 hover:bg-line/80",
                isSelected && "bg-brand-soft text-brand ring-1 ring-brand/25",
                isToday &&
                  "bg-brand font-bold text-on-brand shadow-[0_4px_10px_-2px_rgb(0_0_0/0.55)] ring-4 ring-brand/15",
              )}
            >
              {day.getDate()}
              {markedKeys.has(key) && !isToday && (
                <span className="absolute bottom-[3px] size-[3px] rounded-full bg-brand" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
