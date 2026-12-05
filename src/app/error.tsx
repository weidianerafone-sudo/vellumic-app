"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useT } from "@/lib/i18n";
import { reportError } from "@/lib/error-report";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";

/** Shown when a page crashes unexpectedly; "Try again" re-renders it. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useT();
  useEffect(() => {
    console.error(error);
    void reportError(error, "page");
  }, [error]);

  return (
    <div className="relative grid min-h-dvh place-items-center bg-canvas px-4 py-20">
      <div className="absolute right-4 top-4 z-20 sm:right-6">
        <LanguageSwitch />
      </div>
      <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-8 text-center shadow-[0_20px_50px_-25px_rgb(0_0_0/0.3)]">
        <p className="text-xs font-bold uppercase tracking-wider text-muted">{t("Something went wrong")}</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">{t("This page hit a snag")}</h1>
        <p className="mt-2 text-sm text-muted">
          {t("Your data is safe. Try again, and if it keeps happening, reload the page.")}
        </p>
        {error.digest && <p className="mt-2 font-mono text-[11px] text-faint">{t("Ref: {id}", { id: error.digest })}</p>}
        <div className="mt-6 flex justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            {t("Try again")}
          </button>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-full border border-line px-5 text-sm font-semibold transition-colors hover:bg-panel"
          >
            {t("Go home")}
          </Link>
        </div>
      </div>
    </div>
  );
}
