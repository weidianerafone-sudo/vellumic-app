"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Flag,
  FlaskConical,
  Globe,
  Heart,
  Languages,
  Lightbulb,
  ListChecks,
  Lock,
  Repeat,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";

/** Public home page for visitors who are not signed in. */
export function Landing() {
  const { t } = useT();
  const params = useSearchParams();
  const [signedIn, setSignedIn] = useState(false);
  const [goodbye, setGoodbye] = useState(params.get("deleted") === "1");

  useEffect(() => {
    let live = true;
    createClient()
      .auth.getSession()
      .then(({ data }) => live && setSignedIn(!!data.session))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const primary = signedIn
    ? { href: "/", label: t("Open Vellumic") }
    : { href: "/login?mode=signup", label: t("Get started — it's free") };

  return (
    <div className="min-h-dvh overflow-x-clip bg-canvas text-ink">
      {/* ---------------- nav ---------------- */}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/80 backdrop-blur-xl">
        <nav className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link href="/welcome" className="flex items-center gap-2.5 rounded-xl" aria-label="Vellumic">
            <Image src="/vellumic-mark.svg" unoptimized alt="" width={32} height={32} className="rounded-[28%]" priority />
            <span className="hidden text-[17px] font-extrabold tracking-tight min-[380px]:inline">Vellumic</span>
          </Link>
          <div className="ml-6 hidden items-center gap-1 text-sm font-semibold text-muted md:flex">
            <a href="#features" className="rounded-full px-3 py-1.5 transition-colors hover:bg-panel hover:text-ink">
              {t("Features")}
            </a>
            <a href="#lab" className="rounded-full px-3 py-1.5 transition-colors hover:bg-panel hover:text-ink">
              {t("Life Lab")}
            </a>
            <a href="#how" className="rounded-full px-3 py-1.5 transition-colors hover:bg-panel hover:text-ink">
              {t("How it works")}
            </a>
            <a href="#privacy" className="rounded-full px-3 py-1.5 transition-colors hover:bg-panel hover:text-ink">
              {t("Privacy")}
            </a>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitch />
            {!signedIn && (
              <Link
                href="/login"
                className="hidden h-9 items-center rounded-full px-3.5 text-sm font-semibold text-muted transition-colors hover:bg-panel hover:text-ink sm:inline-flex"
              >
                {t("Sign in")}
              </Link>
            )}
            <Link
              href={signedIn ? "/" : "/login?mode=signup"}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-3.5 text-sm font-bold text-on-brand transition-colors hover:bg-brand-strong sm:px-4"
            >
              {signedIn ? t("Open app") : t("Get started")}
            </Link>
          </div>
        </nav>
      </header>

      {goodbye && (
        <div role="status" className="mx-auto mt-4 flex max-w-6xl items-start gap-3 px-4 sm:px-6">
          <div className="flex w-full items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-panel">
              <Heart className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{t("Your account has been deleted")}</p>
              <p className="mt-0.5 text-sm text-muted">
                {t("All your events, journal entries, photos and settings are gone for good. Thanks for trying Vellumic.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGoodbye(false)}
              aria-label={t("Close")}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-panel hover:text-ink"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      <main>
        {/* ---------------- hero ---------------- */}
        <section className="relative">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,var(--brand-soft),transparent)]"
          />
          <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-14 text-center sm:px-6 md:pt-20">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-bold text-muted shadow-sm">
              <Sparkles className="size-3.5 text-[var(--ev-study-ink)]" />
              {t("Free · private · works on every device")}
            </span>
            <h1 className="mx-auto mt-6 max-w-3xl text-balance text-[40px] font-extrabold leading-[1.05] tracking-tight sm:text-[56px] md:text-[64px]">
              {t("Your days, thoughts and wins — in one calm place.")}
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-pretty text-base text-muted sm:text-lg">
              {t(
                "Vellumic is a calendar, a daily journal and a personal archive that work together, so you can plan the week, reflect on the day and remember what mattered.",
              )}
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href={primary.href}
                className="group inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-bold text-on-brand shadow-[0_10px_30px_-10px_rgb(0_0_0/0.5)] transition-colors hover:bg-brand-strong"
              >
                {primary.label}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              {!signedIn && (
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center rounded-full border border-line bg-surface px-6 text-[15px] font-bold transition-colors hover:bg-panel"
                >
                  {t("I already have an account")}
                </Link>
              )}
            </div>
            <p className="mt-4 text-xs font-medium text-faint">{t("No credit card. No ads. Delete everything anytime.")}</p>

            <HeroPreview />
          </div>
        </section>

        {/* ---------------- features ---------------- */}
        <section id="features" className="scroll-mt-20 border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <SectionHead
              eyebrow={t("Features")}
              title={t("Everything you need, nothing you don't")}
              text={t("Four simple spaces that share the same data, so nothing gets lost between apps.")}
            />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Feature
                icon={CalendarDays}
                color="var(--ev-work)"
                title={t("Calendar that keeps up")}
                text={t("Month, week, day and list views. Drag to reschedule — even with your finger on a phone.")}
              />
              <Feature
                icon={ListChecks}
                color="var(--ev-personal)"
                title={t("Tasks with checklists")}
                text={t("Break work into steps, set a priority and watch the progress bar fill up.")}
              />
              <Feature
                icon={Repeat}
                color="var(--ev-study)"
                title={t("Repeating tasks")}
                text={t("Daily, weekdays, weekly or monthly. Change one, or this and every later repeat.")}
              />
              <Feature
                icon={BookOpen}
                color="var(--ev-health)"
                title={t("A journal that takes a minute")}
                text={t("Pick a mood, write a few lines, add a photo of the day. Streaks keep you going.")}
              />
              <Feature
                icon={Trophy}
                color="var(--ev-study)"
                title={t("An archive of what mattered")}
                text={t("Save moments, finished projects and things you learned — with photos — and find them in seconds.")}
              />
              <Feature
                icon={Bell}
                color="var(--ev-work)"
                title={t("Reminders and insights")}
                text={t("Get a nudge before things start, and see how your weeks really went.")}
              />
            </div>
          </div>
        </section>

        {/* ---------------- life lab ---------------- */}
        <section id="lab" className="scroll-mt-20">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-brand px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-on-brand">
                <FlaskConical className="size-3.5" /> {t("New · Life Lab")}
              </span>
              <h2 className="mt-4 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">
                {t("Find out what really works for you")}
              </h2>
              <p className="mt-3 text-pretty text-muted">
                {t("Most apps only store your notes. Life Lab reads the tasks, moods and journal you already keep, spots your patterns, and helps you test small changes with your own data.")}
              </p>
              <ol className="mt-6 space-y-3">
                {[
                  [t("Mirror"), t("“On days with more than 6 tasks, your mood tends to be lower.” Found for you, with the number of days behind it.")],
                  [t("Experiment"), t("Try one habit for 7, 14 or 21 days. A daily task and reminder are set up for you.")],
                  [t("Result"), t("An honest verdict: seems to help, no clear difference, or not enough data yet. Share it as an image.")],
                  [t("Rulebook"), t("Keep what works. Gentle nudges when you are about to overload a day.")],
                ].map(([title, text], i) => (
                  <li key={title} className="flex gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-extrabold text-on-brand">{i + 1}</span>
                    <p className="text-sm leading-relaxed">
                      <strong className="font-bold">{title}.</strong> <span className="text-muted">{text}</span>
                    </p>
                  </li>
                ))}
              </ol>
              <p className="mt-6 flex items-center gap-2 text-xs font-medium text-muted">
                <Lock className="size-3.5" /> {t("Calculated in your browser. Your entries never leave your account.")}
              </p>
            </div>
            <LabPreview />
          </div>
        </section>

        {/* ---------------- how it works ---------------- */}
        <section id="how" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <SectionHead
              eyebrow={t("How it works")}
              title={t("Start in under a minute")}
              text={t("No setup, no tutorials to watch. Here is the whole routine.")}
            />
            <ol className="mt-12 grid gap-4 md:grid-cols-3">
              <Step n={1} title={t("Plan")} text={t("Add what's coming up. Tasks, events and reminders land on your calendar.")} />
              <Step n={2} title={t("Reflect")} text={t("At the end of the day, pick a mood and write a few lines in your journal.")} />
              <Step n={3} title={t("Remember")} text={t("Keep the wins in your archive and look back on them whenever you like.")} />
            </ol>
          </div>
        </section>

        {/* ---------------- every device ---------------- */}
        <section className="border-y border-line bg-surface">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2">
            <div>
              <SectionHead
                align="left"
                eyebrow={t("Anywhere")}
                title={t("Made for your phone and your laptop")}
                text={t("Install Vellumic like an app, keep it in sync everywhere, and take your plans with you.")}
              />
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              <Perk icon={Download} title={t("Install as an app")} text={t("Add it to your home screen or desktop in one tap.")} />
              <Perk icon={WifiOff} title={t("Friendly offline")} text={t("A calm screen instead of an error when the signal drops.")} />
              <Perk icon={CalendarPlus} title={t("Google Calendar export")} text={t("Download an .ics file and open it in any calendar app.")} />
              <Perk icon={Languages} title={t("English & Indonesian")} text={t("Switch the language anytime from the top bar or Settings.")} />
            </ul>
          </div>
        </section>

        {/* ---------------- privacy ---------------- */}
        <section id="privacy" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="grid gap-8 overflow-hidden rounded-[28px] bg-brand p-8 text-on-brand sm:p-12 lg:grid-cols-[1.2fr_1fr] lg:items-center">
              <div>
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] opacity-70">
                  <ShieldCheck className="size-4" /> {t("Privacy")}
                </span>
                <h2 className="mt-3 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {t("Your notes are yours. Full stop.")}
                </h2>
                <p className="mt-4 max-w-lg opacity-75">
                  {t(
                    "Every row is locked to your account, photos are stored privately, and you can export or permanently delete everything from Settings.",
                  )}
                </p>
                <Link href="/privacy" className="-mb-3 mt-3 inline-flex items-center gap-1.5 py-3 text-sm font-bold underline-offset-4 hover:underline">
                  {t("Read the privacy policy")} <ArrowRight className="size-4" />
                </Link>
              </div>
              <ul className="space-y-3">
                {[
                  { icon: Lock, text: t("Only you can read your data") },
                  { icon: Download, text: t("Export everything as JSON") },
                  { icon: X, text: t("Delete your account in one step") },
                  { icon: Globe, text: t("No ads and no selling of data") },
                ].map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-3 rounded-2xl bg-on-brand/10 px-4 py-3 text-sm font-semibold">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-on-brand/15">
                      <Icon className="size-4" />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ---------------- final call ---------------- */}
        <section className="pb-24">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <Image src="/vellumic-mark.svg" unoptimized alt="" width={56} height={56} className="mx-auto rounded-[28%]" />
            <h2 className="mt-6 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{t("Ready for a calmer week?")}</h2>
            <p className="mx-auto mt-3 max-w-md text-muted">{t("Create your free account and add your first plan in seconds.")}</p>
            <Link
              href={primary.href}
              className="group mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              {primary.label}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-muted sm:flex-row sm:px-6">
          <span className="flex items-center gap-2">
            <Image src="/vellumic-mark.svg" unoptimized alt="" width={20} height={20} className="rounded-[28%]" />
            Vellumic
          </span>
          <div className="flex items-center gap-4 font-semibold">
            <Link href="/privacy" className="-my-3 inline-block py-3 hover:text-ink">
              {t("Privacy")}
            </Link>
            <Link href="/login" className="-my-3 inline-block py-3 hover:text-ink">
              {t("Sign in")}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function SectionHead({
  eyebrow,
  title,
  text,
  align = "center",
}: {
  eyebrow: string;
  title: string;
  text: string;
  align?: "center" | "left";
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center")}>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">{eyebrow}</p>
      <h2 className="mt-3 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h2>
      <p className="mt-3 text-pretty text-muted">{text}</p>
    </div>
  );
}

function Feature({ icon: Icon, color, title, text }: { icon: LucideIcon; color: string; title: string; text: string }) {
  return (
    <div className="group rounded-3xl border border-line bg-canvas/60 p-6 transition-all hover:-translate-y-0.5 hover:bg-surface hover:shadow-[0_20px_40px_-24px_rgb(0_0_0/0.35)]">
      <span className="grid size-11 place-items-center rounded-2xl text-white" style={{ backgroundColor: color }}>
        <Icon className="size-5" />
      </span>
      <h3 className="mt-5 text-lg font-bold tracking-tight">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
    </div>
  );
}

function Step({ n, title, text }: { n: number; title: string; text: string }) {
  return (
    <li className="relative rounded-3xl border border-line bg-surface p-6">
      <span className="grid size-10 place-items-center rounded-full bg-brand text-sm font-extrabold text-on-brand">{n}</span>
      <h3 className="mt-5 text-lg font-bold tracking-tight">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
    </li>
  );
}

function Perk({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <li className="rounded-2xl border border-line bg-canvas/60 p-5">
      <Icon className="size-5" />
      <p className="mt-3 font-bold">{title}</p>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </li>
  );
}

/** A static picture of the Life Lab page (sample numbers, not real data). */
function LabPreview() {
  const { t } = useT();
  return (
    <div aria-hidden className="relative">
      <div className="absolute -inset-6 -z-10 rounded-[40px] bg-gradient-to-br from-brand-soft to-transparent blur-2xl" />
      <div className="rounded-[28px] border border-line bg-surface p-4 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.45)] sm:p-5">
        <div className="rounded-2xl border border-line p-4">
          <div className="flex items-start gap-2">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand" />
            <p className="flex-1 text-sm font-semibold leading-snug">{t("On days with more than {n} tasks, your mood tends to be lower.", { n: 6 })}</p>
            <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-brand">{t("Strong")}</span>
          </div>
          {[
            [t("More than {n} tasks", { n: 6 }), "😕 2.6", 52, 14],
            [t("{n} or fewer", { n: 6 }), "🙂 3.9", 78, 31],
          ].map(([label, value, w, days], i) => (
            <div key={i} className="mt-3 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-muted">{label}</span>
                <span className="font-semibold">
                  {value} <span className="font-normal text-muted">· {t("{n} days", { n: days as number })}</span>
                </span>
              </div>
              <span className="mt-1 block h-2 overflow-hidden rounded-full bg-panel">
                <span className={cn("block h-full rounded-full", i === 0 ? "bg-brand" : "bg-muted/50")} style={{ width: `${w}%` }} />
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-2xl border border-line p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-brand text-on-brand">
              <FlaskConical className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{t("Walk 20 minutes after lunch")}</p>
              <p className="text-xs text-muted">
                {t("Experiment day {day} of {total}", { day: 14, total: 14 })} · {t("done {n} times", { n: 11 })}
              </p>
            </div>
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-brand" />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[var(--ev-study-solid)] px-3 py-1 text-xs font-bold text-white">{t("Seems to help")}</span>
            <span className="text-xs text-muted">{t("{d} mood points vs {what}", { d: "+0.8", what: t("Days you skipped").toLowerCase() })}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ product preview

const WEEK = [
  { d: 14, items: [{ c: "var(--ev-work)", w: "w-4/5" }] },
  { d: 15, items: [{ c: "var(--ev-study)", w: "w-3/5" }, { c: "var(--ev-personal)", w: "w-4/5" }] },
  { d: 16, items: [] },
  { d: 17, items: [{ c: "var(--ev-health)", w: "w-2/3" }], today: true },
  { d: 18, items: [{ c: "var(--ev-work)", w: "w-3/4" }, { c: "var(--ev-study)", w: "w-1/2" }] },
  { d: 19, items: [{ c: "var(--ev-personal)", w: "w-4/5" }] },
  { d: 20, items: [] },
];

/** A drawn (not screenshotted) preview of the app, so it follows the theme and language. */
function HeroPreview() {
  const { t, locale } = useT();
  const days = Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 11, 13 + i).toLocaleDateString(locale, { weekday: "short" }),
  );
  return (
    <div className="relative mx-auto mt-14 max-w-5xl text-left">
      <div className="rounded-[28px] border border-line bg-surface p-2 shadow-[0_40px_80px_-40px_rgb(0_0_0/0.45)] sm:p-3">
        <div className="grid gap-3 rounded-[22px] bg-canvas p-3 sm:p-4 lg:grid-cols-[1.6fr_1fr]">
          {/* calendar */}
          <Panel>
            <div className="flex items-center gap-2">
              <p className="text-lg font-extrabold tracking-tight">{t("This week")}</p>
              <div className="ml-auto flex gap-1">
                <span className="grid size-7 place-items-center rounded-full border border-line">
                  <ChevronLeft className="size-3.5" />
                </span>
                <span className="grid size-7 place-items-center rounded-full border border-line">
                  <ChevronRight className="size-3.5" />
                </span>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {WEEK.map((day, i) => (
                <div
                  key={day.d}
                  className={cn(
                    "flex min-h-28 flex-col gap-1 rounded-xl border p-1.5 sm:min-h-32",
                    day.today ? "border-brand bg-brand-soft" : "border-line bg-surface",
                  )}
                >
                  <span className="text-[10px] font-semibold uppercase text-muted">{days[i]}</span>
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-full text-xs font-bold",
                      day.today && "bg-brand text-on-brand",
                    )}
                  >
                    {day.d}
                  </span>
                  {day.items.map((it, j) => (
                    <span key={j} className={cn("h-2 rounded-full", it.w)} style={{ backgroundColor: it.c }} />
                  ))}
                </div>
              ))}
            </div>
          </Panel>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {/* task with checklist */}
            <Panel>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[var(--ev-health)]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--ev-health-ink)]">
                  <Flag className="mr-1 inline size-3" />
                  {t("High")}
                </span>
                <span className="text-[11px] font-semibold text-muted">09:00 – 10:30</span>
              </div>
              <p className="mt-2 font-bold">{t("Finish the project proposal")}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-panel">
                <div className="h-full w-2/3 rounded-full bg-[var(--ev-personal)]" />
              </div>
              <ul className="mt-3 space-y-1.5 text-xs">
                <Todo done>{t("Outline the sections")}</Todo>
                <Todo done>{t("Collect the numbers")}</Todo>
                <Todo>{t("Write the summary")}</Todo>
              </ul>
            </Panel>

            {/* journal */}
            <Panel>
              <p className="text-xs font-bold uppercase tracking-wide text-muted">{t("Journal")}</p>
              <div className="mt-2 flex gap-1.5 text-lg">
                {["😞", "😕", "😐", "🙂", "😄"].map((m, i) => (
                  <span
                    key={m}
                    className={cn("grid size-9 place-items-center rounded-xl", i === 4 ? "bg-brand-soft ring-2 ring-brand" : "bg-panel")}
                  >
                    {m}
                  </span>
                ))}
              </div>
              <p className="mt-3 line-clamp-2 text-xs text-muted">
                {t("Shipped the first draft and went for a long walk. A good, quiet day.")}
              </p>
              <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--ev-study-ink)]">
                <Star className="size-3 fill-current" /> {t("7-day streak")}
              </p>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-line bg-surface p-4">{children}</div>;
}

function Todo({ done, children }: { done?: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span
        className={cn(
          "grid size-4 shrink-0 place-items-center rounded-[5px] border",
          done ? "border-brand bg-brand text-on-brand" : "border-line",
        )}
      >
        {done && <Check className="size-3" strokeWidth={3} />}
      </span>
      <span className={cn(done && "text-muted line-through")}>{children}</span>
    </li>
  );
}
