"use client";

import { useRef, useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { useVellumicData } from "@/lib/data-store";
import { useT } from "@/lib/i18n";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/cn";

const TRIGGER = 72;

/** The page area. On phones, pull down from the top of a page to fetch the latest data. */
export function AppMain({ children }: { children: ReactNode }) {
  const store = useVellumicData();
  const { t } = useT();
  const start = useRef<{ x: number; y: number; scroller: HTMLElement | null } | null>(null);
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);

  function scrollerOf(el: HTMLElement | null, root: HTMLElement) {
    for (let n = el; n && n !== root; n = n.parentElement) {
      const s = getComputedStyle(n);
      if ((s.overflowY === "auto" || s.overflowY === "scroll") && n.scrollHeight > n.clientHeight + 1) return n;
    }
    return null;
  }

  return (
    <main
      className="relative min-w-0 flex-1 overflow-hidden pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-0"
      onTouchStart={(e) => {
        const pt = e.touches[0];
        const target = e.target as HTMLElement;
        start.current = null;
        if (!store || busy || !pt || e.touches.length > 1) return;
        // Not from open panels, inputs, or items that can be dragged.
        if (target.closest("[role=dialog], input, textarea, select, [contenteditable], [data-touch-drag]")) return;
        const scroller = scrollerOf(target, e.currentTarget);
        if (scroller && scroller.scrollTop > 0) return;
        start.current = { x: pt.clientX, y: pt.clientY, scroller };
      }}
      onTouchMove={(e) => {
        const s = start.current;
        const pt = e.touches[0];
        if (!s || !pt) return;
        const dy = pt.clientY - s.y;
        const dx = pt.clientX - s.x;
        if (dy <= 0 || Math.abs(dx) > dy || (s.scroller && s.scroller.scrollTop > 0)) {
          if (pull) setPull(0);
          if (dy < -4 || Math.abs(dx) > 12) start.current = null;
          return;
        }
        setPull(Math.min(dy * 0.5, 110));
      }}
      onTouchEnd={async () => {
        const ready = pull >= TRIGGER;
        start.current = null;
        setPull(0);
        if (!ready || !store) return;
        setBusy(true);
        const ok = await store.reload();
        setBusy(false);
        if (ok) toast({ message: t("Up to date"), tone: "success" });
      }}
    >
      {(pull > 0 || busy) && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center md:hidden"
          style={{ transform: `translateY(${busy ? 16 : Math.max(0, pull - 28)}px)` }}
        >
          <span
            className={cn(
              "grid size-10 place-items-center rounded-full border border-line bg-surface shadow-[0_8px_24px_-8px_rgb(0_0_0/0.4)] transition-colors",
              (busy || pull >= TRIGGER) && "bg-brand text-on-brand",
            )}
          >
            <RefreshCw
              className={cn("size-4", busy && "animate-spin")}
              style={busy ? undefined : { transform: `rotate(${pull * 3}deg)` }}
            />
            <span className="sr-only">{busy ? t("Refreshing…") : t("Pull to refresh")}</span>
          </span>
        </div>
      )}
      {children}
    </main>
  );
}
