"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** How strong a password is, 0 (empty) to 4 (strong). */
export function passwordScore(pw: string) {
  if (!pw) return 0;
  let score = pw.length >= 8 ? 1 : 0;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return Math.max(1, Math.min(4, score));
}

const LABELS = ["", "Too weak", "Okay", "Good", "Strong"];
const COLORS = ["", "var(--ev-health)", "var(--ev-study)", "var(--ev-work)", "var(--ev-personal)"];

/** Password input with show/hide and an optional strength meter. */
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete = "new-password",
  meter = false,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  meter?: boolean;
  autoFocus?: boolean;
}) {
  const id = useId();
  const { t } = useT();
  const [show, setShow] = useState(false);
  const score = passwordScore(value);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-full rounded-xl border border-line bg-panel/60 pl-4 pr-11 text-sm outline-none transition focus:border-brand/50 focus:bg-surface focus:ring-4 focus:ring-brand/10"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? t("Hide password") : t("Show password")}
          className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink"
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {meter && value && (
        <div className="flex items-center gap-2" aria-live="polite">
          <div className="grid flex-1 grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={cn("h-1 rounded-full bg-line transition-colors")}
                style={i <= score ? { backgroundColor: COLORS[score] } : undefined}
              />
            ))}
          </div>
          <span className="w-16 text-right text-[11px] font-semibold" style={{ color: COLORS[score] }}>
            {t(LABELS[score])}
          </span>
        </div>
      )}
    </div>
  );
}
