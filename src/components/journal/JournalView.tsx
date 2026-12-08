"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { YearsAgo } from "./YearsAgo";
import { RichText } from "./RichText";
import { JournalExportButton } from "./JournalExport";
import { continueList, stripMarkdown, toggleLines, toggleWrap, wordAt, type Edit } from "@/lib/markdown";
import { usePeriodShortcuts } from "@/lib/shortcuts";
import {
  Bold,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CloudAlert,
  Flame,
  Heading2,
  Italic,
  LayoutTemplate,
  List,
  ListOrdered,
  LoaderCircle,
  NotebookPen,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import {
  addDays,
  addMonths,
  formatMonth,
  fromKey,
  isSameMonth,
  monthGrid,
  startOfMonth,
  toKey,
  weekdays,
  type DateKey,
  weekStartOf,
} from "@/lib/dates";
import { currentLocale, useT } from "@/lib/i18n";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { MOODS, categoryColor, type JournalEntry } from "@/lib/mock-data";
import {
  JOURNAL_TEMPLATES,
  PROMPTS,
  currentStreak,
  hasEntry,
  longestStreak,
  promptFor,
  wordCount,
} from "@/lib/stats";
import { timeRange } from "@/lib/time";
import { activeZone, uses12h } from "@/lib/cal-prefs";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { DatePicker } from "@/components/ui/date-picker";
import { Card, PageSkeleton } from "@/components/shell/ui";
import { PhotoField, StoredImage } from "@/components/ui/photo-field";
import { removeAttachment } from "@/lib/attachments";

export function JournalView() {
  const store = useVellumicData();
  const params = useSearchParams();
  if (!store) return <PageSkeleton />;
  // /journal?date=2026-12-01 opens that day (used by Search). Future dates fall back to today.
  const asked = params.get("date");
  const initial = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= store.todayKey ? asked : store.todayKey;
  return <JournalScreen key={initial} store={store} initialDate={initial} />;
}

const circleBtn =
  "grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink/80 transition-colors hover:bg-panel hover:text-ink disabled:pointer-events-none disabled:opacity-35";

const longDate = (k: DateKey) =>
  fromKey(k).toLocaleDateString(currentLocale(), { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const shortDate = (k: DateKey) => fromKey(k).toLocaleDateString(currentLocale(), { weekday: "short", month: "short", day: "numeric" });

export function JournalScreen({ store, initialDate }: { store: VellumicStore; initialDate: DateKey }) {
  const { todayKey, journal, events } = store;
  const [dateKey, setDateKeyRaw] = useState<DateKey>(initialDate);
  const setDateKey = (k: DateKey) => setDateKeyRaw(k > todayKey ? todayKey : k);
  usePeriodShortcuts({
    prev: () => setDateKey(toKey(addDays(fromKey(dateKey), -1))),
    next: () => setDateKey(toKey(addDays(fromKey(dateKey), 1))),
    today: () => setDateKey(todayKey),
  });
  const isToday = dateKey === todayKey;
  const entry = journal[dateKey];
  const { t } = useT();

  const dayEvents = events
    .filter((e) => e.date === dateKey)
    .sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 md:px-8">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">{t("Journal")}</h1>
          <p className="mt-1 text-sm text-muted">
            {isToday ? `${t("Today")} · ` : ""}
            {longDate(dateKey)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label={t("Previous day")} onClick={() => setDateKey(toKey(addDays(fromKey(dateKey), -1)))} className={circleBtn}>
            <ChevronLeft className="size-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => setDateKey(todayKey)}
            disabled={isToday}
            className="h-10 rounded-full border border-line bg-surface px-4 text-sm font-semibold transition-colors hover:bg-panel disabled:opacity-35"
          >
            {t("Today")}
          </button>
          <button
            type="button"
            aria-label={t("Next day")}
            onClick={() => setDateKey(toKey(addDays(fromKey(dateKey), 1)))}
            disabled={isToday}
            className={circleBtn}
          >
            <ChevronRight className="size-[18px]" />
          </button>
          <div className="hidden w-52 sm:block">
            <DatePicker value={dateKey} onChange={setDateKey} todayKey={todayKey} />
          </div>
          <JournalExportButton journal={journal} todayKey={todayKey} className={circleBtn} />
        </div>
      </header>

      <div className="space-y-6 px-4 py-6 md:px-8">
        <WeekStrip dateKey={dateKey} todayKey={todayKey} journal={journal} onPick={setDateKey} />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          {/* ---------------- left: mood + writing ---------------- */}
          <div className="min-w-0 space-y-6">
            <MoodCard entry={entry} isToday={isToday} onPick={(m) => store.setMood(dateKey, m)} />
            {/* Remounts per day so each day has its own draft and save state */}
            <JournalEditor
              key={dateKey}
              dateKey={dateKey}
              initial={entry?.excerpt ?? ""}
              onEdit={store.editJournalText}
              onSave={store.saveJournalText}
            />
            <PhotoCard
              path={entry?.imagePath}
              onChange={async (path) => {
                const ok = await store.setJournalImage(dateKey, path ?? null);
                if (!ok && path) void removeAttachment(path);
              }}
            />
          </div>

          {/* ---------------- right: context ---------------- */}
          <aside className="min-w-0 space-y-6">
            <StatsRow journal={journal} todayKey={todayKey} />
            <MonthCard dateKey={dateKey} todayKey={todayKey} journal={journal} onPick={setDateKey} />

            <Card title={isToday ? t("Today in your calendar") : t("That day in your calendar")} icon={CalendarDays}>
              {dayEvents.length ? (
                <ul className="space-y-1.5">
                  {dayEvents.map((e) => {
                    const Icon = e.kind === "tasks" ? CircleCheck : (KIND_ICON[e.kind] ?? NotebookPen);
                    return (
                      <li key={e.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                        <span
                          className="grid size-7 shrink-0 place-items-center rounded-lg text-white"
                          style={{ backgroundColor: categoryColor(e.category) }}
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", e.done && "text-muted line-through")}>
                          {e.title}
                        </span>
                        {e.time && <span className="shrink-0 text-xs tabular-nums text-muted">{timeRange(e)}</span>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <Empty>{t("Nothing on the calendar for this day.")}</Empty>
              )}
            </Card>

            <YearsAgo dateKey={dateKey} journal={journal} events={events} onPickDay={setDateKey} />
            <PastEntries journal={journal} todayKey={todayKey} dateKey={dateKey} onPick={setDateKey} />
          </aside>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function PhotoCard({ path, onChange }: { path?: string; onChange: (path: string | undefined) => void }) {
  return (
    <Card title="Photo of the day" icon={Camera}>
      <PhotoField value={path} onChange={onChange} />
    </Card>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  // Callers pass text that is already translated.
  return <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

/** Seven day circles around the selected day; written days are solid. */
function WeekStrip({
  dateKey,
  todayKey,
  journal,
  onPick,
}: {
  dateKey: DateKey;
  todayKey: DateKey;
  journal: Record<DateKey, JournalEntry>;
  onPick: (k: DateKey) => void;
}) {
  const sel = fromKey(dateKey);
  const start = weekStartOf(sel);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const { t, locale } = useT();
  return (
    <div className="flex items-center gap-2 rounded-3xl border border-line bg-surface p-3 md:p-4">
      <button type="button" aria-label={t("Previous week")} onClick={() => onPick(toKey(addDays(sel, -7)))} className={cn(circleBtn, "size-9")}>
        <ChevronLeft className="size-4" />
      </button>
      <div className="grid flex-1 grid-cols-7 gap-1 text-center">
        {days.map((d, i) => {
          const k = toKey(d);
          const future = k > todayKey;
          const isSel = k === dateKey;
          const written = hasEntry(journal[k]);
          const mood = journal[k]?.mood;
          return (
            <button
              key={k}
              type="button"
              disabled={future}
              onClick={() => onPick(k)}
              aria-pressed={isSel}
              aria-label={`${d.toLocaleDateString(locale, { dateStyle: "full" })}${written ? `, ${t("written")}` : ""}`}
              className="group flex flex-col items-center gap-1.5 disabled:opacity-35"
            >
              <span className="text-[11px] font-semibold text-muted">{weekdays("narrow")[i]}</span>
              <span
                className={cn(
                  "relative grid size-8 place-items-center rounded-full text-[13px] font-bold transition-colors min-[400px]:size-9 sm:size-10 sm:text-sm md:size-11",
                  isSel ? "bg-brand text-on-brand" : written ? "bg-brand-soft group-hover:bg-line" : "bg-panel group-hover:bg-brand-soft",
                  k === todayKey && !isSel && "ring-2 ring-inset ring-brand",
                )}
              >
                {d.getDate()}
                {written && (
                  <span
                    className="absolute -bottom-0.5 size-2 rounded-full ring-2 ring-surface"
                    style={{ backgroundColor: mood ? MOODS[mood - 1].color : "var(--muted)" }}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label={t("Next week")}
        onClick={() => onPick(toKey(addDays(sel, 7)))}
        disabled={toKey(addDays(start, 7)) > todayKey}
        className={cn(circleBtn, "size-9")}
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}

function MoodCard({
  entry,
  isToday,
  onPick,
}: {
  entry?: JournalEntry;
  isToday: boolean;
  onPick: (m: (typeof MOODS)[number]["value"]) => void;
}) {
  const { t } = useT();
  return (
    <Card title={isToday ? t("How did today feel?") : t("How did this day feel?")} icon={Sparkles}>
      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={t("Mood")}>
        {MOODS.map((m) => {
          const active = entry?.mood === m.value;
          return (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onPick(m.value)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-2xl border py-3 transition-all",
                active ? "border-transparent bg-brand text-on-brand shadow-lg" : "border-line hover:-translate-y-0.5 hover:border-faint",
              )}
            >
              <span className={cn("text-2xl transition-transform md:text-3xl", active ? "scale-110" : "opacity-70 grayscale-[30%]")}>{m.emoji}</span>
              <span className="text-[11px] font-semibold">{t(m.label)}</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

type SaveState = "idle" | "saving" | "saved" | "error";

function JournalEditor({
  dateKey,
  initial,
  onEdit,
  onSave,
}: {
  dateKey: DateKey;
  initial: string;
  onEdit: (date: DateKey, text: string) => void;
  onSave: (date: DateKey, text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(initial);
  const { t } = useT();
  const [status, setStatus] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [promptIndex, setPromptIndex] = useState(() => Math.max(0, PROMPTS.indexOf(promptFor(dateKey))));
  const [showTemplates, setShowTemplates] = useState(false);
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  const prompt = t(PROMPTS[promptIndex % PROMPTS.length]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    if (pending.current === null) return;
    const value = pending.current;
    pending.current = null;
    setStatus("saving");
    const ok = await onSave(dateKey, value);
    setStatus(ok ? "saved" : "error");
    if (ok) setSavedAt(new Date().toLocaleTimeString(currentLocale(), { hour: "2-digit", minute: "2-digit", hour12: uses12h(), timeZone: activeZone() }));
  }, [dateKey, onSave]);

  // Save anything still waiting when switching days, leaving the page or hiding the tab.
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush]);

  // Grow the writing area with its content.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, 360)}px`;
  }, [text, preview]);

  /** Apply a formatting edit and keep the selection where it belongs. */
  function apply(edit: Edit) {
    change(edit.text);
    requestAnimationFrame(() => {
      const el = area.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(edit.start, edit.end);
    });
  }

  function format(kind: "bold" | "italic" | "heading" | "bullet" | "number") {
    const el = area.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    if (kind === "bold" || kind === "italic") {
      const [x, y] = wordAt(text, a, b);
      apply(toggleWrap(text, x, y, kind === "bold" ? "**" : "*"));
    } else apply(toggleLines(text, a, b, kind));
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "b" || e.key === "i")) {
      e.preventDefault();
      format(e.key === "b" ? "bold" : "italic");
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) {
      const el = e.currentTarget;
      if (el.selectionStart !== el.selectionEnd) return;
      const edit = continueList(text, el.selectionStart);
      if (edit) {
        e.preventDefault();
        apply(edit);
      }
    }
  }

  function change(value: string) {
    setText(value);
    onEdit(dateKey, value);
    pending.current = value;
    setStatus("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 900);
  }

  /**
   * Add text at the end (on a new paragraph). The cursor goes right after the
   * first "Heading:" of the snippet, so you can start writing straight away.
   */
  function insert(snippet: string) {
    const base = text.trim() ? `${text.replace(/\s+$/, "")}\n\n` : "";
    const next = base + snippet;
    const firstColon = snippet.indexOf(":\n");
    const caret = firstColon >= 0 ? base.length + firstColon + 1 : next.length;
    const withSpace = firstColon >= 0 ? `${next.slice(0, caret)} ${next.slice(caret)}` : next;
    change(withSpace);
    requestAnimationFrame(() => {
      const el = area.current;
      if (!el) return;
      el.focus();
      const pos = firstColon >= 0 ? caret + 1 : withSpace.length;
      el.setSelectionRange(pos, pos);
    });
  }

  const words = wordCount(stripMarkdown(text));
  const minutes = Math.max(1, Math.round(words / 200));

  return (
    <Card>
      {/* Prompt */}
      <div className="mb-4 flex items-start gap-3 rounded-2xl bg-panel p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface">
          <BookOpen className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("Prompt")}</p>
          <p className="mt-0.5 text-[15px] font-semibold leading-snug">{prompt}</p>
          <div className="mt-2 flex gap-3 text-xs font-semibold">
            <button type="button" onClick={() => insert(`${prompt}\n`)} className="hover:underline">
              {t("Use this prompt")}
            </button>
            <button type="button" onClick={() => setPromptIndex((i) => i + 1)} className="flex items-center gap-1 text-muted hover:text-ink">
              <RefreshCw className="size-3" /> {t("Another one")}
            </button>
          </div>
        </div>
      </div>

      {/* Templates */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setShowTemplates((s) => !s)}
          aria-expanded={showTemplates}
          className={cn(
            "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
            showTemplates ? "border-transparent bg-brand text-on-brand" : "border-line hover:border-faint",
          )}
        >
          <LayoutTemplate className="size-3.5" /> {t("Templates")}
        </button>
        {showTemplates &&
          JOURNAL_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                insert(t(tpl.text));
                setShowTemplates(false);
              }}
              className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold animate-in fade-in hover:bg-brand-soft"
            >
              {t(tpl.label)}
            </button>
          ))}
      </div>

      <FormatBar onFormat={format} preview={preview} onPreview={setPreview} disabled={preview} />
      {preview ? (
        <div className="min-h-[360px] rounded-2xl border border-line bg-panel/60 p-5 text-[15px] leading-[1.8]">
          {text.trim() ? <RichText text={text} /> : <p className="text-muted">{t("Nothing to preview yet.")}</p>}
        </div>
      ) : (
      <textarea
        ref={area}
        value={text}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => void flush()}
        maxLength={50000}
        placeholder={t("Start writing… it saves automatically.")}
        aria-label={t("Journal entry")}
        className="block min-h-[360px] w-full resize-none overflow-hidden rounded-2xl border border-line bg-panel/60 p-5 text-[15px] leading-[1.8] outline-none transition-colors placeholder:text-muted focus:border-brand focus:bg-surface"
      />
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="tabular-nums">
          {t(words === 1 ? "{n} word" : "{n} words", { n: words })}
          {words > 0 && ` · ${t("{n} min read", { n: minutes })}`}
        </span>
        <span className="flex items-center gap-1.5" aria-live="polite">
          {status === "saving" && (
            <>
              <LoaderCircle className="size-3.5 animate-spin" /> {t("Saving…")}
            </>
          )}
          {status === "saved" && (
            <>
              <Check className="size-3.5" /> {savedAt ? t("Saved at {time}", { time: savedAt }) : t("Saved")}
            </>
          )}
          {status === "error" && (
            <span className="flex items-center gap-1.5 text-[var(--ev-health-ink)]">
              <CloudAlert className="size-3.5" /> {t("Not saved. Keep typing to retry.")}
            </span>
          )}
        </span>
      </div>
    </Card>
  );
}

const FORMATS: { id: "bold" | "italic" | "heading" | "bullet" | "number"; label: string; keys?: string; icon: typeof Bold }[] = [
  { id: "bold", label: "Bold", keys: "Ctrl+B", icon: Bold },
  { id: "italic", label: "Italic", keys: "Ctrl+I", icon: Italic },
  { id: "heading", label: "Heading", icon: Heading2 },
  { id: "bullet", label: "Bulleted list", icon: List },
  { id: "number", label: "Numbered list", icon: ListOrdered },
];

/** Formatting buttons above the journal text, plus Write / Preview. */
function FormatBar({
  onFormat,
  preview,
  onPreview,
  disabled,
}: {
  onFormat: (k: (typeof FORMATS)[number]["id"]) => void;
  preview: boolean;
  onPreview: (v: boolean) => void;
  disabled: boolean;
}) {
  const { t } = useT();
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1" role="toolbar" aria-label={t("Text formatting")}>
      {FORMATS.map(({ id, label, keys, icon: Icon }) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          // Keep the selection in the text while clicking.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onFormat(id)}
          aria-label={keys ? `${t(label)} (${keys})` : t(label)}
          title={keys ? `${t(label)} (${keys})` : t(label)}
          className="grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink disabled:pointer-events-none disabled:opacity-35"
        >
          <Icon className="size-4" />
        </button>
      ))}
      <div className="ml-auto flex rounded-full bg-panel p-0.5 text-xs font-semibold" role="radiogroup" aria-label={t("Mode")}>
        {[
          { on: !preview, label: "Write", v: false },
          { on: preview, label: "Preview", v: true },
        ].map((m) => (
          <button
            key={m.label}
            type="button"
            role="radio"
            aria-checked={m.on}
            onClick={() => onPreview(m.v)}
            className={cn("rounded-full px-3 py-1.5 transition-colors", m.on ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}
          >
            {t(m.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

function StatsRow({ journal, todayKey }: { journal: Record<DateKey, JournalEntry>; todayKey: DateKey }) {
  const total = Object.values(journal).filter(hasEntry).length;
  const words = Object.values(journal).reduce((n, j) => n + wordCount(stripMarkdown(j.excerpt ?? "")), 0);
  const { t } = useT();
  const stats = [
    { label: "Streak", value: currentStreak(journal, todayKey), icon: Flame },
    { label: "Best", value: longestStreak(journal), icon: Trophy },
    { label: "Entries", value: total, icon: BookOpen },
    { label: "Words", value: words >= 1000 ? `${(words / 1000).toFixed(1)}k` : words, icon: NotebookPen },
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {stats.map(({ label, value, icon: Icon }) => (
        <div key={label} className="rounded-2xl border border-line bg-surface px-2 py-3 text-center">
          <Icon className="mx-auto mb-1 size-4 text-muted" />
          <div className="text-lg font-extrabold leading-tight tabular-nums">{value}</div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{t(label)}</div>
        </div>
      ))}
    </div>
  );
}

/** Month view of written days; click a day to open it. */
function MonthCard({
  dateKey,
  todayKey,
  journal,
  onPick,
}: {
  dateKey: DateKey;
  todayKey: DateKey;
  journal: Record<DateKey, JournalEntry>;
  onPick: (k: DateKey) => void;
}) {
  const [month, setMonth] = useState(() => startOfMonth(fromKey(dateKey)));
  useEffect(() => {
    // Follow the selected day when it moves to another month.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!isSameMonth(fromKey(dateKey), month)) setMonth(startOfMonth(fromKey(dateKey)));
  }, [dateKey, month]);

  const days = monthGrid(month);
  const written = days.filter((d) => isSameMonth(d, month) && hasEntry(journal[toKey(d)])).length;
  const { t, locale } = useT();

  return (
    <Card
      title={formatMonth(month)}
      icon={CalendarDays}
      action={
        <div className="flex gap-1">
          <button type="button" aria-label={t("Previous month")} onClick={() => setMonth((m) => addMonths(m, -1))} className="grid size-8 place-items-center rounded-full hover:bg-panel">
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t("Next month")}
            onClick={() => setMonth((m) => addMonths(m, 1))}
            disabled={toKey(addMonths(month, 1)) > todayKey}
            className="grid size-8 place-items-center rounded-full hover:bg-panel disabled:opacity-30"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-7 gap-1 text-center">
        {weekdays("narrow").map((d, i) => (
          <span key={i} className="pb-1 text-[11px] font-semibold text-muted">
            {d}
          </span>
        ))}
        {days.map((d) => {
          const k = toKey(d);
          const inMonth = isSameMonth(d, month);
          const future = k > todayKey;
          const has = hasEntry(journal[k]);
          const isSel = k === dateKey;
          return (
            <button
              key={k}
              type="button"
              disabled={future || !inMonth}
              onClick={() => onPick(k)}
              aria-label={`${d.toLocaleDateString(locale, { dateStyle: "full" })}${has ? `, ${t("written")}` : ""}`}
              className={cn(
                "mx-auto grid aspect-square w-full max-w-9 place-items-center rounded-full text-xs font-semibold transition-colors",
                !inMonth && "invisible",
                future && "text-faint",
                has ? "bg-brand text-on-brand hover:bg-brand-strong" : "hover:bg-brand-soft",
                isSel && "ring-2 ring-brand ring-offset-2 ring-offset-surface",
                k === todayKey && !has && "ring-1 ring-inset ring-brand",
              )}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-center text-xs text-muted">
        {t(written === 1 ? "{n} day written this month" : "{n} days written this month", { n: written })}
      </p>
    </Card>
  );
}

function PastEntries({
  journal,
  todayKey,
  dateKey,
  onPick,
}: {
  journal: Record<DateKey, JournalEntry>;
  todayKey: DateKey;
  dateKey: DateKey;
  onPick: (k: DateKey) => void;
}) {
  const [query, setQuery] = useState("");
  const { t } = useT();
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.keys(journal)
      .filter((k) => k <= todayKey && hasEntry(journal[k]) && (!q || journal[k]!.excerpt?.toLowerCase().includes(q)))
      .sort()
      .reverse()
      .slice(0, 30);
  }, [journal, todayKey, query]);

  return (
    <Card title={t("Past entries")} icon={BookOpen}>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Search your journal…")}
          aria-label={t("Search past entries")}
          className="h-9 w-full rounded-full border border-line bg-panel pl-9 pr-8 text-sm outline-none focus:border-brand focus:bg-surface"
        />
        {query && (
          <button type="button" onClick={() => setQuery("")} aria-label={t("Clear search")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink">
            <X className="size-3.5" />
          </button>
        )}
      </div>
      {list.length ? (
        <ul className="scroll-slim -mx-2 max-h-96 space-y-1 overflow-y-auto px-2">
          {list.map((k) => {
            const j = journal[k]!;
            const mood = j.mood ? MOODS[j.mood - 1] : undefined;
            return (
              <li key={k}>
                <button
                  type="button"
                  onClick={() => onPick(k)}
                  aria-current={k === dateKey ? "date" : undefined}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors",
                    k === dateKey ? "bg-brand-soft" : "hover:bg-panel",
                  )}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-panel text-base">{mood?.emoji ?? "·"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold text-muted">{shortDate(k)}</span>
                    <span className="line-clamp-2 text-sm">
                      {(j.excerpt && stripMarkdown(j.excerpt)) || <i className="text-muted">{j.mood ? t("Mood only") : t("Photo only")}</i>}
                    </span>
                  </span>
                  {j.imagePath && <StoredImage path={j.imagePath} alt="" className="size-11 shrink-0 rounded-xl" />}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>{query ? t("No entries match.") : t("Your entries will show up here.")}</Empty>
      )}
    </Card>
  );
}
