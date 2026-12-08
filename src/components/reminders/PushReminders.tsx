"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { LoaderCircle, Smartphone } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { currentSubscription, disablePush, enablePush, pushSupport, type PushSupport } from "@/lib/push";
import { useReminderSettings } from "@/lib/reminders";

const noop = () => () => {};

/** "Also when Vellumic is closed": Web Push for this browser. */
export function PushReminders({ Switch }: { Switch: (p: { checked: boolean; label: string; onChange: (v: boolean) => void }) => React.ReactNode }) {
  const { t } = useT();
  const settings = useReminderSettings();
  const support = useSyncExternalStore<PushSupport>(noop, pushSupport, () => "unsupported");
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (support !== "ok") return;
    let live = true;
    currentSubscription().then((s) => live && setOn(!!s));
    return () => {
      live = false;
    };
  }, [support]);

  async function toggle(v: boolean) {
    setBusy(true);
    setMsg(null);
    if (v) {
      const r = await enablePush(settings);
      if (r === "ok") setOn(true);
      else setMsg(r === "denied" ? t("Notifications are blocked for this site. Allow them in your browser's site settings, then reload.") : t("Couldn't turn this on. Check your connection and try again."));
    } else {
      await disablePush();
      setOn(false);
    }
    setBusy(false);
  }

  const nothingChosen = !settings.journal && !settings.tasks;

  return (
    <div className="space-y-2 border-t border-line pt-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-panel">
          <Smartphone className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t("Also when Vellumic is closed")}</p>
          <p className="text-xs text-muted">{t("Reminders arrive on this device even when the app or tab is closed.")}</p>
        </div>
        {support === "ok" &&
          (busy || on === null ? (
            <LoaderCircle className="mt-1 size-5 animate-spin text-muted" aria-label={t("Loading…")} />
          ) : (
            <Switch checked={on} label={t("Also when Vellumic is closed")} onChange={toggle} />
          ))}
      </div>

      {support === "ios-install" && (
        <Note>{t("On iPhone and iPad this needs iOS 16.4 or newer and Vellumic on your Home Screen: tap Share → “Add to Home Screen”, open Vellumic from there, then turn this on.")}</Note>
      )}
      {support === "unsupported" && <Note>{t("This browser can't receive reminders while it is closed.")}</Note>}
      {support === "no-key" && <Note>{t("Closed-app reminders aren't set up on this server yet.")}</Note>}
      {support === "ok" && on && nothingChosen && <Note>{t("Turn on the journal nudge or task reminders above to choose what arrives.")}</Note>}
      {msg && <Note tone="alert">{msg}</Note>}
    </div>
  );
}

function Note({ children, tone }: { children: React.ReactNode; tone?: "alert" }) {
  return (
    <p
      className={cn(
        "rounded-2xl p-3 text-xs leading-relaxed",
        tone === "alert" ? "bg-[color-mix(in_oklab,var(--ev-health)_12%,transparent)] font-medium text-[var(--ev-health-ink)]" : "bg-panel text-muted",
      )}
    >
      {children}
    </p>
  );
}
