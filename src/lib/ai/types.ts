/** Shapes shared by the browser and the /api/ai/* routes. */

export const AI_ITEM_KINDS = [
  "task",
  "log",
  "journal",
  "moment",
  "project",
  "finding",
] as const;

export type AiItemKind = (typeof AI_ITEM_KINDS)[number];

/** One record from the user's calendar, journal or archive, as sent to the AI. */
export type AiItem = {
  id: string;
  date: string; // YYYY-MM-DD
  kind: AiItemKind;
  title: string;
  category?: string;
  done?: boolean;
  mood?: number; // 1–5, journal only
};

export type AskResult = {
  answer: string;
  matchIds: string[];
};

export type SummaryPeriod = "week" | "month";

export type SummaryResult = {
  headline: string;
  summary: string;
  highlights: string[];
  moodTrend: string;
  nextFocus: string;
  itemCount: number;
};
