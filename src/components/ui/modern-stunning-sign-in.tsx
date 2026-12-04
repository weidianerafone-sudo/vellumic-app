"use client";

/**
 * Glass-card sign-in / sign-up screen, adapted from HextaUI's "modern stunning
 * sign in" to Vellumic's colours (indigo brand, light + dark themes) and wired
 * to Supabase auth.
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
  LoaderCircle,
  LockKeyhole,
  Mail,
  MailCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FEATURES = [
  { icon: CalendarDays, label: "Calendar & daily log" },
  { icon: BookOpen, label: "Daily journal" },
  { icon: Sparkles, label: "AI-searchable archive" },
];

const SignIn1 = () => {
  const router = useRouter();
  const params = useSearchParams();
  const nextParam = params.get("next") ?? "/";
  // Only follow paths inside this site.
  const nextPath = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    params.get("error") === "link"
      ? "That email link was already used or has expired. If you clicked it before, your account is already confirmed: just sign in."
      : null,
  );

  const isSignUp = mode === "signup";

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode === "signup" && !name.trim()) return setError("Please tell us your name.");
    if (!email || !password) return setError("Please enter both email and password.");
    if (!EMAIL_RE.test(email)) return setError("Please enter a valid email address.");
    if (isSignUp && password.length < 6) return setError("Password needs at least 6 characters.");

    setLoading(true);
    setError(null);
    const supabase = createClient();

    if (!isSignUp) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setLoading(false);
        return setError(
          error.message === "Email not confirmed"
            ? "Please confirm your email first. Check your inbox for the link."
            : error.message === "Invalid login credentials"
              ? "Wrong email or password."
              : error.message,
        );
      }
      router.replace(nextPath);
      router.refresh();
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: { full_name: name.trim().slice(0, 60) },
      },
    });
    setLoading(false);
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
      setSentTo(email);
    }
  }

  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden bg-canvas px-4 py-10">
      {/* Soft indigo glows behind the card */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 size-[28rem] rounded-full bg-ink/10 blur-[110px]" />
        <div className="absolute -bottom-40 -right-24 size-[30rem] rounded-full bg-ink/10 blur-[120px]" />
        <div className="absolute left-1/2 top-1/3 size-72 -translate-x-1/2 rounded-full bg-ink/5 blur-[90px]" />
      </div>

      {/* Glass card */}
      <div className="relative z-10 flex w-full max-w-sm flex-col items-center rounded-3xl border border-line bg-gradient-to-br from-surface/90 to-surface/60 p-8 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.45)] backdrop-blur-xl">
        {/* Logo */}
        <Image
          src="/vellumic-mark.svg" unoptimized
          alt="Vellumic"
          width={56}
          height={56}
          priority
          className="mb-5 size-14 rounded-[28%] shadow-[0_12px_28px_-10px_rgb(0_0_0/0.7)] ring-1 ring-black/10"
        />

        {sentTo ? (
          <div className="w-full text-center">
            <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
              <MailCheck className="size-7" />
            </div>
            <h2 className="text-xl font-bold">Check your email</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              We sent a confirmation link to <span className="font-semibold text-ink">{sentTo}</span>.
              Open it to finish creating your account.
            </p>
            <button
              type="button"
              onClick={() => {
                setSentTo(null);
                switchMode("signin");
              }}
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
            >
              <ArrowLeft className="size-4" /> Back to sign in
            </button>
          </div>
        ) : (
          <>
            <h1 className="text-center text-2xl font-extrabold tracking-tight">
              {isSignUp ? "Create your Vellumic" : "Welcome back"}
            </h1>
            <p className="mb-6 mt-1.5 text-center text-sm text-muted">
              {isSignUp ? "Start your calendar, journal and archive." : "Sign in to your calendar, journal and archive."}
            </p>

            <form onSubmit={onSubmit} noValidate className="flex w-full flex-col gap-4">
              <div className="flex w-full flex-col gap-3">
                {isSignUp && (
                  <label className="relative block animate-in fade-in slide-in-from-top-1">
                    <span className="sr-only">Your name</span>
                    <UserRound className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <input
                      type="text"
                      placeholder="Your name"
                      autoComplete="name"
                      maxLength={60}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-line bg-panel/80 py-3 pl-11 pr-4 text-sm text-ink outline-none transition placeholder:text-muted focus:border-brand/50 focus:bg-surface focus:ring-4 focus:ring-brand/15"
                    />
                  </label>
                )}
                <label className="relative block">
                  <span className="sr-only">Email</span>
                  <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input
                    type="email"
                    placeholder="Email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-line bg-panel/80 py-3 pl-11 pr-4 text-sm text-ink outline-none transition placeholder:text-muted focus:border-brand/50 focus:bg-surface focus:ring-4 focus:ring-brand/15"
                  />
                </label>
                <label className="relative block">
                  <span className="sr-only">Password</span>
                  <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder={isSignUp ? "Password (6+ characters)" : "Password"}
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-line bg-panel/80 py-3 pl-11 pr-11 text-sm text-ink outline-none transition placeholder:text-muted focus:border-brand/50 focus:bg-surface focus:ring-4 focus:ring-brand/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </label>
                {error && (
                  <p role="alert" className="text-left text-sm font-medium text-[var(--ev-health)]">
                    {error}
                  </p>
                )}
              </div>

              <hr className="border-line" />

              <div>
                <button
                  type="submit"
                  disabled={loading}
                  className="mb-3 flex w-full items-center justify-center gap-2 rounded-full bg-brand px-5 py-3 text-sm font-semibold text-on-brand shadow-[0_10px_24px_-10px_rgb(0_0_0/0.8)] transition hover:brightness-110 disabled:opacity-60"
                >
                  {loading && <LoaderCircle className="size-4 animate-spin" />}
                  {isSignUp ? "Create account" : "Sign in"}
                </button>
                <div className="mt-2 w-full text-center">
                  <span className="text-xs text-muted">
                    {isSignUp ? "Already have an account? " : "Don't have an account? "}
                    <button
                      type="button"
                      onClick={() => switchMode(isSignUp ? "signin" : "signup")}
                      className="font-semibold text-brand underline-offset-2 hover:underline"
                    >
                      {isSignUp ? "Sign in" : "Sign up, it's free!"}
                    </button>
                  </span>
                </div>
              </div>
            </form>
          </>
        )}
      </div>

      {/* What you get */}
      <div className="relative z-10 mt-10 flex flex-col items-center text-center">
        <p className="mb-3 text-sm text-muted">
          Everything you did, wrote and learned — in <span className="font-semibold text-ink">one calm place</span>.
        </p>
        <ul className="flex flex-wrap justify-center gap-2">
          {FEATURES.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex items-center gap-1.5 rounded-full border border-line bg-surface/70 px-3 py-1.5 text-xs font-medium text-ink/80 backdrop-blur"
            >
              <Icon className="size-3.5 text-brand" />
              {label}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-xs text-muted">
          By continuing you agree to our{" "}
          <Link href="/privacy" className="font-semibold text-ink underline-offset-2 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
};

export { SignIn1 };

export default SignIn1;
