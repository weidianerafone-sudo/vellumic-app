/**
 * A small, safe subset of Markdown for journal text:
 * "# " / "## " / "### " headings, "- " or "* " bullets, "1. " numbered items,
 * **bold** and *italic* (or _italic_). Everything else is plain text.
 * Parsing gives plain data (no HTML strings), so nothing typed can run as code.
 */

export type Inline = { text: string; bold?: boolean; italic?: boolean };
export type Block =
  | { type: "heading"; level: 1 | 2 | 3; content: Inline[] }
  | { type: "ul"; items: Inline[][] }
  | { type: "ol"; start: number; items: Inline[][] }
  | { type: "p"; lines: Inline[][] };

const HEADING = /^(#{1,3})\s+(.*)$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*(\d{1,3})[.)]\s+(.*)$/;

/** **bold**, *italic*, _italic_ inside one line. Unclosed markers stay as text. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*(?!\*)|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])|(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])/g;
  let last = 0;
  for (const m of line.matchAll(re)) {
    const i = m.index!;
    if (i > last) out.push({ text: line.slice(last, i) });
    if (m[1] !== undefined) {
      // Bold may contain italic: **very *nice***
      for (const part of parseInline(m[1])) out.push({ ...part, bold: true });
    } else {
      out.push({ text: m[2] ?? m[3], italic: true });
    }
    last = i + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last) });
  return out.length ? out : [{ text: "" }];
}

export function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  let para: Inline[][] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: "p", lines: para });
    para = [];
  };
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) {
      flush();
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      flush();
      blocks.push({ type: "heading", level: h[1].length as 1 | 2 | 3, content: parseInline(h[2]) });
      continue;
    }
    const b = BULLET.exec(line);
    if (b) {
      flush();
      const prev = blocks.at(-1);
      if (prev?.type === "ul") prev.items.push(parseInline(b[1]));
      else blocks.push({ type: "ul", items: [parseInline(b[1])] });
      continue;
    }
    const n = NUMBER.exec(line);
    if (n) {
      flush();
      const prev = blocks.at(-1);
      if (prev?.type === "ol") prev.items.push(parseInline(n[2]));
      else blocks.push({ type: "ol", start: Number(n[1]), items: [parseInline(n[2])] });
      continue;
    }
    para.push(parseInline(line));
  }
  flush();
  return blocks;
}

/** The text without formatting marks (for previews, search snippets and word counts). */
export function stripMarkdown(src: string): string {
  return src
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => {
      const h = HEADING.exec(l);
      if (h) l = h[2];
      const b = BULLET.exec(l);
      if (b) l = b[1];
      const n = NUMBER.exec(l);
      if (n) l = n[2];
      return parseInline(l)
        .map((p) => p.text)
        .join("");
    })
    .join("\n");
}

// ---------- editing helpers (pure, so they can be tested) ----------

export type Edit = { text: string; start: number; end: number };

/** Wrap the selection in a marker (** or *), or remove it if already wrapped. */
export function toggleWrap(text: string, start: number, end: number, mark: string): Edit {
  const before = text.slice(0, start);
  const sel = text.slice(start, end);
  const after = text.slice(end);
  if (before.endsWith(mark) && after.startsWith(mark) && !(mark === "*" && before.endsWith("**") && after.startsWith("**") && !before.endsWith("***"))) {
    return { text: before.slice(0, -mark.length) + sel + after.slice(mark.length), start: start - mark.length, end: end - mark.length };
  }
  if (sel.startsWith(mark) && sel.endsWith(mark) && sel.length >= mark.length * 2) {
    const inner = sel.slice(mark.length, sel.length - mark.length);
    return { text: before + inner + after, start, end: start + inner.length };
  }
  return { text: before + mark + sel + mark + after, start: start + mark.length, end: end + mark.length };
}

const lineStart = (text: string, i: number) => text.lastIndexOf("\n", i - 1) + 1;
const lineEnd = (text: string, i: number) => {
  const n = text.indexOf("\n", i);
  return n === -1 ? text.length : n;
};

const PREFIX = { heading: /^#{1,3}\s+/, bullet: /^\s*[-*•]\s+/, number: /^\s*\d{1,3}[.)]\s+/ };

/** Turn the selected lines into a heading / bullet list / numbered list, or back into plain lines. */
export function toggleLines(text: string, start: number, end: number, kind: "heading" | "bullet" | "number"): Edit {
  const a = lineStart(text, start);
  const b = lineEnd(text, Math.max(start, end - (end > start && text[end - 1] === "\n" ? 1 : 0)));
  const lines = text.slice(a, b).split("\n");
  const all = lines.every((l) => !l.trim() || PREFIX[kind].test(l));
  let k = 0;
  const next = lines.map((l) => {
    const bare = l.replace(PREFIX.heading, "").replace(PREFIX.bullet, "").replace(PREFIX.number, "");
    if (all) return bare;
    if (!l.trim() && lines.length > 1) return l;
    k++;
    return (kind === "heading" ? "## " : kind === "bullet" ? "- " : `${k}. `) + bare;
  });
  const block = next.join("\n");
  const out = text.slice(0, a) + block + text.slice(b);
  return { text: out, start: lines.length === 1 ? a + block.length : a, end: a + block.length };
}

/**
 * Enter inside a list item: continue the list ("- " / next number).
 * On an empty item, end the list instead. Returns null when nothing special applies.
 */
export function continueList(text: string, caret: number): Edit | null {
  const a = lineStart(text, caret);
  const line = text.slice(a, caret);
  const bullet = /^(\s*)([-*•])\s+(.*)$/.exec(line);
  const number = /^(\s*)(\d{1,3})([.)])\s+(.*)$/.exec(line);
  if (!bullet && !number) return null;
  const rest = bullet ? bullet[3] : number![4];
  if (!rest.trim() && caret === lineEnd(text, caret)) {
    // Empty item: remove the marker and stop the list.
    const out = text.slice(0, a) + text.slice(caret);
    return { text: out, start: a, end: a };
  }
  const marker = bullet ? `${bullet[1]}${bullet[2]} ` : `${number![1]}${Number(number![2]) + 1}${number![3]} `;
  const insert = `\n${marker}`;
  const out = text.slice(0, caret) + insert + text.slice(caret);
  return { text: out, start: caret + insert.length, end: caret + insert.length };
}

/** With no selection, the word around the caret (so Ctrl+B on a word makes it bold). */
export function wordAt(text: string, start: number, end: number): [number, number] {
  if (start !== end) return [start, end];
  const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}_'-]/u.test(c);
  let a = start;
  let b = end;
  while (isWord(text[a - 1])) a--;
  while (isWord(text[b])) b++;
  return [a, b];
}
