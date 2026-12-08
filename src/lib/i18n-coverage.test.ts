/**
 * Every English text passed to t("…") or translate(lang, "…") must have an Indonesian translation,
 * and the translation must keep the same {placeholders}.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ID } from "./i18n-id";
import { CATEGORIES, MOODS, PRIORITIES, TAGS } from "./mock-data";

/** Texts that are the same in both languages on purpose (brand names, codes). */
const SAME = new Set(["Vellumic", "Gemini", "JSON", ".ics", "PNG", "Email", "OK"]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) && !name.startsWith("i18n-") ? [p] : [];
  });
}

/** Read a JS string literal starting at `i` (the quote). */
function literal(src: string, i: number): string | null {
  const q = src[i];
  if (q !== '"' && q !== "'" && q !== "`") return null;
  let out = "";
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j];
    if (c === "\\") {
      const n = src[j + 1];
      out += n === "n" ? "\n" : n;
      j++;
    } else if (c === q) {
      return out;
    } else if (q === "`" && c === "$" && src[j + 1] === "{") {
      return null; // template with expressions: not a fixed key
    } else out += c;
  }
  return null;
}

function keysIn(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/(?<![\w.$])t\(\s*/g)) {
    const k = literal(src, m.index! + m[0].length);
    if (k) out.push(k);
  }
  // t(cond ? "a" : "b", …): both branches are keys.
  for (const m of src.matchAll(/(?<![\w.$])t\(\s*[\w.!=<>&|\s()[\]]+?\?\s*(["'])/g)) {
    const at = m.index! + m[0].length - 1;
    const a = literal(src, at);
    if (a === null) continue;
    out.push(a);
    const rest = src.slice(at + a.length + 2).match(/^\s*:\s*/);
    if (rest) {
      const b = literal(src, at + a.length + 2 + rest[0].length);
      if (b) out.push(b);
    }
  }
  for (const m of src.matchAll(/translate\(\s*[^,()]+(?:\([^)]*\))?\s*,\s*/g)) {
    const k = literal(src, m.index! + m[0].length);
    if (k) out.push(k);
  }
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("Indonesian translations", () => {
  const all = new Map<string, string>();
  for (const f of files(join(__dirname, ".."))) for (const k of keysIn(readFileSync(f, "utf8"))) if (!all.has(k)) all.set(k, f);

  it("finds the texts", () => {
    expect(all.size).toBeGreaterThan(500);
  });

  it("has a translation for every t() text", () => {
    const missing = [...all].filter(([k]) => /[A-Za-z]/.test(k) && !SAME.has(k) && !(k in ID)).map(([k, f]) => `${k}  (${f.split(/[\\/]src[\\/]/)[1]})`);
    expect(missing).toEqual([]);
  });

  it("translates the built-in labels shown with t(variable)", () => {
    const labels = [...TAGS, ...CATEGORIES.map((c) => c.label), ...MOODS.map((m) => m.label), ...PRIORITIES.map((x) => x.label)];
    expect(labels.filter((k) => !(k in ID))).toEqual([]);
  });

  it("keeps every {placeholder}", () => {
    const wrong = Object.entries(ID).filter(([en, id]) => placeholders(en).join() !== placeholders(id).join()).map(([en]) => en);
    expect(wrong).toEqual([]);
  });
});
