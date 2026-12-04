"use client";

/**
 * Browser reminder settings, saved in this browser (localStorage).
 * Notifications are shown by <ReminderScheduler /> while Vellumic is open.
 */
import { useSyncExternalStore } from "react";

export type ReminderSettings = {
  /** Daily nudge to write the journal. */
  journal: boolean;
  /** Time for the journal nudge, "HH:MM". */
  journalTime: string;
  /** Notify a few minutes before tasks that have a start time. */
  tasks: boolean;
  /** Minutes before a task starts. */
  taskLead: number;
};

export const DEFAULT_REMINDERS: ReminderSettings = {
  journal: false,
  journalTime: "21:00",
  tasks: false,
  taskLead: 10,
};

const KEY = "vellumic-reminders";
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: ReminderSettings } = { raw: null, value: DEFAULT_REMINDERS };

function read(): ReminderSettings {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return DEFAULT_REMINDERS;
  }
  if (raw === cache.raw) return cache.value; // stable object for useSyncExternalStore
  let value = DEFAULT_REMINDERS;
  try {
    value = raw ? { ...DEFAULT_REMINDERS, ...JSON.parse(raw) } : DEFAULT_REMINDERS;
  } catch {
    value = DEFAULT_REMINDERS;
  }
  cache = { raw, value };
  return value;
}

export function saveReminders(patch: Partial<ReminderSettings>) {
  const next = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode: settings last for this visit only.
    cache = { raw: JSON.stringify(next), value: next };
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useReminderSettings(): ReminderSettings {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_REMINDERS);
}

export type NotifyPermission = NotificationPermission | "unsupported";

export function notificationPermission(): NotifyPermission {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function askNotificationPermission(): Promise<NotifyPermission> {
  if (notificationPermission() === "unsupported") return "unsupported";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showNotification(title: string, body: string, tag?: string) {
  if (notificationPermission() !== "granted") return false;
  try {
    const n = new Notification(title, { body, tag, icon: "/vellumic-logo.png" });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
