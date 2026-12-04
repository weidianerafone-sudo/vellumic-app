/**
 * Language basics without React, safe to import anywhere (also on the server).
 * Hooks live in ./i18n.tsx.
 */
import { ID } from "./i18n-id";

export type Lang = "en" | "id";
export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: "en", label: "English", short: "EN" },
  { id: "id", label: "Bahasa Indonesia", short: "ID" },
];

const KEY = "vellumic-lang";
const listeners = new Set<() => void>();

function readLang(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "en" || v === "id") return v;
    return navigator.language?.toLowerCase().startsWith("id") ? "id" : "en";
  } catch {
    return "en";
  }
}

let current: Lang | null = null;
export function getLang(): Lang {
  if (typeof window === "undefined") return "en";
  return (current ??= readLang());
}

export function setLang(lang: Lang) {
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* private mode: keep it for this visit only */
  }
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

export const subscribeLang = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Translate English text into the given language. */
export function translate(lang: Lang, text: string, vars?: Record<string, string | number>) {
  let out = lang === "id" ? (ID[text] ?? text) : text;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** Locale code for dates and numbers. */
export const localeOf = (lang: Lang) => (lang === "id" ? "id-ID" : "en-US");

/** Locale for dates in code that has no hook (components re-render through useT/useLang). */
export const currentLocale = () => localeOf(getLang());

export type T = (text: string, vars?: Record<string, string | number>) => string;
