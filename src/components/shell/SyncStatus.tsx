"use client";

/**
 * Small status pill for offline mode: shows when there's no connection, when changes are
 * waiting or being sent, and briefly "All changes saved" after a sync. Hidden otherwise.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CloudOff, CloudUpload, LoaderCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { getIdleSyncState, getSyncState, subscribeSync } from "@/lib/data-store";
import type { SyncState } from "@/lib/offline";

export function SyncStatus({ className }: { className?: string }) {
  const s = useSyncExternalStore(subscribeSync, getSyncState, getIdleSyncState);
  const [justSaved, setJustSaved] = useState(false);
  const hadWork = useRef(false);

  // After waiting/sending changes, say "All changes saved" for a moment.
  useEffect(() => {
    const busy = !s.online || s.pending > 0 || s.syncing;
    if (busy) {
      hadWork.current = !s.online || s.pending > 0;
      return;
    }
    if (!hadWork.current) return;
    hadWork.current = false;
    setJustSaved(true);
    const id = setTimeout(() => setJustSaved(false), 2500);
    return () => clearTimeout(id);
  }, [s.online, s.pending, s.syncing]);

  return <SyncPill state={s} justSaved={justSaved} className={className} />;
}

/** The pill itself (no logic), for any sync state. */
export function SyncPill({ state: s, justSaved, className }: { state: SyncState; justSaved: boolean; className?: string }) {
  const { t } = useT();
  let icon: React.ReactNode = null;
  let text = "";
  let tone = "bg-surface text-ink";
  if (!s.online) {
    icon = <CloudOff className="size-4" />;
    text = s.pending
      ? t(s.pending === 1 ? "Offline · 1 change waiting" : "Offline · {n} changes waiting", { n: s.pending })
      : t("Offline · changes are saved on this device");
    tone = "bg-ink text-canvas";
  } else if (s.syncing || s.pending) {
    icon = s.syncing ? <LoaderCircle className="size-4 animate-spin" /> : <CloudUpload className="size-4" />;
    text = t(s.pending === 1 ? "Syncing 1 change…" : "Syncing {n} changes…", { n: s.pending });
  } else if (justSaved) {
    icon = <CheckCircle2 className="size-4 text-[var(--ev-personal-ink)]" />;
    text = t("All changes saved");
  }

  return (
    <div role="status" aria-live="polite" className={cn("pointer-events-none fixed z-[55] flex justify-center", className)}>
      {text && (
        <span
          className={cn(
            "inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-2 text-xs font-semibold shadow-[0_10px_30px_-12px_rgb(0_0_0/0.45)] animate-in fade-in slide-in-from-top-1",
            tone,
          )}
        >
          {icon}
          {text}
        </span>
      )}
    </div>
  );
}
