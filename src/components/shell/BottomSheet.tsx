"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/cn";

/**
 * A panel that slides up from the bottom on phones.
 * Close it by tapping outside, pressing Escape, or dragging the handle (or the top of the panel) down.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useT();
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; start: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  // Portals need the browser document; render nothing on the server.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // Keep the page behind still while the sheet is open.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <div className={cn("fixed inset-0 z-50 md:hidden", !open && "pointer-events-none")} aria-hidden={!open}>
      <div
        onClick={onClose}
        className={cn("absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200", open ? "opacity-100" : "opacity-0")}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={{ transform: open ? `translateY(${offset}px)` : undefined }}
        className={cn(
          "absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-line bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-20px_50px_-20px_rgb(0_0_0/0.45)] outline-none",
          !dragging && "transition-transform duration-300 ease-out",
          open ? "translate-y-0" : "translate-y-full",
          className,
        )}
        onTouchStart={(e) => {
          const pt = e.touches[0];
          // Only start a drag from the top of the sheet, or when its content is scrolled to the top.
          if (!pt || (panel.current && panel.current.scrollTop > 0)) return;
          drag.current = { y: pt.clientY, start: Date.now() };
          setDragging(true);
        }}
        onTouchMove={(e) => {
          const pt = e.touches[0];
          if (!drag.current || !pt) return;
          setOffset(Math.max(0, pt.clientY - drag.current.y));
        }}
        onTouchEnd={() => {
          if (!drag.current) return;
          const fast = offset > 40 && Date.now() - drag.current.start < 250;
          drag.current = null;
          setDragging(false);
          if (offset > 110 || fast) onClose();
          setOffset(0);
        }}
      >
        <div className="sticky top-0 z-10 flex justify-center bg-surface pb-2 pt-3">
          <button type="button" onClick={onClose} aria-label={t("Close")} className="h-1.5 w-11 rounded-full bg-line" />
        </div>
        <h2 className="sr-only">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
