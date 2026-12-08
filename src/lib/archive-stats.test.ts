import { describe, expect, it } from "vitest";
import { categoryCounts, monthlyCounts, saveStreak, topTags } from "./archive-stats";

const it_ = (date: string, category = "work", tags?: string[]) => ({ date, category, tags });

describe("archive stats", () => {
  it("counts items per month across a year change", () => {
    const out = monthlyCounts([it_("2026-01-05"), it_("2025-12-31"), it_("2025-12-01"), it_("2024-01-01")], "2026-01-20", 3);
    expect(out).toEqual([
      { month: "2025-11", count: 0 },
      { month: "2025-12", count: 2 },
      { month: "2026-01", count: 1 },
    ]);
  });

  it("ranks tags without case and counts each item once", () => {
    const out = topTags([it_("2026-01-01", "w", ["Run", "run"]), it_("2026-01-02", "w", ["run", "art"]), it_("2026-01-03", "w", ["zen"])], 2);
    expect(out).toEqual([
      { tag: "Run", count: 2 },
      { tag: "art", count: 1 },
    ]);
  });

  it("counts categories", () => {
    expect(categoryCounts([it_("a", "study"), it_("b", "work"), it_("c", "study")])).toEqual([
      { category: "study", count: 2 },
      { category: "work", count: 1 },
    ]);
  });

  it("finds the current saving streak", () => {
    const items = [it_("2026-12-08"), it_("2026-12-07"), it_("2026-12-05")];
    expect(saveStreak(items, "2026-12-08")).toBe(2);
    expect(saveStreak(items, "2026-12-09")).toBe(2);
    expect(saveStreak(items, "2026-12-11")).toBe(0);
  });
});
