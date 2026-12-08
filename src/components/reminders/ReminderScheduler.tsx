"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useVellumicData } from "@/lib/data-store";
import { hasEntry } from "@/lib/stats";
import { showNotification, useReminderSettings } from "@/lib/reminders";
import { toMin } from "@/lib/time";
import { calPrefsVersion, fmtClock, subscribeCalPrefs, zonedNow } from "@/lib/cal-prefs";
import { getLang, translate, useLang } from "@/lib/i18n";
import { syncPush } from "@/lib/push";

const tr = (text: string, vars?: Record<string, string | number>) => translate(getLang(), text, vars);

/**
 * Runs in the background on every app page and shows browser notifications:
 * - the daily journal nudge (only if today's journal is still empty),
 * - "starting soon" for tasks with a start time.
 * Renders nothing. Works while Vellumic is open in a tab.
 */
export function ReminderScheduler() {
  const store = useVellumicData();
  const settings = useReminderSettings();
  const lang = useLang();
  // The time zone setting is sent to the server copy too.
  const prefs = useSyncExternalStore(subscribeCalPrefs, calPrefsVersion, () => 0);
  const latest = useRef(store);

  // Closed-app reminders use the same settings: keep the server copy (and language / time zone) current.
  useEffect(() => {
    if (!store) return;
    const id = setTimeout(() => void syncPush(settings).catch(() => {}), 800);
    return () => clearTimeout(id);
  }, [settings, lang, prefs, store?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    latest.current = store;
  }, [store]);

  useEffect(() => {
    if (!settings.journal && !settings.tasks) return;

    const check = () => {
      const s = latest.current;
      if (!s) return;
      const now = zonedNow();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const today = s.todayKey;
      const sent = readSent(today);

      if (settings.journal && !sent.has("journal") && nowMin >= toMin(settings.journalTime) && !hasEntry(s.journal[today])) {
        if (showNotification(tr("Time to write ✍️"), tr("A few lines about today keeps your streak going."), "vellumic-journal")) {
          sent.add("journal");
        }
      }

      if (settings.tasks) {
        for (const e of s.events) {
          if (e.kind !== "tasks" || e.done || e.date !== today || !e.time || sent.has(e.id)) continue;
          const minsUntil = toMin(e.time) - nowMin;
          if (minsUntil >= 0 && minsUntil <= settings.taskLead) {
            const body =
              minsUntil === 0
                ? tr("Starts now ({time}).", { time: fmtClock(e.time) })
                : tr("Starts in {n} min ({time}).", { n: minsUntil, time: e.time });
            if (showNotification(e.title, body, `vellumic-task-${e.id}`)) sent.add(e.id);
          }
        }
      }
      writeSent(today, sent);
    };

    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [settings]);

  return null;
}

// Remember what was already shown today, so nothing is sent twice.
const SENT_KEY = "vellumic-reminders-sent";

function readSent(today: string): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(SENT_KEY) ?? "{}") as { day?: string; ids?: string[] };
    return new Set(raw.day === today ? raw.ids : []);
  } catch {
    return new Set();
  }
}

function writeSent(today: string, ids: Set<string>) {
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify({ day: today, ids: [...ids] }));
  } catch {
    // ignore
  }
}
