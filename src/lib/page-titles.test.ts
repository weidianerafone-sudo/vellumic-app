import { describe, expect, it } from "vitest";
import { ID } from "./i18n-id";
import { formatTitle, titleKeyFor, TITLES } from "./page-titles";

describe("page titles", () => {
  it("maps paths", () => {
    expect(titleKeyFor("/")).toBe("Calendar");
    expect(titleKeyFor("/today")).toBe("Today");
    expect(titleKeyFor("/journal")).toBe("Journal");
    expect(titleKeyFor("/goals")).toBe("Habits & Goals");
    expect(titleKeyFor("/print/journal")).toBe("Journal export");
    expect(titleKeyFor("/todayish")).toBeNull();
    expect(titleKeyFor("/auth/callback")).toBeNull();
  });
  it("formats", () => {
    expect(formatTitle("/today", "Hari ini")).toBe("Hari ini · Vellumic");
    expect(formatTitle("/welcome", "x")).toBe("Vellumic · x");
  });
  it("every title has Indonesian", () => {
    const keys = [...TITLES.map(([, k]) => k), "Calendar", "Calendar, journal and archive in one calm place"];
    expect(keys.filter((k) => !(k in ID))).toEqual([]);
  });
});
