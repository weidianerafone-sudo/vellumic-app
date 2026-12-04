"use client";

import { useEffect } from "react";
import { installErrorReporting } from "@/lib/error-report";
import { useLang } from "@/lib/i18n";
import { useServiceWorker } from "@/lib/pwa";

/** Runs once on every page: service worker, error reports, and <html lang>. */
export function AppBoot() {
  const lang = useLang();
  useServiceWorker();
  useEffect(() => installErrorReporting(), []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return null;
}
