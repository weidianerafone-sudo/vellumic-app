/**
 * Keyboard shortcuts. A global listener (ShortcutLayer) turns keys into actions; pages that have
 * a "period" (calendar, journal, today) handle prev / next / today through usePeriodShortcuts.
 */
import { useEffect, useRef } from "react";

export type ShortcutAction = "palette" | "new" | "today" | "prev" | "next" | "search" | "help";
export type PeriodAction = Extract<ShortcutAction, "prev" | "next" | "today">;

export const PERIOD_EVENT = "vellumic:period";

/** The list shown in the "Keyboard shortcuts" dialog. */
export const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["Ctrl", "K"], label: "Open the command palette" },
  { keys: ["N"], label: "New task" },
  { keys: ["T"], label: "Go to today" },
  { keys: ["←", "→"], label: "Previous / next period" },
  { keys: ["/"], label: "Search" },
  { keys: ["?"], label: "Show keyboard shortcuts" },
];

type KeyLike = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "isComposing">;

/** True while the user is typing somewhere (fields, editors, menus that take letters). */
export function isTypingTarget(el: EventTarget | null): boolean {
  if (!el || typeof (el as Element).closest !== "function") return false;
  const node = el as HTMLElement;
  if (node.isContentEditable) return true;
  return !!node.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='textbox'], [role='combobox'], [role='listbox'], [role='menu']");
}

/** Which action a key press means, or null. Doesn't look at where the focus is. */
export function shortcutFor(e: KeyLike): ShortcutAction | null {
  if (e.isComposing) return null;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") return "palette";
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  switch (e.key) {
    case "n":
    case "N":
      return e.shiftKey ? null : "new";
    case "t":
    case "T":
      return e.shiftKey ? null : "today";
    case "ArrowLeft":
      return e.shiftKey ? null : "prev";
    case "ArrowRight":
      return e.shiftKey ? null : "next";
    case "/":
      return "search";
    case "?":
      return "help";
    default:
      return null;
  }
}

/**
 * Send prev / next / today to the page. Returns true when a page handled it.
 */
export function sendPeriod(action: PeriodAction): boolean {
  const ev = new CustomEvent<PeriodAction>(PERIOD_EVENT, { detail: action, cancelable: true });
  window.dispatchEvent(ev);
  return ev.defaultPrevented;
}

/** Let the current page react to ← → and T. Handlers left out are not claimed. */
export function usePeriodShortcuts(handlers: Partial<Record<PeriodAction, () => void>>) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  useEffect(() => {
    const on = (e: Event) => {
      const action = (e as CustomEvent<PeriodAction>).detail;
      const fn = ref.current[action];
      if (!fn) return;
      e.preventDefault();
      fn();
    };
    window.addEventListener(PERIOD_EVENT, on);
    return () => window.removeEventListener(PERIOD_EVENT, on);
  }, []);
}
