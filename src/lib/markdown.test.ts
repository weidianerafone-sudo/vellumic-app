import { describe, expect, it } from "vitest";
import { continueList, parseInline, parseMarkdown, stripMarkdown, toggleLines, toggleWrap, wordAt } from "./markdown";

describe("parseInline", () => {
  it("bold and italic", () => {
    expect(parseInline("a **b** c *d* _e_")).toEqual([
      { text: "a " }, { text: "b", bold: true }, { text: " c " }, { text: "d", italic: true }, { text: " " }, { text: "e", italic: true },
    ]);
  });
  it("leaves stray markers and maths alone", () => {
    expect(parseInline("2 * 3 * 4")).toEqual([{ text: "2 * 3 * 4" }]);
    expect(parseInline("snake_case_name")).toEqual([{ text: "snake_case_name" }]);
    expect(parseInline("**open")).toEqual([{ text: "**open" }]);
  });
  it("italic inside bold", () => {
    expect(parseInline("**very *nice***")).toEqual([{ text: "very ", bold: true }, { text: "nice", italic: true, bold: true }]);
  });
  it("never produces HTML", () => {
    expect(parseInline("<script>alert(1)</script>")).toEqual([{ text: "<script>alert(1)</script>" }]);
  });
});

describe("parseMarkdown", () => {
  it("blocks", () => {
    const b = parseMarkdown("## Today\nline one\nline two\n\n- a\n- b\n1. x\n2. y\n\n# Big");
    expect(b.map((x) => x.type)).toEqual(["heading", "p", "ul", "ol", "heading"]);
    expect(b[1]).toMatchObject({ type: "p", lines: [[{ text: "line one" }], [{ text: "line two" }]] });
    expect(b[2]).toMatchObject({ items: [[{ text: "a" }], [{ text: "b" }]] });
    expect(b[3]).toMatchObject({ start: 1 });
    expect(b[4]).toMatchObject({ level: 1 });
  });
  it("plain text stays one paragraph per blank-line block", () => {
    expect(parseMarkdown("hello\n\nworld")).toHaveLength(2);
    expect(parseMarkdown("")).toEqual([]);
  });
  it("#hashtag is not a heading", () => {
    expect(parseMarkdown("#grateful today")[0].type).toBe("p");
  });
});

describe("stripMarkdown", () => {
  it("removes marks", () => {
    expect(stripMarkdown("## Title\n- **bold** item\n1. *it*")).toBe("Title\nbold item\nit");
  });
});

describe("editing", () => {
  it("wraps and unwraps", () => {
    expect(toggleWrap("hello world", 0, 5, "**")).toEqual({ text: "**hello** world", start: 2, end: 7 });
    expect(toggleWrap("**hello** world", 2, 7, "**")).toEqual({ text: "hello world", start: 0, end: 5 });
    expect(toggleWrap("**hello** world", 0, 9, "**")).toEqual({ text: "hello world", start: 0, end: 5 });
    expect(toggleWrap("ab", 1, 1, "*")).toEqual({ text: "a**b", start: 2, end: 2 });
  });
  it("italic inside bold adds a marker instead of removing bold", () => {
    expect(toggleWrap("**x**", 2, 3, "*").text).toBe("***x***");
  });
  it("toggles list and heading lines", () => {
    expect(toggleLines("a\nb", 0, 3, "bullet").text).toBe("- a\n- b");
    expect(toggleLines("- a\n- b", 0, 7, "bullet").text).toBe("a\nb");
    expect(toggleLines("a\nb", 0, 3, "number").text).toBe("1. a\n2. b");
    expect(toggleLines("- a", 0, 0, "number").text).toBe("1. a");
    expect(toggleLines("x\ntitle", 3, 3, "heading").text).toBe("x\n## title");
    expect(toggleLines("## title", 2, 2, "heading").text).toBe("title");
  });
  it("continues and ends lists on Enter", () => {
    expect(continueList("- a", 3)).toEqual({ text: "- a\n- ", start: 6, end: 6 });
    expect(continueList("3. a", 4)?.text).toBe("3. a\n4. ");
    expect(continueList("x\n- ", 4)).toEqual({ text: "x\n", start: 2, end: 2 });
    expect(continueList("plain", 5)).toBeNull();
  });
});

describe("wordAt", () => {
  it("expands an empty selection to the word", () => {
    expect(wordAt("say hello there", 6, 6)).toEqual([4, 9]);
    expect(wordAt("say hello", 9, 9)).toEqual([4, 9]);
    expect(wordAt("a  b", 2, 2)).toEqual([2, 2]);
    expect(wordAt("keep sel", 0, 4)).toEqual([0, 4]);
  });
});

describe("parseMarkdown with code", () => {
  it("reads code blocks and inline code only when asked", () => {
    const src = "Run `npm test`:\n```bash\nnpm test\n  # *not italic*\n```\nDone";
    expect(parseMarkdown(src, { code: true })).toEqual([
      { type: "p", lines: [[{ text: "Run " }, { text: "npm test", code: true }, { text: ":" }]] },
      { type: "code", lang: "bash", text: "npm test\n  # *not italic*" },
      { type: "p", lines: [[{ text: "Done" }]] },
    ]);
    // Journal text is unchanged.
    expect(parseMarkdown(src).some((b) => b.type === "code")).toBe(false);
  });

  it("shows an unclosed block", () => {
    expect(parseMarkdown("```\nx = 1", { code: true })).toEqual([{ type: "code", lang: "", text: "x = 1" }]);
  });
});
