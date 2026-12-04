"use client";

import { useDraggable } from "@dnd-kit/core";
import {
  CircleCheck,
  Lightbulb,
  NotebookPen,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { categoryColor, type CalEvent, type EventKind } from "@/lib/mock-data";

export const KIND_ICON: Partial<Record<EventKind, LucideIcon>> = {
  log: NotebookPen,
  moments: Sparkles,
  projects: Trophy,
  findings: Lightbulb,
};

/** The coloured label shown inside a calendar day. */
export function PillBody({
  event,
  className,
}: {
  event: CalEvent;
  className?: string;
}) {
  const Icon = event.done ? CircleCheck : KIND_ICON[event.kind];
  return (
    <div
      className={cn(
        "flex w-full items-start gap-1 rounded-md px-2 py-[3px] text-left text-[11.5px] font-semibold leading-[1.35] text-white shadow-[0_1px_2px_rgb(0_0_0/0.08)]",
        event.done && "opacity-90",
        className,
      )}
      style={{ backgroundColor: categoryColor(event.category) }}
    >
      {Icon && <Icon className="mt-[2px] size-3 shrink-0" strokeWidth={2.5} />}
      <span className="line-clamp-1 min-w-0 xl:line-clamp-2">{event.title}</span>
    </div>
  );
}

export function EventPill({
  event,
  onOpen,
}: {
  event: CalEvent;
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: event.id,
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      title={`${event.title}${event.time ? ` · ${event.time}` : ""}`}
      className={cn(
        "block w-full cursor-grab touch-none rounded-md transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-[0_6px_14px_-6px_rgb(17_24_39/0.45)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
    >
      <PillBody event={event} />
    </button>
  );
}
