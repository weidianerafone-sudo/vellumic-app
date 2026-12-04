import { Lightbulb, NotebookPen, Sparkles, Trophy, type LucideIcon } from "lucide-react";
import type { EventKind } from "@/lib/mock-data";

/** Small icon for each item type (tasks have none; done tasks show a check). */
export const KIND_ICON: Partial<Record<EventKind, LucideIcon>> = {
  log: NotebookPen,
  moments: Sparkles,
  projects: Trophy,
  findings: Lightbulb,
};
