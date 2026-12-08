"use client";

/**
 * Web Push: reminders that arrive even when Vellumic is closed.
 * The browser gives us a push address; we save it (with this browser's reminder settings)
 * through save_push_subscription(). A Supabase cron job sends what is due every minute.
 */
import { activeZone } from "./cal-prefs";
import { createClient } from "./supabase/client";
import type { ReminderSettings } from "./reminders";
import { getLang } from "./i18n-core";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export type PushSupport = "ok" | "no-key" | "unsupported" | "ios-install";

/** iPhone/iPad only allow push for apps added to the Home Screen (iOS 16.4+). */
export function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  if (isIos() && !isStandalone()) return "ios-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (!VAPID) return "no-key";
  return "ok";
}

function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration("/");
  const reg = existing ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }));
  await navigator.serviceWorker.ready;
  return reg;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** The app's time zone (Settings → Calendar), so closed-app reminders arrive at the right hour. */
const tz = () => activeZone();

async function save(sub: PushSubscription, s: ReminderSettings) {
  const json = sub.toJSON();
  const { error } = await createClient().rpc("save_push_subscription", {
    p_endpoint: sub.endpoint,
    p_p256dh: json.keys?.p256dh ?? "",
    p_auth: json.keys?.auth ?? "",
    p_journal: s.journal,
    p_journal_time: s.journalTime,
    p_tasks: s.tasks,
    p_task_lead: s.taskLead,
    p_timezone: tz(),
    p_lang: getLang(),
  });
  return !error;
}

/** Turn on closed-app reminders for this browser. Asks for permission if needed. */
export async function enablePush(s: ReminderSettings): Promise<"ok" | "denied" | "error"> {
  if (pushSupport() !== "ok") return "error";
  try {
    const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (permission !== "granted") return "denied";
    const reg = await registration();
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) }));
    return (await save(sub, s)) ? "ok" : "error";
  } catch {
    return "error";
  }
}

/** Turn it off for this browser. */
export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  await createClient().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe().catch(() => {});
}

/** Keep the server copy of the settings (and language / time zone) up to date. */
export async function syncPush(s: ReminderSettings) {
  const sub = await currentSubscription();
  if (sub) await save(sub, s);
}
