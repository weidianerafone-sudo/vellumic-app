"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, EyeOff, Lock, Mail, Sparkles, type LucideIcon } from "lucide-react";
import { useT } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";

/** Date the policy text last changed (local time, formatted per language). */
const UPDATED = new Date(2026, 11, 8);

const TOC: [id: string, label: string][] = [
  ["overview", "Overview"],
  ["collect", "Information we collect"],
  ["use", "How we use your information"],
  ["ai", "AI features"],
  ["providers", "Service providers"],
  ["cookies", "Cookies and local storage"],
  ["security", "How we protect your data"],
  ["retention", "Data retention"],
  ["rights", "Your choices and rights"],
  ["children", "Children"],
  ["changes", "Changes to this policy"],
  ["contact", "Contact us"],
];

function Section({ id, n, title, children }: { id: string; n: number; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-3 flex items-baseline gap-3 text-xl font-extrabold tracking-tight">
        <span className="text-sm font-bold tabular-nums text-muted">{String(n).padStart(2, "0")}</span>
        {title}
      </h2>
      <div className="space-y-3 text-[15px] leading-relaxed text-ink/85">{children}</div>
    </section>
  );
}

function Highlight({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-line bg-panel/60 p-4">
      <span className="grid size-9 place-items-center rounded-full bg-brand text-on-brand">
        <Icon className="size-4" aria-hidden />
      </span>
      <p className="text-sm font-bold">{title}</p>
      <p className="text-[13px] leading-snug text-muted">{text}</p>
    </li>
  );
}

/** The privacy policy, in the visitor's language. */
export function PrivacyPolicy({ contactEmail }: { contactEmail: string }) {
  const { t, locale } = useT();
  const updated = UPDATED.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
  const title = (i: number) => t(TOC[i][1]);

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/80 backdrop-blur-xl">
        <nav className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4 sm:px-6">
          <Link href="/welcome" className="flex items-center gap-2.5 rounded-xl" aria-label="Vellumic">
            <Image src="/vellumic-mark.svg" unoptimized alt="" width={32} height={32} className="rounded-[28%]" priority />
            <span className="hidden text-[17px] font-extrabold tracking-tight min-[380px]:inline">Vellumic</span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitch />
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm font-semibold transition-colors hover:bg-panel"
            >
              <ArrowLeft className="size-4" aria-hidden />
              <span className="hidden sm:inline">{t("Back to Vellumic")}</span>
              <span className="sm:hidden">{t("Back")}</span>
            </Link>
          </div>
        </nav>
      </header>

      <main className="px-4 py-8 md:py-12">
        <article className="mx-auto max-w-3xl rounded-3xl border border-line bg-surface p-6 shadow-[0_20px_50px_-25px_rgb(0_0_0/0.3)] md:p-12">
          <header className="mb-8 flex items-center gap-4">
            <Image src="/vellumic-mark.svg" unoptimized alt="" width={52} height={52} className="shrink-0 rounded-[28%] ring-1 ring-black/10" />
            <div className="min-w-0">
              <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">{t("Privacy Policy")}</h1>
              <p className="mt-1 text-sm text-muted">{t("Last updated: {date}", { date: updated })}</p>
            </div>
          </header>

          <ul className="mb-8 grid gap-3 sm:grid-cols-3" aria-label={t("At a glance")}>
            <Highlight icon={Lock} title={t("Private by default")} text={t("Only you can see your entries when you are signed in.")} />
            <Highlight icon={EyeOff} title={t("No ads, no selling")} text={t("No trackers, no ads, and your data is never sold.")} />
            <Highlight icon={Sparkles} title={t("AI only on request")} text={t("AI features run only when you use them.")} />
          </ul>

          <nav aria-label={t("Contents")} className="mb-10 rounded-2xl bg-panel p-5">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{t("Contents")}</p>
            <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {TOC.map(([id, label], i) => (
                <li key={id}>
                  <a href={`#${id}`} className="flex gap-2 rounded-md py-2 hover:underline sm:py-0.5">
                    <span className="w-5 shrink-0 tabular-nums text-muted">{i + 1}.</span>
                    {t(label)}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="space-y-10">
            <Section id="overview" n={1} title={title(0)}>
              <p>
                {t(
                  "Vellumic (“Vellumic”, “we”, “us”) is a personal calendar, daily journal and archive. This policy explains what information we collect when you use Vellumic, how we use it, and the choices you have. Your entries are private: they are only visible to you when you are signed in.",
                )}
              </p>
              <p>
                <strong>
                  {t("We do not sell your personal information, show ads, or use your journal to train AI models.")}
                </strong>
              </p>
            </Section>

            <Section id="collect" n={2} title={title(1)}>
              <p>
                <strong>{t("Account information.")}</strong>{" "}
                {t(
                  "Your name, email address and a password when you create an account. Passwords are handled by our authentication provider and are never stored by us in readable form.",
                )}
              </p>
              <p>
                <strong>{t("Content you create.")}</strong>{" "}
                {t(
                  "Calendar events and tasks (titles, dates, times, descriptions, tags, categories), daily log entries, journal entries and moods, and archive items such as moments, projects and findings.",
                )}{" "}
                {t("Also your habits and the days you ticked them, your goals, and your own tags and their colours.")}
              </p>
              <p>
                <strong>{t("Reminders when the app is closed (optional).")}</strong>{" "}
                {t(
                  "If you turn this on, we store your browser's push subscription (a web address and keys from your browser maker), your reminder settings, time zone and language, so we can send due reminders. The reminder text (for example a task title) passes through your browser maker's push service (such as Google, Apple or Mozilla). Turning it off deletes the subscription.",
                )}
              </p>
              <p>
                <strong>{t("Calendar subscription link (optional).")}</strong>{" "}
                {t(
                  "If you make one, we store only a scrambled (hashed) version of its secret code. Anyone who has the link can read your tasks, logs and archive items in a calendar app, so keep it private. You can replace it or turn it off at any time in Settings.",
                )}
              </p>
              <p>
                <strong>{t("Two-step sign-in (optional).")}</strong>{" "}
                {t("If you turn it on, our authentication provider stores the secret for your authenticator app. We never see your codes.")}
              </p>
              <p>
                <strong>{t("Technical information.")}</strong>{" "}
                {t(
                  "Basic information needed to run the service, such as your IP address, browser type and timestamps in server logs, and the session cookie that keeps you signed in.",
                )}
              </p>
              <p>{t("We do not use third-party analytics or advertising trackers.")}</p>
            </Section>

            <Section id="use" n={3} title={title(2)}>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>{t("To provide Vellumic: store your entries and show them back to you on your devices.")}</li>
                <li>
                  {t("To sign you in, keep your account secure and prevent abuse (for example, rate limits on AI requests).")}
                </li>
                <li>{t("To provide optional AI features when you ask for them (see below).")}</li>
                <li>{t("To send account emails you request, such as confirming your email address.")}</li>
                <li>{t("To fix problems and keep the service running reliably.")}</li>
              </ul>
            </Section>

            <Section id="ai" n={4} title={title(3)}>
              <p>
                {t(
                  "Vellumic offers optional AI search (“Ask your archive”) and smart summaries, powered by Google Gemini. These only run when you use them. When you do, the relevant records from your account (for example titles, dates, journal text and moods for the period you asked about) and your question are sent to Google to generate the answer.",
                )}
              </p>
              <p>
                {t(
                  "We send this data through Google's API only to produce your result, and we do not use it to train models. Google's handling of API data is described in its own terms and privacy policy. AI answers can be wrong; always check them against your records.",
                )}
              </p>
              <p>
                {t(
                  "Life Lab (patterns, experiments and results) is calculated in your browser from data already in your account; nothing extra is collected. Your experiments and rules are stored in your account like your other notes and are deleted with them. If you tap “AI summary” on a result, only the numbers of that result (such as average mood and the number of days) and the habit's name are sent to Google Gemini, never your journal or task text. Result images are made on your device and only shared if you share them.",
                )}
              </p>
            </Section>

            <Section id="providers" n={5} title={title(4)}>
              <p>{t("We use a small number of trusted providers to run Vellumic:")}</p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  <strong>Supabase</strong>:{" "}
                  {t("database and authentication. Your account and entries are stored in Supabase.")}
                </li>
                <li>
                  <strong>Vercel</strong>: {t("hosting and delivery of the website.")}
                </li>
                <li>
                  <strong>Google (Gemini API)</strong>: {t("AI search and summaries, only when you use them.")}
                </li>
                <li>
                  <strong>{t("Your browser maker's push service")}</strong>: {t("delivers reminders when the app is closed, only if you turn this on.")}
                </li>
              </ul>
              <p>
                {t(
                  "These providers process data on our behalf and may store it in data centers outside your country. We share only what each one needs to do its job.",
                )}
              </p>
            </Section>

            <Section id="cookies" n={6} title={title(5)}>
              <p>
                {t(
                  "We use essential cookies to keep you signed in. Your browser's local storage remembers preferences such as light or dark mode and your language. We do not use advertising or tracking cookies, so there is nothing to opt out of.",
                )}
              </p>
              <p>
                {t(
                  "For offline use, the app keeps a copy of your calendar and journal, and any changes made without a connection, in your browser's local storage until they are synced. This copy stays on your device and is removed when you sign out.",
                )}
              </p>
              <p>
                {t(
                  "Scheduled alerts and any sound files you upload for them are saved only in this browser (local storage and IndexedDB) and are never sent to our servers. The voice that reads an alert aloud uses your device's own speech feature.",
                )}
              </p>
            </Section>

            <Section id="security" n={7} title={title(6)}>
              <p>
                {t(
                  "Data is sent over encrypted connections (HTTPS). Our database uses row-level security, which means each account can only read and change its own entries. Secret keys are kept on the server and never sent to your browser. No system is perfectly secure, but we work to protect your information and will act quickly if we learn of a problem.",
                )}
              </p>
            </Section>

            <Section id="retention" n={8} title={title(7)}>
              <p>
                {t(
                  "We keep your content for as long as your account exists. When you delete entries, or use “Delete all my data” in Settings, they are removed from our database. Backups kept by our providers are overwritten on their normal schedule.",
                )}
              </p>
            </Section>

            <Section id="rights" n={9} title={title(8)}>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  <strong>{t("Access and export:")}</strong> {t("download all your entries as a JSON file from Settings.")}
                </li>
                <li>
                  <strong>{t("Correct:")}</strong> {t("edit your name and any entry at any time.")}
                </li>
                <li>
                  <strong>{t("Delete:")}</strong>{" "}
                  {t("delete single entries, or everything at once from Settings. You can also delete your account itself from Settings.")}
                </li>
                <li>
                  <strong>{t("AI:")}</strong> {t("AI features never run unless you use them.")}
                </li>
              </ul>
              <p>
                {t(
                  "Depending on where you live (for example under the GDPR or Indonesia's Personal Data Protection Law), you may have additional rights, such as objecting to processing or lodging a complaint with a data protection authority. Contact us to exercise them.",
                )}
              </p>
            </Section>

            <Section id="children" n={10} title={title(9)}>
              <p>
                {t(
                  "Vellumic is not intended for children under 13, and we do not knowingly collect their information. If you believe a child has created an account, please contact us and we will delete it.",
                )}
              </p>
            </Section>

            <Section id="changes" n={11} title={title(10)}>
              <p>
                {t(
                  "We may update this policy as Vellumic grows. We will change the “Last updated” date above and, for important changes, let you know in the app.",
                )}
              </p>
            </Section>

            <Section id="contact" n={12} title={title(11)}>
              <p>{t("Questions or requests about your privacy? Email us at:")}</p>
              <a
                href={`mailto:${contactEmail}`}
                className="inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-panel px-4 py-2 text-sm font-semibold transition-colors hover:bg-line/60"
              >
                <Mail className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{contactEmail}</span>
              </a>
            </Section>
          </div>

          <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm">
            <span className="text-muted">© 2026 Vellumic</span>
            <Link href="/" className="-my-3 inline-block py-3 font-semibold hover:underline">
              {t("Back to Vellumic")} →
            </Link>
          </footer>
        </article>
      </main>
    </div>
  );
}
