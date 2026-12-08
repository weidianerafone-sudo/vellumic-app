"use client";

/**
 * Quick add that understands plain words ("besok jam 3 rapat tim", "next friday 9am call").
 * Shows what it understood (day, time, repeat) before saving.
 */
import { useMemo, useState } from "react";
import { CalendarDays, Clock, Plus, Repeat as RepeatIcon, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, fromKey, toKey, type DateKey } from "@/lib/dates";
import { parseQuickAdd, type QuickParse } from "@/lib/quick-parse";
import { defaultRepeatEnd, repeatLabel } from "@/lib/repeat";
import type { CategoryId } from "@/lib/mock-data";
import { useT } from "@/lib/i18n";

export type SmartTask = QuickParse & { date: DateKey };

export function SmartTaskInput({
  defaultDate,
  todayKey,
  placeholder,
  ariaLabel,
  onSubmit,
  className,
}: {
  /** Day used when the text names no day. */
  defaultDate: DateKey;
  todayKey: DateKey;
  placeholder: string;
  ariaLabel?: string;
  onSubmit: (task: SmartTask) => void;
  className?: string;
}) {
  const { t, locale } = useT();
  const [value, setValue] = useState("");
  const parsed = useMemo(() => (value.trim() ? parseQuickAdd(value, todayKey) : null), [value, todayKey]);
  const understood = !!parsed && !!(parsed.date || parsed.time || parsed.repeat);
  const date = parsed?.date ?? defaultDate;

  const dayText = (key: DateKey) => {
    const rel = key === todayKey ? t("Today") : key === toKey(addDays(fromKey(todayKey), 1)) ? t("Tomorrow") : null;
    const full = fromKey(key).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
    return rel ? `${rel} · ${full}` : full;
  };

  return (
    <div className={cn("space-y-1.5", className)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!parsed) return;
          onSubmit({ ...parsed, date });
          setValue("");
        }}
        className="flex items-center gap-2 rounded-xl border border-dashed border-line px-3 focus-within:border-brand/50 focus-within:bg-panel"
      >
        <Plus className="size-4 shrink-0 text-muted" />
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          aria-label={ariaLabel ?? placeholder}
          aria-describedby={understood ? "smart-task-preview" : undefined}
          maxLength={300}
          className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:text-sm"
        />
        {value.trim() && (
          <button type="submit" className="shrink-0 rounded-full bg-brand px-2.5 py-1 text-[11px] font-bold text-on-brand">
            {t("Add")}
          </button>
        )}
      </form>

      {understood && parsed && (
        <div
          id="smart-task-preview"
          aria-live="polite"
          className="flex flex-wrap items-center gap-1.5 px-1 text-[11.5px] animate-in fade-in slide-in-from-top-1"
        >
          <Sparkles className="size-3.5 text-muted" aria-hidden />
          <span className="max-w-full truncate font-semibold">“{parsed.title}”</span>
          <Chip icon={CalendarDays}>{dayText(date)}</Chip>
          {parsed.time && <Chip icon={Clock}>{parsed.endTime ? `${parsed.time} – ${parsed.endTime}` : parsed.time}</Chip>}
          {parsed.repeat && <Chip icon={RepeatIcon}>{repeatLabel(parsed.repeat, date, t, locale)}</Chip>}
        </div>
      )}
    </div>
  );
}

function Chip({ icon: Icon, children }: { icon: typeof Clock; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 font-semibold">
      <Icon className="size-3" aria-hidden />
      {children}
    </span>
  );
}

/** What to pass to store.addEvent for a task typed in plain words. */
export function smartToNewEvent(task: SmartTask, category: CategoryId) {
  return {
    title: task.title,
    kind: "tasks" as const,
    category,
    time: task.time,
    endTime: task.endTime,
    repeat: task.repeat,
    repeatUntil: task.repeat ? defaultRepeatEnd(task.date) : undefined,
  };
}
