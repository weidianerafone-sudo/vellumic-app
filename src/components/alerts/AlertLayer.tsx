"use client";

/**
 * Shows scheduled alerts when their time comes (on every app page):
 * a precise timer wakes up exactly at the next alert, the alert appears as a banner,
 * a card or a full-screen view, and (in sound mode) plays its opening sound and then
 * reads the message aloud. Also used to preview an alert from the editor.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AlarmClock, BellRing, Volume2, VolumeX, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { getLang, translate, useT } from "@/lib/i18n";
import { useCurrentUser } from "@/lib/data-store";
import { fmtClock, zonedNow } from "@/lib/cal-prefs";
import { showNotification } from "@/lib/reminders";
import { toast } from "@/lib/toast";
import {
  addMinutesKey,
  checkAlerts,
  getAlerts,
  minutesBetween,
  msUntilNextCheck,
  setAlertsOwner,
  updateAlert,
  useAlerts,
  wallKey,
  type ScheduledAlert,
} from "@/lib/alerts";
import { announce, unlockAudio } from "@/lib/alert-audio";

type Shown = { key: string; alert: ScheduledAlert; at: string; preview?: boolean; onClose?: () => void };
type SoundState = "off" | "playing" | "blocked" | "done";

// ---------------------------------------------------------------- preview channel

const previewListeners = new Set<(a: ScheduledAlert, onClose?: () => void) => void>();
/** Show an alert right now (for "Test"), without changing what is saved. `onClose` runs when it is dismissed. */
export function previewAlert(a: ScheduledAlert, onClose?: () => void) {
  if (!previewListeners.size) onClose?.();
  previewListeners.forEach((l) => l(a, onClose));
}

const tr = (text: string, vars?: Record<string, string | number>) => translate(getLang(), text, vars);


export function AlertLayer() {
  const user = useCurrentUser();
  const alerts = useAlerts();
  const [queue, setQueue] = useState<Shown[]>([]);
  const latest = useRef(alerts);

  useEffect(() => {
    setAlertsOwner(user?.id ?? "");
  }, [user?.id]);
  useEffect(() => {
    latest.current = alerts;
  }, [alerts]);

  // Browsers allow sound only after a tap or key press: unlock it on the first one.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    const onPreview = (a: ScheduledAlert, onClose?: () => void) =>
      setQueue((q) => [...q, { key: `p${Date.now()}`, alert: a, at: wallKey(zonedNow()), preview: true, onClose }]);
    previewListeners.add(onPreview);
    return () => {
      previewListeners.delete(onPreview);
    };
  }, []);

  // The scheduler: wake up exactly when the next alert is due (at least once a minute).
  useEffect(() => {
    if (!user) return;
    let timer = 0;
    const check = () => {
      const nowKey = wallKey(zonedNow());
      // Read again from storage: another tab may already have shown it.
      const { due, missed } = checkAlerts(getAlerts(), nowKey);
      for (const { alert, at } of missed) {
        updateAlert(alert.id, { lastFired: at, snooze: undefined });
        toast({ message: tr("Missed alert: {title} ({time})", { title: alert.title, time: fmtClock(at.slice(11)) }) });
      }
      if (due.length) {
        for (const { alert, at } of due) updateAlert(alert.id, { lastFired: at > (alert.lastFired ?? "") ? at : alert.lastFired, snooze: undefined });
        setQueue((q) => [...q, ...due.map(({ alert, at }) => ({ key: `${alert.id}@${at}`, alert, at }))]);
        if (document.hidden) {
          for (const { alert } of due) showNotification(alert.title, alert.message || tr("Scheduled alert"), `vellumic-alert-${alert.id}`);
        }
      }
    };
    const arm = () => {
      // A little random delay so two open tabs don't check at the very same moment.
      timer = window.setTimeout(
        () => {
          check();
          arm();
        },
        msUntilNextCheck(latest.current, zonedNow()) + Math.floor(Math.random() * 300),
      );
    };
    check();
    arm();
    // Timers sleep in background tabs and on phones: check again when the page comes back.
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(timer);
      check();
      arm();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
    };
    // Re-arm when the list changes (a new or edited alert may be sooner).
  }, [user, alerts]);

  const current = queue[0];
  const close = useCallback(() => {
    setQueue((q) => {
      q[0]?.onClose?.();
      return q.slice(1);
    });
  }, []);
  const snooze = useCallback(
    (min: number) => {
      if (current && !current.preview) updateAlert(current.alert.id, { snooze: addMinutesKey(wallKey(zonedNow()), min) });
      close();
    },
    [current, close],
  );

  if (!current) return null;
  return <AlertView key={current.key} shown={current} more={queue.length - 1} onDismiss={close} onSnooze={snooze} />;
}

// ---------------------------------------------------------------- the alert on screen

function AlertView({ shown, more, onDismiss, onSnooze }: { shown: Shown; more: number; onDismiss: () => void; onSnooze: (min: number) => void }) {
  const { t } = useT();
  const { alert, at, preview } = shown;
  const withSound = alert.mode === "sound";
  const [sound, setSound] = useState<SoundState>(withSound ? "playing" : "off");
  const ctrl = useRef<AbortController | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const style = alert.style;
  const blocking = style !== "banner";

  const play = useCallback(() => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setSound("playing");
    void announce({ sound: alert.sound, voice: alert.voice, text: [alert.title, alert.message].filter(Boolean).join(". "), lang: getLang() }, c.signal).then((r) => {
      if (ctrl.current !== c) return;
      setSound(r === "blocked" ? "blocked" : "done");
    });
  }, [alert]);

  useEffect(() => {
    // Starts the audio (an outside system); its state follows from there.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (withSound) play();
    return () => ctrl.current?.abort();
  }, [withSound, play]);

  const mute = () => {
    ctrl.current?.abort();
    ctrl.current = null;
    setSound("done");
  };

  // Keyboard: Escape closes; in the card / full-screen view, focus stays inside.
  useEffect(() => {
    if (blocking) primary.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Only this alert closes, not a dialog underneath.
        e.preventDefault();
        e.stopPropagation();
        onDismiss();
        return;
      }
      if (e.key !== "Tab" || !blocking || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>("button:not([disabled])")];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !box.current.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [blocking, onDismiss]);

  const late = preview ? 0 : Math.max(0, minutesBetween(at, wallKey(zonedNow())));
  const when = preview ? t("Preview") : late >= 1 ? t("{time} · {n} min ago", { time: fmtClock(at.slice(11)), n: Math.round(late) }) : fmtClock(at.slice(11));

  const soundControl =
    sound === "playing" ? (
      <button type="button" onClick={mute} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors hover:bg-panel">
        <VolumeX className="size-4" /> {t("Mute")}
      </button>
    ) : sound === "blocked" ? (
      <button type="button" onClick={play} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-brand transition-colors hover:bg-panel">
        <Volume2 className="size-4" /> {t("Tap to play sound")}
      </button>
    ) : sound === "done" && withSound ? (
      <button type="button" onClick={play} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors hover:bg-panel">
        <Volume2 className="size-4" /> {t("Play again")}
      </button>
    ) : null;

  const actions = (
    <div className={cn("flex flex-wrap items-center gap-2", style === "fullscreen" ? "justify-center" : "justify-end")}>
      {soundControl}
      {!preview && (
        <button type="button" onClick={() => onSnooze(5)} className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold transition-colors hover:bg-panel">
          <AlarmClock className="size-4" /> {t("Snooze 5 min")}
        </button>
      )}
      <button
        ref={primary}
        type="button"
        onClick={onDismiss}
        className="inline-flex h-11 min-w-24 items-center justify-center rounded-full bg-brand px-5 text-sm font-bold text-on-brand transition-transform hover:bg-brand-strong active:scale-[0.97]"
      >
        {more > 0 ? t("Next ({n})", { n: more }) : t("Dismiss")}
      </button>
    </div>
  );

  const icon = (size: "sm" | "lg") => (
    <span className={cn("relative grid shrink-0 place-items-center rounded-2xl bg-brand text-on-brand", size === "lg" ? "size-16 rounded-[22px]" : "size-11")}>
      {sound === "playing" && <span className="absolute inset-0 rounded-[inherit] bg-brand motion-safe:animate-ping motion-safe:[animation-duration:1.6s] opacity-30" aria-hidden />}
      <BellRing className={cn("relative", size === "lg" ? "size-7" : "size-5", sound === "playing" && "motion-safe:animate-[alert-ring_1.2s_ease-in-out_infinite]")} />
    </span>
  );

  if (style === "banner") {
    return (
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div
          ref={box}
          role="alert"
          aria-live="assertive"
          className="pointer-events-auto w-full max-w-lg rounded-[24px] border border-line bg-surface/95 p-4 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45),0_2px_6px_-2px_rgb(0_0_0/0.12)] backdrop-blur-xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-4 motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
        >
          <div className="flex items-start gap-3">
            {icon("sm")}
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-xs font-semibold text-muted">{when}</p>
              <p className="mt-0.5 break-words text-[15px] font-bold leading-snug">{alert.title}</p>
              {alert.message && <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{alert.message}</p>}
            </div>
            <button type="button" onClick={onDismiss} aria-label={t("Dismiss")} className="-mr-1 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-panel hover:text-ink">
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-3">{actions}</div>
        </div>
      </div>
    );
  }

  if (style === "card") {
    return (
      <div className="pointer-events-auto fixed inset-0 z-[70] grid place-items-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="absolute inset-0 bg-black/45 backdrop-blur-[3px] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200" aria-hidden onClick={onDismiss} />
        <div
          ref={box}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="alert-title"
          aria-describedby={alert.message ? "alert-message" : undefined}
          className="relative w-full max-w-md rounded-[28px] border border-line bg-surface p-6 text-center shadow-[0_40px_90px_-30px_rgb(0_0_0/0.6)] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-8"
        >
          <div className="flex justify-center">{icon("lg")}</div>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{when}</p>
          <h2 id="alert-title" className="mt-1.5 break-words text-2xl font-extrabold tracking-tight">
            {alert.title}
          </h2>
          {alert.message && (
            <p id="alert-message" className="mx-auto mt-2 max-h-[40dvh] overflow-y-auto whitespace-pre-line break-words text-[15px] leading-relaxed text-muted">
              {alert.message}
            </p>
          )}
          <div className="mt-6 [&>div]:justify-center">{actions}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={box}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alert-title"
      aria-describedby={alert.message ? "alert-message" : undefined}
      className="pointer-events-auto fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-y-auto bg-canvas px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-center motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
      style={{ backgroundImage: "radial-gradient(120% 70% at 50% 0%, color-mix(in oklab, var(--brand) 16%, transparent), transparent 70%)" }}
    >
      <div className="flex w-full max-w-xl flex-col items-center motion-safe:animate-in motion-safe:slide-in-from-bottom-6 motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]">
        {icon("lg")}
        <p className="mt-8 text-[clamp(3.5rem,14vw,7rem)] font-extrabold leading-none tracking-tighter tabular-nums">{preview ? fmtClock(wallKey(zonedNow()).slice(11)) : fmtClock(at.slice(11))}</p>
        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted">{preview ? t("Preview") : t("Scheduled alert")}</p>
        <h2 id="alert-title" className="mt-6 break-words text-[clamp(1.6rem,5vw,2.5rem)] font-extrabold leading-tight tracking-tight">
          {alert.title}
        </h2>
        {alert.message && (
          <p id="alert-message" className="mt-3 max-w-lg whitespace-pre-line break-words text-base leading-relaxed text-muted md:text-lg">
            {alert.message}
          </p>
        )}
        <div className="mt-10 w-full">{actions}</div>
      </div>
    </div>
  );
}
