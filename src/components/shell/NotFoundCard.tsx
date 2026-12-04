"use client";

import Image from "next/image";
import Link from "next/link";
import { useT } from "@/lib/i18n";

export function NotFoundCard() {
  const { t } = useT();
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4">
      <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-8 text-center shadow-[0_20px_50px_-25px_rgb(0_0_0/0.3)]">
        <Image src="/vellumic-mark.svg" unoptimized alt="Vellumic" width={56} height={56} className="mx-auto mb-5 rounded-[28%]" />
        <p className="text-xs font-bold uppercase tracking-wider text-muted">{t("Error 404")}</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">{t("Page not found")}</h1>
        <p className="mt-2 text-sm text-muted">{t("This page doesn't exist or has moved.")}</p>
        <Link
          href="/"
          className="mt-6 inline-flex h-10 items-center rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong"
        >
          {t("Back to Vellumic")}
        </Link>
      </div>
    </div>
  );
}
