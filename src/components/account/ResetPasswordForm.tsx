"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";
import { isFullCode, needsCode, verifyCode } from "@/lib/mfa";
import { PasswordField } from "./PasswordField";
import { CodeField } from "./CodeField";

export function ResetPasswordForm() {
  const { t } = useT();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // With two-step sign-in on, changing the password also needs the authenticator code.
  const [needCode, setNeedCode] = useState(false);
  const [code, setCode] = useState("");

  useEffect(() => {
    void needsCode(createClient()).then(setNeedCode);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError(t("Password needs at least 8 characters."));
    if (password !== confirm) return setError(t("The two passwords don't match."));
    if (needCode && !isFullCode(code)) return setError(t("Enter the 6-digit code from your authenticator app."));
    setBusy(true);
    setError(null);
    const sb = createClient();
    if (needCode) {
      const res = await verifyCode(sb, code);
      if (res.error) {
        setBusy(false);
        setCode("");
        return setError(t(res.error));
      }
      setNeedCode(false);
    }
    const { error } = await sb.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      return setError(
        /different from the old/i.test(error.message)
          ? t("Your new password must be different from the old one.")
          : /session|jwt|auth/i.test(error.message)
            ? t("This reset link has expired. Ask for a new one from the sign-in page.")
            : error.message,
      );
    }
    setDone(true);
  }

  return (
    <div className="relative grid min-h-dvh place-items-center bg-canvas px-4 py-20">
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-muted transition-colors hover:bg-surface hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> {t("Home")}
        </Link>
        <LanguageSwitch />
      </div>
      <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-8 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.45)]">
        <Image src="/vellumic-mark.svg" unoptimized alt="Vellumic" width={48} height={48} className="mx-auto mb-5 rounded-[28%]" />
        {done ? (
          <div className="text-center">
            <CheckCircle2 className="mx-auto mb-3 size-10 text-[var(--ev-personal-ink)]" />
            <h1 className="text-xl font-extrabold tracking-tight">{t("Password changed")}</h1>
            <p className="mt-2 text-sm text-muted">{t("Use your new password next time you sign in.")}</p>
            <Link
              href="/"
              className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-full bg-brand text-sm font-semibold text-on-brand transition hover:bg-brand-strong"
            >
              {t("Open Vellumic")}
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div className="text-center">
              <h1 className="text-xl font-extrabold tracking-tight">{t("Choose a new password")}</h1>
              <p className="mt-1.5 text-sm text-muted">{t("At least 8 characters. Mixing letters, numbers and symbols makes it stronger.")}</p>
            </div>
            <PasswordField label={t("New password")} value={password} onChange={setPassword} meter autoFocus />
            <PasswordField label={t("Repeat new password")} value={confirm} onChange={setConfirm} />
            {needCode && <CodeField label={t("Authenticator code")} value={code} onChange={setCode} size="md" />}
            {error && (
              <p role="alert" className="text-sm font-medium text-[var(--ev-health-ink)]">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-on-brand transition hover:bg-brand-strong disabled:opacity-60"
            >
              {busy && <LoaderCircle className="size-4 animate-spin" />}
              {t("Save new password")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
