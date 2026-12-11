"use client";

/**
 * Reminders page → "Scheduled alerts": the list of personal alerts and the editor
 * (date and time, repeat, screen-only or sound + screen, banner / card / full screen,
 * built-in or uploaded opening sound, AI voice that reads the message, and Test).
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  BellRing,
  Eye,
  FileAudio,
  LoaderCircle,
  Pencil,
  Play,
  Plus,
  Repeat as RepeatIcon,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fromKey, type DateKey } from "@/lib/dates";
import { currentLocale, getLang, useT } from "@/lib/i18n";
import { fmtClock, zonedNow } from "@/lib/cal-prefs";
import {
  ALERT_REPEATS,
  BUILTIN_SOUNDS,
  DEFAULT_VOICE,
  MAX_MESSAGE,
  MAX_TITLE,
  alertProblem,
  deleteAlert,
  upcoming,
  newAlertId,
  saveAlert,
  setAlertsOwner,
  updateAlert,
  useAlerts,
  wallKey,
  type AlertMode,
  type AlertRepeat,
  type AlertStyle,
  type BuiltinSound,
  type ScheduledAlert,
} from "@/lib/alerts";
import {
  MAX_SOUND_SECONDS,
  announce,
  listVoices,
  onVoicesChanged,
  pickVoice,
  pruneSoundFiles,
  readSoundDuration,
  saveSoundFile,
  soundFileProblem,
  speechSupported,
} from "@/lib/alert-audio";
import { DatePicker } from "@/components/ui/date-picker";
import { useCurrentUser } from "@/lib/data-store";
import { previewAlert } from "./AlertLayer";

const REPEAT_LABEL: Record<AlertRepeat, string> = {
  none: "Once",
  daily: "Every day",
  weekdays: "Weekdays",
  weekly: "Every week",
  monthly: "Every month",
};
const STYLE_LABEL: Record<AlertStyle, string> = { banner: "Banner", card: "Card", fullscreen: "Full screen" };
const SOUND_LABEL: Record<BuiltinSound, string> = { chime: "Chime", bell: "Bell", soft: "Soft", alarm: "Alarm" };

/** Remove sound files that no saved alert uses. */
function cleanUpSounds() {
  const keep = new Set<string>();
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith("vellumic-alerts:")) continue;
      for (const a of JSON.parse(localStorage.getItem(k) ?? "[]") as ScheduledAlert[]) if (a?.sound?.kind === "custom") keep.add(a.sound.fileId);
    }
  } catch {
    return; // can't be sure what's in use: keep everything
  }
  void pruneSoundFiles(keep);
}

function blankAlert(todayKey: DateKey): ScheduledAlert {
  // Default: the next full hour.
  const now = zonedNow();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0);
  const k = wallKey(next);
  return {
    id: newAlertId(),
    title: "",
    message: "",
    date: k.slice(0, 10) < todayKey ? todayKey : k.slice(0, 10),
    time: k.slice(11),
    repeat: "none",
    mode: "sound",
    style: "card",
    sound: { kind: "builtin", id: "chime" },
    voice: { ...DEFAULT_VOICE },
    enabled: true,
    createdAt: Date.now(),
  };
}

function subscribeMinute(cb: () => void) {
  const id = window.setInterval(cb, 15_000);
  return () => window.clearInterval(id);
}
/** The current minute ("YYYY-MM-DDTHH:MM"); "" while rendering on the server. */
function useNowKey() {
  return useSyncExternalStore(subscribeMinute, () => wallKey(zonedNow()), () => "");
}

function fmtWhen(key: string) {
  const day = fromKey(key.slice(0, 10)).toLocaleDateString(currentLocale(), { weekday: "short", day: "numeric", month: "short" });
  return `${day} · ${fmtClock(key.slice(11))}`;
}

// ---------------------------------------------------------------- the card on the Reminders page

export function AlertsCard({ todayKey }: { todayKey: DateKey }) {
  const { t } = useT();
  const user = useCurrentUser();
  // Also set here, so the list shows even if this page loads first.
  useEffect(() => setAlertsOwner(user?.id ?? ""), [user?.id]);
  const alerts = useAlerts();
  const nowKey = useNowKey();
  const [draft, setDraft] = useState<ScheduledAlert | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      (nowKey ? alerts : [])
        .map((a) => {
          return { a, next: upcoming(a, nowKey) };
        })
        // Upcoming first (soonest first), then finished ones.
        .sort((x, y) => (x.next && y.next ? x.next.localeCompare(y.next) : x.next ? -1 : y.next ? 1 : y.a.createdAt - x.a.createdAt)),
    [alerts, nowKey],
  );

  return (
    <section className="rounded-3xl border border-line bg-surface p-4 shadow-[0_1px_3px_rgb(16_24_40/0.05)] md:p-5" aria-labelledby="alerts-title">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-9 place-items-center rounded-xl bg-brand-soft text-brand">
          <BellRing className="size-4" />
        </span>
        <div className="min-w-[13rem] flex-1">
          <h2 id="alerts-title" className="text-[15px] font-bold">
            {t("Scheduled alerts")}
          </h2>
          <p className="text-xs text-muted">{t("An announcement at an exact time, with a sound and a voice if you like.")}</p>
        </div>
        {alerts.length > 0 && (
          <button
            type="button"
            onClick={() => setDraft(blankAlert(todayKey))}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <Plus className="size-4" /> {t("New alert")}
          </button>
        )}
      </div>

      {alerts.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-line px-5 py-8 text-center">
          <p className="text-sm font-semibold">{t("No scheduled alerts yet")}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{t("For example: “Exam tomorrow, bring your ID card” at 06:30, with a chime and the message read aloud.")}</p>
          <button
            type="button"
            onClick={() => setDraft(blankAlert(todayKey))}
            className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <Plus className="size-4" /> {t("Schedule an alert")}
          </button>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {rows.map(({ a, next }) => {
            const asking = confirmDelete === a.id;
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0">
                <span
                  className={cn("order-1 grid size-10 shrink-0 place-items-center rounded-xl", a.enabled && next ? "bg-panel text-ink" : "bg-panel text-faint")}
                  title={a.mode === "sound" ? t("Sound + screen") : t("Screen only")}
                >
                  {a.mode === "sound" ? <Volume2 className="size-4" /> : <Eye className="size-4" />}
                </span>
                <button type="button" onClick={() => setDraft(a)} className="order-2 min-w-0 flex-1 text-left">
                  <span className={cn("block truncate text-sm font-semibold", (!a.enabled || !next) && "text-muted")}>{a.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                    {next ? (
                      <span className={cn(a.enabled ? "font-semibold text-ink" : "line-through")}>{fmtWhen(next)}</span>
                    ) : (
                      <span>{t("Done")}</span>
                    )}
                    {a.repeat !== "none" && (
                      <span className="inline-flex items-center gap-1">
                        · <RepeatIcon className="size-3" /> {t(REPEAT_LABEL[a.repeat])}
                      </span>
                    )}
                    {a.snooze && next === a.snooze && <span>· {t("Snoozed")}</span>}
                    <span>· {t(STYLE_LABEL[a.style])}</span>
                  </span>
                </button>
                {asking ? (
                  <div className="order-4 flex basis-full items-center gap-1.5 pl-[52px] sm:basis-auto sm:pl-0" role="group" aria-label={t("Delete “{title}”?", { title: a.title })}>
                    <span className="text-xs font-semibold">{t("Delete?")}</span>
                    <button
                      type="button"
                      onClick={() => {
                        deleteAlert(a.id);
                        setConfirmDelete(null);
                        cleanUpSounds();
                      }}
                      className="h-9 rounded-full bg-[var(--ev-health-solid)] px-3.5 text-xs font-bold text-white"
                    >
                      {t("Delete")}
                    </button>
                    <button type="button" onClick={() => setConfirmDelete(null)} className="h-9 rounded-full border border-line px-3.5 text-xs font-semibold hover:bg-panel">
                      {t("Keep")}
                    </button>
                  </div>
                ) : (
                  <div className="order-4 -my-1 flex basis-full items-center gap-0.5 pl-[44px] sm:my-0 sm:basis-auto sm:pl-0">
                    <IconButton label={t("Test")} onClick={() => previewAlert(a)}>
                      <Play className="size-4" />
                    </IconButton>
                    <IconButton label={t("Edit")} onClick={() => setDraft(a)}>
                      <Pencil className="size-4" />
                    </IconButton>
                    <IconButton label={t("Delete")} onClick={() => setConfirmDelete(a.id)} danger>
                      <Trash2 className="size-4" />
                    </IconButton>
                  </div>
                )}
                <span className="order-3 sm:order-5">
                  <Toggle
                    checked={a.enabled}
                    label={t("Turn “{title}” on or off", { title: a.title })}
                    onChange={(on) => updateAlert(a.id, on ? { enabled: true, lastFired: wallKey(zonedNow()) } : { enabled: false, snooze: undefined })}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 rounded-2xl bg-panel px-3.5 py-2.5 text-xs leading-relaxed text-muted">
        {t("Alerts go off while Vellumic is open in a tab on this device (it can be in the background). Tap anywhere in the app once so the browser lets it play sound.")}
      </p>

      {/* A new key per alert gives the editor fresh form state each time it opens. */}
      <AlertEditor key={draft?.id ?? "closed"} draft={draft} setDraft={setDraft} todayKey={todayKey} isNew={!!draft && !alerts.some((a) => a.id === draft.id)} />
    </section>
  );
}

function IconButton({ label, onClick, children, danger }: { label: string; onClick: () => void; children: ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn("grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-panel hover:text-ink", danger && "hover:text-[var(--ev-health-ink)]")}
    >
      {children}
    </button>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="grid h-10 w-14 shrink-0 place-items-center rounded-full"
    >
      <span className={cn("relative block h-6 w-11 rounded-full transition-colors duration-200", checked ? "bg-brand" : "bg-line")}>
        <span
          className={cn(
            "absolute left-0 top-0.5 size-5 rounded-full bg-surface shadow transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- editor

function Field({ label, hint, htmlFor, children }: { label: string; hint?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-xs font-bold uppercase tracking-wider text-muted">
          {label}
        </label>
        {hint && <span className="text-[11px] text-faint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Chip({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors",
        on ? "border-transparent bg-ink text-surface" : "border-line text-muted hover:border-faint hover:text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Tiny drawings of how each style looks. */
function StylePicture({ style }: { style: AlertStyle }) {
  return (
    <span className="relative block h-14 w-full overflow-hidden rounded-xl border border-line bg-canvas">
      {style === "banner" && <span className="absolute inset-x-3 top-2 h-3 rounded-md bg-brand" />}
      {style === "card" && (
        <>
          <span className="absolute inset-0 bg-ink/10" />
          <span className="absolute left-1/2 top-1/2 h-8 w-12 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-surface shadow-sm ring-1 ring-line">
            <span className="absolute left-1/2 top-1.5 size-2.5 -translate-x-1/2 rounded-full bg-brand" />
          </span>
        </>
      )}
      {style === "fullscreen" && (
        <span className="absolute inset-1 grid place-items-center rounded-lg bg-brand">
          <span className="h-1.5 w-8 rounded-full bg-on-brand/80" />
        </span>
      )}
    </span>
  );
}

function AlertEditor({
  draft,
  setDraft,
  todayKey,
  isNew,
}: {
  draft: ScheduledAlert | null;
  setDraft: (d: ScheduledAlert | null) => void;
  todayKey: DateKey;
  isNew: boolean;
}) {
  const { t, lang } = useT();
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [hearing, setHearing] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const hear = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const d = draft;

  // Voices load a moment after the page.
  useEffect(() => {
    if (!d) return;
    const load = () => setVoices(listVoices());
    load();
    return onVoicesChanged(load);
  }, [d]);

  useEffect(() => () => hear.current?.abort(), []);

  const set = (patch: Partial<ScheduledAlert>) => d && setDraft({ ...d, ...patch });
  // Only read the clock while the editor is open (never while rendering on the server).
  const nowKey = d ? wallKey(zonedNow()) : "";
  const problem = d ? alertProblem(d, nowKey) : null;

  const close = () => {
    hear.current?.abort();
    setDraft(null);
    cleanUpSounds();
  };

  const submit = () => {
    if (!d || saving) return;
    setTried(true);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    // Saving counts as "now": nothing planned before this moment goes off.
    saveAlert({ ...d, title: d.title.trim(), message: d.message.trim(), lastFired: nowKey, snooze: undefined, enabled: true });
    setDraft(null);
    cleanUpSounds();
  };

  /** Play one sound (or the voice) so the person can hear it while choosing. */
  const listen = (what: string, sound: ScheduledAlert["sound"], voiceOn: boolean) => {
    if (!d) return;
    hear.current?.abort();
    if (hearing === what) {
      setHearing(null);
      return;
    }
    const c = new AbortController();
    hear.current = c;
    setHearing(what);
    const text = voiceOn ? [d.title.trim() || t("Scheduled alert"), d.message.trim()].filter(Boolean).join(". ") : "";
    void announce({ sound, voice: { ...d.voice, on: voiceOn }, text, lang: getLang() }, c.signal).finally(() => {
      if (hear.current === c) setHearing(null);
    });
  };

  async function upload(file: File) {
    if (!d) return;
    const bad = soundFileProblem(file);
    if (bad) {
      setError(bad);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const seconds = await readSoundDuration(file);
      if (!Number.isFinite(seconds) || seconds > MAX_SOUND_SECONDS) {
        setError("That sound is too long (max 30 seconds).");
        return;
      }
      const fileId = newAlertId();
      await saveSoundFile(fileId, file);
      set({ sound: { kind: "custom", fileId, name: file.name } });
    } catch {
      setError("This browser can't play that file. Try another MP3, WAV or OGG.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  const voiceGroups = useMemo(() => {
    const mine = voices.filter((v) => (lang === "id" ? /^(id|in)([-_]|$)/i : /^en([-_]|$)/i).test(v.lang));
    const others = voices.filter((v) => !mine.includes(v));
    return { mine, others };
  }, [voices, lang]);
  const autoVoice = pickVoice(voices, lang);
  const showError = error ?? (tried ? problem : null);

  return (
    <DialogPrimitive.Root open={!!d && !testing} onOpenChange={(o) => !o && !testing && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            document.getElementById("al-title")?.focus();
          }}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col overflow-hidden rounded-t-[28px] border border-line bg-surface shadow-[0_30px_80px_-20px_rgb(0_0_0/0.5)] duration-200 data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-8 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:max-w-[640px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px] sm:data-[state=open]:zoom-in-95 sm:data-[state=open]:slide-in-from-bottom-0"
        >
          {d && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              className="flex min-h-0 flex-1 flex-col"
            >
              <span className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />
              <div className="flex items-center gap-3 border-b border-line px-5 py-3.5 sm:py-4">
                <DialogPrimitive.Title className="flex-1 text-lg font-extrabold tracking-tight">{isNew ? t("New alert") : t("Edit alert")}</DialogPrimitive.Title>
                <DialogPrimitive.Close type="button" aria-label={t("Close")} className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-panel hover:text-ink">
                  <X className="size-4" />
                </DialogPrimitive.Close>
              </div>

              <div className="scroll-slim min-h-0 flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-5 pb-6 pt-5">
                <Field label={t("Title")} htmlFor="al-title" hint={`${d.title.length}/${MAX_TITLE}`}>
                  <input
                    id="al-title"
                    value={d.title}
                    maxLength={MAX_TITLE}
                    onChange={(e) => set({ title: e.target.value })}
                    placeholder={t("e.g. Exam starts in one hour")}
                    aria-invalid={tried && !d.title.trim()}
                    className="h-12 w-full rounded-2xl border border-line bg-canvas px-4 text-[15px] font-semibold outline-none transition-colors placeholder:font-normal placeholder:text-faint focus:border-brand aria-[invalid=true]:border-[var(--ev-health)]"
                  />
                </Field>

                <Field label={t("Message")} htmlFor="al-message" hint={`${d.message.length}/${MAX_MESSAGE}`}>
                  <textarea
                    id="al-message"
                    value={d.message}
                    maxLength={MAX_MESSAGE}
                    rows={3}
                    onChange={(e) => set({ message: e.target.value })}
                    placeholder={t("What should it say? The voice reads this aloud.")}
                    className="w-full resize-none rounded-2xl border border-line bg-canvas px-4 py-3 text-[15px] leading-relaxed outline-none transition-colors placeholder:text-faint focus:border-brand"
                  />
                </Field>

                <Field label={t("When")}>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <DatePicker value={d.date as DateKey} onChange={(v) => set({ date: v })} todayKey={todayKey} />
                    <input
                      type="time"
                      step={60}
                      value={d.time}
                      onChange={(e) => e.target.value && set({ time: e.target.value.slice(0, 5) })}
                      aria-label={t("Time")}
                      className="h-10 w-32 rounded-xl border border-input bg-background px-3 text-sm font-semibold tabular-nums outline-none transition-colors focus:border-brand"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1" role="group" aria-label={t("Repeat")}>
                    {ALERT_REPEATS.map((r) => (
                      <Chip key={r} on={d.repeat === r} onClick={() => set({ repeat: r })} className="h-9 px-3 text-xs">
                        {t(REPEAT_LABEL[r])}
                      </Chip>
                    ))}
                  </div>
                </Field>

                <Field label={t("How it shows")}>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("How it shows")}>
                    {(
                      [
                        ["visual", Eye, "Screen only", "Quiet: shows on the screen"],
                        ["sound", Volume2, "Sound + screen", "Plays a sound and reads it aloud"],
                      ] as const
                    ).map(([m, Icon, label, hint]) => {
                      const on = d.mode === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => set({ mode: m as AlertMode })}
                          className={cn(
                            "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-[border-color,background-color,box-shadow]",
                            on ? "border-brand bg-brand-soft shadow-[0_0_0_1px_var(--brand)]" : "border-line hover:border-faint",
                          )}
                        >
                          <Icon className={cn("mt-0.5 size-5 shrink-0", on ? "text-brand" : "text-muted")} />
                          <span className="min-w-0">
                            <span className="block text-sm font-bold">{t(label)}</span>
                            <span className="mt-0.5 block text-xs leading-snug text-muted">{t(hint)}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1" role="radiogroup" aria-label={t("Style")}>
                    {(["banner", "card", "fullscreen"] as const).map((s) => {
                      const on = d.style === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => set({ style: s })}
                          className={cn("rounded-2xl border p-2 text-center transition-colors", on ? "border-brand shadow-[0_0_0_1px_var(--brand)]" : "border-line hover:border-faint")}
                        >
                          <StylePicture style={s} />
                          <span className={cn("mt-1.5 block text-xs font-semibold", on ? "text-ink" : "text-muted")}>{t(STYLE_LABEL[s])}</span>
                        </button>
                      );
                    })}
                  </div>
                </Field>

                {d.mode === "sound" && (
                  <>
                    <Field label={t("Opening sound")}>
                      <div className="flex flex-wrap gap-2">
                        <Chip on={d.sound.kind === "none"} onClick={() => set({ sound: { kind: "none" } })}>
                          {t("None")}
                        </Chip>
                        {BUILTIN_SOUNDS.map((s) => {
                          const on = d.sound.kind === "builtin" && d.sound.id === s;
                          return (
                            <Chip
                              key={s}
                              on={on}
                              onClick={() => {
                                set({ sound: { kind: "builtin", id: s } });
                                listen(`tone-${s}`, { kind: "builtin", id: s }, false);
                              }}
                            >
                              {hearing === `tone-${s}` ? <Volume2 className="size-3.5 motion-safe:animate-pulse" /> : <Play className="size-3" />}
                              {t(SOUND_LABEL[s])}
                            </Chip>
                          );
                        })}
                      </div>
                      <div
                        className={cn(
                          "flex items-center gap-3 rounded-2xl border p-3",
                          d.sound.kind === "custom" ? "border-brand bg-brand-soft shadow-[0_0_0_1px_var(--brand)]" : "border-dashed border-line",
                        )}
                      >
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-panel">
                          {uploading ? <LoaderCircle className="size-4 animate-spin" /> : <FileAudio className="size-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{d.sound.kind === "custom" ? d.sound.name : t("Your own sound")}</span>
                          <span className="block text-xs text-muted">{t("MP3, WAV or OGG · up to 3 MB and 30 seconds · kept on this device")}</span>
                        </span>
                        {d.sound.kind === "custom" && (
                          <IconButton label={t("Play")} onClick={() => listen("custom", d.sound, false)}>
                            {hearing === "custom" ? <Volume2 className="size-4 motion-safe:animate-pulse" /> : <Play className="size-4" />}
                          </IconButton>
                        )}
                        <button
                          type="button"
                          onClick={() => fileInput.current?.click()}
                          disabled={uploading}
                          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm font-semibold transition-colors hover:bg-panel disabled:opacity-50"
                        >
                          <Upload className="size-4" /> {d.sound.kind === "custom" ? t("Change") : t("Upload")}
                        </button>
                        <input
                          ref={fileInput}
                          type="file"
                          accept="audio/mpeg,audio/wav,audio/x-wav,audio/ogg,.mp3,.wav,.ogg"
                          className="sr-only"
                          tabIndex={-1}
                          aria-hidden
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void upload(f);
                          }}
                        />
                      </div>
                    </Field>

                    <Field label={t("AI voice")}>
                      {!speechSupported() ? (
                        <p className="rounded-2xl bg-panel p-3 text-sm text-muted">{t("This browser can't read text aloud. The sound and the screen alert still work.")}</p>
                      ) : (
                        <div className="space-y-3 rounded-2xl border border-line p-3.5">
                          <div className="flex items-center gap-3">
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold">{t("Read the message aloud")}</span>
                              <span className="block text-xs text-muted">{t("After the opening sound, a voice reads the title and message.")}</span>
                            </span>
                            <Toggle checked={d.voice.on} label={t("Read the message aloud")} onChange={(on) => set({ voice: { ...d.voice, on } })} />
                          </div>
                          {d.voice.on && (
                            <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                              <label className="block">
                                <span className="mb-1.5 block text-xs font-semibold text-muted">{t("Voice")}</span>
                                <select
                                  value={d.voice.voiceURI}
                                  onChange={(e) => set({ voice: { ...d.voice, voiceURI: e.target.value } })}
                                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-brand"
                                >
                                  <option value="">{autoVoice ? t("Automatic ({name})", { name: autoVoice.name }) : t("Automatic")}</option>
                                  {voiceGroups.mine.length > 0 && (
                                    <optgroup label={lang === "id" ? "Bahasa Indonesia" : "English"}>
                                      {voiceGroups.mine.map((v) => (
                                        <option key={v.voiceURI} value={v.voiceURI}>
                                          {v.name} ({v.lang})
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  {voiceGroups.others.length > 0 && (
                                    <optgroup label={t("Other languages")}>
                                      {voiceGroups.others.map((v) => (
                                        <option key={v.voiceURI} value={v.voiceURI}>
                                          {v.name} ({v.lang})
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                </select>
                              </label>
                              <label className="block">
                                <span className="mb-1.5 flex justify-between text-xs font-semibold text-muted">
                                  {t("Speed")} <span className="tabular-nums text-ink">{d.voice.rate.toFixed(1)}×</span>
                                </span>
                                <input
                                  type="range"
                                  min={0.5}
                                  max={1.5}
                                  step={0.1}
                                  value={d.voice.rate}
                                  onChange={(e) => set({ voice: { ...d.voice, rate: Number(e.target.value) } })}
                                  className="h-10 w-full accent-[var(--brand)]"
                                />
                              </label>
                              {!autoVoice && voices.length > 0 && !d.voice.voiceURI && lang === "id" && (
                                <p className="text-xs text-muted sm:col-span-2">{t("No Indonesian voice on this device, so the default voice is used.")}</p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </Field>
                  </>
                )}

                {showError && (
                  <p role="alert" className="rounded-2xl bg-[color-mix(in_oklab,var(--ev-health)_12%,transparent)] px-4 py-3 text-sm font-medium text-[var(--ev-health-ink)]">
                    {t(showError)}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => {
                    hear.current?.abort();
                    // Step aside while the test alert shows, then come back.
                    setTesting(true);
                    previewAlert({ ...d, title: d.title.trim() || t("Scheduled alert") }, () => setTesting(false));
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold transition-colors hover:bg-panel"
                >
                  <Play className="size-4" /> {t("Test")}
                </button>
                <span className="flex-1" />
                <DialogPrimitive.Close type="button" className="inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold text-muted transition-colors hover:bg-panel hover:text-ink">
                  {t("Cancel")}
                </DialogPrimitive.Close>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex h-11 min-w-28 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-bold text-on-brand transition-colors hover:bg-brand-strong disabled:opacity-50"
                >
                  {saving && <LoaderCircle className="size-4 animate-spin" />}
                  {isNew ? t("Schedule alert") : t("Save")}
                </button>
              </div>
            </form>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
