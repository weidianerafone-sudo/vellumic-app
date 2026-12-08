import { describe, expect, it } from "vitest";
import { cleanTagName, tagList } from "./tags";
import type { CalEvent } from "./mock-data";

const ev = (tags: string[]) => ({ id: Math.random().toString(), date: "2026-12-08", kind: "tasks", title: "x", category: "work", tags }) as CalEvent;

describe("tagList", () => {
  it("merges built-ins, own tags and tags in use, most used first", () => {
    const list = tagList([ev(["Urgent", "Client A"]), ev(["Client A"])], [{ name: "Reading", color: "blue", hidden: false }]);
    expect(list[0]).toMatchObject({ name: "Client A", count: 2, builtin: false });
    expect(list[1]).toMatchObject({ name: "Urgent", count: 1, builtin: true });
    expect(list.find((x) => x.name === "Reading")).toMatchObject({ color: "blue", count: 0 });
    expect(list.map((x) => x.name)).toContain("Meeting");
  });
  it("hides removed built-ins unless still used", () => {
    expect(tagList([], [{ name: "Meeting", color: null, hidden: true }]).map((x) => x.name)).not.toContain("Meeting");
    expect(tagList([ev(["Meeting"])], [{ name: "Meeting", color: null, hidden: true }]).map((x) => x.name)).toContain("Meeting");
  });
  it("locks the Life Lab tag", () => {
    expect(tagList([ev(["Lab"])], []).find((x) => x.name === "Lab")?.locked).toBe(true);
  });
});

describe("cleanTagName", () => {
  it("trims, squashes spaces and limits length", () => {
    expect(cleanTagName("  Deep   work ")).toBe("Deep work");
    expect(cleanTagName("x".repeat(60))).toHaveLength(40);
    expect(cleanTagName("   ")).toBe("");
  });
});
