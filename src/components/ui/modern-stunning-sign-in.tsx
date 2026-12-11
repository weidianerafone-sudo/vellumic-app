"use client";

/**
 * Sign in / create account / forgot password, wired to Supabase auth.
 * Glass card adapted from HextaUI's "modern stunning sign in" to Vellumic's
 * black-and-white theme.
 */
import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  MailCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { safeNext } from "@/lib/safe-redirect";
import { needsCode } from "@/lib/mfa";
import { useT } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";

type Mode = "signin" | "signup" | "forgot";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FEATURES = [
  { icon: CalendarDays, label: "Calendar & daily log" },
  { icon: BookOpen, label: "Daily journal" },
  { icon: Sparkles, label: "AI-searchable archive" },
];

const inputClass =
  "w-full rounded-xl border border-line bg-panel/80 py-3 pl-11 pr-4 text-sm text-ink outline-none transition placeholder:text-muted focus:border-brand/50 focus:bg-surface focus:ring-4 focus:ring-brand/15";

/** The "G" logo in Google's colours (required by Google's branding rules). */
function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.57-5.17 3.57-8.81Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4.01-3.11Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77Z" />
    </svg>
  );
}

const SignIn1 = () => {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useT();
  const nextPath = safeNext(params.get("next"));

  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState<"form" | "google" | null>(null);
  const [sent, setSent] = useState<{ to: string; kind: "confirm" | "reset" } | null>(null);
  const [error, setError] = useState<string | null>(() => {
    const e = params.get("error");
    if (e === "link") return "That email link was already used or has expired. If you clicked it before, your account is already confirmed: just sign in.";
    if (e === "oauth") return "Google sign-in was cancelled or failed. Please try again.";
    return null;
  });

  const isSignUp = mode === "signup";
  const isForgot = mode === "forgot";

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
  }

  const callbackUrl = (next: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function onGoogle() {
    setLoading("google");
    setError(null);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callbackUrl(nextPath) },
    });
    // On success the browser is already leaving for Google.
    if (error) {
      setLoading(null);
      setError(
        /not enabled|unsupported provider/i.test(error.message)
          ? "Google sign-in isn't switched on yet. Please use email and password for now."
          : error.message,
      );
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (isSignUp && !name.trim()) return setError("Please tell us your name.");
    if (!cleanEmail) return setError("Please enter your email.");
    if (!EMAIL_RE.test(cleanEmail)) return setError("Please enter a valid email address.");
    if (!isForgot && !password) return setError("Please enter your password.");
    if (isSignUp && password.length < 8) return setError("Password needs at least 8 characters.");

    setLoading("form");
    setError(null);
    const supabase = createClient();

    if (isForgot) {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: callbackUrl("/reset-password"),
      });
      setLoading(null);
      // Same message whether or not the email has an account (don't reveal who signed up).
      if (error && !/rate|too many/i.test(error.message)) return setError(error.message);
      if (error) return setError("Too many requests. Please wait a minute and try again.");
      return setSent({ to: cleanEmail, kind: "reset" });
    }

    if (!isSignUp) {
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) {
        setLoading(null);
        return setError(
          error.message === "Email not confirmed"
            ? "Please confirm your email first. Check your inbox for the link."
            : error.message === "Invalid login credentials"
              ? "Wrong email or password."
              : error.message,
        );
      }
      // Two-step sign-in on: ask for the authenticator code before opening the app.
      if (await needsCode(supabase)) {
        router.replace(`/auth/mfa?next=${encodeURIComponent(nextPath)}`);
        return;
      }
      router.replace(nextPath);
      router.refresh();
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: callbackUrl("/"),
        data: { full_name: name.trim().slice(0, 60) },
      },
    });
    setLoading(null);
    if (error) return setError(error.message);
    // An existing email comes back with no identities (and no email is sent).
    if (data.user && data.user.identities?.length === 0) {
      setMode("signin");
      return setError("This email already has an account. Sign in with your password.");
    }
    if (data.session) {
      router.replace("/");
      router.refresh();
    } else {
      setSent({ to: cleanEmail, kind: "confirm" });
    }
  }

  const title = isForgot ? "Reset your password" : isSignUp ? "Create your Vellumic" : "Welcome back";
  const subtitle = isForgot
    ? "Enter your email and we'll send you a link to choose a new password."
    : isSignUp
      ? "Start your calendar, journal and archive."
      : "Sign in to your calendar, journal and archive.";

  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-clip bg-canvas px-4 py-16">
      {/* Soft glows behind the card */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-32 size-[28rem] rounded-full bg-ink/10 blur-[110px]" />
        <div className="absolute -bottom-40 -right-24 size-[30rem] rounded-full bg-ink/10 blur-[120px]" />
        <div className="absolute left-1/2 top-1/3 size-72 -translate-x-1/2 rounded-full bg-ink/5 blur-[90px]" />
      </div>

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/welcome" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-ink transition-colors hover:bg-surface">
          <ArrowLeft className="size-4" /> {t("Home")}
        </Link>
        <LanguageSwitch />
      </div>

      {/* Glass card */}
      <div className="relative z-10 flex w-full max-w-sm flex-col items-center rounded-3xl border border-line bg-gradient-to-br from-surface/90 to-surface/60 p-8 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.45)] backdrop-blur-xl">
        <Image
          src="/vellumic-mark.svg"
          unoptimized
          alt="Vellumic"
          width={56}
          height={56}
          priority
          className="mb-5 size-14 rounded-[28%] shadow-[0_12px_28px_-10px_rgb(0_0_0/0.7)] ring-1 ring-black/10"
        />

        {sent ? (
          <div className="w-full text-center">
            <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
              <MailCheck className="size-7" />
            </div>
            <h2 className="text-xl font-bold">{t("Check your email")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {sent.kind === "reset"
                ? t("If {email} has an account, we sent it a link to choose a new password. The link works once and expires in an hour.", { email: sent.to })
                : t("We sent a confirmation link to {email}. Open it to finish creating your account.", { email: sent.to })}
            </p>
            <button
              type="button"
              onClick={() => {
                setSent(null);
                switchMode("signin");
              }}
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
            >
              <ArrowLeft className="size-4" /> {t("Back to sign in")}
            </button>
          </div>
        ) : (
          <>
            <h1 className="text-center text-2xl font-extrabold tracking-tight">{t(title)}</h1>
            <p className="mb-6 mt-1.5 text-center text-sm text-muted">{t(subtitle)}</p>

            {!isForgot && (
              <>
                <button
                  type="button"
                  onClick={onGoogle}
                  disabled={loading !== null}
                  className="flex w-full items-center justify-center gap-2.5 rounded-full border border-line bg-surface px-5 py-3 text-sm font-semibold text-ink transition hover:bg-panel disabled:opacity-60"
                >
                  {loading === "google" ? <LoaderCircle className="size-4 animate-spin" /> : <GoogleIcon />}
                  {t("Continue with Google")}
                </button>
                <div className="my-5 flex w-full items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-faint">
                  <span className="h-px flex-1 bg-line" />
                  {t("or with email")}
                  <span className="h-px flex-1 bg-line" />
                </div>
              </>
            )}

            <form onSubmit={onSubmit} noValidate className="flex w-full flex-col gap-4">
              <div className="flex w-full flex-col gap-3">
                {isSignUp && (
                  <label className="relative block animate-in fade-in slide-in-from-top-1">
                    <span className="sr-only">{t("Your name")}</span>
                    <UserRound className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <input
                      type="text"
                      placeholder={t("Your name")}
                      autoComplete="name"
                      maxLength={60}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={inputClass}
                    />
                  </label>
                )}
                <label className="relative block">
                  <span className="sr-only">{t("Email")}</span>
                  <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input
                    type="email"
                    placeholder={t("Email")}
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </label>
                {!isForgot && (
                  <label className="relative block">
                    <span className="sr-only">{t("Password")}</span>
                    <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder={isSignUp ? t("Password (8+ characters)") : t("Password")}
                      autoComplete={isSignUp ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`${inputClass} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? t("Hide password") : t("Show password")}
                      className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </label>
                )}
                {mode === "signin" && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="relative after:absolute after:-inset-x-1 after:-inset-y-3 -mt-1 self-end text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
                  >
                    {t("Forgot password?")}
                  </button>
                )}
                {error && (
                  <p role="alert" className="text-left text-sm font-medium text-[var(--ev-health-ink)]">
                    {t(error)}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading !== null}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-brand px-5 py-3 text-sm font-semibold text-on-brand shadow-[0_10px_24px_-10px_rgb(0_0_0/0.8)] transition hover:brightness-110 disabled:opacity-60"
              >
                {loading === "form" ? <LoaderCircle className="size-4 animate-spin" /> : isForgot && <KeyRound className="size-4" />}
                {isForgot ? t("Send reset link") : isSignUp ? t("Create account") : t("Sign in")}
              </button>
              <p className="text-center text-xs text-muted">
                {isForgot ? (
                  <button type="button" onClick={() => switchMode("signin")} className="relative after:absolute after:-inset-x-1 after:-inset-y-3 inline-flex items-center gap-1 font-semibold text-brand underline-offset-2 hover:underline">
                    <ArrowLeft className="size-3.5" /> {t("Back to sign in")}
                  </button>
                ) : (
                  <>
                    {isSignUp ? t("Already have an account?") : t("Don't have an account?")}{" "}
                    <button
                      type="button"
                      onClick={() => switchMode(isSignUp ? "signin" : "signup")}
                      className="relative after:absolute after:-inset-x-1 after:-inset-y-3 font-semibold text-brand underline-offset-2 hover:underline"
                    >
                      {isSignUp ? t("Sign in") : t("Sign up, it's free!")}
                    </button>
                  </>
                )}
              </p>
            </form>
          </>
        )}
      </div>

      {/* What you get */}
      <div className="relative z-10 mt-10 flex flex-col items-center text-center">
        <p className="mb-3 text-sm text-muted">{t("Everything you did, wrote and learned, in one calm place.")}</p>
        <ul className="flex flex-wrap justify-center gap-2">
          {FEATURES.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex items-center gap-1.5 rounded-full border border-line bg-surface/70 px-3 py-1.5 text-xs font-medium text-ink/80 backdrop-blur"
            >
              <Icon className="size-3.5 text-brand" />
              {t(label)}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-xs text-muted">
          {t("By continuing you agree to our")}{" "}
          <Link href="/privacy" className="relative after:absolute after:-inset-x-1 after:-inset-y-3 font-semibold text-ink underline-offset-2 hover:underline">
            {t("Privacy Policy")}
          </Link>
          .
        </p>
      </div>
    </div>
  );
};

export { SignIn1 };

export default SignIn1;
