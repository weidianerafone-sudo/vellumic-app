"use client";

/**
 * /auth/mfa — the second sign-in step: the 6-digit code from the authenticator app.
 * Shown after the password (or Google) step when two-step sign-in is on.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, LogOut, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { safeNext } from "@/lib/safe-redirect";
import { isFullCode, needsCode, verifyCode } from "@/lib/mfa";
import { useT } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";
import { CodeField } from "./CodeField";

export function MfaChallenge({ client }: { client?: ReturnType<typeof createClient> } = {}) {
  const { t } = useT();
  const sb = useMemo(() => client ?? createClient(), [client]);
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Not signed in → sign in first. Code already given (or 2FA off) → go on.
  useEffect(() => {
    let off = false;
    (async () => {
      const { data } = await sb.auth.getSession();
      if (off) return;
      if (!data.session) return router.replace(`/login?next=${encodeURIComponent(next)}`);
      if (!(await needsCode(sb))) return router.replace(next);
      if (!off) setReady(true);
    })();
    return () => {
      off = true;
    };
  }, [next, router, sb]);

  async function submit(value = code) {
    if (!isFullCode(value) || busy) return;
    setBusy(true);
    setError(null);
    const res = await verifyCode(sb, value);
    if (res.error) {
      setBusy(false);
      setCode("");
      setError(res.error);
      requestAnimationFrame(() => input.current?.focus());
      return;
    }
    router.replace(next);
    router.refresh();
  }

  async function signOutNow() {
    await sb.auth.signOut();
    router.replace("/login");
  }

  return (
    <div className="relative grid min-h-dvh place-items-center bg-canvas px-4 py-20">
      <div className="absolute inset-x-0 top-0 z-20 flex justify-end px-4 py-4 sm:px-6">
        <LanguageSwitch />
      </div>
      <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-8 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.45)]">
        <Image src="/vellumic-mark.svg" unoptimized alt="Vellumic" width={48} height={48} className="mx-auto mb-5 rounded-[28%]" />
        {!ready ? (
          <div className="grid place-items-center py-8 text-muted" role="status" aria-label={t("Loading…")}>
            <LoaderCircle className="size-6 animate-spin" />
          </div>
        ) : (
          <form
            noValidate
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void submit();
            }}
            className="space-y-5"
          >
            <div className="text-center">
              <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
                <ShieldCheck className="size-6" />
              </div>
              <h1 className="text-xl font-extrabold tracking-tight">{t("Two-step sign-in")}</h1>
              <p className="mt-1.5 text-sm text-muted">{t("Open your authenticator app and enter the 6-digit code for Vellumic.")}</p>
            </div>
            <CodeField ref={input} label={t("Authenticator code")} value={code} onChange={setCode} onComplete={(c) => void submit(c)} autoFocus invalid={!!error} />
            {error && (
              <p role="alert" className="text-sm font-medium text-[var(--ev-health-ink)]">
                {t(error)}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || !isFullCode(code)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-on-brand transition hover:bg-brand-strong disabled:opacity-60"
            >
              {busy && <LoaderCircle className="size-4 animate-spin" />}
              {t("Verify")}
            </button>
            <div className="space-y-2 border-t border-line pt-4 text-center text-xs text-muted">
              <p>{t("Lost your phone? Sign in on a device where you're still signed in and turn two-step sign-in off in Settings, or contact support.")}</p>
              <button type="button" onClick={signOutNow} className="inline-flex items-center gap-1.5 font-semibold text-ink underline-offset-2 hover:underline">
                <LogOut className="size-3.5" /> {t("Sign out")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
