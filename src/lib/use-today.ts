"use client";

import { useSyncExternalStore } from "react";
import { toKey, type DateKey } from "./dates";
import { subscribeCalPrefs, zonedNow } from "./cal-prefs";

function subscribe(onChange: () => void) {
  // Re-check once a minute so "today" rolls over at midnight, and when the time zone changes.
  const id = setInterval(onChange, 60_000);
  const off = subscribeCalPrefs(onChange);
  return () => {
    clearInterval(id);
    off();
  };
}

/**
 * Today's date in the chosen time zone (the device's own unless set in Settings).
 * Returns null during server rendering, so the calendar is only drawn in the
 * browser and never shows the server's date by mistake.
 */
export function useTodayKey(): DateKey | null {
  return useSyncExternalStore(
    subscribe,
    () => toKey(zonedNow()),
    () => null,
  );
}
