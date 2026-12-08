import { describe, expect, it } from "vitest";
import { fitHistory, readChat, MAX_QUESTION, MAX_TURNS, type ChatMessage } from "./chat";

const u = (text: string): ChatMessage => ({ role: "user", text });
const m = (text: string): ChatMessage => ({ role: "model", text });

describe("fitHistory", () => {
  it("keeps short conversations whole", () => {
    const h = [u("hi"), m("hello"), u("1+1?")];
    expect(fitHistory(h)).toEqual(h);
  });

  it("drops the oldest turns first and starts with a question", () => {
    const h = [u("a".repeat(50)), m("b".repeat(50)), u("c".repeat(50)), m("d".repeat(50)), u("q")];
    expect(fitHistory(h, 160)).toEqual([u("c".repeat(50)), m("d".repeat(50)), u("q")]);
    // When only an answer would fit before the question, it is dropped too.
    expect(fitHistory(h, 60)).toEqual([u("q")]);
  });

  it("limits the number of turns", () => {
    const h: ChatMessage[] = [];
    for (let i = 0; i < 30; i++) h.push(i % 2 ? m(`a${i}`) : u(`q${i}`));
    h.push(u("last"));
    const out = fitHistory(h);
    expect(out.length).toBeLessThanOrEqual(MAX_TURNS);
    expect(out[0].role).toBe("user");
    expect(out.at(-1)).toEqual(u("last"));
  });

  it("always keeps the newest question, shortened if needed", () => {
    expect(fitHistory([u("x".repeat(100))], 10)).toEqual([u("x".repeat(10))]);
  });
});

describe("readChat", () => {
  it("accepts a proper conversation", () => {
    expect(readChat([u(" 1+1? ")])).toEqual({ turns: [u("1+1?")] });
    expect(readChat([u("a"), m("b"), u("c")])).toEqual({ turns: [u("a"), m("b"), u("c")] });
  });

  it("refuses broken or oversized input", () => {
    expect(readChat(undefined)).toHaveProperty("error");
    expect(readChat([])).toHaveProperty("error");
    expect(readChat([m("hi")])).toHaveProperty("error");
    expect(readChat([u("a"), u("b")])).toHaveProperty("error");
    expect(readChat([u("a"), m("b")])).toHaveProperty("error");
    expect(readChat([u("   ")])).toHaveProperty("error");
    expect(readChat([{ role: "system", text: "x" }])).toHaveProperty("error");
    expect(readChat([u("x".repeat(MAX_QUESTION + 1))])).toEqual({ error: "That question is too long (max 2000 characters)." });
    const long: ChatMessage[] = [];
    for (let i = 0; i < MAX_TURNS + 1; i++) long.push(i % 2 ? m("a") : u("q"));
    expect(readChat(long)).toHaveProperty("error");
  });
});
