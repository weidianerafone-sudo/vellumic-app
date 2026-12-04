"use client";

import { Languages } from "lucide-react";
import { LANGS, setLang, useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** EN | ID toggle. `size="md"` is the larger version used in Settings. */
export function LanguageSwitch({ size = "sm", className }: { size?: "sm" | "md"; className?: string }) {
  const lang = useLang();
  return (
    <div
      role="radiogroup"
      aria-label="Language · Bahasa"
      className={cn("inline-flex items-center gap-0.5 rounded-full border border-line bg-surface/80 p-1 backdrop-blur", className)}
    >
      {size === "sm" && <Languages className="mx-1.5 size-3.5 text-muted" aria-hidden />}
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          role="radio"
          aria-checked={lang === l.id}
          title={l.label}
          onClick={() => setLang(l.id)}
          className={cn(
            "rounded-full font-bold transition-colors",
            size === "sm" ? "h-7 px-2.5 text-[11px]" : "h-9 px-4 text-sm",
            lang === l.id ? "bg-brand text-on-brand" : "text-muted hover:text-ink",
          )}
        >
          {size === "sm" ? l.short : l.label}
        </button>
      ))}
    </div>
  );
}
