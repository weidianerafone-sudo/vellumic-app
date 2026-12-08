"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  Download,
  ListChecks,
  LoaderCircle,
  Rocket,
  Sparkles,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import type { VellumicStore } from "@/lib/data-store";
import { hasEntry } from "@/lib/stats";
import { useInstall } from "@/lib/pwa";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/cn";

const KEY = "vellumic-get-started-hidden";

function readHidden(userId: string) {
  try {
    return localStorage.getItem(KEY) === userId;
  } catch {
    return false;
  }
}

type Step = {
  id: string;
  icon: LucideIcon;
  title: string;
  text: string;
  done: boolean;
  action: { href: string; label: string } | { onClick: () => void; label: string } | null;
};

/**
 * A short "first steps" checklist for new accounts. Each step ticks itself off
 * from the user's real data, and the card can be hidden for good.
 */
export function GetStarted({ store }: { store: VellumicStore }) {
  const { t } = useT();
  const { state: installState, install } = useInstall();
  const [hidden, setHidden] = useState(() => readHidden(store.user.id));
  const [loading, setLoading] = useState(false);

  if (hidden) return null;

  const { events, journal } = store;
  const steps: Step[] = [
    {
      id: "task",
      icon: ListChecks,
      title: t("Plan your first task"),
      text: t("Open the calendar and press “New event”, or click any day."),
      done: events.some((e) => e.kind === "tasks"),
      action: { href: "/", label: t("Open calendar") },
    },
    {
      id: "journal",
      icon: BookOpen,
      title: t("Write in your journal"),
      text: t("Pick a mood and write a line or two about today."),
      done: Object.values(journal).some((j) => hasEntry(j)),
      action: { href: "/journal", label: t("Write now") },
    },
    {
      id: "archive",
      icon: Trophy,
      title: t("Save something worth remembering"),
      text: t("A moment, a finished project or something you learned."),
      done: events.some((e) => e.kind === "moments" || e.kind === "projects" || e.kind === "findings"),
      action: { href: "/archive", label: t("Open archive") },
    },
  ];
  if (installState !== "unsupported") {
    steps.push({
      id: "install",
      icon: Download,
      title: t("Install Vellumic"),
      text:
        installState === "ios"
          ? t("In Safari, tap Share, then “Add to Home Screen”.")
          : t("Open it from your home screen or desktop like any other app."),
      done: installState === "installed",
      action: installState === "ready" ? { onClick: () => void install(), label: t("Install") } : null,
    });
  }

  const doneCount = steps.filter((s) => s.done).length;
  const allDone = doneCount === steps.length;
  const percent = Math.round((doneCount / steps.length) * 100);
  const next = steps.find((s) => !s.done);

  function hide() {
    try {
      localStorage.setItem(KEY, store.user.id);
    } catch {
      /* private mode: hide for this visit only */
    }
    setHidden(true);
  }

  return (
    <section
      aria-labelledby="get-started-title"
      className="relative overflow-hidden rounded-3xl border border-line bg-surface p-5 md:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand text-on-brand">
          {allDone ? <Sparkles className="size-5" /> : <Rocket className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="get-started-title" className="text-lg font-extrabold tracking-tight">
            {allDone ? t("You're all set!") : t("Get started with Vellumic")}
          </h2>
          <p className="text-sm text-muted">
            {allDone
              ? t("You've tried everything. This card can go now.")
              : t("{done} of {total} done · takes about two minutes", { done: doneCount, total: steps.length })}
          </p>
          <Link href="/guide" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
            {t("New here? Read the 5-minute guide")}
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <button
          type="button"
          onClick={hide}
          aria-label={t("Hide this card")}
          title={t("Hide this card")}
          className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-panel hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>

      <div
        className="mt-4 h-1.5 overflow-hidden rounded-full bg-panel"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={t("Progress")}
      >
        <div className="h-full rounded-full bg-[var(--ev-personal)] transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>

      <ol className="mt-4 space-y-2">
        {steps.map((s) => {
          const Icon = s.icon;
          const current = s === next;
          return (
            <li
              key={s.id}
              className={cn(
                "flex items-center gap-3 rounded-2xl border p-3 transition-colors",
                current ? "border-brand/30 bg-brand-soft" : "border-line",
              )}
            >
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full",
                  s.done ? "bg-[var(--ev-personal-solid)] text-white" : "bg-panel text-muted",
                )}
              >
                {s.done ? <Check className="size-4" strokeWidth={3} /> : <Icon className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-bold", s.done && "text-muted line-through")}>{s.title}</p>
                {!s.done && <p className="text-xs text-muted">{s.text}</p>}
              </div>
              {!s.done && s.action && <StepAction action={s.action} primary={current} />}
            </li>
          );
        })}
      </ol>

      {allDone ? (
        <button
          type="button"
          onClick={hide}
          className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-full bg-brand text-sm font-bold text-on-brand transition-colors hover:bg-brand-strong"
        >
          {t("Done, hide this card")}
        </button>
      ) : (
        events.length === 0 && (
          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {t("Just looking around?")}
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                await store.loadSampleData();
                setLoading(false);
              }}
              className="inline-flex items-center gap-1 font-bold text-ink underline-offset-4 hover:underline disabled:opacity-60"
            >
              {loading && <LoaderCircle className="size-3 animate-spin" />}
              {t("Fill it with sample data")}
            </button>
          </p>
        )
      )}
    </section>
  );
}

function StepAction({ action, primary }: { action: NonNullable<Step["action"]>; primary: boolean }) {
  const cls = cn(
    "inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-xs font-bold transition-colors",
    primary ? "bg-brand text-on-brand hover:bg-brand-strong" : "border border-line hover:bg-panel",
  );
  if ("href" in action) {
    return (
      <Link href={action.href} className={cls}>
        {action.label}
        <ArrowRight className="size-3.5" />
      </Link>
    );
  }
  return (
    <button type="button" onClick={action.onClick} className={cls}>
      {action.label}
    </button>
  );
}
