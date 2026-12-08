"use client";

/**
 * English / Indonesian.
 *
 * Text is written in English in the code and wrapped in t("…").
 * The Indonesian version comes from the dictionary in ./i18n-id.ts.
 * Values in braces are filled in: t("Hello, {name}", { name }).
 * The choice is saved in this browser (localStorage).
 */
import { useCallback, useSyncExternalStore } from "react";
import { getLang, localeOf, subscribeLang, translate, type Lang, type T } from "./i18n-core";
import { calPrefsVersion, subscribeCalPrefs } from "./cal-prefs";

export { LANGS, currentLocale, getLang, localeOf, setLang, translate } from "./i18n-core";
export type { Lang, T } from "./i18n-core";

/** Current language (English on the server and during the first render). */
export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang, () => "en");
}

/** `const { t, lang, locale } = useT()`, re-renders when the language changes. */
export function useT() {
  const lang = useLang();
  // Calendar preferences (week start, clock, time zone) also re-render every screen that shows text.
  const prefs = useSyncExternalStore(subscribeCalPrefs, calPrefsVersion, () => 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new t() when preferences change makes memoised views redraw
  const t = useCallback<T>((text, vars) => translate(lang, text, vars), [lang, prefs]);
  return { t, lang, locale: localeOf(lang) };
}

/** Plural helper: plural(t, n, "item", "items") → "1 item" / "3 items" (Indonesian has no plural). */
export function plural(t: T, n: number, one: string, many: string) {
  return `${n} ${t(n === 1 ? one : many)}`;
}
