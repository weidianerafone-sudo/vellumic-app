"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bell,
  CalendarDays,
  Check,
  Database,
  Download,
  Globe,
  KeyRound,
  LoaderCircle,
  LogOut,
  Mail,
  Palette,
  Plug,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserRound,
  type LucideIcon,
  Tag,
} from "lucide-react";
import { signOut, useVellumicData, type VellumicStore } from "@/lib/data-store";
import { createClient } from "@/lib/supabase/client";
import { useT, type T } from "@/lib/i18n";
import { toast } from "@/lib/toast";
import { downloadIcs } from "@/lib/ics";
import { useInstall } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import { PageHeader, PageSkeleton, btnPrimary, btnSecondary } from "@/components/shell/ui";
import { CalendarFeed } from "./CalendarFeed";
import { TagsManager } from "./TagsManager";
import { ThemePicker } from "@/components/shell/ThemeControls";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";
import { PasswordField } from "@/components/account/PasswordField";
import { CodeField } from "@/components/account/CodeField";
import { TwoFactorControl } from "./TwoFactor";
import { ClockControl, TimeZoneControl, WeekStartControl } from "./CalendarPrefs";
import { isFullCode, verifyCode } from "@/lib/mfa";

export function SettingsView() {
  const store = useVellumicData();
  if (!store) return <PageSkeleton />;
  return <Settings store={store} />;
}

const SECTIONS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "security", label: "Sign-in & security", icon: KeyRound },
  { id: "preferences", label: "Preferences", icon: Palette },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "tags", label: "Tags", icon: Tag },
  { id: "connections", label: "Connections", icon: Plug },
  { id: "data", label: "Your data", icon: Database },
  { id: "danger", label: "Danger zone", icon: ShieldAlert },
];

const field =
  "h-11 w-full rounded-xl border border-line bg-panel/60 px-4 text-sm outline-none transition focus:border-brand/50 focus:bg-surface focus:ring-4 focus:ring-brand/10";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** One settings block with a title row, like the reference "card" layout. */
function Section({
  id,
  icon: Icon,
  title,
  description,
  tone,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  description?: string;
  tone?: "danger";
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-6 rounded-3xl border bg-surface shadow-[0_1px_3px_rgb(16_24_40/0.05)]",
        tone === "danger" ? "border-[color-mix(in_oklab,var(--ev-health)_35%,transparent)]" : "border-line",
      )}
    >
      <header className="flex items-start gap-3 border-b border-line px-5 py-4 md:px-6">
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl",
            tone === "danger" ? "bg-[color-mix(in_oklab,var(--ev-health)_14%,transparent)] text-[var(--ev-health-ink)]" : "bg-brand-soft text-brand",
          )}
        >
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <h2 className={cn("text-[15px] font-bold", tone === "danger" && "text-[var(--ev-health-ink)]")}>{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
      </header>
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}

/** A row inside a section: label on the left, controls on the right (stacked on phones). */
function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-3 px-5 py-4 md:grid-cols-[200px_1fr] md:gap-6 md:px-6">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        {hint && <p className="mt-0.5 text-xs leading-relaxed text-muted">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Settings({ store }: { store: VellumicStore }) {
  const { t } = useT();
  const [active, setActive] = useState("profile");

  // Highlight the section that is on screen in the left menu.
  useEffect(() => {
    const root = document.getElementById("settings-scroll");
    if (!root) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id);
      },
      { root, rootMargin: "0px 0px -65% 0px" },
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, []);

  return (
    <div id="settings-scroll" className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      <PageHeader title={t("Settings")} subtitle={t("Your account, preferences, connections and data.")} />
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 md:px-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Section menu */}
        <nav aria-label={t("Settings sections")} className="lg:sticky lg:top-6 lg:self-start">
          <ul className="scrollbar-hide -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <li key={id} className="shrink-0">
                <a
                  href={`#${id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                    setActive(id);
                  }}
                  aria-current={active === id ? "true" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
                    active === id ? "bg-brand text-on-brand" : "text-muted hover:bg-panel hover:text-ink",
                    id === "danger" && active !== id && "text-[var(--ev-health-ink)]/80",
                  )}
                >
                  <Icon className="size-4" />
                  <span className="whitespace-nowrap">{t(label)}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          <ProfileSection store={store} t={t} />
          <SecuritySection store={store} t={t} />
          <PreferencesSection t={t} />
          <Section id="calendar" icon={CalendarDays} title={t("Calendar")} description={t("How weeks, times and \"today\" work. Saved on this device.")}>
            <Row label={t("Week starts on")} hint={t("Used by the calendar, date pickers, week strips, habits and charts.")}>
              <WeekStartControl />
            </Row>
            <Row label={t("Time format")} hint={t("How times are shown everywhere in Vellumic.")}>
              <ClockControl />
            </Row>
            <Row label={t("Time zone")} hint={t("Decides when a new day starts, the “now” line and reminder times. Times you saved stay as you typed them.")}>
              <TimeZoneControl />
            </Row>
          </Section>
          <Section id="tags" icon={Tag} title={t("Tags")} description={t("Add, rename, delete or colour tags. Changes apply to every item.")}>
            <TagsManager />
          </Section>
          <ConnectionsSection store={store} t={t} />
          <DataSection store={store} t={t} />
          <DangerSection store={store} t={t} />
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ profile

function ProfileSection({ store, t }: { store: VellumicStore; t: T }) {
  const router = useRouter();
  const [name, setName] = useState(store.user.name);
  const [saving, setSaving] = useState(false);
  const changed = name.trim() !== store.user.name && name.trim().length > 0;
  const initial = (store.user.name || store.user.email)[0]?.toUpperCase() ?? "?";

  return (
    <Section id="profile" icon={UserRound} title={t("Profile")} description={t("How Vellumic greets you.")}>
      <div className="flex flex-wrap items-center gap-4 px-5 py-5 md:px-6">
        <div className="grid size-14 place-items-center rounded-full bg-brand text-xl font-extrabold text-on-brand">{initial}</div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold">{store.user.name || t("No name yet")}</p>
          <p className="truncate text-sm text-muted">{store.user.email}</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await signOut();
            router.replace("/login");
            router.refresh();
          }}
          className={btnSecondary}
        >
          <LogOut className="size-4" /> {t("Sign out")}
        </button>
      </div>
      <Row label={t("Your name")} hint={t("Used to greet you on the Today page.")}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!changed) return;
            setSaving(true);
            const ok = await store.updateName(name);
            setSaving(false);
            if (ok) toast({ message: t("Name saved"), tone: "success" });
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("e.g. Alex")}
            aria-label={t("Your name")}
            className={field}
          />
          <button type="submit" disabled={!changed || saving} className={cn(btnPrimary, "h-11 shrink-0")}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
            {t("Save")}
          </button>
        </form>
      </Row>
    </Section>
  );
}

// ------------------------------------------------------------------ security

function SecuritySection({ store, t }: { store: VellumicStore; t: T }) {
  const [providers, setProviders] = useState<string[] | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [emailState, setEmailState] = useState<{ busy: boolean; msg?: string; err?: string }>({ busy: false });
  const [pw, setPw] = useState({ current: "", next: "", repeat: "", code: "" });
  // With two-step sign-in on, a fresh authenticator code confirms the change instead of the
  // current password (signing in again would drop the session back to one step).
  const [mfaOn, setMfaOn] = useState(false);
  const [pwState, setPwState] = useState<{ busy: boolean; err?: string }>({ busy: false });

  useEffect(() => {
    void createClient()
      .auth.getUser()
      .then(({ data }) => setProviders(data.user?.identities?.map((i) => i.provider) ?? []));
  }, []);

  const hasPassword = providers === null || providers.includes("email");

  async function changeEmail(e: React.FormEvent) {
    e.preventDefault();
    const email = newEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return setEmailState({ busy: false, err: t("Please enter a valid email address.") });
    if (email === store.user.email.toLowerCase()) return setEmailState({ busy: false, err: t("That's already your email.") });
    setEmailState({ busy: true });
    const { error } = await createClient().auth.updateUser(
      { email },
      { emailRedirectTo: `${window.location.origin}/auth/callback?next=/settings` },
    );
    if (error) return setEmailState({ busy: false, err: error.message });
    setNewEmail("");
    setEmailState({
      busy: false,
      msg: t("Check {email} (and your current inbox) for a confirmation link. Your email changes after you confirm.", { email }),
    });
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    const useCode = mfaOn;
    if (useCode && !isFullCode(pw.code)) return setPwState({ busy: false, err: t("Enter the 6-digit code from your authenticator app.") });
    if (!useCode && hasPassword && !pw.current) return setPwState({ busy: false, err: t("Enter your current password.") });
    if (pw.next.length < 8) return setPwState({ busy: false, err: t("Password needs at least 8 characters.") });
    if (pw.next !== pw.repeat) return setPwState({ busy: false, err: t("The two passwords don't match.") });
    setPwState({ busy: true });
    const sb = createClient();
    // Check the current password first, so someone at an unlocked computer can't change it.
    if (useCode) {
      const res = await verifyCode(sb, pw.code);
      if (res.error) return setPwState({ busy: false, err: t(res.error) });
    } else if (hasPassword) {
      const { error } = await sb.auth.signInWithPassword({ email: store.user.email, password: pw.current });
      if (error) return setPwState({ busy: false, err: t("Your current password is wrong.") });
    }
    const { error } = await sb.auth.updateUser({ password: pw.next });
    if (error) {
      return setPwState({
        busy: false,
        err: /different from the old/i.test(error.message) ? t("Your new password must be different from the old one.") : error.message,
      });
    }
    setPw({ current: "", next: "", repeat: "", code: "" });
    setPwState({ busy: false });
    setProviders((p) => (p && !p.includes("email") ? [...p, "email"] : p));
    toast({ message: t("Password changed"), tone: "success" });
  }

  return (
    <Section id="security" icon={KeyRound} title={t("Sign-in & security")} description={t("Your email address, password and two-step sign-in.")}>
      <Row label={t("Email address")} hint={t("We'll send a link to confirm the new address.")}>
        <form onSubmit={changeEmail} className="space-y-2">
          <p className="flex items-center gap-2 text-sm">
            <Mail className="size-4 text-muted" />
            <span className="font-semibold">{store.user.email}</span>
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              value={newEmail}
              autoComplete="email"
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder={t("New email address")}
              aria-label={t("New email address")}
              className={field}
            />
            <button type="submit" disabled={!newEmail.trim() || emailState.busy} className={cn(btnSecondary, "h-11 shrink-0")}>
              {emailState.busy && <LoaderCircle className="size-4 animate-spin" />}
              {t("Change email")}
            </button>
          </div>
          {emailState.err && <p role="alert" className="text-sm font-medium text-[var(--ev-health-ink)]">{emailState.err}</p>}
          {emailState.msg && <p aria-live="polite" className="rounded-xl bg-panel px-3 py-2 text-sm">{emailState.msg}</p>}
        </form>
      </Row>
      <Row
        label={hasPassword ? t("Password") : t("Set a password")}
        hint={hasPassword ? t("At least 8 characters.") : t("You signed in with Google. Add a password to also sign in with your email.")}
      >
        <form onSubmit={changePassword} className="grid gap-3 sm:grid-cols-2">
          {mfaOn ? (
            <div className="sm:col-span-2">
              <CodeField label={t("Authenticator code")} value={pw.code} onChange={(v) => setPw((p) => ({ ...p, code: v }))} size="md" className="max-w-[240px]" />
            </div>
          ) : hasPassword && (
            <div className="sm:col-span-2">
              <PasswordField label={t("Current password")} autoComplete="current-password" value={pw.current} onChange={(v) => setPw((p) => ({ ...p, current: v }))} />
            </div>
          )}
          <PasswordField label={t("New password")} value={pw.next} meter onChange={(v) => setPw((p) => ({ ...p, next: v }))} />
          <PasswordField label={t("Repeat new password")} value={pw.repeat} onChange={(v) => setPw((p) => ({ ...p, repeat: v }))} />
          {pwState.err && (
            <p role="alert" className="text-sm font-medium text-[var(--ev-health-ink)] sm:col-span-2">
              {pwState.err}
            </p>
          )}
          <div className="sm:col-span-2">
            <button type="submit" disabled={pwState.busy || !pw.next} className={cn(btnPrimary, "h-11")}>
              {pwState.busy ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
              {hasPassword ? t("Change password") : t("Set password")}
            </button>
          </div>
        </form>
      </Row>
      <Row label={t("Two-step sign-in")} hint={t("After your password, also ask for a code from an authenticator app on your phone.")}>
        <TwoFactorControl onChange={setMfaOn} />
      </Row>
    </Section>
  );
}

// ------------------------------------------------------------------ preferences

function PreferencesSection({ t }: { t: T }) {
  return (
    <Section id="preferences" icon={Palette} title={t("Preferences")} description={t("Saved on this device.")}>
      <Row label={t("Language")} hint={t("Bahasa Indonesia or English.")}>
        <LanguageSwitch size="md" />
      </Row>
      <Row label={t("Appearance")} hint={t("Light, dark, or follow your device.")}>
        <ThemePicker size="md" />
      </Row>
      <Row label={t("Privacy")} hint={t("Your entries are private to your account.")}>
        <Link href="/privacy" className={btnSecondary}>
          <ShieldCheck className="size-4" /> {t("Read the Privacy Policy")}
        </Link>
      </Row>
    </Section>
  );
}

// ------------------------------------------------------------------ connections

type Status = "on" | "off" | "info";

function ConnectionCard({
  icon,
  name,
  by,
  description,
  status,
  statusLabel,
  action,
}: {
  icon: ReactNode;
  name: string;
  by: string;
  description: string;
  status: Status;
  statusLabel: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-surface p-4 transition-shadow hover:shadow-[0_12px_30px_-18px_rgb(0_0_0/0.35)]">
      <div className="mb-3 flex items-start justify-between gap-2">
        <span className="grid size-11 place-items-center rounded-xl border border-line bg-panel">{icon}</span>
        <span
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold",
            status === "on" ? "border-[var(--ev-personal)]/40 text-[var(--ev-personal-ink)]" : "border-line text-muted",
          )}
        >
          {status === "on" && <Check className="size-3" strokeWidth={3} />}
          {statusLabel}
        </span>
      </div>
      <p className="font-bold">{name}</p>
      <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
        <ShieldCheck className="size-3 text-[var(--ev-personal-ink)]" /> {by}
      </p>
      <p className="flex-1 text-sm leading-relaxed text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function ConnectionsSection({ store, t }: { store: VellumicStore; t: T }) {
  const { state: installState, install } = useInstall();
  const [google, setGoogle] = useState<boolean | null>(null);
  const [notif, setNotif] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    void createClient()
      .auth.getUser()
      .then(({ data }) => setGoogle(!!data.user?.identities?.some((i) => i.provider === "google")));
    // Read once on mount; the browser has no change event for this.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNotif(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);

  async function connectGoogle() {
    const { error } = await createClient().auth.linkIdentity({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/settings` },
    });
    if (error) {
      toast({
        tone: "error",
        message: /manual linking|not enabled|unsupported/i.test(error.message)
          ? t("Google sign-in isn't switched on yet.")
          : error.message,
      });
    }
  }

  const upcoming = store.events.filter((e) => e.date >= store.todayKey && (e.kind === "tasks" || e.kind === "log"));
  const btn = cn(btnSecondary, "h-9 w-full");

  return (
    <Section id="connections" icon={Plug} title={t("Connections")} description={t("Use Vellumic with the apps and devices you already have.")}>
      <div className="grid gap-3 p-5 sm:grid-cols-2 md:p-6 xl:grid-cols-3">
        <ConnectionCard
          icon={<CalendarDays className="size-5 text-[var(--ev-work-ink)]" />}
          name="Google Calendar"
          by={t("Calendar file (.ics)")}
          description={t("Download your tasks and logs as a calendar file, then import it into Google Calendar, Apple Calendar or Outlook.")}
          status="info"
          statusLabel={t("{n} upcoming", { n: upcoming.length })}
          action={
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className={btn}
                onClick={() => {
                  downloadIcs(upcoming, `vellumic-upcoming-${store.todayKey}.ics`);
                  toast({ message: t("Calendar file downloaded"), tone: "success" });
                }}
              >
                <Download className="size-4" /> {t("Upcoming")}
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => {
                  downloadIcs(store.events, `vellumic-all-${store.todayKey}.ics`);
                  toast({ message: t("Calendar file downloaded"), tone: "success" });
                }}
              >
                <Download className="size-4" /> {t("Everything")}
              </button>
            </div>
          }
        />
        <ConnectionCard
          icon={<Smartphone className="size-5" />}
          name={t("Vellumic app")}
          by={t("Home screen app")}
          description={
            installState === "ios"
              ? t("On iPhone: tap Share, then “Add to Home Screen”.")
              : t("Install Vellumic on your phone or computer. It opens full screen, like a real app.")
          }
          status={installState === "installed" ? "on" : "off"}
          statusLabel={installState === "installed" ? t("Installed") : t("Not installed")}
          action={
            installState === "ready" ? (
              <button
                type="button"
                className={cn(btnPrimary, "h-9 w-full")}
                onClick={async () => {
                  if (await install()) toast({ message: t("Vellumic was installed"), tone: "success" });
                }}
              >
                <Download className="size-4" /> {t("Install")}
              </button>
            ) : installState === "unsupported" ? (
              <p className="text-xs text-muted">{t("Use Chrome, Edge or Safari to install.")}</p>
            ) : undefined
          }
        />
        <ConnectionCard
          icon={<Globe className="size-5 text-[var(--ev-health-ink)]" />}
          name={t("Google sign-in")}
          by="Google"
          description={t("Sign in with one tap using your Google account.")}
          status={google ? "on" : "off"}
          statusLabel={google === null ? "…" : google ? t("Connected") : t("Not connected")}
          action={
            google === false ? (
              <button type="button" className={btn} onClick={() => void connectGoogle()}>
                {t("Connect")}
              </button>
            ) : undefined
          }
        />
        <ConnectionCard
          icon={<Bell className="size-5 text-[var(--ev-study-ink)]" />}
          name={t("Reminders")}
          by={t("Browser notifications")}
          description={t("Get a notification before a task starts, while Vellumic is open.")}
          status={notif === "granted" ? "on" : "off"}
          statusLabel={notif === "granted" ? t("On") : notif === "denied" ? t("Blocked") : notif === "unsupported" ? t("Not available") : t("Off")}
          action={
            <Link href="/reminders" className={btn}>
              {t("Reminder settings")}
            </Link>
          }
        />
        <ConnectionCard
          icon={<Sparkles className="size-5 text-[var(--ev-personal-ink)]" />}
          name="Gemini AI"
          by="Google"
          description={t("Ask questions about your archive and get weekly or monthly reviews.")}
          status="on"
          statusLabel={t("On")}
          action={
            <Link href="/archive" className={btn}>
              {t("Open archive")}
            </Link>
          }
        />
        <ConnectionCard
          icon={<ShieldCheck className="size-5 text-[var(--ev-work-ink)]" />}
          name={t("Error reports")}
          by={t("Built in")}
          description={t("If something breaks, a short technical report (never your entries) helps fix it quickly.")}
          status="on"
          statusLabel={t("On")}
        />
      </div>
      <CalendarFeed userId={store.user.id} />
    </Section>
  );
}

// ------------------------------------------------------------------ data

function DataSection({ store, t }: { store: VellumicStore; t: T }) {
  const [busy, setBusy] = useState(false);
  const counts = [
    ["Tasks", store.events.filter((e) => e.kind === "tasks").length],
    ["Log entries", store.events.filter((e) => e.kind === "log").length],
    ["Journal days", Object.keys(store.journal).length],
    ["Archive items", store.events.filter((e) => e.kind === "moments" || e.kind === "projects" || e.kind === "findings").length],
  ] as const;

  async function exportData() {
    // Saved AI reviews live in their own table; include them so the export is complete.
    const sb = createClient();
    const [{ data: reviews }, { data: habits }, { data: habitChecks }, { data: goals }, { data: tags }] = await Promise.all([
      sb.from("summaries").select("period, start_date, end_date, headline, summary, highlights, mood_trend, next_focus, item_count, updated_at").order("start_date"),
      sb.from("habits").select("id, name, emoji, category, archived, created_at").order("sort"),
      sb.from("habit_checks").select("habit_id, date").order("date"),
      sb.from("goals").select("id, title, notes, target_date, category, done_at, created_at").order("created_at"),
      sb.from("user_tags").select("name, color, hidden"),
    ]);
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            account: { name: store.user.name, email: store.user.email },
            events: store.events,
            journal: store.journal,
            aiReviews: reviews ?? [],
            habits: habits ?? [],
            habitChecks: habitChecks ?? [],
            goals: goals ?? [],
            tags: tags ?? [],
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vellumic-export-${store.todayKey}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ message: t("Export downloaded"), tone: "success" });
  }

  return (
    <Section id="data" icon={Database} title={t("Your data")} description={t("Stored in your private database. Only you can see it.")}>
      <div className="grid grid-cols-2 gap-2 p-5 sm:grid-cols-4 md:p-6">
        {counts.map(([label, n]) => (
          <div key={label} className="rounded-2xl bg-panel p-3 text-center">
            <div className="text-xl font-extrabold tabular-nums">{n}</div>
            <div className="text-[11px] font-semibold text-muted">{t(label)}</div>
          </div>
        ))}
      </div>
      <Row label={t("Export")} hint={t("A full copy of everything, as a JSON file.")}>
        <button type="button" onClick={() => void exportData()} className={btnSecondary}>
          <Download className="size-4" /> {t("Export as JSON")}
        </button>
      </Row>
      <Row label={t("Sample data")} hint={t("Fill the app with examples to try things out.")}>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await store.loadSampleData();
            setBusy(false);
            toast({ message: t("Sample data added"), tone: "success" });
          }}
          className={btnSecondary}
        >
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {t("Add sample data")}
        </button>
      </Row>
    </Section>
  );
}

// ------------------------------------------------------------------ danger zone

function ConfirmDelete({
  word,
  busy,
  label,
  onConfirm,
  t,
}: {
  word: string;
  busy: boolean;
  label: string;
  onConfirm: () => void;
  t: T;
}) {
  const [text, setText] = useState("");
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t("Type “{word}” to confirm", { word })}
        aria-label={t("Type “{word}” to confirm", { word })}
        className={cn(field, "focus:border-[var(--ev-health)] focus:ring-[var(--ev-health)]/10")}
      />
      <button
        type="button"
        disabled={text.trim() !== word || busy}
        onClick={() => {
          onConfirm();
          setText("");
        }}
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--ev-health-solid)] px-5 text-sm font-semibold text-white transition-opacity disabled:opacity-40"
      >
        {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
        {label}
      </button>
    </div>
  );
}

function DangerSection({ store, t }: { store: VellumicStore; t: T }) {
  const [busy, setBusy] = useState<"data" | "account" | null>(null);
  const total = store.events.length + Object.keys(store.journal).length;

  return (
    <Section id="danger" icon={ShieldAlert} title={t("Danger zone")} description={t("These cannot be undone. Export first if you want a copy.")} tone="danger">
      <Row
        label={t("Delete all my data")}
        hint={t("Deletes all {n} of your items, journal days, photos and saved AI reviews. Your account stays.", { n: total })}
      >
        <ConfirmDelete
          word="DELETE"
          busy={busy === "data"}
          label={t("Delete everything")}
          t={t}
          onConfirm={async () => {
            setBusy("data");
            const ok = await store.deleteAllData();
            setBusy(null);
            if (ok) toast({ message: t("All your data was deleted."), tone: "success" });
          }}
        />
      </Row>
      <Row
        label={t("Delete my account")}
        hint={t("Deletes your account and everything in it, including photos. You will be signed out.")}
      >
        <ConfirmDelete
          word={store.user.email}
          busy={busy === "account"}
          label={t("Delete account")}
          t={t}
          onConfirm={async () => {
            setBusy("account");
            // On success the app signs out and opens the goodbye page by itself.
            const ok = await store.deleteAccount();
            if (!ok) setBusy(null);
          }}
        />
      </Row>
    </Section>
  );
}
