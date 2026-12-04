"use client";

import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { BookOpen } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  isSameMonth,
  monthGrid,
  toKey,
  WEEKDAYS_SHORT,
  type DateKey,
} from "@/lib/dates";
import { MOODS, type CalEvent, type JournalEntry } from "@/lib/mock-data";
import { EventPill, PillBody } from "./EventPill";

const MAX_PILLS = 3;

type Props = {
  month: Date;
  todayKey: DateKey;
  selectedKey: DateKey;
  eventsByDay: Map<DateKey, CalEvent[]>;
  allEvents: CalEvent[];
  journal: Record<DateKey, JournalEntry> | null;
  onOpenDay: (key: DateKey) => void;
  onMoveEvent: (id: string, to: DateKey) => void;
};

export function MonthGrid(p: Props) {
  const days = monthGrid(p.month);
  const rows = days.length / 7;
  const [dragging, setDragging] = useState<CalEvent | null>(null);

  const sensors = useSensors(
    // Small movement threshold so a normal click still opens the day.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
  );

  function handleStart(e: DragStartEvent) {
    setDragging(p.allEvents.find((ev) => ev.id === e.active.id) ?? null);
  }

  function handleEnd(e: DragEndEvent) {
    setDragging(null);
    if (e.over) p.onMoveEvent(String(e.active.id), String(e.over.id));
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleStart}
      onDragEnd={handleEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div
        className="grid min-h-0 flex-1 grid-cols-7 border-t border-line"
        style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
      >
        {days.map((day, i) => {
          const key = toKey(day);
          return (
            <DayCell
              key={key}
              day={day}
              dateKey={key}
              weekday={i < 7 ? WEEKDAYS_SHORT[i] : undefined}
              inMonth={isSameMonth(day, p.month)}
              isToday={key === p.todayKey}
              isSelected={key === p.selectedKey}
              events={p.eventsByDay.get(key) ?? []}
              journal={p.journal?.[key]}
              onOpen={() => p.onOpenDay(key)}
              lastCol={i % 7 === 6}
            />
          );
        })}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>
        {dragging && (
          <div className="w-40 rotate-2 rounded-md shadow-[0_14px_30px_-8px_rgb(49_46_129/0.55)]">
            <PillBody event={dragging} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function DayCell({
  day,
  dateKey,
  weekday,
  inMonth,
  isToday,
  isSelected,
  events,
  journal,
  onOpen,
  lastCol,
}: {
  day: Date;
  dateKey: DateKey;
  weekday?: string;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  events: CalEvent[];
  journal?: JournalEntry;
  onOpen: () => void;
  lastCol: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dateKey });
  const shown = events.slice(0, MAX_PILLS);
  const hidden = events.length - shown.length;
  const mood = journal?.mood ? MOODS[journal.mood - 1] : undefined;

  return (
    <div
      ref={setNodeRef}
      role="button"
      tabIndex={0}
      aria-label={`${day.toDateString()}, ${events.length} items`}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "group relative flex min-h-0 cursor-pointer flex-col gap-1 overflow-hidden border-b border-line p-2 transition-colors outline-none focus-visible:bg-brand-soft/60 lg:p-2.5",
        !lastCol && "border-r",
        !inMonth && "bg-panel/60",
        isSelected && "bg-brand-soft/55",
        isOver && "bg-brand-soft ring-2 ring-inset ring-brand/40",
        !isSelected && !isOver && "hover:bg-panel",
      )}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="text-[13px] font-semibold text-ink/90">{weekday}</span>
        <span className="flex items-center gap-1.5">
          {journal && (
            <span
              title={`Journal written${mood ? ` · mood: ${mood.label}` : ""}`}
              className="flex items-center gap-0.5 text-muted"
            >
              <BookOpen className="size-3" />
              {mood && (
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: mood.color }}
                />
              )}
            </span>
          )}
          <span
            className={cn(
              "grid min-w-6 place-items-center rounded-full px-1 text-[13px] font-medium",
              !inMonth && "text-faint",
              inMonth && !isToday && "text-ink/80",
              isToday && "h-6 bg-brand font-bold text-white",
            )}
          >
            {day.getDate()}
          </span>
        </span>
      </div>

      <div className="flex min-h-0 flex-col gap-1">
        {shown.map((ev) => (
          <EventPill key={ev.id} event={ev} onOpen={onOpen} />
        ))}
        {hidden > 0 && (
          <span className="px-1 text-[11px] font-semibold text-muted group-hover:text-brand">
            +{hidden} more
          </span>
        )}
      </div>
    </div>
  );
}
