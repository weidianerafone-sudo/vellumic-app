"use client";

/**
 * Settings → Sign-in & security → Two-step sign-in.
 * Turn on: scan a QR code with an authenticator app, then type one code to confirm.
 * Turn off: type a current code (so someone at an unlocked computer can't switch it off).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, LoaderCircle, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { groupSecret, isFullCode, mfaErrorKey, verifiedFactor, verifyCode } from "@/lib/mfa";
import { useT } from "@/lib/i18n";
import { toast } from "@/lib/toast";
import { btnPrimary, btnSecondary } from "@/components/shell/ui";
import { CodeField } from "@/components/account/CodeField";

type Enroll = { factorId: string; qr: string; secret: string };
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "off" }
  | { kind: "setup"; enroll: Enroll }
  | { kind: "on"; factorId: string; since: string; disabling: boolean };

const btnDanger =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[color-mix(in_oklab,var(--ev-health)_45%,transparent)] px-4 text-sm font-semibold text-[var(--ev-health-ink)] transition-colors hover:bg-[color-mix(in_oklab,var(--ev-health)_10%,transparent)] disabled:opacity-50";

type Client = ReturnType<typeof createClient>;

export function TwoFactorControl({ onChange, client }: { onChange?: (on: boolean) => void; client?: Client }) {
  const { t, locale } = useT();
  const sb = useMemo(() => client ?? createClient(), [client]);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const f = await verifiedFactor(sb);
      setState(f ? { kind: "on", factorId: f.id, since: f.created_at, disabling: false } : { kind: "off" });
      onChange?.(!!f);
    } catch (e) {
      setState({ kind: "error", message: mfaErrorKey((e as Error)?.message) });
    }
  }, [onChange, sb]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async load; state is set after the request
    void load();
  }, [load]);

  const reset = () => {
    setCode("");
    setError(null);
    setBusy(false);
  };

  async function start() {
    reset();
    setBusy(true);
    // Remove half-finished set-ups from earlier tries (they block a new one with the same name).
    const { data: list } = await sb.auth.mfa.listFactors();
    for (const f of list?.all ?? []) if (f.status === "unverified") await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Vellumic", issuer: "Vellumic" });
    setBusy(false);
    if (error || !data) return setError(mfaErrorKey(error?.message));
    setState({ kind: "setup", enroll: { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret } });
  }

  async function cancelSetup(enroll: Enroll) {
    reset();
    setState({ kind: "off" });
    await sb.auth.mfa.unenroll({ factorId: enroll.factorId });
  }

  async function confirmSetup(enroll: Enroll, value = code) {
    if (!isFullCode(value) || busy) return;
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: enroll.factorId, code: value });
    if (error) {
      setBusy(false);
      setCode("");
      return setError(mfaErrorKey(error.message));
    }
    reset();
    toast({ message: t("Two-step sign-in is on"), tone: "success" });
    await load();
  }

  async function turnOff(factorId: string) {
    if (!isFullCode(code) || busy) return;
    setBusy(true);
    setError(null);
    const check = await verifyCode(sb, code);
    if (check.error) {
      setBusy(false);
      setCode("");
      return setError(check.error);
    }
    const { error } = await sb.auth.mfa.unenroll({ factorId });
    if (error) {
      setBusy(false);
      return setError(mfaErrorKey(error.message));
    }
    // Drop the session's "code given" level right away.
    await sb.auth.refreshSession();
    reset();
    toast({ message: t("Two-step sign-in is off"), tone: "success" });
    await load();
  }

  async function copySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret.replace(/\s+/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the key is still visible to type */
    }
  }

  const errorLine = error && (
    <p role="alert" className="text-sm font-medium text-[var(--ev-health-ink)]">
      {t(error)}
    </p>
  );

  if (state.kind === "loading")
    return (
      <div className="flex h-10 items-center text-muted" role="status" aria-label={t("Loading…")}>
        <LoaderCircle className="size-4 animate-spin" />
      </div>
    );

  if (state.kind === "error")
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted">{t(state.message)}</p>
        <button type="button" onClick={() => (setState({ kind: "loading" }), void load())} className={btnSecondary}>
          {t("Try again")}
        </button>
      </div>
    );

  if (state.kind === "off")
    return (
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm">
          <span className="inline-flex h-6 items-center rounded-full bg-panel px-2.5 text-xs font-semibold text-muted">{t("Off")}</span>
          {t("Only your password protects your account.")}
        </p>
        <button type="button" onClick={start} disabled={busy} className={btnPrimary}>
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
          {t("Turn on two-step sign-in")}
        </button>
        {errorLine}
      </div>
    );

  if (state.kind === "setup") {
    const { enroll } = state;
    return (
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void confirmSetup(enroll);
        }}
        className="space-y-4 rounded-2xl border border-line bg-panel/40 p-4"
      >
        <ol className="space-y-4">
          <li className="flex flex-col gap-4 sm:flex-row sm:items-start">
            {/* QR codes need a light background to scan, also in dark mode. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG data from Supabase */}
            <img src={enroll.qr} alt={t("QR code for your authenticator app")} width={152} height={152} className="size-[152px] shrink-0 self-center rounded-xl bg-white p-2 ring-1 ring-line sm:self-start" />
            <div className="min-w-0 space-y-2 text-sm">
              <p className="font-semibold">
                <span className="mr-1.5 inline-grid size-5 place-items-center rounded-full bg-brand text-[11px] text-on-brand">1</span>
                {t("Scan this QR code")}
              </p>
              <p className="text-muted">{t("Use an authenticator app such as Google Authenticator, Microsoft Authenticator, 1Password or Authy.")}</p>
              <p className="text-xs text-muted">{t("Can't scan? Enter this key in the app instead:")}</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-lg border border-line bg-surface px-2.5 py-1.5 font-mono text-xs">{groupSecret(enroll.secret)}</code>
                <button
                  type="button"
                  onClick={() => copySecret(enroll.secret)}
                  aria-label={copied ? t("Copied") : t("Copy key")}
                  title={copied ? t("Copied") : t("Copy key")}
                  className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-surface hover:bg-panel"
                >
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                </button>
              </div>
            </div>
          </li>
          <li className="space-y-2 text-sm">
            <p className="font-semibold">
              <span className="mr-1.5 inline-grid size-5 place-items-center rounded-full bg-brand text-[11px] text-on-brand">2</span>
              {t("Enter the 6-digit code the app shows")}
            </p>
            <CodeField label={t("Authenticator code")} value={code} onChange={setCode} onComplete={(c) => void confirmSetup(enroll, c)} size="md" invalid={!!error} className="max-w-[240px]" />
          </li>
        </ol>
        {errorLine}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <button type="button" onClick={() => cancelSetup(enroll)} className={btnSecondary}>
            {t("Cancel")}
          </button>
          <button type="submit" disabled={busy || !isFullCode(code)} className={btnPrimary}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
            {t("Confirm and turn on")}
          </button>
        </div>
      </form>
    );
  }

  // on
  const since = new Date(state.since).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className="inline-flex h-6 items-center gap-1 rounded-full bg-[var(--ev-personal-solid)] px-2.5 text-xs font-semibold text-white">
          <Check className="size-3.5" /> {t("On")}
        </span>
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Smartphone className="size-4" /> {t("Authenticator app · since {date}", { date: since })}
        </span>
      </p>
      {!state.disabling ? (
        <button type="button" onClick={() => (reset(), setState({ ...state, disabling: true }))} className={btnDanger}>
          <ShieldOff className="size-4" />
          {t("Turn off")}
        </button>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void turnOff(state.factorId);
          }}
          className="space-y-3 rounded-2xl border border-line bg-panel/40 p-4"
        >
          <p className="text-sm">{t("Enter a code from your authenticator app to turn two-step sign-in off.")}</p>
          <CodeField label={t("Authenticator code")} value={code} onChange={setCode} size="md" invalid={!!error} className="max-w-[240px]" autoFocus />
          {errorLine}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button type="button" onClick={() => (reset(), setState({ ...state, disabling: false }))} className={btnSecondary}>
              {t("Cancel")}
            </button>
            <button type="submit" disabled={busy || !isFullCode(code)} className={btnDanger}>
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldOff className="size-4" />}
              {t("Turn off two-step sign-in")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
