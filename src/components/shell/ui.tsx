"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

/** Text props given as plain English strings are translated here, so pages can pass t("…") or plain text. */
function useTx() {
  const { t } = useT();
  return (v: ReactNode) => (typeof v === "string" ? t(v) : v);
}

/** Page title bar used by Today, Journal, Insights, etc. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  const tx = useTx();
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 md:px-8">
      <div className="min-w-0 flex-1">
        <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">{tx(title)}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{tx(subtitle)}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Card({
  title,
  icon: Icon,
  action,
  className,
  children,
}: {
  title?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const tx = useTx();
  return (
    <section
      className={cn(
        "rounded-3xl border border-line bg-surface p-5 shadow-[0_1px_3px_rgb(16_24_40/0.05)] md:p-6",
        className,
      )}
    >
      {title && (
        <div className="mb-4 flex items-center gap-2.5">
          {Icon && (
            <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand">
              <Icon className="size-4" />
            </span>
          )}
          <h2 className="flex-1 text-[15px] font-bold">{tx(title)}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
}) {
  const tx = useTx();
  return (
    <div className="rounded-3xl border border-line bg-surface p-4 shadow-[0_1px_3px_rgb(16_24_40/0.05)] md:p-5">
      <div className="mb-3 flex items-center gap-2 text-muted">
        <Icon className="size-4" />
        <span className="text-xs font-semibold uppercase tracking-wider">{tx(label)}</span>
      </div>
      <div className="text-[28px] font-extrabold leading-none tracking-tight">{value}</div>
      {hint && <div className="mt-2 text-xs text-muted">{tx(hint)}</div>}
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  const tx = useTx();
  return (
    <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
      {tx(children)}
    </p>
  );
}

export function PageSkeleton() {
  return (
    <div className="h-full animate-pulse p-6 md:p-8">
      <div className="mb-8 h-9 w-56 rounded-xl bg-line" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-3xl bg-line/70" />
        ))}
      </div>
      <div className="mt-6 h-72 rounded-3xl bg-line/60" />
    </div>
  );
}

/** Rounded pill button in the brand style. */
export const btnPrimary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:opacity-50";
export const btnSecondary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold transition-colors hover:bg-panel";
