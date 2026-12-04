"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useT } from "@/lib/i18n";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/cn";
import type { DateKey } from "@/lib/dates";

const PRESETS = [15, 25, 50] as const;
const KEY = "vellumic-focus";

type Saved = { day: DateKey; total: number };

function readTotal(day: DateKey): number {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    return saved?.day === day ? saved.total : 0;
  } catch {
    return 0;
  }
}

function saveTotal(day: DateKey, total: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ day, total } satisfies Saved));
  } catch {
    /* private mode: just don't remember it */
  }
}

const clock = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

/** A simple focus timer (like a Pomodoro). Focused time for today is kept on this device. */
export function FocusTimer({ todayKey }: { todayKey: DateKey }) {
  const { t } = useT();
  const [minutes, setMinutes] = useState<number>(25);
  const [left, setLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [total, setTotal] = useState(() => readTotal(todayKey));
  // Counted against the wall clock, so a background tab doesn't slow the timer down.
  const endsAt = useRef<number | null>(null);
  const lastTick = useRef<number>(0);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const now = Date.now();
      const remaining = Math.max(0, Math.round(((endsAt.current ?? now) - now) / 1000));
      const spent = Math.round((now - lastTick.current) / 1000);
      if (spent > 0) {
        lastTick.current += spent * 1000;
        setTotal((x) => {
          const next = x + spent;
          saveTotal(todayKey, next);
          return next;
        });
      }
      setLeft(remaining);
      if (remaining === 0) {
        setRunning(false);
        endsAt.current = null;
        toast({ message: t("Focus session done — time for a short break."), tone: "success" });
        if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
          new Notification("Vellumic", { body: t("Focus session done — time for a short break."), icon: "/icon-192.png" });
        }
      }
    };
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [running, todayKey, t]);

  function start() {
    const now = Date.now();
    endsAt.current = now + left * 1000;
    lastTick.current = now;
    setRunning(true);
  }

  function pause() {
    setRunning(false);
    endsAt.current = null;
  }

  function reset(m = minutes) {
    pause();
    setMinutes(m);
    setLeft(m * 60);
  }

  const full = minutes * 60;
  const progress = 1 - left / full;
  const R = 42;
  const C = 2 * Math.PI * R;

  return (
    <section className="rounded-3xl border border-line bg-surface p-5" aria-labelledby="focus-title">
      <div className="flex items-center gap-2">
        <Timer className="size-4 text-muted" />
        <h2 id="focus-title" className="text-sm font-bold">
          {t("Focus timer")}
        </h2>
        <span className="ml-auto text-xs font-semibold text-muted tabular-nums">
          {t("Today")} {clock(total)}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-5">
        <div className="relative size-28 shrink-0">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={R} fill="none" stroke="var(--panel)" strokeWidth="8" />
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke="var(--brand)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - progress)}
              className="transition-[stroke-dashoffset] duration-500"
            />
          </svg>
          <span
            className="absolute inset-0 grid place-items-center text-xl font-extrabold tabular-nums"
            role="timer"
            aria-live="off"
            aria-label={t("Time left")}
          >
            {clock(left)}
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex gap-1.5" role="radiogroup" aria-label={t("Length")}>
            {PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={minutes === m}
                onClick={() => reset(m)}
                className={cn(
                  "h-8 flex-1 rounded-full text-xs font-bold transition-colors",
                  minutes === m ? "bg-brand text-on-brand" : "bg-panel text-muted hover:text-ink",
                )}
              >
                {t("{n} min", { n: m })}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={running ? pause : left === 0 ? () => reset() : start}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-brand text-sm font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              {running ? <Pause className="size-4" /> : <Play className="size-4" />}
              {running ? t("Pause") : left < full && left > 0 ? t("Resume") : t("Start")}
            </button>
            <button
              type="button"
              onClick={() => reset()}
              disabled={!running && left === full}
              aria-label={t("Reset timer")}
              title={t("Reset timer")}
              className="grid size-10 shrink-0 place-items-center rounded-full border border-line transition-colors hover:bg-panel disabled:opacity-40"
            >
              <RotateCcw className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
