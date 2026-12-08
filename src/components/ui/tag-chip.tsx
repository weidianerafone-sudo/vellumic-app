"use client";

import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { tagLabel, TAG_COLORS } from "@/lib/tags";
import { useTags } from "@/lib/tags-store";

/** A tag with its colour dot ("chip"), or as "#tag" text ("hash"). */
export function TagChip({ name, variant = "chip", className }: { name: string; variant?: "chip" | "hash"; className?: string }) {
  const { t } = useT();
  const color = useTags()?.colorOf(name);
  const dot = color ? TAG_COLORS[color] : undefined;
  const label = tagLabel(name, t);
  if (variant === "hash")
    return (
      <span className={cn("inline-flex items-center gap-1", className)}>
        {dot && <span className="size-1.5 rounded-full" style={{ background: dot }} aria-hidden />}#{label.toLowerCase().replace(/\s+/g, "")}
      </span>
    );
  return (
    <span
      className={cn("inline-flex h-5 items-center gap-1 rounded-full border border-line px-2 text-[10px] font-semibold", className)}
      style={dot ? { background: `color-mix(in srgb, ${dot} 14%, transparent)`, borderColor: `color-mix(in srgb, ${dot} 35%, transparent)` } : undefined}
    >
      {dot && <span className="size-1.5 rounded-full" style={{ background: dot }} aria-hidden />}
      {label}
    </span>
  );
}
