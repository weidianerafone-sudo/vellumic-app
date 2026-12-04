import { Flag, ListChecks, Repeat } from "lucide-react";
import { PRIORITIES, type CalEvent } from "@/lib/mock-data";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/cn";

/** Small badges for a task: priority flag, checklist progress and a repeat icon. */
export function EventMeta({ e, className }: { e: CalEvent; className?: string }) {
  const { t } = useT();
  const pr = e.priority ? PRIORITIES.find((x) => x.id === e.priority) : undefined;
  const steps = e.subtasks ?? [];
  if (!pr && !steps.length && !e.seriesId) return null;
  const doneSteps = steps.filter((x) => x.done).length;
  return (
    <span className={cn("inline-flex shrink-0 flex-wrap items-center gap-1.5", className)}>
      {pr && (
        <span
          className="inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-bold"
          style={{ color: pr.color, backgroundColor: `color-mix(in oklab, ${pr.color} 14%, transparent)` }}
        >
          <Flag className="size-2.5" strokeWidth={3} /> {t(pr.label)}
        </span>
      )}
      {steps.length > 0 && (
        <span
          className="inline-flex items-center gap-1 text-[10px] font-semibold tabular-nums text-muted"
          title={t("{done} of {total} steps done", { done: doneSteps, total: steps.length })}
        >
          <ListChecks className="size-3" /> {doneSteps}/{steps.length}
        </span>
      )}
      {e.seriesId && <Repeat className="size-3 text-muted" aria-label={t("Repeats")} />}
    </span>
  );
}
