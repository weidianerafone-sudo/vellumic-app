"use client";

/**
 * Small, clickable previews of each page for the Guide.
 * They are fake (nothing is saved) but behave like the real thing.
 * `step` is the step the reader is on; the matching part of the preview is highlighted.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FlaskConical,
  House,
  ImagePlus,
  LayoutGrid,
  List,
  Moon,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

export type DemoProps = { step: number; go: (i: number) => void };

/** A part of the preview that lights up when its step is active. */
function Spot({ i, step, className, children }: { i: number; step: number; className?: string; children: ReactNode }) {
  const on = i === step;
  return (
    <div
      data-spot={on ? "on" : undefined}
      className={cn(
        "relative rounded-xl transition-all duration-300",
        on ? "z-10 bg-surface ring-2 ring-brand ring-offset-2 ring-offset-canvas" : "opacity-55 has-[[data-spot=on]]:opacity-100",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** One-letter weekday names, Monday first, in the reader's language. */
const weekLetters = (locale: string) => Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 7 + i).toLocaleDateString(locale, { weekday: "narrow" }));

/** Types `text` one letter at a time while `run` is true. */
function useTyping(text: string, run: boolean, speed = 45) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    const id = setInterval(() => setN((x) => (x >= text.length ? x : x + 1)), speed);
    return () => clearInterval(id);
  }, [run, text, speed]);
  return text.slice(0, n);
}

const chip = "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors";

// ---------------------------------------------------------------- Today

export function TodayDemo({ step, go }: DemoProps) {
  const { t, locale } = useT();
  const [done, setDone] = useState<Set<number>>(new Set([0]));
  const [late, setLate] = useState(false);
  const [day, setDay] = useState(3);
  const [secs, setSecs] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSecs((s) => Math.max(0, s - 7)), 100);
    return () => clearInterval(id);
  }, [running]);
  const tasks = [t("Morning run"), t("Team call"), t("Buy groceries")];
  const toggle = (i: number) => {
    go(1);
    setDone((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  };
  const days = weekLetters(locale);
  const pct = 1 - secs / (25 * 60);

  return (
    <div className="space-y-2.5">
      <Spot i={0} step={step} className="flex items-center gap-2 p-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] text-muted">{t("Good morning")}</p>
          <p className="truncate text-sm font-extrabold">{t("Hello, {name}", { name: "Sam" })} 👋</p>
        </div>
        <span className={cn(chip, "border border-line")}>
          <CalendarDays className="size-3" />
          {t("Calendar")}
        </span>
        <span className={cn(chip, "bg-brand text-on-brand")}>{t("Write journal")}</span>
      </Spot>

      <Spot i={1} step={step} className="space-y-1 p-2.5">
        <p className="text-[11px] font-bold">{t("Today's sheet")}</p>
        {tasks.map((task, i) => (
          <button key={task} type="button" onClick={() => toggle(i)} className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left text-xs hover:bg-panel">
            <span className={cn("grid size-4 place-items-center rounded-full border transition-all", done.has(i) ? "scale-110 border-transparent bg-brand text-on-brand" : "border-line")}>
              {done.has(i) && <Check className="size-2.5" strokeWidth={3} />}
            </span>
            <span className={cn("flex-1 transition-colors", done.has(i) && "text-muted line-through")}>{task}</span>
            <span className="text-[10px] text-muted">{["07:00", "10:30", "18:00"][i]}</span>
          </button>
        ))}
      </Spot>

      <div className="grid grid-cols-2 gap-2.5">
        <Spot i={2} step={step} className="p-2.5">
          <p className="text-[11px] font-bold text-[var(--ev-health-ink)]">{t("Overdue ({n})", { n: late ? 0 : 1 })}</p>
          {late ? (
            <p className="mt-1 text-[11px] text-muted motion-safe:animate-in motion-safe:fade-in">{t("All clear 🎉")}</p>
          ) : (
            <button type="button" onClick={() => (setLate(true), go(2))} className="mt-1 flex w-full items-center gap-1.5 text-left text-[11px]">
              <span className="size-3.5 shrink-0 rounded-full border border-[var(--ev-health)]" />
              <span className="truncate">{t("Send invoice")}</span>
            </button>
          )}
        </Spot>
        <Spot i={4} step={step} className="flex items-center gap-2 p-2.5">
          <button type="button" onClick={() => (setRunning((r) => !r), go(4))} aria-label={t("Focus timer")} className="relative grid size-11 shrink-0 place-items-center">
            <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
              <circle cx="18" cy="18" r="15" fill="none" stroke="var(--line)" strokeWidth="3" />
              <circle cx="18" cy="18" r="15" fill="none" stroke="var(--brand)" strokeWidth="3" strokeDasharray={`${pct * 94.2} 94.2`} strokeLinecap="round" />
            </svg>
            <span className="text-[9px] font-bold tabular-nums">
              {String(Math.floor(secs / 60)).padStart(2, "0")}:{String(secs % 60).padStart(2, "0")}
            </span>
          </button>
          <span className="text-[11px] font-semibold leading-tight">{running ? t("Focusing…") : t("Tap to focus")}</span>
        </Spot>
      </div>

      <Spot i={3} step={step} className="flex items-center gap-1 p-2">
        {days.map((d, i) => (
          <button
            key={i}
            type="button"
            onClick={() => (setDay(i), go(3))}
            className={cn("flex-1 rounded-lg py-1 text-center text-[10px] font-bold transition-colors", day === i ? "bg-brand text-on-brand" : "hover:bg-panel", i === 3 && day !== 3 && "text-brand")}
          >
            {d}
          </button>
        ))}
        {day !== 3 && (
          <button type="button" onClick={() => setDay(3)} className={cn(chip, "ml-1 shrink-0 border border-line motion-safe:animate-in motion-safe:zoom-in")}>
            {t("Today")}
          </button>
        )}
      </Spot>
    </div>
  );
}

// ---------------------------------------------------------------- Calendar

type Chip = { id: number; day: number; title: string; color: string };

export function CalendarDemo({ step, go }: DemoProps) {
  const { t } = useT();
  const views = ["Month", "Week", "Day", "List"] as const;
  const [view, setView] = useState<(typeof views)[number]>("Month");
  const [chips, setChips] = useState<Chip[]>([
    { id: 1, day: 2, title: t("Gym"), color: "var(--ev-health)" },
    { id: 2, day: 9, title: t("Report"), color: "var(--ev-work)" },
  ]);
  const [picked, setPicked] = useState<number | null>(null);
  const [repeat, setRepeat] = useState(0);
  const nextId = useRef(3);

  function add() {
    go(1);
    setChips((c) => [...c, { id: nextId.current++, day: 4, title: t("New task"), color: "var(--ev-personal)" }]);
  }
  function moveTo(day: number) {
    if (picked === null) return;
    go(4);
    setChips((c) => c.map((x) => (x.id === picked ? { ...x, day } : x)));
    setPicked(null);
  }
  const repeats = [t("Once"), t("Every day"), t("Every week")];
  const ghosts = repeat === 1 ? [5, 6, 7] : repeat === 2 ? [11] : [];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <Spot i={0} step={step} className="flex flex-1 gap-0.5 p-1">
          {views.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => (setView(v), go(0))}
              className={cn("flex-1 rounded-lg py-1 text-[10px] font-bold transition-colors", view === v ? "bg-brand text-on-brand" : "text-muted hover:text-ink")}
            >
              {t(v)}
            </button>
          ))}
        </Spot>
        <Spot i={1} step={step}>
          <button type="button" onClick={add} className={cn(chip, "h-8 bg-brand text-on-brand")}>
            <Plus className="size-3" />
            {t("New")}
          </button>
        </Spot>
      </div>

      <Spot i={4} step={step} className="p-1.5">
        {view === "List" ? (
          <ul className="space-y-1 p-1 motion-safe:animate-in motion-safe:fade-in">
            {[...chips].sort((a, b) => a.day - b.day).map((c) => (
              <li key={c.id} className="flex items-center gap-2 rounded-lg bg-panel px-2 py-1.5 text-[11px]">
                <span className="size-2 rounded-full" style={{ background: c.color }} />
                <span className="flex-1 font-semibold">{c.title}</span>
                <span className="text-muted">{t("Dec {n}", { n: c.day + 1 })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div
            key={view}
            className={cn("grid gap-1 motion-safe:animate-in motion-safe:fade-in", view === "Day" ? "grid-cols-1" : "grid-cols-7")}
          >
            {Array.from({ length: view === "Month" ? 14 : view === "Week" ? 7 : 1 }, (_, i) => (view === "Day" ? 4 : i)).map((d) => (
              <div
                key={d}
                onClick={() => moveTo(d)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => moveTo(d)}
                className={cn(
                  "flex flex-col gap-0.5 rounded-lg border border-line p-1 transition-colors",
                  view === "Month" ? "min-h-12" : "min-h-20",
                  picked !== null && "cursor-pointer border-dashed border-brand/60 hover:bg-brand-soft",
                  d === 4 && "bg-panel",
                )}
              >
                <span className={cn("text-[9px] font-bold", d === 4 ? "text-brand" : "text-muted")}>{d + 1}</span>
                {chips
                  .filter((c) => c.day === d)
                  .map((c) => (
                    <span
                      key={c.id}
                      draggable
                      onDragStart={() => setPicked(c.id)}
                      onClick={(e) => (e.stopPropagation(), setPicked(picked === c.id ? null : c.id), go(4))}
                      className={cn(
                        "cursor-grab truncate rounded px-1 py-0.5 text-[9px] font-semibold text-white transition-transform motion-safe:animate-in motion-safe:zoom-in",
                        picked === c.id && "scale-110 shadow-lg ring-2 ring-white",
                      )}
                      style={{ background: c.color }}
                    >
                      {c.title}
                    </span>
                  ))}
                {ghosts.includes(d) && (
                  <span className="truncate rounded border border-dashed border-[var(--ev-personal)] px-1 py-0.5 text-[9px] text-muted motion-safe:animate-in motion-safe:fade-in">
                    ↻ {t("New task")}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
        {picked !== null && <p className="mt-1 text-center text-[10px] font-semibold text-brand">{t("Now tap another day")}</p>}
      </Spot>

      <div className="grid grid-cols-2 gap-2.5">
        <Spot i={2} step={step} className="space-y-1 p-2">
          <p className="truncate text-[11px] font-bold">{t("New task")}</p>
          <div className="flex flex-wrap gap-1">
            {["⏰ 09:00", "🏷 " + t("Important"), "☑ 2/3"].map((x) => (
              <span key={x} className="rounded-full bg-panel px-1.5 py-0.5 text-[9px]">
                {x}
              </span>
            ))}
          </div>
        </Spot>
        <Spot i={3} step={step} className="space-y-1 p-2">
          <p className="text-[10px] font-bold text-muted">{t("Repeat")}</p>
          <div className="flex flex-wrap gap-1">
            {repeats.map((r, i) => (
              <button
                key={r}
                type="button"
                onClick={() => (setRepeat(i), go(3))}
                className={cn("rounded-full px-1.5 py-0.5 text-[9px] font-semibold", repeat === i ? "bg-brand text-on-brand" : "bg-panel")}
              >
                {r}
              </button>
            ))}
          </div>
        </Spot>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Journal

const FACES = ["😞", "😕", "😐", "🙂", "😄"];

export function JournalDemo({ step, go }: DemoProps) {
  const { t, locale } = useT();
  const [mood, setMood] = useState<number | null>(null);
  const [write, setWrite] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [date, setDate] = useState(0);
  const text = t("Long walk after dinner. Finally finished the project and felt proud.");
  const typed = useTyping(text, write || step >= 1);
  const saved = typed.length > 0;
  const label = new Date(2026, 11, 7 + date).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });

  return (
    <div className="space-y-2.5">
      <Spot i={4} step={step} className="flex items-center justify-between p-1.5">
        <button type="button" aria-label={t("Previous day")} onClick={() => (setDate((d) => d - 1), go(4))} className="grid size-7 place-items-center rounded-full hover:bg-panel">
          <ChevronLeft className="size-4" />
        </button>
        <span key={date} className="text-xs font-bold motion-safe:animate-in motion-safe:fade-in">{label}</span>
        <button type="button" aria-label={t("Next day")} onClick={() => (setDate((d) => d + 1), go(4))} className="grid size-7 place-items-center rounded-full hover:bg-panel">
          <ChevronRight className="size-4" />
        </button>
      </Spot>
      <Spot i={0} step={step} className="p-2.5">
        <p className="text-[11px] font-bold">{t("How did today feel?")}</p>
        <div className="mt-1.5 flex justify-between">
          {FACES.map((f, i) => (
            <button
              key={f}
              type="button"
              onClick={() => (setMood(i), go(0))}
              className={cn("grid size-9 place-items-center rounded-full text-xl transition-all duration-300", mood === i ? "scale-125 bg-brand-soft" : "hover:scale-110", mood !== null && mood !== i && "opacity-40 grayscale")}
            >
              {f}
            </button>
          ))}
        </div>
      </Spot>
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2.5">
        <Spot i={1} step={step} className="min-h-24 p-2.5">
          <button type="button" onClick={() => (setWrite(true), go(1))} className="h-full w-full text-left text-[11px] leading-relaxed">
            {typed ? (
              <>
                {typed}
                {typed.length < text.length && <span className="ml-px inline-block h-3 w-px animate-pulse bg-ink align-middle" />}
              </>
            ) : (
              <span className="text-muted">{t("Tap to start writing…")}</span>
            )}
          </button>
        </Spot>
        <Spot i={2} step={step} className="overflow-hidden">
          <button type="button" onClick={() => (setPhoto((p) => !p), go(2))} className="grid h-full min-h-24 w-full place-items-center">
            {photo ? (
              <span className="grid h-full w-full place-items-center bg-gradient-to-br from-amber-300 via-rose-400 to-indigo-500 text-2xl motion-safe:animate-in motion-safe:zoom-in">🌅</span>
            ) : (
              <span className="flex flex-col items-center gap-1 text-[10px] text-muted">
                <ImagePlus className="size-5" />
                {t("Photo")}
              </span>
            )}
          </button>
        </Spot>
      </div>
      <Spot i={3} step={step} className="flex items-center justify-end gap-1.5 p-1.5 text-[11px]">
        {saved ? (
          <span key="s" className="flex items-center gap-1 font-semibold text-[var(--ev-study-ink)] motion-safe:animate-in motion-safe:fade-in">
            <Check className="size-3.5" />
            {typed.length < text.length ? t("Saving…") : t("Saved")}
          </span>
        ) : (
          <span className="text-muted">{t("Saves by itself")}</span>
        )}
      </Spot>
    </div>
  );
}

// ---------------------------------------------------------------- Archive

type Item = { id: number; kind: "moment" | "project" | "finding"; title: string; pinned?: boolean };
const KIND_EMOJI = { moment: "✨", project: "🏆", finding: "💡" };

export function ArchiveDemo({ step, go }: DemoProps) {
  const { t } = useT();
  const [items, setItems] = useState<Item[]>([
    { id: 1, kind: "moment", title: t("Beach day") },
    { id: 2, kind: "project", title: t("Portfolio site") },
    { id: 3, kind: "finding", title: t("Mornings work best") },
  ]);
  const [filter, setFilter] = useState<"all" | Item["kind"]>("all");
  const [grid, setGrid] = useState(true);
  const [asked, setAsked] = useState(false);
  const q = useTyping(t("When did I finish my portfolio?"), asked || step === 4, 35);
  const nextId = useRef(4);
  const shown = items.filter((x) => filter === "all" || x.kind === filter).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));

  return (
    <div className="space-y-2.5">
      <div className="flex gap-2">
        <Spot i={0} step={step}>
          <button
            type="button"
            onClick={() => {
              go(0);
              setItems((l) => [...l, { id: nextId.current++, kind: "moment", title: t("New moment") }]);
            }}
            className={cn(chip, "h-8 bg-brand text-on-brand")}
          >
            <Plus className="size-3" />
            {t("New item")}
          </button>
        </Spot>
        <Spot i={2} step={step} className="flex flex-1 items-center gap-0.5 p-1">
          {(["all", "moment", "project", "finding"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => (setFilter(k), go(2))}
              className={cn("flex-1 rounded-lg py-1 text-[10px] font-bold", filter === k ? "bg-panel text-ink" : "text-muted")}
            >
              {k === "all" ? t("All") : KIND_EMOJI[k]}
            </button>
          ))}
          <button type="button" aria-label={t("View")} onClick={() => (setGrid((g) => !g), go(2))} className="grid size-6 place-items-center rounded-lg text-muted hover:text-ink">
            {grid ? <List className="size-3.5" /> : <LayoutGrid className="size-3.5" />}
          </button>
        </Spot>
      </div>
      <Spot i={step === 3 ? 3 : 1} step={step} className={cn("gap-1.5 p-1.5", grid ? "grid grid-cols-3" : "flex flex-col")}>
        {shown.map((x) => (
          <div key={x.id} className={cn("relative rounded-lg border border-line bg-panel/60 p-2 motion-safe:animate-in motion-safe:zoom-in", !grid && "flex items-center gap-2")}>
            <span className="text-lg">{KIND_EMOJI[x.kind]}</span>
            <p className="truncate text-[10px] font-semibold">{x.title}</p>
            <button
              type="button"
              aria-label={t("Pin to top")}
              onClick={() => (setItems((l) => l.map((y) => (y.id === x.id ? { ...y, pinned: !y.pinned } : y))), go(3))}
              className={cn("absolute right-1 top-1 grid size-5 place-items-center rounded-full", x.pinned ? "bg-brand text-on-brand" : "text-muted hover:bg-surface")}
            >
              <Pin className="size-2.5" />
            </button>
          </div>
        ))}
      </Spot>
      <Spot i={4} step={step} className="space-y-1.5 p-2">
        <button type="button" onClick={() => (setAsked(true), go(4))} className="flex w-full items-center gap-1.5 rounded-full border border-line px-2.5 py-1.5 text-left text-[10px]">
          <Sparkles className="size-3 text-brand" />
          <span className={cn("flex-1 truncate", !q && "text-muted")}>{q || t("Ask your archive…")}</span>
        </button>
        {q.length > 20 && (
          <p className="rounded-lg bg-brand-soft px-2 py-1.5 text-[10px] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1">
            {t("You finished “Portfolio site” on Nov 20.")}
          </p>
        )}
      </Spot>
    </div>
  );
}

// ---------------------------------------------------------------- Insights

const BARS: Record<number, number[]> = {
  7: [40, 65, 30, 80, 55, 90, 60],
  30: [55, 70, 45, 60, 85, 50, 75],
  90: [60, 50, 70, 65, 55, 80, 70],
};

export function InsightsDemo({ step, go }: DemoProps) {
  const { t, locale } = useT();
  const letters = weekLetters(locale);
  const [range, setRange] = useState(7);
  const [review, setReview] = useState<"idle" | "loading" | "done">("idle");
  useEffect(() => {
    if (review !== "loading") return;
    const id = setTimeout(() => setReview("done"), 1100);
    return () => clearTimeout(id);
  }, [review]);
  const nums = range === 7 ? ["12", "78%", "🙂 3.9", "5"] : range === 30 ? ["48", "71%", "🙂 3.6", "19"] : ["131", "69%", "😐 3.4", "52"];
  const deltas = ["+3", "+6", "+0.3", "+1"];

  return (
    <div className="space-y-2.5">
      <Spot i={0} step={step} className="flex gap-0.5 p-1">
        {[7, 30, 90].map((r) => (
          <button key={r} type="button" onClick={() => (setRange(r), go(0))} className={cn("flex-1 rounded-lg py-1 text-[10px] font-bold", range === r ? "bg-brand text-on-brand" : "text-muted")}>
            {t("{n} days", { n: r })}
          </button>
        ))}
      </Spot>
      <Spot i={1} step={step} className="grid grid-cols-4 gap-1 p-1.5">
        {[t("Done"), t("Rate"), t("Mood"), t("Journal")].map((label, i) => (
          <div key={label} className="rounded-lg bg-panel/70 p-1.5">
            <p className="truncate text-[8px] font-bold uppercase text-muted">{label}</p>
            <p key={nums[i]} className="text-xs font-extrabold motion-safe:animate-in motion-safe:fade-in">{nums[i]}</p>
            <p className="text-[8px] font-bold text-[var(--ev-study-ink)]">↑ {deltas[i]}</p>
          </div>
        ))}
      </Spot>
      <Spot i={2} step={step} className="flex h-24 items-end gap-1.5 p-2">
        {BARS[range].map((h, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <div className="w-full rounded-t-md bg-brand transition-all duration-700 ease-out" style={{ height: `${h * 0.6}px` }} />
            <span className="text-[8px] text-muted">{letters[i]}</span>
          </div>
        ))}
      </Spot>
      <Spot i={3} step={step} className="p-2">
        {review === "done" ? (
          <ul className="space-y-1 text-[10px] motion-safe:animate-in motion-safe:fade-in">
            <li>✨ {t("Your best week this month: 12 tasks done.")}</li>
            <li>🙂 {t("Mood went up on days you exercised.")}</li>
            <li>🎯 {t("Next focus: keep evenings lighter.")}</li>
          </ul>
        ) : (
          <button type="button" onClick={() => (setReview("loading"), go(3))} className={cn(chip, "w-full justify-center bg-brand text-on-brand")}>
            {review === "loading" ? <RefreshCw className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
            {review === "loading" ? t("Reading your week…") : t("Generate review")}
          </button>
        )}
      </Spot>
    </div>
  );
}

// ---------------------------------------------------------------- Life Lab

export function LabDemo({ step, go }: DemoProps) {
  const { t } = useT();
  const [started, setStarted] = useState(false);
  const [len, setLen] = useState(14);
  const [metric, setMetric] = useState(0);
  const [ticks, setTicks] = useState<Set<number>>(new Set());
  const result = ticks.size >= 4;
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setFilled(true), 150);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className="space-y-2.5">
      <Spot i={0} step={step} className="space-y-1.5 p-2.5">
        <p className="text-[11px] font-semibold leading-snug">💡 {t("On days with more than {n} tasks, your mood tends to be lower.", { n: 6 })}</p>
        {[
          [t("More than {n} tasks", { n: 6 }), 52, "😕 2.6"],
          [t("{n} or fewer", { n: 6 }), 78, "🙂 3.9"],
        ].map(([label, w, v], i) => (
          <div key={i} className="text-[9px]">
            <div className="flex justify-between text-muted">
              <span>{label}</span>
              <span className="font-bold text-ink">{v}</span>
            </div>
            <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-panel">
              <div className={cn("h-full rounded-full transition-all duration-1000", i ? "bg-muted/60" : "bg-brand")} style={{ width: filled ? `${w}%` : 0 }} />
            </div>
          </div>
        ))}
        <Spot i={1} step={step} className="inline-block">
          <button type="button" onClick={() => (setStarted(true), go(2))} className={cn(chip, "bg-brand text-on-brand")}>
            <FlaskConical className="size-3" />
            {t("Make it an experiment")}
          </button>
        </Spot>
      </Spot>
      <Spot i={2} step={step} className={cn("space-y-1.5 p-2", !started && step !== 2 && "pointer-events-none")}>
        <div className="flex gap-1">
          {[7, 14, 21].map((n) => (
            <button key={n} type="button" onClick={() => (setLen(n), setStarted(true), go(2))} className={cn("flex-1 rounded-lg py-1 text-[10px] font-bold", len === n ? "bg-brand text-on-brand" : "bg-panel")}>
              {t("{n} days", { n })}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          {[t("Mood"), t("Tasks done"), t("Journaling")].map((m, i) => (
            <button key={m} type="button" onClick={() => (setMetric(i), go(2))} className={cn("flex-1 truncate rounded-lg py-1 text-[10px] font-bold", metric === i ? "bg-ink text-surface" : "bg-panel")}>
              {m}
            </button>
          ))}
        </div>
      </Spot>
      <Spot i={3} step={step} className="p-2">
        <p className="mb-1.5 text-[10px] font-bold">
          {t("Walk 20 minutes")} · {t("done {n} times", { n: ticks.size })}
        </p>
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: len }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={t("Day {n}", { n: i + 1 })}
              onClick={() => {
                go(3);
                setTicks((s) => {
                  const n = new Set(s);
                  if (n.has(i)) n.delete(i);
                  else n.add(i);
                  return n;
                });
              }}
              className={cn("grid size-5 place-items-center rounded-md text-[8px] font-bold transition-all", ticks.has(i) ? "scale-110 bg-brand text-on-brand" : "bg-panel text-muted hover:bg-line")}
            >
              {ticks.has(i) ? <Check className="size-3" strokeWidth={3} /> : i + 1}
            </button>
          ))}
        </div>
      </Spot>
      <Spot i={4} step={step} className="flex items-center gap-2 p-2">
        {result ? (
          <>
            <span className="rounded-full bg-[var(--ev-study-solid)] px-2 py-0.5 text-[10px] font-bold text-white motion-safe:animate-in motion-safe:zoom-in">{t("Seems to help")}</span>
            <span className="text-[10px] text-muted">{t("{d} mood points vs {what}", { d: "+0.8", what: t("Days you skipped").toLowerCase() })}</span>
          </>
        ) : (
          <span className="text-[10px] text-muted">{t("Tick a few days to see a result")}</span>
        )}
      </Spot>
    </div>
  );
}

// ---------------------------------------------------------------- Reminders

export function RemindersDemo({ step, go }: DemoProps) {
  const { t } = useT();
  type Row = { id: number; title: string; when: "overdue" | "today" | "tomorrow" | "week"; done: boolean };
  const [rows, setRows] = useState<Row[]>([
    { id: 1, title: t("Pay rent"), when: "overdue", done: false },
    { id: 2, title: t("Call mom"), when: "today", done: false },
    { id: 3, title: t("Dentist"), when: "week", done: false },
  ]);
  const [text, setText] = useState("");
  const [toggles, setToggles] = useState([true, false]);
  const [ping, setPing] = useState(0);
  const nextId = useRef(4);
  useEffect(() => {
    if (!ping) return;
    const id = setTimeout(() => setPing(0), 2600);
    return () => clearTimeout(id);
  }, [ping]);
  const groups = [
    ["overdue", t("Overdue"), "text-[var(--ev-health-ink)]"],
    ["today", t("Today"), ""],
    ["tomorrow", t("Tomorrow"), ""],
    ["week", t("Next 7 days"), "text-muted"],
  ] as const;

  return (
    <div className="relative space-y-2.5">
      {ping > 0 && (
        <div className="absolute inset-x-2 -top-1 z-30 flex items-center gap-2 rounded-xl border border-line bg-surface p-2 shadow-xl motion-safe:animate-in motion-safe:slide-in-from-top-4 motion-safe:fade-in">
          <span className="grid size-7 place-items-center rounded-lg bg-brand text-on-brand">
            <Bell className="size-3.5" />
          </span>
          <div className="min-w-0 text-[10px]">
            <p className="font-bold">Vellumic</p>
            <p className="truncate text-muted">{t("This is how your reminders will look.")}</p>
          </div>
        </div>
      )}
      <Spot i={0} step={step}>
        <form
          className="flex gap-1.5 p-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            go(0);
            const title = text.trim() || t("Water the plants");
            setRows((r) => [...r, { id: nextId.current++, title, when: "today", done: false }]);
            setText("");
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Remind me to…")} className="h-8 min-w-0 flex-1 rounded-full border border-line bg-surface px-3 text-base outline-none focus:border-brand sm:text-[11px]" />
          <button type="submit" className={cn(chip, "h-8 bg-brand text-on-brand")}>
            {t("Add")}
          </button>
        </form>
      </Spot>
      <Spot i={step === 2 ? 2 : 1} step={step} className="space-y-1.5 p-2">
        {groups.map(([key, label, cls]) => {
          const list = rows.filter((r) => r.when === key);
          if (!list.length) return null;
          return (
            <div key={key}>
              <p className={cn("text-[9px] font-bold uppercase tracking-wider", cls)}>{label}</p>
              {list.map((r) => (
                <div key={r.id} className="flex items-center gap-1.5 py-0.5 text-[11px] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-2">
                  <button
                    type="button"
                    aria-label={t("Mark as done")}
                    onClick={() => (setRows((l) => l.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x))), go(1))}
                    className={cn("grid size-4 place-items-center rounded-full border", r.done ? "border-transparent bg-brand text-on-brand" : "border-line")}
                  >
                    {r.done && <Check className="size-2.5" strokeWidth={3} />}
                  </button>
                  <span className={cn("flex-1 truncate", r.done && "text-muted line-through")}>{r.title}</span>
                  {r.when !== "tomorrow" && r.when !== "week" && (
                    <button
                      type="button"
                      onClick={() => (setRows((l) => l.map((x) => (x.id === r.id ? { ...x, when: "tomorrow" } : x))), go(2))}
                      className="rounded-full bg-panel px-1.5 py-0.5 text-[9px] font-semibold hover:bg-line"
                    >
                      {t("Tomorrow")} →
                    </button>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </Spot>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2.5">
        <Spot i={3} step={step} className="space-y-1 p-2">
          {[t("Before timed tasks"), t("Daily journal nudge")].map((label, i) => (
            <label key={label} className="flex cursor-pointer items-center justify-between gap-2 text-[10px]">
              <span className="truncate">{label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={toggles[i]}
                onClick={() => (setToggles((s) => s.map((v, j) => (j === i ? !v : v))), go(3))}
                className={cn("relative h-4 w-7 shrink-0 rounded-full transition-colors", toggles[i] ? "bg-brand" : "bg-line")}
              >
                <span className={cn("absolute top-0.5 size-3 rounded-full bg-surface transition-all", toggles[i] ? "left-3.5" : "left-0.5")} />
              </button>
            </label>
          ))}
        </Spot>
        <Spot i={4} step={step} className="grid place-items-center p-2">
          <button type="button" onClick={() => (setPing((p) => p + 1), go(4))} className={cn(chip, "h-auto flex-col py-1.5 text-center")}>
            <Bell className="size-4 text-brand" />
            {t("Test")}
          </button>
        </Spot>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Search

export function SearchDemo({ step, go }: DemoProps) {
  const { t } = useT();
  const [q, setQ] = useState("");
  const [kbd, setKbd] = useState(false);
  const [ai, setAi] = useState(false);
  const auto = useTyping("run", step === 1 && !q, 180);
  const query = q || auto;
  const all = [
    { icon: "✅", title: t("Morning run"), kind: t("Task") },
    { icon: "📝", title: t("Ran 5 km, felt great"), kind: t("Journal") },
    { icon: "🏆", title: t("First half marathon"), kind: t("Archive") },
    { icon: "📋", title: t("Weekly report"), kind: t("Daily log") },
  ];
  const results = query ? all.filter((r) => r.title.toLowerCase().includes(query.toLowerCase()) || "run ran marathon".includes(query.toLowerCase())) : all;

  return (
    <div className="space-y-2.5">
      <Spot i={0} step={step} className="flex items-center justify-center gap-1.5 p-2 text-[10px] text-muted">
        <button type="button" onClick={() => (setKbd(true), setTimeout(() => setKbd(false), 300), go(0))} className="flex items-center gap-1">
          {["Ctrl", "K"].map((k) => (
            <kbd key={k} className={cn("rounded-md border border-line bg-panel px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink shadow-[0_2px_0_var(--line)] transition-transform", kbd && "translate-y-0.5 shadow-none")}>
              {k}
            </kbd>
          ))}
        </button>
        {t("opens Search anywhere")}
      </Spot>
      <Spot i={1} step={step} className="p-1.5">
        <label className="flex items-center gap-2 rounded-full border border-line px-3">
          <Search className="size-3.5 text-muted" />
          <input value={query} onChange={(e) => (setQ(e.target.value), go(1))} placeholder={t("Type a word…")} className="h-8 min-w-0 flex-1 bg-transparent text-base outline-none sm:text-[11px]" />
        </label>
      </Spot>
      <Spot i={2} step={step} className="space-y-1 p-1.5">
        {results.length ? (
          results.map((r) => (
            <button key={r.title} type="button" onClick={() => go(2)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[11px] hover:bg-panel motion-safe:animate-in motion-safe:fade-in">
              <span>{r.icon}</span>
              <span className="flex-1 truncate font-semibold">{r.title}</span>
              <span className="text-[9px] text-muted">{r.kind}</span>
            </button>
          ))
        ) : (
          <p className="px-2 py-2 text-[10px] text-muted">{t("No matches. Try another word, or ask AI.")}</p>
        )}
      </Spot>
      <Spot i={3} step={step} className="p-2">
        {ai ? (
          <p className="rounded-lg bg-brand-soft px-2 py-1.5 text-[10px] motion-safe:animate-in motion-safe:fade-in">✨ {t("You ran 6 times this month, most often in the morning.")}</p>
        ) : (
          <button type="button" onClick={() => (setAi(true), go(3))} className={cn(chip, "w-full justify-center border border-line")}>
            <Sparkles className="size-3 text-brand" />
            {t("Ask AI instead")}
          </button>
        )}
      </Spot>
    </div>
  );
}

// ---------------------------------------------------------------- Settings

export function SettingsDemo({ step, go }: DemoProps) {
  const { t } = useT();
  const [name, setName] = useState("Sam");
  const [dark, setDark] = useState(false);
  const [id, setId] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  const [installed, setInstalled] = useState(false);
  const [shake, setShake] = useState(false);

  return (
    <div className="space-y-2.5">
      <Spot i={0} step={step} className="flex items-center gap-2 p-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-on-brand">{(name[0] ?? "?").toUpperCase()}</span>
        <input value={name} maxLength={16} onChange={(e) => (setName(e.target.value), go(0))} aria-label={t("Name")} className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 text-base outline-none focus:border-brand sm:text-[11px]" />
      </Spot>
      <Spot i={1} step={step} className="flex items-center gap-2 p-2">
        <div className={cn("flex-1 rounded-lg border p-2 transition-colors duration-500", dark ? "border-zinc-700 bg-zinc-900 text-zinc-100" : "border-zinc-200 bg-white text-zinc-900")}>
          <p className="text-[11px] font-extrabold">{id ? `Halo, ${name || "…"} 👋` : `Hello, ${name || "…"} 👋`}</p>
          <p className="text-[9px] opacity-60">{id ? "Senin, 7 Desember" : "Monday, December 7"}</p>
        </div>
        <div className="flex flex-col gap-1">
          <button type="button" aria-label={t("Theme")} onClick={() => (setDark((d) => !d), go(1))} className="grid size-7 place-items-center rounded-lg bg-panel">
            {dark ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
          </button>
          <button type="button" aria-label={t("Language")} onClick={() => (setId((v) => !v), go(1))} className="grid size-7 place-items-center rounded-lg bg-panel text-[9px] font-bold">
            {id ? "ID" : "EN"}
          </button>
        </div>
      </Spot>
      <div className="grid grid-cols-2 gap-2.5">
        <Spot i={2} step={step} className="space-y-1 p-2">
          {["JSON", ".ics"].map((f) => (
            <button key={f} type="button" onClick={() => (setExported(f), go(2))} className="flex w-full items-center gap-1.5 rounded-lg bg-panel px-2 py-1 text-[10px] font-semibold">
              {exported === f ? <Check className="size-3 text-[var(--ev-study-ink)]" /> : <Download className="size-3" />}
              {f}
            </button>
          ))}
        </Spot>
        <Spot i={3} step={step} className="grid place-items-center p-2">
          <button type="button" onClick={() => (setInstalled(true), go(3))} className={cn(chip, installed ? "bg-[var(--ev-study-solid)] text-white" : "bg-brand text-on-brand")}>
            {installed ? <Check className="size-3" /> : <Download className="size-3" />}
            {installed ? t("Installed") : t("Install")}
          </button>
        </Spot>
      </div>
      <Spot i={4} step={step} className="p-2">
        <button
          type="button"
          onClick={() => {
            go(4);
            setShake(true);
            setTimeout(() => setShake(false), 500);
          }}
          className={cn("flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--ev-health)]/50 py-1.5 text-[10px] font-bold text-[var(--ev-health-ink)]", shake && "motion-safe:animate-[guide-shake_0.4s_ease-in-out]")}
        >
          <Trash2 className="size-3" />
          {t("Delete all my data")}
        </button>
        {shake && <p className="mt-1 text-center text-[9px] text-muted">{t("Just a preview, nothing was deleted 😉")}</p>}
      </Spot>
    </div>
  );
}

// ---------------------------------------------------------------- Phone

export function PhoneDemo({ step, go }: DemoProps) {
  const { t, locale } = useT();
  const [tab, setTab] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [month, setMonth] = useState(11);
  const [moved, setMoved] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (!refreshing) return;
    const id = setTimeout(() => setRefreshing(false), 1200);
    return () => clearTimeout(id);
  }, [refreshing]);
  const tabs = [
    [House, t("Today")],
    [CalendarDays, t("Calendar")],
    [BookOpen, t("Journal")],
    [LayoutGrid, t("Menu")],
  ] as const;
  const monthName = new Date(2026, month, 1).toLocaleDateString(locale, { month: "long" });

  return (
    <div className="mx-auto w-full max-w-[15rem]">
      <div className="relative overflow-hidden rounded-[2rem] border-4 border-ink/80 bg-surface shadow-xl">
        <div className="mx-auto mt-1.5 h-1.5 w-12 rounded-full bg-ink/70" />
        <div className="relative h-72 space-y-2 p-2.5">
          <Spot i={4} step={step} className="flex justify-center">
            <button type="button" onClick={() => (setRefreshing(true), go(4))} className="flex items-center gap-1 rounded-full bg-panel px-2 py-0.5 text-[9px] font-semibold">
              <RefreshCw className={cn("size-3", refreshing && "animate-spin")} />
              {refreshing ? t("Refreshing…") : t("Pull to refresh")}
            </button>
          </Spot>
          <Spot i={2} step={step} className="flex items-center justify-between p-1">
            <button type="button" aria-label={t("Previous month")} onClick={() => (setMonth((m) => m - 1), go(2))} className="grid size-6 place-items-center rounded-full hover:bg-panel">
              <ChevronLeft className="size-3.5" />
            </button>
            <span key={month} className="text-xs font-extrabold motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-3">
              👆 {monthName}
            </span>
            <button type="button" aria-label={t("Next month")} onClick={() => (setMonth((m) => m + 1), go(2))} className="grid size-6 place-items-center rounded-full hover:bg-panel">
              <ChevronRight className="size-3.5" />
            </button>
          </Spot>
          <Spot i={3} step={step} className="grid grid-cols-2 gap-1 p-1">
            {[0, 1].map((d) => (
              <div key={d} className="min-h-14 rounded-lg border border-line p-1">
                <span className="text-[8px] font-bold text-muted">{t("Day {n}", { n: d + 7 })}</span>
                {(moved ? d === 1 : d === 0) && (
                  <button
                    type="button"
                    onClick={() => (setMoved((m) => !m), go(3))}
                    className="mt-0.5 block w-full truncate rounded bg-[var(--ev-work-solid)] px-1 py-0.5 text-left text-[8px] font-semibold text-white shadow motion-safe:animate-in motion-safe:zoom-in"
                  >
                    ✋ {t("Team call")}
                  </button>
                )}
              </div>
            ))}
          </Spot>
          {sheet && (
            <div className="absolute inset-x-0 bottom-0 z-20 rounded-t-2xl border-t border-line bg-surface p-2.5 shadow-2xl motion-safe:animate-in motion-safe:slide-in-from-bottom-10">
              <button type="button" onClick={() => setSheet(false)} aria-label={t("Close")} className="mx-auto mb-1.5 block h-1 w-8 rounded-full bg-line" />
              <div className="grid grid-cols-3 gap-1">
                {["📖", "✅", "📝", "✨", "🏆", "💡"].map((e) => (
                  <span key={e} className="grid h-8 place-items-center rounded-lg bg-panel text-sm">
                    {e}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
        <Spot i={0} step={step} className="mx-1.5 mb-1.5 rounded-2xl">
          <div className="relative flex items-center rounded-2xl border border-line bg-surface px-1 py-1">
            {tabs.slice(0, 2).map(([Icon, label], i) => (
              <TabBtn key={label} Icon={Icon} label={label} on={tab === i} onClick={() => (setTab(i), go(0))} />
            ))}
            <Spot i={1} step={step} className="rounded-full">
              <button type="button" onClick={() => (setSheet((s) => !s), go(1))} aria-label={t("Create")} className={cn("-mt-4 grid size-9 place-items-center rounded-full bg-brand text-on-brand shadow-lg ring-2 ring-canvas transition-transform", sheet && "rotate-45")}>
                <Plus className="size-4" />
              </button>
            </Spot>
            {tabs.slice(2).map(([Icon, label], i) => (
              <TabBtn key={label} Icon={Icon} label={label} on={tab === i + 2} onClick={() => (setTab(i + 2), go(0))} />
            ))}
          </div>
        </Spot>
      </div>
    </div>
  );
}

function TabBtn({ Icon, label, on, onClick }: { Icon: typeof House; label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn("flex flex-1 flex-col items-center gap-0.5 text-[7px] font-semibold", on ? "text-ink" : "text-muted")}>
      <span className={cn("grid h-4 w-7 place-items-center rounded-full transition-colors", on && "bg-brand text-on-brand")}>
        <Icon className="size-2.5" />
      </span>
      <span className="max-w-full truncate">{label}</span>
    </button>
  );
}

export const DEMOS: Record<string, (p: DemoProps) => ReactNode> = {
  today: TodayDemo,
  calendar: CalendarDemo,
  journal: JournalDemo,
  archive: ArchiveDemo,
  insights: InsightsDemo,
  lab: LabDemo,
  reminders: RemindersDemo,
  search: SearchDemo,
  settings: SettingsDemo,
  phone: PhoneDemo,
};

