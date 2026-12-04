"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { setTheme, useIsDark, useThemeChoice, type ThemeChoice } from "@/lib/theme";

/** One-click switch between light and dark (sidebar). */
export function ThemeToggleButton() {
  const isDark = useIsDark();
  const { t } = useT();
  const label = isDark ? t("Switch to light mode") : t("Switch to dark mode");
  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      title={label}
      aria-label={label}
      className="grid size-11 place-items-center rounded-full text-ink/70 transition-colors hover:bg-panel hover:text-ink"
    >
      {isDark ? <Sun className="size-[21px]" /> : <Moon className="size-[21px]" />}
    </button>
  );
}

const OPTIONS: { id: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
];

/** Light / Dark / System segmented control (account menu, settings). */
export function ThemePicker({ size = "sm" }: { size?: "sm" | "md" }) {
  const choice = useThemeChoice();
  const { t } = useT();
  return (
    <div role="radiogroup" aria-label={t("Theme")} className="flex rounded-full bg-panel p-1">
      {OPTIONS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={choice === id}
          onClick={() => setTheme(id)}
          className={cn(
            "flex flex-1 items-center justify-center gap-1.5 rounded-full font-semibold transition-colors",
            size === "sm" ? "py-1.5 text-xs" : "py-2 text-sm",
            choice === id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          <Icon className={size === "sm" ? "size-3.5" : "size-4"} />
          {t(label)}
        </button>
      ))}
    </div>
  );
}
