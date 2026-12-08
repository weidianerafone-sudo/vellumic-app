"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Hand,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useT, type T } from "@/lib/i18n";
import { FAQ, GUIDE, QUICK, type GuideSection } from "./guide-content";
import { DEMOS } from "./GuideDemos";

/** All the text of a section in the current language, for the search box. */
const sectionText = (s: GuideSection, t: T) => [s.title, s.what, ...s.when, ...s.steps, ...s.tips].map((x) => t(x)).join(" ").toLowerCase();

// ---------------------------------------------------------------- "explored" progress (this device only)

const SEEN_KEY = "vellumic-guide-seen";
const SEEN_EVENT = "vellumic:guide-seen";
const EMPTY = "[]";

function subscribeSeen(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(SEEN_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(SEEN_EVENT, cb);
  };
}
const readSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) ?? EMPTY;
  } catch {
    return EMPTY;
  }
};
function writeSeen(ids: string[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids));
  } catch {
    /* private mode: progress just isn't kept */
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}
function useSeen() {
  const raw = useSyncExternalStore(subscribeSeen, readSeen, () => EMPTY);
  const seen = useMemo(() => {
    try {
      const v = JSON.parse(raw);
      return new Set<string>(Array.isArray(v) ? v.filter((x) => GUIDE.some((s) => s.id === x)) : []);
    } catch {
      return new Set<string>();
    }
  }, [raw]);
  const mark = useCallback((id: string) => writeSeen([...new Set([...seen, id])]), [seen]);
  const reset = useCallback(() => writeSeen([]), []);
  return { seen, mark, reset };
}

// ---------------------------------------------------------------- page

export function GuideView() {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const { seen, mark, reset } = useSeen();
  const q = query.trim().toLowerCase();
  const sections = useMemo(() => (q ? GUIDE.filter((s) => sectionText(s, t).includes(q)) : GUIDE), [q, t]);
  const faq = useMemo(() => (q ? FAQ.filter((f) => `${t(f.q)} ${t(f.a)}`.toLowerCase().includes(q)) : FAQ), [q, t]);
  const total = GUIDE.length;
  const done = seen.size;
  const allDone = done === total;
  const next = GUIDE.find((s) => !seen.has(s.id));

  const jump = useCallback((id: string) => {
    setQuery("");
    // Wait for the full list to render again, then scroll and briefly light up the section.
    requestAnimationFrame(() => {
      document.getElementById(`guide-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      setFlash(id);
    });
  }, []);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(id);
  }, [flash]);

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      <header className="relative overflow-hidden border-b border-line px-4 py-6 md:px-8">
        <FloatingIcons />
        <div className="relative max-w-2xl">
          <h1 className="flex items-center gap-2 text-[24px] font-extrabold tracking-tight md:text-[30px]">
            <CircleHelp className="size-6 text-brand md:size-7" />
            {t("Guide")}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t("Every page of Vellumic, with a small live preview you can tap. Try things here first: nothing you do in the guide is saved.")}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => jump(next?.id ?? GUIDE[0].id)}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-on-brand shadow-sm transition-transform hover:bg-brand-strong active:scale-95"
            >
              <Play className="size-4" />
              {done === 0 ? t("Start the tour") : allDone ? t("Take the tour again") : t("Continue: {page}", { page: t(next!.title) })}
            </button>
            <Progress done={done} total={total} t={t} />
          </div>

          <label className="relative mt-4 block max-w-xl">
            <span className="sr-only">{t("Search the guide")}</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Search, e.g. “repeat” or “photo”")}
              className="h-11 w-full rounded-full border border-line bg-surface pl-10 pr-10 text-base outline-none transition-colors focus:border-brand sm:text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t("Clear search")}
                className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink"
              >
                <X className="size-4" />
              </button>
            )}
          </label>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 md:px-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Contents: sticky list on large screens */}
        <nav aria-label={t("Contents")} className="hidden lg:block">
          <div className="sticky top-6 space-y-1">
            <p className="mb-2 px-3 text-xs font-bold uppercase tracking-wider text-muted">{t("Contents")}</p>
            <TocLink onClick={() => jump("start")} icon={Sparkles} label={t("Start here")} />
            {GUIDE.map((s) => (
              <TocLink key={s.id} onClick={() => jump(s.id)} icon={s.icon} label={t(s.title)} tone={s.tone} seen={seen.has(s.id)} />
            ))}
            <TocLink onClick={() => jump("faq")} icon={CircleHelp} label={t("Questions")} />
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          {allDone && !q && <Celebration t={t} onReset={reset} />}

          {!q && (
            <>
              {/* Jump-to grid for phones and tablets */}
              <section aria-label={t("Contents")} className="lg:hidden">
                <h2 className="mb-3 text-lg font-extrabold tracking-tight">{t("Jump to a page")}</h2>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {GUIDE.map(({ id, title, icon: Icon, tone }, i) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => jump(id)}
                      style={{ animationDelay: `${i * 40}ms` }}
                      className="relative flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-line p-2 text-center text-xs font-semibold transition-all active:scale-95 active:bg-brand-soft motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-both"
                    >
                      {seen.has(id) && (
                        <span className="absolute right-1.5 top-1.5 grid size-4 place-items-center rounded-full bg-brand text-on-brand">
                          <Check className="size-2.5" strokeWidth={3} />
                        </span>
                      )}
                      <span className="grid size-9 place-items-center rounded-xl bg-panel" style={{ color: tone }}>
                        <Icon className="size-[18px]" />
                      </span>
                      <span className="line-clamp-2 leading-tight">{t(title)}</span>
                    </button>
                  ))}
                </div>
              </section>

              <Reveal>
                <StartHere t={t} onJump={jump} />
              </Reveal>
            </>
          )}

          {q && (
            <p className="text-sm text-muted" aria-live="polite">
              {sections.length + faq.length
                ? t("{n} results for “{q}”", { n: sections.length + faq.length, q: query.trim() })
                : t("Nothing found for “{q}”. Try another word.", { q: query.trim() })}
            </p>
          )}

          {sections.map((s) => (
            <Reveal key={s.id}>
              <SectionCard
                s={s}
                n={GUIDE.indexOf(s) + 1}
                t={t}
                seen={seen.has(s.id)}
                flash={flash === s.id}
                onDone={() => {
                  mark(s.id);
                  const after = GUIDE.slice(GUIDE.indexOf(s) + 1).find((x) => !seen.has(x.id));
                  if (after) setTimeout(() => jump(after.id), 650);
                }}
              />
            </Reveal>
          ))}

          {faq.length > 0 && (
            <Reveal>
              <section id="guide-faq" className="scroll-mt-6 rounded-3xl border border-line bg-surface p-5 md:p-6">
                <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight md:text-xl">
                  <CircleHelp className="size-5 text-brand" />
                  {t("Questions people ask")}
                </h2>
                <div className="mt-4 divide-y divide-line">
                  {faq.map((f) => (
                    <details key={f.q} className="group py-1" open={!!q}>
                      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg py-3 text-sm font-semibold transition-colors hover:text-brand [&::-webkit-details-marker]:hidden">
                        <span className="flex-1">{t(f.q)}</span>
                        <ChevronDown className="size-4 shrink-0 text-muted transition-transform duration-300 group-open:rotate-180" />
                      </summary>
                      <p className="pb-3 text-sm leading-relaxed text-muted motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1">{t(f.a)}</p>
                    </details>
                  ))}
                </div>
              </section>
            </Reveal>
          )}

          {!q && (
            <p className="pb-4 text-center text-sm text-muted">
              {t("Still stuck? Every page has small hints too — and you can't break anything by trying.")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- small pieces

function Progress({ done, total, t }: { done: number; total: number; t: T }) {
  return (
    <div className="flex min-w-44 flex-1 items-center gap-2.5 sm:max-w-64">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-panel" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <div className="h-full rounded-full bg-brand transition-[width] duration-700 ease-out" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">{t("Explored {n} of {total}", { n: done, total })}</span>
    </div>
  );
}

/** Soft page icons drifting in the header background. */
function FloatingIcons() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block">
      {GUIDE.slice(0, 6).map(({ id, icon: Icon, tone }, i) => (
        <span
          key={id}
          className="absolute motion-safe:animate-[guide-float_7s_ease-in-out_infinite]"
          style={{ right: `${4 + (i % 3) * 9}%`, top: `${12 + Math.floor(i / 3) * 42}%`, animationDelay: `${i * -1.1}s`, color: tone, opacity: 0.18 }}
        >
          <Icon className={i % 2 ? "size-10" : "size-14"} />
        </span>
      ))}
    </div>
  );
}

/** Fades its child in the first time it scrolls into view. */
function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return setShown(true);
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={cn("transition-all duration-700 ease-out motion-reduce:transition-none", shown ? "translate-y-0 opacity-100" : "motion-safe:translate-y-6 motion-safe:opacity-0")}>
      {children}
    </div>
  );
}

function TocLink({ onClick, icon: Icon, label, tone, seen }: { onClick: () => void; icon: typeof Sparkles; label: string; tone?: string; seen?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-muted transition-colors hover:bg-panel hover:text-ink"
    >
      <Icon className="size-4 shrink-0 transition-transform group-hover:scale-110" style={tone ? { color: tone } : undefined} />
      <span className="flex-1 truncate">{label}</span>
      {seen && <Check className="size-3.5 shrink-0 text-brand motion-safe:animate-in motion-safe:zoom-in" strokeWidth={3} />}
    </button>
  );
}

const CONFETTI = ["var(--ev-work)", "var(--ev-personal)", "var(--ev-study)", "var(--ev-health)", "var(--brand)"];

function Celebration({ t, onReset }: { t: T; onReset: () => void }) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-brand/40 bg-brand-soft p-5 text-center md:p-6 motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:fade-in">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {Array.from({ length: 28 }, (_, i) => (
          <span
            key={i}
            className="absolute top-0 block h-2.5 w-1.5 rounded-sm opacity-0 motion-safe:animate-[guide-confetti_2.6s_ease-in_forwards]"
            style={{
              left: `${(i * 37) % 100}%`,
              background: CONFETTI[i % CONFETTI.length],
              animationDelay: `${(i % 7) * 0.12}s`,
              rotate: `${(i * 53) % 360}deg`,
            }}
          />
        ))}
      </div>
      <Trophy className="mx-auto size-9 text-brand motion-safe:animate-bounce" />
      <h2 className="mt-2 text-lg font-extrabold tracking-tight md:text-xl">{t("You've explored every page!")}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{t("You know your way around now. The best next step: add one thing to today and write one line in your journal.")}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link href="/today" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-on-brand hover:bg-brand-strong">
          {t("Go to Today")}
          <ArrowRight className="size-4" />
        </Link>
        <button type="button" onClick={onReset} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold hover:bg-panel">
          <RotateCcw className="size-4" />
          {t("Reset progress")}
        </button>
      </div>
    </section>
  );
}

function StartHere({ t, onJump }: { t: T; onJump: (id: string) => void }) {
  const routine = [
    { icon: CalendarDays, title: "Plan", text: "Add what's coming up in the Calendar. It shows on Today too.", id: "calendar" },
    { icon: BookOpen, title: "Reflect", text: "At the end of the day, pick a mood and write a few lines in the Journal.", id: "journal" },
    { icon: Trophy, title: "Remember", text: "Keep wins, memories and lessons in the Archive.", id: "archive" },
  ];
  const [pick, setPick] = useState<string | null>(null);
  const picked = QUICK.find((x) => x.want === pick);
  const pickedSection = picked && GUIDE.find((x) => x.id === picked.id);

  return (
    <section id="guide-start" className="scroll-mt-6 overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-brand-soft to-surface p-5 md:p-7">
      <p className="text-xs font-bold uppercase tracking-wider text-muted">{t("Start here")}</p>
      <h2 className="mt-1 text-xl font-extrabold tracking-tight md:text-2xl">{t("Vellumic in one minute")}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        {t("Vellumic is your calendar, daily journal and personal archive in one place. They share the same data, so a task you finish, a mood you pick and a moment you save all help you see your life more clearly.")}
      </p>

      <h3 className="mt-5 text-sm font-bold">{t("The daily routine")}</h3>
      <ol className="relative mt-2 grid gap-2 sm:grid-cols-3">
        {/* the line that joins the three steps */}
        <span aria-hidden className="absolute left-[10%] right-[10%] top-[30px] hidden h-0.5 overflow-hidden rounded-full bg-line sm:block">
          <span className="block h-full w-1/3 rounded-full bg-brand motion-safe:animate-[guide-travel_3s_ease-in-out_infinite]" />
        </span>
        {routine.map(({ icon: Icon, title, text, id }, i) => (
          <li key={title} className="relative">
            <button
              type="button"
              onClick={() => onJump(id)}
              className="group flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-line bg-surface p-4 text-left transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
            >
              <span className="flex items-center gap-2 text-sm font-bold">
                <span className="grid size-7 place-items-center rounded-full bg-brand text-xs text-on-brand">{i + 1}</span>
                <Icon className="size-4 text-brand transition-transform group-hover:rotate-12 group-hover:scale-125" />
                {t(title)}
              </span>
              <span className="text-xs leading-relaxed text-muted">{t(text)}</span>
            </button>
          </li>
        ))}
      </ol>

      <h3 className="mt-6 text-sm font-bold">{t("Which page do I need?")}</h3>
      <p className="text-xs text-muted">{t("Tap what you want to do.")}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {QUICK.map(({ want }) => (
          <button
            key={want}
            type="button"
            onClick={() => setPick(pick === want ? null : want)}
            aria-pressed={pick === want}
            className={cn(
              "rounded-full border px-3 py-1.5 text-left text-sm transition-all active:scale-95",
              pick === want ? "border-brand bg-brand text-on-brand" : "border-line bg-surface/70 hover:border-brand",
            )}
          >
            {t(want)}
          </button>
        ))}
      </div>
      {pickedSection && (
        <div
          key={pickedSection.id}
          className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl text-white motion-safe:animate-in motion-safe:spin-in-12" style={{ background: pickedSection.tone }}>
            <pickedSection.icon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{t("You need: {page}", { page: t(pickedSection.title) })}</p>
            <p className="line-clamp-2 text-xs text-muted">{t(pickedSection.what)}</p>
          </div>
          <button
            type="button"
            onClick={() => onJump(pickedSection.id)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-semibold text-on-brand hover:bg-brand-strong max-sm:w-full max-sm:justify-center"
          >
            {t("Show me how")}
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      )}
    </section>
  );
}

const AUTOPLAY_MS = 3800;

function SectionCard({ s, n, t, seen, flash, onDone }: { s: GuideSection; n: number; t: T; seen: boolean; flash: boolean; onDone: () => void }) {
  const Icon = s.icon;
  const Demo = DEMOS[s.id];
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [poked, setPoked] = useState(false);
  const last = s.steps.length - 1;

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (step >= last) setPlaying(false);
      else setStep(step + 1);
    }, AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [playing, step, last]);

  /** Called by the live preview when the reader taps something in it. */
  const go = useCallback(
    (i: number) => {
      setPlaying(false);
      setPoked(true);
      setStep(Math.max(0, Math.min(last, i)));
    },
    [last],
  );

  return (
    <section
      id={`guide-${s.id}`}
      aria-labelledby={`guide-${s.id}-title`}
      className={cn(
        "scroll-mt-6 rounded-3xl border bg-surface p-5 transition-shadow duration-500 md:p-7",
        seen ? "border-brand/30" : "border-line",
        flash && "motion-safe:animate-[guide-flash_1.4s_ease-out]",
      )}
    >
      <div className="flex flex-wrap items-start gap-3">
        <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ backgroundColor: s.tone }}>
          <Icon className="size-6" />
          {seen && (
            <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-brand text-on-brand ring-2 ring-surface motion-safe:animate-in motion-safe:zoom-in">
              <Check className="size-3" strokeWidth={3} />
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">
            {t("Part {n}", { n })}
            {seen && <span className="ml-2 text-brand normal-case tracking-normal">· {t("Explored")}</span>}
          </p>
          <h2 id={`guide-${s.id}-title`} className="text-xl font-extrabold tracking-tight md:text-2xl">
            {t(s.title)}
          </h2>
        </div>
        {s.href && (
          <Link
            href={s.href}
            className="group inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong max-sm:order-last max-sm:w-full max-sm:justify-center"
          >
            {t("Open {page}", { page: t(s.title) })}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        )}
      </div>

      <p className="mt-4 text-[15px] leading-relaxed">{t(s.what)}</p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className="text-xs font-semibold text-muted">{t("Use it when:")}</span>
        {s.when.map((w) => (
          <span key={w} className="rounded-full bg-panel px-2.5 py-0.5 text-xs">
            {t(w)}
          </span>
        ))}
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Live preview */}
        {Demo && (
          <div className="relative rounded-2xl border border-line bg-canvas p-3 md:self-start">
            <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-muted">
              <Hand className={cn("size-3.5 text-brand", !poked && "motion-safe:animate-[guide-wiggle_1.6s_ease-in-out_infinite]")} />
              {poked ? t("Nice! Keep tapping, nothing is saved.") : t("Try it: tap anything in this preview")}
            </p>
            <Demo step={step} go={go} />
          </div>
        )}

        {/* Steps */}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="flex-1 text-sm font-bold">{t("How to use it")}</h3>
            <span className="text-xs font-semibold tabular-nums text-muted">
              {step + 1}/{s.steps.length}
            </span>
            <button
              type="button"
              onClick={() => {
                if (!playing && step >= last) setStep(0);
                setPlaying((p) => !p);
              }}
              aria-label={playing ? t("Pause") : t("Play")}
              className="grid size-8 place-items-center rounded-full border border-line text-muted transition-colors hover:border-brand hover:text-brand"
            >
              {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            </button>
          </div>

          <ol className="mt-2 space-y-1">
            {s.steps.map((text, i) => {
              const on = i === step;
              return (
                <li key={text}>
                  <button
                    type="button"
                    onClick={() => (setPlaying(false), setStep(i))}
                    aria-current={on ? "step" : undefined}
                    className={cn(
                      "relative flex w-full gap-3 overflow-hidden rounded-xl p-2.5 text-left transition-all duration-300",
                      on ? "bg-brand-soft" : "hover:bg-panel",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold transition-all duration-300",
                        on ? "scale-110 bg-brand text-on-brand" : i < step ? "bg-brand/20 text-brand" : "bg-panel text-muted",
                      )}
                    >
                      {i < step ? <Check className="size-3" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className={cn("pt-0.5 text-sm leading-relaxed transition-colors", on ? "text-ink" : "line-clamp-1 text-muted")}>{t(text)}</span>
                    {on && playing && (
                      <span
                        key={`bar-${step}`}
                        className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-brand motion-safe:animate-[guide-bar_linear_forwards]"
                        style={{ animationDuration: `${AUTOPLAY_MS}ms` }}
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => (setPlaying(false), setStep(Math.max(0, step - 1)))}
              disabled={step === 0}
              aria-label={t("Previous step")}
              className="grid size-9 place-items-center rounded-full border border-line transition-colors hover:bg-panel disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>
            {step < last ? (
              <button
                type="button"
                onClick={() => (setPlaying(false), setStep(step + 1))}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-line text-sm font-semibold transition-colors hover:border-brand hover:text-brand"
              >
                {t("Next step")}
                <ChevronRight className="size-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onDone}
                className={cn(
                  "inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-all active:scale-95 motion-safe:animate-in motion-safe:zoom-in-95",
                  seen ? "border border-brand/40 text-brand" : "bg-brand text-on-brand hover:bg-brand-strong",
                )}
              >
                <Check className="size-4" />
                {seen ? t("Explored") : t("Got it!")}
              </button>
            )}
          </div>

          {s.tips.length > 0 && (
            <div className="mt-4 rounded-2xl bg-panel p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                <Lightbulb className="size-3.5 text-[var(--ev-personal-ink)]" />
                {t("Good to know")}
              </p>
              <ul className="mt-2 space-y-1.5">
                {s.tips.map((tip) => (
                  <li key={tip} className="flex gap-2 text-sm leading-relaxed">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted" />
                    <span>{t(tip)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
