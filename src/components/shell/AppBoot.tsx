"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { installErrorReporting } from "@/lib/error-report";
import { useLang, useT } from "@/lib/i18n";
import { useServiceWorker } from "@/lib/pwa";
import { formatTitle, titleKeyFor } from "@/lib/page-titles";

/** Runs once on every page: service worker, error reports, <html lang> and the tab title. */
export function AppBoot() {
  const lang = useLang();
  useServiceWorker();
  useEffect(() => installErrorReporting(), []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useTranslatedTitle();
  return null;
}

/** Keep the browser tab title in the user's language (Next sets the English one from metadata). */
function useTranslatedTitle() {
  const pathname = usePathname();
  const { t } = useT();
  useEffect(() => {
    const key = titleKeyFor(pathname);
    if (!key) return;
    const want = formatTitle(pathname, t(key));
    const apply = () => {
      if (document.title !== want) document.title = want;
    };
    apply();
    // Next may write the metadata title a moment after navigation; put ours back.
    const obs = new MutationObserver(apply);
    obs.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => obs.disconnect();
  }, [pathname, t]);
}
