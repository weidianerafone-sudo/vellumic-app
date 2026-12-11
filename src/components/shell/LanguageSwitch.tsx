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
            // Small pills get a bigger invisible tap area (about 44px tall).
            size === "sm" ? "relative h-7 px-2.5 text-[11px] after:absolute after:-inset-y-2 after:inset-x-0" : "h-9 px-4 text-sm",
            lang === l.id ? "bg-brand text-on-brand" : "text-muted hover:text-ink",
          )}
        >
          {size === "sm" ? l.short : l.label}
        </button>
      ))}
    </div>
  );
}

/**
 * One-click EN ⇄ ID switch for the sidebar, sitting above the light/dark button.
 * Shows the current language; the label names the other one in its own language.
 */
export function LanguageToggleButton() {
  const lang = useLang();
  const next = lang === "en" ? "id" : "en";
  const label = next === "id" ? "Ganti ke Bahasa Indonesia" : "Switch to English";
  return (
    <button
      type="button"
      onClick={() => setLang(next)}
      title={label}
      aria-label={label}
      lang={next}
      className="grid size-11 place-items-center rounded-full text-ink/70 transition-colors hover:bg-panel hover:text-ink"
    >
      <span className="grid size-[26px] place-items-center rounded-lg border-[1.5px] border-current text-[10.5px] font-extrabold leading-none tracking-wide">
        {lang.toUpperCase()}
      </span>
    </button>
  );
}
