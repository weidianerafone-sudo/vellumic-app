"use client";

import { useSyncExternalStore } from "react";
import { toKey, type DateKey } from "./dates";

function subscribe(onChange: () => void) {
  // Re-check once a minute so "today" rolls over at midnight.
  const id = setInterval(onChange, 60_000);
  return () => clearInterval(id);
}

/**
 * Today's date in the visitor's own time zone.
 * Returns null during server rendering, so the calendar is only drawn in the
 * browser and never shows the server's date by mistake.
 */
export function useTodayKey(): DateKey | null {
  return useSyncExternalStore(
    subscribe,
    () => toKey(new Date()),
    () => null,
  );
}
