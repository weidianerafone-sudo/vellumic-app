"use client";

import { useSyncExternalStore } from "react";

/**
 * Light / dark / system theme.
 * The choice is saved in this browser (localStorage) and applied as
 * <html data-theme="light|dark">. "system" removes the attribute so the
 * computer's own setting decides (see globals.css).
 */
export type ThemeChoice = "light" | "dark" | "system";

import { THEME_STORAGE_KEY as KEY } from "./theme-script";
const listeners = new Set<() => void>();

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
}

export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Private mode etc.: the theme still applies for this visit.
  }
  applyTheme(choice);
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", cb);
  };
}

/** The saved choice ("system" until the browser has loaded). */
export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, read, () => "system");
}

/** Whether the page is actually showing dark colours right now. */
export function useIsDark(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => {
      const choice = read();
      if (choice !== "system") return choice === "dark";
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    },
    () => false,
  );
}
