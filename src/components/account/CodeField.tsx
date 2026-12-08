"use client";

/** One input for a 6-digit authenticator code (works with phone autofill and paste). */
import { forwardRef } from "react";
import { cn } from "@/lib/cn";
import { cleanCode } from "@/lib/mfa";

type Props = {
  value: string;
  onChange: (code: string) => void;
  label: string;
  /** Called once all 6 digits are in (handy for auto-submit). */
  onComplete?: (code: string) => void;
  autoFocus?: boolean;
  invalid?: boolean;
  className?: string;
  size?: "md" | "lg";
};

export const CodeField = forwardRef<HTMLInputElement, Props>(function CodeField(
  { value, onChange, label, onComplete, autoFocus, invalid, className, size = "lg" },
  ref,
) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-xs font-semibold text-muted">{label}</span>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={7}
        autoFocus={autoFocus}
        aria-invalid={invalid || undefined}
        placeholder="000000"
        value={value}
        onChange={(e) => {
          const code = cleanCode(e.target.value);
          onChange(code);
          if (code.length === 6 && onComplete) onComplete(code);
        }}
        className={cn(
          "w-full rounded-xl border border-line bg-panel/60 text-center font-mono font-bold tabular-nums tracking-[0.45em] indent-[0.45em] text-ink outline-none transition placeholder:text-faint focus:border-brand/50 focus:bg-surface focus:ring-4 focus:ring-brand/10",
          size === "lg" ? "h-14 text-2xl" : "h-11 text-lg",
          invalid && "border-[var(--ev-health-ink)]/60",
        )}
      />
    </label>
  );
});
