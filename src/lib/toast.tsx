"use client";

/**
 * Small toast notifications ("Deleted · Undo") shown at the bottom of the screen.
 * Call `toast(...)` from anywhere in the browser; `<Toaster />` draws them.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Info, RotateCcw, TriangleAlert, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "./utils";

export type ToastInput = {
  message: string;
  tone?: "default" | "success" | "error";
  /** Optional button, e.g. Undo. Clicking it closes the toast. */
  action?: { label: string; onClick: () => void };
  /** How long it stays, in ms (default 4000, 6000 with an action). */
  duration?: number;
  /** Called once when it closes for any reason (timeout, ×, action, pushed out by newer toasts). */
  onClose?: () => void;
};

type ToastItem = ToastInput & { id: number; createdAt: number };

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(input: ToastInput) {
  const item: ToastItem = { ...input, id: nextId++, createdAt: Date.now() };
  // Keep at most 4 on screen; older ones close.
  const evicted = items.slice(0, Math.max(0, items.length - 3));
  items = [...items.slice(-3), item];
  emit();
  evicted.forEach((t) => t.onClose?.());
  return item.id;
}

export function dismissToast(id: number) {
  const t = items.find((x) => x.id === id);
  if (!t) return;
  items = items.filter((x) => x.id !== id);
  emit();
  t.onClose?.();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getItems = () => items;
const NO_ITEMS: ToastItem[] = [];
const getServerItems = () => NO_ITEMS;

export function Toaster() {
  const list = useSyncExternalStore(subscribe, getItems, getServerItems);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6"
    >
      {list.map((t) => (
        <ToastCard key={t.id} t={t} />
      ))}
    </div>
  );
}

function ToastCard({ t }: { t: ToastItem }) {
  const { t: tr } = useT();
  const duration = t.duration ?? (t.action ? 6000 : 4000);
  const [paused, setPaused] = useState(false);
  // Time left before it closes; hovering pauses the countdown (and the progress bar).
  const left = useRef(duration);

  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const id = setTimeout(() => dismissToast(t.id), left.current);
    return () => {
      clearTimeout(id);
      left.current = Math.max(0, left.current - (Date.now() - started));
    };
  }, [t.id, paused]);

  const Icon = t.tone === "error" ? TriangleAlert : t.tone === "success" ? Check : Info;

  return (
    <div
      role={t.tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="pointer-events-auto relative flex w-full max-w-md items-center gap-3 overflow-hidden rounded-2xl border border-on-brand/10 bg-brand py-2.5 pl-3.5 pr-2 text-sm text-on-brand shadow-[0_18px_40px_-12px_rgb(0_0_0/0.55)] animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      <span
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full",
          t.tone === "error" ? "bg-[var(--ev-health-solid)] text-white" : "bg-on-brand/15",
        )}
      >
        <Icon className="size-3.5" strokeWidth={2.5} />
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">{t.message}</span>
      {t.action && (
        <button
          type="button"
          onClick={() => {
            t.action!.onClick();
            dismissToast(t.id);
          }}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-on-brand px-3 text-xs font-bold text-brand transition-transform hover:scale-[1.03]"
        >
          <RotateCcw className="size-3.5" strokeWidth={2.5} />
          {t.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label={tr("Dismiss")}
        onClick={() => dismissToast(t.id)}
        className="grid size-8 shrink-0 place-items-center rounded-full text-on-brand/60 hover:bg-on-brand/10 hover:text-on-brand"
      >
        <X className="size-4" />
      </button>
      {/* Time left */}
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-on-brand/40"
        style={{ animation: `toast-progress ${duration}ms linear forwards`, animationPlayState: paused ? "paused" : "running" }}
      />
    </div>
  );
}
