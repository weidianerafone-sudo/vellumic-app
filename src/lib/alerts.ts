/**
 * Scheduled alerts: personal announcements at an exact date and time (for example the 13th at 01:00),
 * shown on screen and optionally with a sound and a voice that reads the message aloud.
 *
 * Saved in this browser per signed-in person (sound files live in IndexedDB, see alert-sounds.ts).
 * They fire while Vellumic is open in a tab. The time is the wall-clock time in the time zone
 * chosen in Settings → Calendar.
 *
 * The date maths here is pure so it can be tested.
 */
import { useSyncExternalStore } from "react";

export type AlertRepeat = "none" | "daily" | "weekdays" | "weekly" | "monthly";
/** "visual": on screen only. "sound": sound and/or voice together with the screen alert. */
export type AlertMode = "visual" | "sound";
export type AlertStyle = "banner" | "card" | "fullscreen";
export type BuiltinSound = "chime" | "bell" | "soft" | "alarm";
export type AlertSound = { kind: "none" } | { kind: "builtin"; id: BuiltinSound } | { kind: "custom"; fileId: string; name: string };
export type AlertVoice = {
  on: boolean;
  /** A voice from the device; empty = the best one for the app's language. */
  voiceURI: string;
  /** 0.5–1.5 */
  rate: number;
};

export type ScheduledAlert = {
  id: string;
  title: string;
  /** Shown under the title and read aloud by the voice. */
  message: string;
  /** "YYYY-MM-DD": the first (or only) day. */
  date: string;
  /** "HH:MM" */
  time: string;
  repeat: AlertRepeat;
  mode: AlertMode;
  style: AlertStyle;
  sound: AlertSound;
  voice: AlertVoice;
  enabled: boolean;
  /** The last occurrence that was shown or passed, "YYYY-MM-DDTHH:MM". */
  lastFired?: string;
  /** Snoozed: show again at this time, "YYYY-MM-DDTHH:MM". */
  snooze?: string;
  createdAt: number;
};

export const ALERT_REPEATS: AlertRepeat[] = ["none", "daily", "weekdays", "weekly", "monthly"];
export const BUILTIN_SOUNDS: BuiltinSound[] = ["chime", "bell", "soft", "alarm"];
export const MAX_TITLE = 80;
export const MAX_MESSAGE = 500;
/** An alert that comes due while the tab is asleep still shows if it is at most this late. */
export const GRACE_MINUTES = 10;

export const DEFAULT_VOICE: AlertVoice = { on: true, voiceURI: "", rate: 1 };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// ---------------------------------------------------------------- dates (wall clock, no time zone)

const pad = (n: number) => String(n).padStart(2, "0");
/** Calendar maths on plain dates, done in UTC so no daylight-saving gaps get in the way. */
const parseDay = (key: string) => new Date(`${key}T00:00:00Z`);
const dayKey = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDay = (key: string, n: number) => {
  const d = parseDay(key);
  d.setUTCDate(d.getUTCDate() + n);
  return dayKey(d);
};
const daysInMonth = (key: string) => {
  const d = parseDay(key);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
};

/** "YYYY-MM-DDTHH:MM" for a wall-clock Date (its local fields). */
export function wallKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Does the alert happen on this day? */
export function occursOn(a: Pick<ScheduledAlert, "date" | "repeat">, day: string): boolean {
  if (day < a.date) return false;
  const d = parseDay(day);
  switch (a.repeat) {
    case "none":
      return day === a.date;
    case "daily":
      return true;
    case "weekdays":
      return d.getUTCDay() !== 0 && d.getUTCDay() !== 6;
    case "weekly":
      return d.getUTCDay() === parseDay(a.date).getUTCDay();
    case "monthly": {
      // The same day of the month; in shorter months, the last day.
      const want = parseDay(a.date).getUTCDate();
      return d.getUTCDate() === Math.min(want, daysInMonth(day));
    }
  }
}

/** The first occurrence at or after `fromKey` ("YYYY-MM-DDTHH:MM"), or null if there is none. */
export function nextOccurrence(a: Pick<ScheduledAlert, "date" | "time" | "repeat">, fromKey: string): string | null {
  let day = fromKey.slice(0, 10) < a.date ? a.date : fromKey.slice(0, 10);
  for (let i = 0; i < 400; i++, day = addDay(day, 1)) {
    if (!occursOn(a, day)) continue;
    const k = `${day}T${a.time}`;
    if (k >= fromKey) return k;
    if (a.repeat === "none") return null;
  }
  return null;
}

/** The latest occurrence at or before `nowKey`, or null. */
export function lastOccurrence(a: Pick<ScheduledAlert, "date" | "time" | "repeat">, nowKey: string): string | null {
  let day = nowKey.slice(0, 10);
  for (let i = 0; i < 400 && day >= a.date; i++, day = addDay(day, -1)) {
    if (!occursOn(a, day)) continue;
    const k = `${day}T${a.time}`;
    if (k <= nowKey) return k;
  }
  return null;
}

/** "YYYY-MM-DDTHH:MM" plus `min` minutes. */
export function addMinutesKey(key: string, min: number): string {
  return new Date(Date.parse(`${key}:00Z`) + min * 60_000).toISOString().slice(0, 16);
}

/** When the alert goes off next (a snooze counts too), skipping times already shown; null if never again. */
export function upcoming(a: Pick<ScheduledAlert, "date" | "time" | "repeat" | "lastFired" | "snooze">, nowKey: string): string | null {
  const from = a.lastFired && a.lastFired >= nowKey ? addMinutesKey(a.lastFired, 1) : nowKey;
  const next = nextOccurrence(a, from);
  const snooze = a.snooze && a.snooze >= nowKey ? a.snooze : null;
  return [next, snooze].filter((x): x is string => !!x).sort()[0] ?? null;
}

/** Minutes between two "YYYY-MM-DDTHH:MM" keys (b − a). */
export function minutesBetween(a: string, b: string): number {
  return (Date.parse(`${b}:00Z`) - Date.parse(`${a}:00Z`)) / 60000;
}

/**
 * What to do with each alert right now:
 * - `due`: show it (its time came less than GRACE_MINUTES ago and it hasn't been shown),
 * - `missed`: its time passed long ago (the tab was closed); mark it without showing.
 */
export function checkAlerts(alerts: ScheduledAlert[], nowKey: string): { due: { alert: ScheduledAlert; at: string }[]; missed: { alert: ScheduledAlert; at: string }[] } {
  const due: { alert: ScheduledAlert; at: string }[] = [];
  const missed: { alert: ScheduledAlert; at: string }[] = [];
  for (const alert of alerts) {
    if (!alert.enabled) continue;
    if (alert.snooze && alert.snooze <= nowKey) {
      (minutesBetween(alert.snooze, nowKey) <= GRACE_MINUTES ? due : missed).push({ alert, at: alert.snooze });
      continue;
    }
    const at = lastOccurrence(alert, nowKey);
    // lastFired is set to "now" when an alert is saved, so nothing before that fires.
    if (!at || (alert.lastFired && at <= alert.lastFired)) continue;
    (minutesBetween(at, nowKey) <= GRACE_MINUTES ? due : missed).push({ alert, at });
  }
  return { due, missed };
}

/** Milliseconds until the next alert should be checked (the next occurrence, at most one minute). */
export function msUntilNextCheck(alerts: ScheduledAlert[], now: Date): number {
  const nowKey = wallKey(now);
  const intoMinute = now.getSeconds() * 1000 + now.getMilliseconds();
  let best = 60_000 - intoMinute;
  for (const a of alerts) {
    if (!a.enabled) continue;
    const next = upcoming(a, nowKey);
    if (!next) continue;
    const ms = minutesBetween(nowKey, next) * 60_000 - intoMinute;
    if (ms > 0 && ms < best) best = ms;
  }
  return Math.max(250, best);
}

/** Problems with an alert before saving (English keys, translated by the page), or null. */
export function alertProblem(a: Pick<ScheduledAlert, "title" | "message" | "date" | "time" | "repeat" | "mode" | "sound" | "voice">, nowKey: string): string | null {
  if (!a.title.trim()) return "Give the alert a title.";
  if (a.title.trim().length > MAX_TITLE) return "The title is too long.";
  if (a.message.length > MAX_MESSAGE) return "The message is too long (max 500 characters).";
  if (!DATE_RE.test(a.date) || !TIME_RE.test(a.time)) return "Pick a date and time.";
  if (a.repeat === "none" && `${a.date}T${a.time}` <= nowKey) return "That time has already passed. Pick a later time.";
  if (a.mode === "sound" && a.sound.kind === "none" && !a.voice.on) return "Choose a sound or turn on the voice, or switch to screen only.";
  return null;
}

/** A clean alert from saved data (anything broken is dropped). */
export function cleanAlert(v: unknown): ScheduledAlert | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Partial<ScheduledAlert>;
  if (typeof a.id !== "string" || typeof a.title !== "string" || !DATE_RE.test(String(a.date)) || !TIME_RE.test(String(a.time))) return null;
  const sound: AlertSound =
    a.sound?.kind === "builtin" && BUILTIN_SOUNDS.includes(a.sound.id)
      ? { kind: "builtin", id: a.sound.id }
      : a.sound?.kind === "custom" && typeof a.sound.fileId === "string"
        ? { kind: "custom", fileId: a.sound.fileId, name: String(a.sound.name ?? "") }
        : { kind: "none" };
  const rate = Number(a.voice?.rate);
  return {
    id: a.id,
    title: a.title.slice(0, MAX_TITLE),
    message: typeof a.message === "string" ? a.message.slice(0, MAX_MESSAGE) : "",
    date: a.date!,
    time: a.time!,
    repeat: ALERT_REPEATS.includes(a.repeat as AlertRepeat) ? (a.repeat as AlertRepeat) : "none",
    mode: a.mode === "sound" ? "sound" : "visual",
    style: a.style === "card" || a.style === "fullscreen" ? a.style : "banner",
    sound,
    voice: {
      on: a.voice?.on !== false,
      voiceURI: typeof a.voice?.voiceURI === "string" ? a.voice.voiceURI : "",
      rate: Number.isFinite(rate) ? Math.min(1.5, Math.max(0.5, rate)) : 1,
    },
    enabled: a.enabled !== false,
    lastFired: typeof a.lastFired === "string" ? a.lastFired : undefined,
    snooze: typeof a.snooze === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(a.snooze) ? a.snooze : undefined,
    createdAt: Number(a.createdAt) || 0,
  };
}

// ---------------------------------------------------------------- store (this browser, per person)

const KEY_PREFIX = "vellumic-alerts:";
const listeners = new Set<() => void>();
const EMPTY: ScheduledAlert[] = [];
let owner = "";
let cache: { owner: string; raw: string | null; list: ScheduledAlert[] } = { owner: "", raw: null, list: EMPTY };

/** Whose alerts to use (the signed-in person's id; "" = nobody). */
export function setAlertsOwner(id: string) {
  if (id === owner) return;
  owner = id;
  listeners.forEach((l) => l());
}

function read(): ScheduledAlert[] {
  if (!owner) return EMPTY;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY_PREFIX + owner);
  } catch {
    return cache.owner === owner ? cache.list : EMPTY;
  }
  if (cache.owner === owner && raw === cache.raw) return cache.list;
  let list: ScheduledAlert[] = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    list = Array.isArray(parsed) ? parsed.map(cleanAlert).filter((x): x is ScheduledAlert => !!x) : EMPTY;
  } catch {
    list = EMPTY;
  }
  cache = { owner, raw, list };
  return list;
}

function write(list: ScheduledAlert[]) {
  if (!owner) return;
  const raw = JSON.stringify(list);
  try {
    localStorage.setItem(KEY_PREFIX + owner, raw);
  } catch {
    // Storage full or blocked: keep them for this visit.
  }
  cache = { owner, raw, list };
  listeners.forEach((l) => l());
}

export function getAlerts(): ScheduledAlert[] {
  return read();
}

export function saveAlert(a: ScheduledAlert) {
  const list = read();
  const i = list.findIndex((x) => x.id === a.id);
  write(i >= 0 ? list.map((x) => (x.id === a.id ? a : x)) : [...list, a]);
}

export function updateAlert(id: string, patch: Partial<ScheduledAlert>) {
  write(read().map((x) => (x.id === id ? { ...x, ...patch } : x)));
}

export function deleteAlert(id: string) {
  write(read().filter((x) => x.id !== id));
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  // Changes made in another tab.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY_PREFIX + owner) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAlerts(): ScheduledAlert[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function newAlertId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
