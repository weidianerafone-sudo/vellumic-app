import { describe, expect, it } from "vitest";
import { shortcutFor } from "./shortcuts";

const k = (key: string, mods: Partial<KeyboardEvent> = {}) =>
  ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, isComposing: false, ...mods }) as KeyboardEvent;

describe("shortcutFor", () => {
  it("maps the keys", () => {
    expect(shortcutFor(k("n"))).toBe("new");
    expect(shortcutFor(k("N"))).toBe("new");
    expect(shortcutFor(k("t"))).toBe("today");
    expect(shortcutFor(k("ArrowLeft"))).toBe("prev");
    expect(shortcutFor(k("ArrowRight"))).toBe("next");
    expect(shortcutFor(k("/"))).toBe("search");
    expect(shortcutFor(k("?", { shiftKey: true }))).toBe("help");
  });
  it("Ctrl+K and Cmd+K open the palette", () => {
    expect(shortcutFor(k("k", { ctrlKey: true }))).toBe("palette");
    expect(shortcutFor(k("K", { metaKey: true }))).toBe("palette");
  });
  it("leaves browser and system shortcuts alone", () => {
    expect(shortcutFor(k("n", { ctrlKey: true }))).toBeNull(); // new window
    expect(shortcutFor(k("t", { metaKey: true }))).toBeNull(); // new tab
    expect(shortcutFor(k("ArrowLeft", { altKey: true }))).toBeNull(); // back
    expect(shortcutFor(k("ArrowLeft", { shiftKey: true }))).toBeNull();
    expect(shortcutFor(k("N", { shiftKey: true }))).toBeNull();
    expect(shortcutFor(k("x"))).toBeNull();
  });
  it("ignores keys while an input method is composing", () => {
    expect(shortcutFor(k("n", { isComposing: true }))).toBeNull();
  });
});
