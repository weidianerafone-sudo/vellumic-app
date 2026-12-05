"use client";

import { useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  CATEGORIES,
  SCHEDULES,
  type CategoryId,
  type ScheduleId,
} from "@/lib/mock-data";
import { MiniCalendar } from "./MiniCalendar";
import { useT } from "@/lib/i18n";
import type { DateKey } from "@/lib/dates";

type Props = {
  miniMonth: Date;
  onMiniMonthChange: (m: Date) => void;
  todayKey: DateKey;
  selectedKey: DateKey;
  markedKeys: Set<DateKey>;
  onSelectDay: (d: Date) => void;
  schedules: Set<ScheduleId>;
  onToggleSchedule: (id: ScheduleId) => void;
  categories: Set<CategoryId>;
  onToggleCategory: (id: CategoryId) => void;
  categoryCounts: Record<CategoryId, number>;
  onAdd: () => void;
};

export function SidePanel(p: Props) {
  const { t } = useT();
  return (
    <div className="flex h-full flex-col">
      <CalendarSwitcher />
      <section className="border-b border-line px-5 py-5">
        <MiniCalendar
          month={p.miniMonth}
          onMonthChange={p.onMiniMonthChange}
          todayKey={p.todayKey}
          selectedKey={p.selectedKey}
          markedKeys={p.markedKeys}
          onSelect={p.onSelectDay}
        />
      </section>

      <Collapsible
        title={t("My Schedules")}
        action={
          <button
            type="button"
            onClick={p.onAdd}
            aria-label={t("Add a task")}
            className="grid size-7 place-items-center rounded-full text-ink/80 hover:bg-line/70"
          >
            <Plus className="size-[18px]" />
          </button>
        }
      >
        <ul className="space-y-2.5">
          {SCHEDULES.map((s) => {
            const on = p.schedules.has(s.id);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => p.onToggleSchedule(s.id)}
                  className="group flex w-full items-center gap-3 text-left text-[14px] font-medium"
                >
                  <span
                    className={cn(
                      "grid size-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors",
                      on
                        ? "border-brand bg-brand text-on-brand"
                        : "border-faint bg-surface group-hover:border-muted",
                    )}
                  >
                    {on && <Check className="size-3" strokeWidth={3.5} />}
                  </span>
                  <span className={on ? "text-ink" : "text-muted"}>{t(s.label)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Collapsible>

      <Collapsible
        title={t("Categories")}
        badge={Object.values(p.categoryCounts).reduce((a, b) => a + b, 0)}
      >
        <ul className="space-y-1">
          {CATEGORIES.map((c) => {
            const on = p.categories.has(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => p.onToggleCategory(c.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-1 py-1.5 text-left text-[14px] font-medium transition-opacity hover:bg-line/50",
                    !on && "opacity-45",
                  )}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  <span className="flex-1">{t(c.label)}</span>
                  <span className="rounded-full bg-line px-2 py-0.5 text-[11px] font-semibold text-muted">
                    {p.categoryCounts[c.id]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Collapsible>
    </div>
  );
}

function CalendarSwitcher() {
  const { t } = useT();
  return (
    <div className="border-b border-line px-4 py-4">
      <div className="flex w-full items-center gap-3 rounded-2xl p-2">
        <span className="grid size-11 place-items-center rounded-full bg-brand-soft text-brand">
          <CalendarDays className="size-5" />
        </span>
        <span className="flex-1">
          <span className="block text-[15px] font-bold">{t("My Calendar")}</span>
          <span className="block text-[12.5px] text-muted">{t("Plans, journal and archive")}</span>
        </span>
      </div>
    </div>
  );
}

function Collapsible({
  title,
  action,
  badge,
  children,
}: {
  title: string;
  action?: ReactNode;
  badge?: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const { t } = useT();
  return (
    <section className="border-b border-line px-5 py-5 last:border-b-0">
      <div className="flex items-center gap-1">
        <h3 className="flex-1 text-[15px] font-bold">{title}</h3>
        {badge !== undefined && (
          <span
            className="mr-1 rounded-full bg-line px-2 py-0.5 text-[11px] font-semibold text-muted"
            title={t(badge === 1 ? "{n} item" : "{n} items", { n: badge })}
          >
            {badge}
          </span>
        )}
        {action}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? t("Collapse {name}", { name: title }) : t("Expand {name}", { name: title })}
          className="grid size-7 place-items-center rounded-full text-ink/80 hover:bg-line/70"
        >
          <ChevronDown
            className={cn("size-[18px] transition-transform", !open && "-rotate-90")}
          />
        </button>
      </div>
      {open && <div className="mt-3">{children}</div>}
    </section>
  );
}
