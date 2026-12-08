/**
 * Calendar preferences, saved on this device:
 * - week start (Monday / Sunday, or follow the device's region),
 * - clock (24-hour / 12-hour, or follow the device's region),
 * - time zone ("today", the "now" line and reminders use it; or follow the device).
 * Safe to import anywhere; on the server everything is "auto".
 */

export type WeekStart = 0 | 1;
export type CalPrefs = {
  weekStart: "auto" | WeekStart;
  clock: "auto" | "12" | "24";
  timeZone: "auto" | string;
};

const KEY = "vellumic-calendar";
export const DEFAULT_CAL_PREFS: CalPrefs = { weekStart: "auto", clock: "auto", timeZone: "auto" };
const listeners = new Set<() => void>();
let current: CalPrefs | null = null;
let version = 0;

export function isValidZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Keep only values we understand (old or hand-edited storage can't break the app). */
export function cleanPrefs(raw: unknown): CalPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    weekStart: r.weekStart === 0 || r.weekStart === 1 ? r.weekStart : "auto",
    clock: r.clock === "12" || r.clock === "24" ? r.clock : "auto",
    timeZone: typeof r.timeZone === "string" && r.timeZone !== "auto" && isValidZone(r.timeZone) ? r.timeZone : "auto",
  };
}

export function getCalPrefs(): CalPrefs {
  if (typeof window === "undefined") return DEFAULT_CAL_PREFS;
  if (!current) {
    try {
      current = cleanPrefs(JSON.parse(localStorage.getItem(KEY) ?? "{}"));
    } catch {
      current = DEFAULT_CAL_PREFS;
    }
  }
  return current;
}

export function setCalPrefs(patch: Partial<CalPrefs>) {
  current = cleanPrefs({ ...getCalPrefs(), ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* private mode: keep it for this visit only */
  }
  version++;
  listeners.forEach((l) => l());
}

/** For useSyncExternalStore: changes every time a preference changes. */
export const calPrefsVersion = () => version;
export const subscribeCalPrefs = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// ---------- resolved values ----------

/** The device's regional setting ("" on the server). "Automatic" follows it. */
export function deviceLocale(): string {
  try {
    return typeof window !== "undefined" ? navigator.language || "" : "";
  } catch {
    return "";
  }
}

/** First day of the week for a locale: 1 = Monday, 0 = Sunday (Saturday-first regions use Sunday). */
export function localeWeekStart(locale: string): WeekStart {
  if (!locale) return 0;
  try {
    const loc = new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    const first = loc.getWeekInfo?.().firstDay ?? loc.weekInfo?.firstDay;
    if (first) return first === 1 ? 1 : 0;
  } catch {
    /* older browsers */
  }
  // Fallback: most of the world outside the Americas starts on Monday.
  return /-(US|CA|MX|BR|JP|PH|IL|SA)/i.test(locale) || locale === "en" ? 0 : 1;
}

/** Whether a locale uses a 12-hour clock. */
export function localeUses12h(locale: string): boolean {
  if (!locale) return false;
  try {
    return new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12 === true;
  } catch {
    return false;
  }
}

/** 0 = Sunday, 1 = Monday. "Automatic" follows the device's region (Sunday on the server). */
export function weekStart(prefs = getCalPrefs(), locale = deviceLocale()): WeekStart {
  return prefs.weekStart === "auto" ? localeWeekStart(locale) : prefs.weekStart;
}

/** True for a 12-hour clock (9:30 PM). "Automatic" follows the device's region (24-hour on the server). */
export function uses12h(prefs = getCalPrefs(), locale = deviceLocale()): boolean {
  return prefs.clock === "auto" ? localeUses12h(locale) : prefs.clock === "12";
}

/** The device's own time zone. */
export function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** The time zone the app runs in. */
export function activeZone(prefs = getCalPrefs()): string {
  return prefs.timeZone === "auto" ? deviceZone() : prefs.timeZone;
}

/**
 * "Now" as a Date whose local fields (getHours, getDate, …) show the wall clock
 * in the chosen time zone. Without a chosen zone this is just `new Date()`.
 */
export function zonedNow(now = new Date(), prefs = getCalPrefs()): Date {
  if (prefs.timeZone === "auto") return now;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: prefs.timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return new Date(n("year"), n("month") - 1, n("day"), n("hour") % 24, n("minute"), n("second"));
}

/** "21:05" → "21:05" (24h) or "9:05 PM" (12h). Input is the stored "HH:MM". */
export function fmtClock(hhmm: string | undefined, twelve = uses12h()): string {
  if (!hhmm || !/^\d{2}:\d{2}/.test(hhmm)) return hhmm ?? "";
  const h = Number(hhmm.slice(0, 2));
  const m = hhmm.slice(3, 5);
  if (!twelve) return hhmm.slice(0, 5);
  const suffix = h < 12 ? "AM" : "PM";
  return `${h % 12 || 12}:${m} ${suffix}`;
}

/** Short hour label for time grids: "09" / "9 AM". */
export function fmtHour(h: number, twelve = uses12h()): string {
  if (!twelve) return String(h).padStart(2, "0");
  return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
}

/** Every time zone the browser knows (with a small fallback list). */
export function allZones(): string[] {
  try {
    const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
    if (list?.length) return list;
  } catch {
    /* older browsers */
  }
  return ["UTC", "Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Singapore", "Asia/Tokyo", "Europe/London", "Europe/Amsterdam", "America/New_York", "America/Los_Angeles", "Australia/Sydney"];
}

/** "GMT+7" style offset for a zone right now. */
export function zoneOffset(zone: string, now = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName");
    return part?.value ?? "";
  } catch {
    return "";
  }
}
