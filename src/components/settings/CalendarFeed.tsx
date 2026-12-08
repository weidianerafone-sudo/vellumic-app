"use client";

import { useEffect, useState } from "react";
import { CalendarSync, Check, Copy, LoaderCircle, Power, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { useT } from "@/lib/i18n";
import { btnPrimary, btnSecondary } from "@/components/shell/ui";

/** The link is only shown right after it is made; this browser remembers it so you can copy it again. */
const keyFor = (userId: string) => `vellumic-feed-token:${userId}`;
const readToken = (userId: string) => {
  try {
    return localStorage.getItem(keyFor(userId));
  } catch {
    return null;
  }
};
const writeToken = (userId: string, token: string | null) => {
  try {
    if (token) localStorage.setItem(keyFor(userId), token);
    else localStorage.removeItem(keyFor(userId));
  } catch {
    /* private mode */
  }
};

/** Settings → Connections: a secret .ics link to subscribe to once in Google / Apple Calendar. */
export function CalendarFeed({ userId }: { userId: string }) {
  const { t } = useT();
  const [active, setActive] = useState<boolean | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState<"make" | "off" | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    createClient()
      .from("calendar_feeds")
      .select("user_id")
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return;
        const on = !error && !!data;
        setActive(on);
        setToken(on ? readToken(userId) : null);
        if (!on) writeToken(userId, null);
      });
    return () => {
      live = false;
    };
  }, [userId]);

  const url = token && typeof window !== "undefined" ? `${window.location.origin}/api/calendar/${token}.ics` : "";

  async function make() {
    setBusy("make");
    const { data, error } = await createClient().rpc("create_calendar_feed");
    setBusy(null);
    setConfirmNew(false);
    if (error || !data) return toast({ tone: "error", message: t("Couldn't make the link. Please try again.") });
    writeToken(userId, data);
    setToken(data);
    setActive(true);
    toast({ tone: "success", message: active ? t("New link made. The old one no longer works.") : t("Calendar link is on") });
  }

  async function off() {
    setBusy("off");
    const { error } = await createClient().from("calendar_feeds").delete().eq("user_id", userId);
    setBusy(null);
    if (error) return toast({ tone: "error", message: t("Something went wrong. Please try again.") });
    writeToken(userId, null);
    setToken(null);
    setActive(false);
    toast({ message: t("Calendar link turned off") });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ tone: "error", message: t("Couldn't copy. Select the link and copy it yourself.") });
    }
  }

  return (
    <div className="border-t border-line p-5 md:p-6">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-panel">
          <CalendarSync className="size-5 text-[var(--ev-work-ink)]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t("Calendar subscription link")}</p>
          <p className="mt-0.5 text-sm text-muted">
            {t("Paste this private link once into Google Calendar or Apple Calendar. Your tasks, logs and archive items then show up there and stay up to date by themselves.")}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold",
            active ? "border-[var(--ev-personal)]/40 text-[var(--ev-personal-ink)]" : "border-line text-muted",
          )}
        >
          {active && <Check className="size-3" strokeWidth={3} />}
          {active === null ? "…" : active ? t("On") : t("Off")}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {active === false && (
          <button type="button" onClick={make} disabled={!!busy} className={cn(btnPrimary, "h-10")}>
            {busy === "make" ? <LoaderCircle className="size-4 animate-spin" /> : <CalendarSync className="size-4" />}
            {t("Make my link")}
          </button>
        )}

        {active && token && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              readOnly
              value={url}
              aria-label={t("Calendar subscription link")}
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-panel/60 px-3 font-mono text-xs outline-none focus:border-brand/50"
            />
            <button type="button" onClick={copy} className={cn(btnPrimary, "h-10 shrink-0")}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? t("Copied") : t("Copy link")}
            </button>
          </div>
        )}

        {active && !token && (
          <p className="rounded-xl bg-panel px-3 py-2.5 text-sm text-muted">
            {t("The link is on. For your safety it is only shown on the device where it was made. Make a new link to see it here (the old one stops working).")}
          </p>
        )}

        {active && (
          <div className="flex flex-wrap items-center gap-2">
            {confirmNew ? (
              <>
                <span className="text-xs font-medium text-muted">{t("The old link will stop working. Continue?")}</span>
                <button type="button" onClick={make} disabled={!!busy} className={cn(btnPrimary, "h-9")}>
                  {busy === "make" && <LoaderCircle className="size-4 animate-spin" />}
                  {t("Make a new link")}
                </button>
                <button type="button" onClick={() => setConfirmNew(false)} className={cn(btnSecondary, "h-9")}>
                  {t("Cancel")}
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setConfirmNew(true)} className={cn(btnSecondary, "h-9")}>
                  <RefreshCw className="size-4" /> {t("Make a new link")}
                </button>
                <button type="button" onClick={off} disabled={!!busy} className={cn(btnSecondary, "h-9 text-[var(--ev-health-ink)]")}>
                  {busy === "off" ? <LoaderCircle className="size-4 animate-spin" /> : <Power className="size-4" />}
                  {t("Turn off")}
                </button>
              </>
            )}
          </div>
        )}

        <details className="group rounded-2xl bg-panel/70 px-4 py-3 text-sm">
          <summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">
            {t("How to add it")} <span className="text-muted transition-transform group-open:rotate-90 inline-block">›</span>
          </summary>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted">Google Calendar</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-muted">
                <li>{t("On a computer, open calendar.google.com.")}</li>
                <li>{t("Next to “Other calendars”, click + → “From URL”.")}</li>
                <li>{t("Paste your link and click “Add calendar”.")}</li>
                <li>{t("It appears on your phone too. Google refreshes it every few hours.")}</li>
              </ol>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted">Apple Calendar</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-muted">
                <li>{t("iPhone: Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar.")}</li>
                <li>{t("Mac: Calendar → File → New Calendar Subscription.")}</li>
                <li>{t("Paste your link and save.")}</li>
              </ol>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">{t("Anyone with the link can see these items. If you shared it by mistake, make a new link.")}</p>
        </details>
      </div>
    </div>
  );
}
