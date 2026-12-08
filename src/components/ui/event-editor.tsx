"use client";

/**
 * Create / edit dialog for every calendar item.
 * Layout: item types on a rail at the left (a row on phones), a large title,
 * a notes area, then property rows (date, time, repeat, priority, category,
 * tags, photo) and a checklist, with the actions in a footer.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlignLeft,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  Flag,
  GripVertical,
  Hash,
  ImageIcon,
  Layers,
  ListTodo,
  Pin,
  Plus,
  Repeat as RepeatIcon,
  Target,
  Trash2,
  X,
} from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";
import { fromKey, type DateKey } from "@/lib/dates";
import {
  CATEGORIES,
  PRIORITIES,
  TAGS,
  type CalEvent,
  type CategoryId,
  type EventKind,
  type Priority,
  type Subtask,
} from "@/lib/mock-data";
import { defaultRepeatEnd, repeatDates, repeatLabel, REPEAT_RULES, type Repeat } from "@/lib/repeat";
import { useT, type T } from "@/lib/i18n";
import { removeAttachment } from "@/lib/attachments";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PhotoField } from "@/components/ui/photo-field";
import { useGoals } from "@/lib/goals-store";
import { useTags } from "@/lib/tags-store";
import { cleanTagName, tagLabel, TAG_COLORS } from "@/lib/tags";

export type Draft = {
  id?: string;
  title: string;
  kind: EventKind;
  date: DateKey;
  time: string;
  endTime: string;
  category: CategoryId;
  notes: string;
  tags: string[];
  done: boolean;
  priority?: Priority;
  /** Tasks: linked goal. */
  goalId?: string;
  subtasks: Subtask[];
  /** New tasks only: "" = does not repeat. */
  repeat: Repeat | "";
  repeatUntil: DateKey;
  /** Set when editing a copy of a repeating task. */
  seriesId?: string;
  seriesRepeat?: Repeat;
  /** Archive items. */
  imagePath?: string;
  pinned?: boolean;
};

export type DeleteScope = "one" | "following";

const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const isArchiveKind = (k: EventKind) => k === "moments" || k === "projects" || k === "findings";

export const TYPE_LABEL: Record<EventKind, string> = {
  tasks: "Task",
  log: "Daily log",
  moments: "Moment",
  projects: "Project",
  findings: "Finding",
};

const KINDS: EventKind[] = ["tasks", "log", "moments", "projects", "findings"];
const KIND_ICONS: Record<EventKind, typeof ListTodo> = {
  tasks: ListTodo,
  log: KIND_ICON.log!,
  moments: KIND_ICON.moments!,
  projects: KIND_ICON.projects!,
  findings: KIND_ICON.findings!,
};

const TITLE_PLACEHOLDER: Record<EventKind, string> = {
  tasks: "What needs to get done?",
  log: "What did you work on?",
  moments: "What happened?",
  projects: "What did you finish?",
  findings: "What did you learn?",
};

/** A fresh draft for "new item" on a day (optionally at a time). */
export function newDraft(date: DateKey, time?: string, kind: EventKind = "tasks"): Draft {
  return {
    title: "",
    kind,
    date,
    time: time ?? "",
    endTime: time ? fromMin(Math.min(toMin(time) + 60, 23 * 60 + 59)) : "",
    category: isArchiveKind(kind) ? "personal" : "work",
    notes: "",
    tags: [],
    done: false,
    subtasks: [],
    repeat: "",
    repeatUntil: defaultRepeatEnd(date),
  };
}

/** Open an existing item in the editor. */
export function draftFromEvent(e: CalEvent): Draft {
  return {
    ...newDraft(e.date, undefined, e.kind),
    id: e.id,
    title: e.title,
    time: e.time ?? "",
    endTime: e.endTime ?? "",
    category: e.category,
    notes: e.notes ?? "",
    tags: e.tags ?? [],
    done: !!e.done,
    priority: e.priority,
    goalId: e.goalId,
    subtasks: e.subtasks ?? [],
    seriesId: e.seriesId,
    seriesRepeat: e.repeat,
    imagePath: e.imagePath,
    pinned: e.pinned,
  };
}

/** The fields to save from a finished draft (only what fits the chosen type). */
export function draftToFields(d: Draft) {
  const archive = isArchiveKind(d.kind);
  const timed = !archive && !!d.time;
  const task = d.kind === "tasks";
  return {
    title: d.title.trim(),
    kind: d.kind,
    category: d.category,
    time: timed ? d.time : undefined,
    endTime: timed && d.endTime ? d.endTime : undefined,
    notes: d.notes.trim() || undefined,
    tags: d.tags,
    ...(task && {
      done: d.done,
      priority: d.priority,
      goalId: d.goalId,
      // Empty steps are dropped.
      subtasks: d.subtasks.filter((x) => x.text.trim()).map((x) => ({ ...x, text: x.text.trim() })),
    }),
    ...(archive && { imagePath: d.imagePath, pinned: !!d.pinned }),
  };
}

/** Repeat settings for a new task (nothing for other types or "does not repeat"). */
export function repeatOf(d: Draft) {
  return !d.id && d.kind === "tasks" && d.repeat ? { repeat: d.repeat, repeatUntil: d.repeatUntil } : {};
}

/** Row in the properties list: icon + label on the left, the control on the right. */
function Prop({ icon: Icon, label, children, top }: { icon: typeof Clock; label: string; children: ReactNode; top?: boolean }) {
  return (
    <div className={cn("grid grid-cols-[112px_1fr] gap-3 py-2 sm:grid-cols-[132px_1fr]", top ? "items-start" : "items-center")}>
      <span className={cn("flex items-center gap-2 text-[13px] font-medium text-muted", top && "pt-2")}>
        <Icon className="size-4 shrink-0" />
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Pill({ on, onClick, children, color }: { on: boolean; onClick: () => void; children: ReactNode; color?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all",
        on ? "border-transparent bg-brand text-on-brand shadow-sm" : "border-line text-muted hover:border-faint hover:text-ink",
      )}
    >
      {color && <span className="size-2 rounded-full" style={{ backgroundColor: color }} />}
      {children}
    </button>
  );
}

/** "+ Tag" button that turns into a small field for a new tag. */
function NewTagInput({ onAdd }: { onAdd: (name: string) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-line px-3 text-xs font-semibold text-muted transition-colors hover:border-faint hover:text-ink"
      >
        <Plus className="size-3.5" />
        {t("New tag")}
      </button>
    );
  const commit = () => {
    const name = cleanTagName(value);
    if (name) onAdd(name);
    setValue("");
    setOpen(false);
  };
  return (
    <input
      autoFocus
      value={value}
      maxLength={40}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          setValue("");
          setOpen(false);
        }
      }}
      placeholder={t("Tag name")}
      aria-label={t("New tag")}
      className="h-8 w-32 rounded-full border border-brand/50 bg-surface px-3 text-base outline-none sm:text-xs"
    />
  );
}

// ------------------------------------------------------------------ checklist

function Checklist({ items, onChange, t }: { items: Subtask[]; onChange: (v: Subtask[]) => void; t: T }) {
  const [text, setText] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const done = items.filter((s) => s.done).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;

  function add() {
    const v = text.trim();
    if (!v || items.length >= 50) return;
    onChange([...items, { id: crypto.randomUUID(), text: v.slice(0, 200), done: false }]);
    setText("");
  }

  return (
    <div className="space-y-2">
      {items.length > 0 && (
        <div className="flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-xs font-semibold tabular-nums text-muted">
            {done}/{items.length}
          </span>
        </div>
      )}
      <ul className="space-y-1">
        {items.map((s) => (
          <li
            key={s.id}
            draggable
            onDragStart={() => setDragId(s.id)}
            onDragEnd={() => setDragId(null)}
            onDragOver={(e) => {
              e.preventDefault();
              if (!dragId || dragId === s.id) return;
              const from = items.findIndex((x) => x.id === dragId);
              const to = items.findIndex((x) => x.id === s.id);
              const next = [...items];
              next.splice(to, 0, next.splice(from, 1)[0]);
              onChange(next);
            }}
            className={cn(
              "group flex items-center gap-2 rounded-xl border border-transparent px-1.5 py-1 transition-colors hover:border-line hover:bg-panel/60",
              dragId === s.id && "opacity-50",
            )}
          >
            <GripVertical className="size-3.5 shrink-0 cursor-grab text-faint opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
            <button
              type="button"
              role="checkbox"
              aria-checked={s.done}
              aria-label={s.done ? t("Mark as not done") : t("Mark as done")}
              onClick={() => onChange(items.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
              className={cn(
                "grid size-[18px] shrink-0 place-items-center rounded-md border-2 transition-colors",
                s.done ? "border-transparent bg-brand text-on-brand" : "border-faint hover:border-ink",
              )}
            >
              {s.done && <Check className="size-3" strokeWidth={3.5} />}
            </button>
            <input
              value={s.text}
              maxLength={200}
              aria-label={t("Step")}
              onChange={(e) => onChange(items.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)))}
              onBlur={(e) => !e.target.value.trim() && onChange(items.filter((x) => x.id !== s.id))}
              className={cn("min-w-0 flex-1 bg-transparent text-sm outline-none", s.done && "text-muted line-through")}
            />
            <button
              type="button"
              aria-label={t("Remove step")}
              onClick={() => onChange(items.filter((x) => x.id !== s.id))}
              className="grid size-6 shrink-0 place-items-center rounded-full text-faint opacity-0 transition-opacity hover:bg-line hover:text-ink group-hover:opacity-100 focus:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2 rounded-xl border border-dashed border-line px-2.5 focus-within:border-brand/50">
        <Plus className="size-4 shrink-0 text-muted" />
        <input
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={items.length ? t("Add another step") : t("Add a step, press Enter")}
          aria-label={t("Add a step")}
          className="h-9 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        />
        {text.trim() && (
          <button type="button" onClick={add} className="rounded-full bg-brand px-2.5 py-1 text-[11px] font-bold text-on-brand">
            {t("Add")}
          </button>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ editor

export function EventEditor({
  draft,
  setDraft,
  todayKey,
  onSave,
  onClose,
  onDelete,
  kinds = KINDS,
}: {
  /** Which types can be picked (e.g. only archive types on the Archive page). */
  kinds?: EventKind[];
  draft: Draft | null;
  setDraft: (fn: (d: Draft | null) => Draft | null) => void;
  todayKey: DateKey;
  /** Called with the validated draft and, for repeating tasks, whether to change later copies too. */
  onSave: (d: Draft, scope: DeleteScope) => void;
  onClose: () => void;
  onDelete?: (scope: DeleteScope) => void;
}) {
  const { t, locale } = useT();
  const [error, setError] = useState<string | null>(null);
  const goalList = useGoals()?.goals ?? [];
  const tagsStore = useTags();
  const tagOptions = tagsStore ? tagsStore.tags.filter((x) => !x.locked).map((x) => x.name) : TAGS;
  const [scope, setScope] = useState<DeleteScope>("one");
  const [askDelete, setAskDelete] = useState(false);
  // Photos uploaded in this dialog; removed again if the dialog is cancelled.
  const uploads = useRef<string[]>([]);
  const savedImage = useRef<string | undefined>(undefined);
  const openId = draft ? (draft.id ?? `new-${draft.date}`) : null;

  // Reset per-dialog state each time it opens for a different item.
  const [lastOpen, setLastOpen] = useState<string | null>(null);
  if (openId !== lastOpen) {
    setLastOpen(openId);
    setError(null);
    setScope("one");
    setAskDelete(false);
  }
  useEffect(() => {
    if (!openId) return;
    uploads.current = [];
    savedImage.current = draft?.imagePath;
    // Only when a different item opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  function cleanupUploads(keep?: string) {
    for (const p of uploads.current) if (p !== keep && p !== savedImage.current) void removeAttachment(p);
    uploads.current = [];
  }

  function close() {
    cleanupUploads();
    onClose();
  }

  function submit() {
    if (!draft) return;
    const title = draft.title.trim();
    if (!title) return setError(t("Please give it a title."));
    if (!draft.date) return setError(t("Please pick a date."));
    const timed = !isArchiveKind(draft.kind) && !!draft.time;
    if (timed && draft.endTime && draft.endTime <= draft.time) return setError(t("End time must be after start time."));
    if (!draft.id && draft.kind === "tasks" && draft.repeat && draft.repeatUntil < draft.date)
      return setError(t("The repeat must end on or after the first day."));
    cleanupUploads(isArchiveKind(draft.kind) ? draft.imagePath : undefined);
    onSave({ ...draft, title }, scope);
  }

  const d = draft;
  const archive = d ? isArchiveKind(d.kind) : false;
  const isTask = d?.kind === "tasks";
  const repeatCount = d && !d.id && isTask && d.repeat ? repeatDates(d.date, d.repeat, d.repeatUntil).length : 0;
  const KindIcon = d ? KIND_ICONS[d.kind] : ListTodo;
  const cat = d ? CATEGORIES.find((c) => c.id === d.category) : undefined;

  return (
    <DialogPrimitive.Root open={!!draft} onOpenChange={(o) => !o && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            // Focus the title instead of the first type button.
            e.preventDefault();
            document.getElementById("ed-title")?.focus();
          }}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col overflow-hidden rounded-t-[28px] border border-line bg-surface shadow-[0_30px_80px_-20px_rgb(0_0_0/0.5)] duration-200 data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-8 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:max-w-[780px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px] sm:data-[state=open]:zoom-in-95 sm:data-[state=open]:slide-in-from-bottom-0"
        >
          {d && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              className="flex min-h-0 flex-1 flex-col sm:flex-row"
            >
              {/* ---------- type rail ---------- */}
              <div
                role="radiogroup"
                aria-label={t("Type")}
                className="scrollbar-hide flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-panel/60 p-2 sm:w-[92px] sm:flex-col sm:overflow-visible sm:border-b-0 sm:border-r sm:py-4"
              >
                {kinds.map((k) => {
                  const Icon = KIND_ICONS[k];
                  const on = d.kind === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() =>
                        setDraft((x) =>
                          x
                            ? {
                                ...x,
                                kind: k,
                                // Repeats, checklists and priority belong to tasks; photos to archive items.
                                ...(k !== "tasks" && { repeat: "" as const }),
                              }
                            : x,
                        )
                      }
                      className={cn(
                        "group flex min-w-[72px] flex-1 flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-semibold transition-colors sm:flex-none",
                        on ? "text-ink" : "text-muted hover:text-ink",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-9 place-items-center rounded-xl transition-all",
                          on ? "bg-brand text-on-brand shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6)]" : "bg-surface ring-1 ring-line group-hover:ring-faint",
                        )}
                      >
                        <Icon className="size-[18px]" />
                      </span>
                      {t(TYPE_LABEL[k])}
                    </button>
                  );
                })}
              </div>

              {/* ---------- main ---------- */}
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {/* header */}
                <div className="flex items-center gap-2 border-b border-line px-5 py-3">
                  <span
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed px-3 text-xs font-semibold"
                    style={{ borderColor: cat?.color, color: cat?.color }}
                  >
                    <span className="size-2 rounded-full" style={{ backgroundColor: cat?.color }} />
                    {t(cat?.label ?? "")}
                  </span>
                  <span className="text-faint">/</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                    <KindIcon className="size-3.5" />
                    {t(TYPE_LABEL[d.kind])}
                  </span>
                  {d.seriesId && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-panel px-2 py-1 text-[11px] font-semibold text-muted">
                      <RepeatIcon className="size-3" /> {t("Repeating")}
                    </span>
                  )}
                  <DialogPrimitive.Title className="sr-only">{d.id ? t("Edit item") : t("New item")}</DialogPrimitive.Title>
                  <DialogPrimitive.Close
                    type="button"
                    className="ml-auto grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-panel hover:text-ink"
                    aria-label={t("Close")}
                  >
                    <X className="size-4" />
                  </DialogPrimitive.Close>
                </div>

                <div className="scroll-slim min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 pb-4 pt-4">
                  {/* title + notes */}
                  <input
                    id="ed-title"
                    value={d.title}
                    maxLength={300}
                    onChange={(e) => {
                      set("title", e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={t(TITLE_PLACEHOLDER[d.kind])}
                    aria-label={t("Title")}
                    className="w-full bg-transparent text-[22px] font-bold tracking-tight outline-none placeholder:text-faint sm:text-[26px]"
                  />
                  <div className="mt-2 flex items-start gap-2 text-muted">
                    <AlignLeft className="mt-1 size-4 shrink-0" />
                    <textarea
                      value={d.notes}
                      maxLength={10000}
                      rows={Math.min(8, Math.max(2, d.notes.split("\n").length))}
                      onChange={(e) => set("notes", e.target.value)}
                      placeholder={t("Add some context, links or notes…")}
                      aria-label={t("Notes")}
                      className="w-full resize-none bg-transparent text-sm leading-relaxed text-ink outline-none placeholder:text-muted"
                    />
                  </div>

                  {/* properties */}
                  <div className="mt-4 divide-y divide-line border-y border-line">
                    <Prop icon={CalendarDays} label={t("Date")}>
                      <DatePicker
                        id="ed-date"
                        value={d.date}
                        todayKey={todayKey}
                        portal={false}
                        onChange={(v) =>
                          setDraft((x) =>
                            x ? { ...x, date: v, repeatUntil: x.repeatUntil < v ? defaultRepeatEnd(v) : x.repeatUntil } : x,
                          )
                        }
                      />
                    </Prop>

                    {!archive && (
                      <Prop icon={Clock} label={t("Time")}>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2">
                            <TimePicker
                              id="ed-start"
                              value={d.time}
                              placeholder={t("Start")}
                              clearLabel={t("All day (no time)")}
                              portal={false}
                              onChange={(v) =>
                                setDraft((x) => {
                                  if (!x) return x;
                                  if (!v) return { ...x, time: "", endTime: "" };
                                  // Keep the same length when moving the start; default to 1 hour.
                                  const len = x.time && x.endTime ? toMin(x.endTime) - toMin(x.time) : 60;
                                  return { ...x, time: v, endTime: fromMin(Math.min(toMin(v) + Math.max(len, 15), 23 * 60 + 59)) };
                                })
                              }
                            />
                            <span className="text-sm text-muted">–</span>
                            <TimePicker
                              id="ed-end"
                              value={d.endTime}
                              placeholder={t("End")}
                              after={d.time || undefined}
                              disabled={!d.time}
                              portal={false}
                              onChange={(v) => set("endTime", v)}
                            />
                          </div>
                          {d.time && (
                            <button
                              type="button"
                              onClick={() => setDraft((x) => (x ? { ...x, time: "", endTime: "" } : x))}
                              className="text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
                            >
                              {t("All day")}
                            </button>
                          )}
                        </div>
                      </Prop>
                    )}

                    {isTask && !d.id && (
                      <Prop icon={RepeatIcon} label={t("Repeat")} top={!!d.repeat}>
                        <div className="space-y-2">
                          <Select value={d.repeat || "none"} onValueChange={(v) => set("repeat", v === "none" ? "" : (v as Repeat))}>
                            <SelectTrigger aria-label={t("Repeat")} className="h-10">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">{t("Does not repeat")}</SelectItem>
                              {REPEAT_RULES.map((r) => (
                                <SelectItem key={r} value={r}>
                                  {repeatLabel(r, d.date, t, locale)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {d.repeat && (
                            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-panel px-3 py-2 text-sm animate-in fade-in slide-in-from-top-1">
                              <span className="text-muted">{t("Until")}</span>
                              <div className="w-[180px]">
                                <DatePicker value={d.repeatUntil} todayKey={todayKey} portal={false} onChange={(v) => set("repeatUntil", v)} />
                              </div>
                              <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-muted">
                                <Layers className="size-3.5" />
                                {repeatCount >= 120 ? t("{n} tasks (maximum)", { n: repeatCount }) : t("{n} tasks", { n: repeatCount })}
                              </span>
                            </div>
                          )}
                        </div>
                      </Prop>
                    )}
                    {isTask && d.id && d.seriesId && (
                      <Prop icon={RepeatIcon} label={t("Repeat")}>
                        <span className="text-sm font-medium">
                          {d.seriesRepeat ? repeatLabel(d.seriesRepeat, d.date, t, locale) : t("Repeating")}
                        </span>
                      </Prop>
                    )}

                    {isTask && (
                      <Prop icon={Flag} label={t("Priority")}>
                        <div className="flex flex-wrap gap-1.5">
                          <Pill on={!d.priority} onClick={() => set("priority", undefined)}>
                            {t("None")}
                          </Pill>
                          {PRIORITIES.map((p) => (
                            <Pill key={p.id} on={d.priority === p.id} color={p.color} onClick={() => set("priority", p.id)}>
                              {t(p.label)}
                            </Pill>
                          ))}
                        </div>
                      </Prop>
                    )}

                    {isTask && (goalList.length > 0 || d.goalId) && (
                      <Prop icon={Target} label={t("Goal")}>
                        <Select value={d.goalId ?? "none"} onValueChange={(v) => set("goalId", v === "none" ? undefined : v)}>
                          <SelectTrigger aria-label={t("Goal")} className="h-10">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">{t("No goal")}</SelectItem>
                            {goalList
                              .filter((x) => !x.doneAt || x.id === d.goalId)
                              .map((x) => (
                                <SelectItem key={x.id} value={x.id}>
                                  {x.title}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </Prop>
                    )}

                    <Prop icon={Layers} label={t("Category")}>
                      <div className="flex flex-wrap gap-1.5">
                        {CATEGORIES.map((c) => (
                          <Pill key={c.id} on={d.category === c.id} color={c.color} onClick={() => set("category", c.id)}>
                            {t(c.label)}
                          </Pill>
                        ))}
                      </div>
                    </Prop>

                    <Prop icon={Hash} label={t("Tags")} top>
                      <div className="flex flex-wrap gap-1.5 py-0.5">
                        {[...new Set([...tagOptions, ...d.tags])].map((tag) => {
                          const on = d.tags.includes(tag);
                          const color = tagsStore?.colorOf(tag);
                          return (
                            <Pill
                              key={tag}
                              on={on}
                              color={color ? TAG_COLORS[color] : undefined}
                              onClick={() => set("tags", on ? d.tags.filter((x) => x !== tag) : [...d.tags, tag].slice(0, 20))}
                            >
                              {tagLabel(tag, t)}
                            </Pill>
                          );
                        })}
                        <NewTagInput
                          onAdd={(name) => {
                            if (!d.tags.includes(name)) set("tags", [...d.tags, name].slice(0, 20));
                            void tagsStore?.addTag(name);
                          }}
                        />
                      </div>
                    </Prop>

                    {archive && (
                      <Prop icon={Pin} label={t("Pin")}>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={!!d.pinned}
                          onClick={() => set("pinned", !d.pinned)}
                          className="inline-flex items-center gap-2.5 text-sm font-medium"
                        >
                          <span className={cn("relative h-6 w-10 rounded-full transition-colors", d.pinned ? "bg-brand" : "bg-line")}>
                            <span className={cn("absolute top-0.5 size-5 rounded-full bg-surface shadow transition-all", d.pinned ? "left-[18px]" : "left-0.5")} />
                          </span>
                          {t("Keep at the top of the archive")}
                        </button>
                      </Prop>
                    )}

                    {archive && (
                      <Prop icon={ImageIcon} label={t("Photo")} top>
                        <PhotoField
                          compact
                          value={d.imagePath}
                          onChange={(p) => set("imagePath", p)}
                          onUploaded={(p) => uploads.current.push(p)}
                        />
                      </Prop>
                    )}
                  </div>

                  {/* checklist */}
                  {isTask && (
                    <section className="mt-5">
                      <h3 className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                        <CheckSquare className="size-3.5" /> {t("Checklist")}
                      </h3>
                      <Checklist items={d.subtasks} onChange={(v) => set("subtasks", v)} t={t} />
                    </section>
                  )}

                  {/* repeating task: which copies to change */}
                  {d.id && d.seriesId && (
                    <div className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-panel/60 p-3">
                      <span className="text-sm font-semibold">{t("Apply changes to")}</span>
                      <div className="ml-auto inline-flex rounded-full border border-line bg-surface p-0.5" role="radiogroup">
                        {(["one", "following"] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            role="radio"
                            aria-checked={scope === s}
                            onClick={() => setScope(s)}
                            className={cn(
                              "h-8 rounded-full px-3 text-xs font-semibold transition-colors",
                              scope === s ? "bg-brand text-on-brand" : "text-muted hover:text-ink",
                            )}
                          >
                            {s === "one" ? t("This task only") : t("This and later repeats")}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {error && (
                    <p role="alert" className="mt-4 rounded-xl bg-[color-mix(in_oklab,var(--ev-health)_10%,transparent)] px-3 py-2 text-sm font-medium text-[var(--ev-health-ink)]">
                      {error}
                    </p>
                  )}
                </div>

                {/* footer */}
                <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                  {onDelete && !askDelete && (
                    <button
                      type="button"
                      onClick={() => (d.seriesId ? setAskDelete(true) : onDelete("one"))}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--ev-health-ink)] transition-colors hover:bg-[color-mix(in_oklab,var(--ev-health)_10%,transparent)]"
                    >
                      <Trash2 className="size-4" /> {t("Delete")}
                    </button>
                  )}
                  {onDelete && askDelete && (
                    <div className="flex flex-wrap items-center gap-1.5 animate-in fade-in">
                      <button
                        type="button"
                        onClick={() => onDelete("one")}
                        className="h-9 rounded-full bg-[var(--ev-health-solid)] px-3 text-xs font-semibold text-white"
                      >
                        {t("Delete this one")}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete("following")}
                        className="h-9 rounded-full border border-[var(--ev-health)] px-3 text-xs font-semibold text-[var(--ev-health-ink)]"
                      >
                        {t("This and later repeats")}
                      </button>
                      <button type="button" onClick={() => setAskDelete(false)} className="h-9 px-2 text-xs font-semibold text-muted hover:text-ink">
                        {t("Cancel")}
                      </button>
                    </div>
                  )}
                  <div className="ml-auto flex items-center gap-2">
                    {isTask && (
                      <button
                        type="button"
                        aria-pressed={d.done}
                        onClick={() => set("done", !d.done)}
                        className={cn(
                          "inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors sm:px-3.5",
                          d.done ? "border-transparent bg-[var(--ev-personal-solid)] text-white" : "border-line text-muted hover:text-ink",
                        )}
                      >
                        <Check className="size-4" strokeWidth={2.5} />
                        <span className="hidden sm:inline">{d.done ? t("Done") : t("Mark done")}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={close}
                      className="inline-flex h-10 items-center rounded-full border border-line px-4 text-sm font-semibold transition-colors hover:bg-panel"
                    >
                      {t("Cancel")}
                    </button>
                    <button
                      type="submit"
                      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong"
                    >
                      {d.id ? t("Save") : repeatCount > 1 ? t("Create {n} tasks", { n: repeatCount }) : t("Create")}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Short date for summaries, e.g. "Fri, Dec 5". */
export function shortDate(key: DateKey, locale: string) {
  return fromKey(key).toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric" });
}
