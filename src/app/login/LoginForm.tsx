"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, MailCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const linkError = params.get("error") === "link";
  const nextParam = params.get("next") ?? "/";
  // Only follow paths inside this site.
  const nextPath = () =>
    nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    linkError
      ? "That email link was already used or has expired. If you clicked it before, your account is already confirmed: just sign in below."
      : null,
  );
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();

    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(
          error.message === "Email not confirmed"
            ? "Please confirm your email first. Check your inbox for the link."
            : error.message === "Invalid login credentials"
              ? "Wrong email or password."
              : error.message,
        );
        setLoading(false);
        return;
      }
      router.replace(nextPath());
      router.refresh();
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setLoading(false);
    if (error) {
      setError(error.message);
      return;
    }
    // Supabase answers a sign-up for an existing email with a user that has
    // no identities (and sends no email), so tell the person to sign in instead.
    if (data.user && data.user.identities?.length === 0) {
      setMode("signin");
      setError("This email already has an account. Sign in with your password.");
      return;
    }
    if (data.session) {
      // Email confirmation is turned off in Supabase: signed in right away.
      router.replace("/");
      router.refresh();
    } else {
      setSentTo(email);
    }
  }

  if (sentTo) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
          <MailCheck className="size-7" />
        </div>
        <h2 className="text-lg font-bold">Check your email</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          We sent a confirmation link to <span className="font-semibold text-ink">{sentTo}</span>.
          Open it to finish creating your account.
        </p>
        <button
          type="button"
          onClick={() => {
            setSentTo(null);
            setMode("signin");
          }}
          className="mt-6 text-sm font-semibold text-brand hover:underline"
        >
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="mb-6 flex rounded-full bg-panel p-1" role="tablist">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={cn(
              "flex-1 rounded-full py-2 text-sm font-semibold transition-colors",
              mode === m ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {m === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full rounded-xl border border-line bg-panel px-4 text-sm outline-none transition-colors focus:border-brand/50 focus:bg-surface"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Password</span>
          <input
            type="password"
            required
            minLength={6}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full rounded-xl border border-line bg-panel px-4 text-sm outline-none transition-colors focus:border-brand/50 focus:bg-surface"
          />
          {mode === "signup" && (
            <span className="mt-1.5 block text-xs text-muted">At least 6 characters.</span>
          )}
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-[color-mix(in_oklab,var(--ev-health)_12%,transparent)] px-3 py-2 text-sm font-medium text-[var(--ev-health)]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-white transition-colors hover:bg-brand-strong disabled:opacity-60"
        >
          {loading && <LoaderCircle className="size-4 animate-spin" />}
          {mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>
    </>
  );
}
