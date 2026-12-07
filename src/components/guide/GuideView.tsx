"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CalendarDays, ChevronDown, CircleHelp, Lightbulb, Search, Sparkles, Trophy, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT, type T } from "@/lib/i18n";
import { FAQ, GUIDE, QUICK, type GuideSection } from "./guide-content";

/** All the text of a section in the current language, for the search box. */
const sectionText = (s: GuideSection, t: T) => [s.title, s.what, ...s.when, ...s.steps, ...s.tips].map((x) => t(x)).join(" ").toLowerCase();

export function GuideView() {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const sections = useMemo(() => (q ? GUIDE.filter((s) => sectionText(s, t).includes(q)) : GUIDE), [q, t]);
  const faq = useMemo(() => (q ? FAQ.filter((f) => `${t(f.q)} ${t(f.a)}`.toLowerCase().includes(q)) : FAQ), [q, t]);

  const jump = (id: string) => {
    setQuery("");
    // Wait for the full list to render again, then scroll.
    requestAnimationFrame(() => document.getElementById(`guide-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      <header className="border-b border-line px-4 py-5 md:px-8">
        <h1 className="flex items-center gap-2 text-[24px] font-extrabold tracking-tight md:text-[30px]">
          <CircleHelp className="size-6 text-brand md:size-7" />
          {t("Guide")}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          {t("Everything Vellumic can do, page by page, in plain words. Takes about 5 minutes to read, or jump straight to what you need.")}
        </p>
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
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 md:px-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Contents: sticky list on large screens */}
        <nav aria-label={t("Contents")} className="hidden lg:block">
          <div className="sticky top-6 space-y-1">
            <p className="mb-2 px-3 text-xs font-bold uppercase tracking-wider text-muted">{t("Contents")}</p>
            <TocLink onClick={() => jump("start")} icon={Sparkles} label={t("Start here")} />
            {GUIDE.map((s) => (
              <TocLink key={s.id} onClick={() => jump(s.id)} icon={s.icon} label={t(s.title)} tone={s.tone} />
            ))}
            <TocLink onClick={() => jump("faq")} icon={CircleHelp} label={t("Questions")} />
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          {!q && (
            <>
              {/* Jump-to grid for phones and tablets */}
              <section aria-label={t("Contents")} className="lg:hidden">
                <h2 className="mb-3 text-lg font-extrabold tracking-tight">{t("Jump to a page")}</h2>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {GUIDE.map(({ id, title, icon: Icon, tone }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => jump(id)}
                      className="flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-line p-2 text-center text-xs font-semibold transition-colors active:bg-brand-soft"
                    >
                      <span className="grid size-9 place-items-center rounded-xl bg-panel" style={{ color: tone }}>
                        <Icon className="size-[18px]" />
                      </span>
                      <span className="line-clamp-2 leading-tight">{t(title)}</span>
                    </button>
                  ))}
                </div>
              </section>

              <StartHere t={t} onJump={jump} />

            </>
          )}

          {q && (
            <p className="text-sm text-muted" aria-live="polite">
              {sections.length + faq.length
                ? t("{n} results for “{q}”", { n: sections.length + faq.length, q: query.trim() })
                : t("Nothing found for “{q}”. Try another word.", { q: query.trim() })}
            </p>
          )}

          {sections.map((s, i) => (
            <SectionCard key={s.id} s={s} n={GUIDE.indexOf(s) + 1} t={t} first={!q && i === 0} />
          ))}

          {faq.length > 0 && (
            <section id="guide-faq" className="scroll-mt-6 rounded-3xl border border-line bg-surface p-5 md:p-6">
              <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight md:text-xl">
                <CircleHelp className="size-5 text-brand" />
                {t("Questions people ask")}
              </h2>
              <div className="mt-4 divide-y divide-line">
                {faq.map((f) => (
                  <details key={f.q} className="group py-1" open={!!q}>
                    <summary className="flex cursor-pointer list-none items-center gap-3 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                      <span className="flex-1">{t(f.q)}</span>
                      <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="pb-3 text-sm leading-relaxed text-muted">{t(f.a)}</p>
                  </details>
                ))}
              </div>
            </section>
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

function TocLink({ onClick, icon: Icon, label, tone }: { onClick: () => void; icon: typeof Sparkles; label: string; tone?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-muted transition-colors hover:bg-panel hover:text-ink"
    >
      <Icon className="size-4 shrink-0" style={tone ? { color: tone } : undefined} />
      <span className="truncate">{label}</span>
    </button>
  );
}

function StartHere({ t, onJump }: { t: T; onJump: (id: string) => void }) {
  const routine = [
    { icon: CalendarDays, title: "Plan", text: "Add what's coming up in the Calendar. It shows on Today too.", id: "calendar" },
    { icon: BookOpen, title: "Reflect", text: "At the end of the day, pick a mood and write a few lines in the Journal.", id: "journal" },
    { icon: Trophy, title: "Remember", text: "Keep wins, memories and lessons in the Archive.", id: "archive" },
  ];
  return (
    <section id="guide-start" className="scroll-mt-6 overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-brand-soft to-surface p-5 md:p-7">
      <p className="text-xs font-bold uppercase tracking-wider text-muted">{t("Start here")}</p>
      <h2 className="mt-1 text-xl font-extrabold tracking-tight md:text-2xl">{t("Vellumic in one minute")}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        {t("Vellumic is your calendar, daily journal and personal archive in one place. They share the same data, so a task you finish, a mood you pick and a moment you save all help you see your life more clearly.")}
      </p>

      <h3 className="mt-5 text-sm font-bold">{t("The daily routine")}</h3>
      <ol className="mt-2 grid gap-2 sm:grid-cols-3">
        {routine.map(({ icon: Icon, title, text, id }, i) => (
          <li key={title}>
            <button
              type="button"
              onClick={() => onJump(id)}
              className="flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-line bg-surface p-4 text-left transition-colors hover:border-brand"
            >
              <span className="flex items-center gap-2 text-sm font-bold">
                <span className="grid size-7 place-items-center rounded-full bg-brand text-xs text-on-brand">{i + 1}</span>
                <Icon className="size-4 text-brand" />
                {t(title)}
              </span>
              <span className="text-xs leading-relaxed text-muted">{t(text)}</span>
            </button>
          </li>
        ))}
      </ol>

      <h3 className="mt-6 text-sm font-bold">{t("Which page do I need?")}</h3>
      <p className="text-xs text-muted">{t("Tap what you want to do.")}</p>
      <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {QUICK.map(({ want, id }) => {
          const s = GUIDE.find((x) => x.id === id)!;
          const Icon = s.icon;
          return (
            <li key={want}>
              <button
                type="button"
                onClick={() => onJump(id)}
                className="flex w-full items-center gap-3 rounded-xl bg-surface/70 px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface"
              >
                <span className="min-w-0 flex-1">{t(want)}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs font-bold" style={{ color: s.tone }}>
                  <Icon className="size-3.5" />
                  {t(s.title)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SectionCard({ s, n, t, first }: { s: GuideSection; n: number; t: T; first: boolean }) {
  const Icon = s.icon;
  return (
    <section
      id={`guide-${s.id}`}
      aria-labelledby={`guide-${s.id}-title`}
      className={cn("scroll-mt-6 rounded-3xl border border-line bg-surface p-5 md:p-7", first && "mt-2")}
    >
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ backgroundColor: s.tone }}>
          <Icon className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">{t("Part {n}", { n })}</p>
          <h2 id={`guide-${s.id}-title`} className="text-xl font-extrabold tracking-tight md:text-2xl">
            {t(s.title)}
          </h2>
        </div>
        {s.href && (
          <Link
            href={s.href}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong max-sm:order-last max-sm:w-full max-sm:justify-center"
          >
            {t("Open {page}", { page: t(s.title) })}
            <ArrowRight className="size-4" />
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

      <h3 className="mt-5 text-sm font-bold">{t("How to use it")}</h3>
      <ol className="mt-2 space-y-2.5">
        {s.steps.map((step, i) => (
          <li key={step} className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand">{i + 1}</span>
            <span className="pt-0.5 text-sm leading-relaxed">{t(step)}</span>
          </li>
        ))}
      </ol>

      {s.tips.length > 0 && (
        <div className="mt-5 rounded-2xl bg-panel p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
            <Lightbulb className="size-3.5" />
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
    </section>
  );
}
