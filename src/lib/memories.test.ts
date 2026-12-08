import { describe, expect, it } from "vitest";
import { memoriesOn } from "./memories";
import type { CalEvent } from "./mock-data";

const ev = (id: string, date: string, kind: CalEvent["kind"]): CalEvent =>
  ({ id, date, kind, title: id, category: "personal" }) as CalEvent;

describe("memoriesOn", () => {
  it("finds the same day in earlier years only, closest first", () => {
    const journal = {
      "2025-12-08": { excerpt: "last year" },
      "2023-12-08": { mood: 4 as const },
      "2026-11-08": { excerpt: "last month" },
      "2026-12-08": { excerpt: "today" },
      "2024-12-08": {},
    };
    const events = [ev("m", "2024-12-08", "moments"), ev("t", "2025-12-08", "tasks"), ev("p", "2025-12-09", "projects")];
    const list = memoriesOn("2026-12-08", journal, events);
    expect(list.map((m) => [m.kind, m.date, m.years])).toEqual([
      ["journal", "2025-12-08", 1],
      ["item", "2024-12-08", 2],
      ["journal", "2023-12-08", 3],
    ]);
  });
  it("shows 29 Feb on 28 Feb of non-leap years", () => {
    const journal = { "2024-02-29": { excerpt: "leap" } };
    expect(memoriesOn("2027-02-28", journal, [])).toHaveLength(1);
    expect(memoriesOn("2028-02-28", journal, [])).toHaveLength(0);
  });
  it("is empty when there is nothing", () => {
    expect(memoriesOn("2026-12-08", {}, [])).toEqual([]);
  });
});
