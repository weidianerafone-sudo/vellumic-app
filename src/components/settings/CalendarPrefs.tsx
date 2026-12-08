"use client";

/** Settings → Calendar: week start, 12/24-hour clock and time zone (saved on this device). */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Globe } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { weekdayNames } from "@/lib/dates";
import {
  DEFAULT_CAL_PREFS,
  allZones,
  deviceZone,
  fmtClock,
  getCalPrefs,
  setCalPrefs,
  subscribeCalPrefs,
  uses12h,
  weekStart,
  zoneOffset,
  zonedNow,
  type CalPrefs,
} from "@/lib/cal-prefs";

export function useCalPrefs(): CalPrefs {
  return useSyncExternalStore(subscribeCalPrefs, getCalPrefs, () => DEFAULT_CAL_PREFS);
}

function Segmented<V extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: { id: V; label: string; sub?: string }[];
  onChange: (v: V) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-panel p-1">
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "flex min-w-0 flex-1 flex-col items-center justify-center rounded-full px-2 py-1.5 text-sm font-semibold leading-tight transition-colors",
            value === o.id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          <span className="truncate">{o.label}</span>
          {o.sub && <span className="truncate text-[11px] font-medium text-muted">{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

export function WeekStartControl() {
  const { t } = useT();
  const prefs = useCalPrefs();
  const names = weekdayNames("long");
  const auto = names[weekStart({ ...prefs, weekStart: "auto" })];
  return (
    <Segmented
      label={t("Week starts on")}
      value={prefs.weekStart === "auto" ? "auto" : String(prefs.weekStart)}
      onChange={(v) => setCalPrefs({ weekStart: v === "auto" ? "auto" : (Number(v) as 0 | 1) })}
      options={[
        { id: "auto", label: t("Automatic"), sub: auto },
        { id: "1", label: names[1] },
        { id: "0", label: names[0] },
      ]}
    />
  );
}

export function ClockControl() {
  const { t } = useT();
  const prefs = useCalPrefs();
  const sample = "14:30";
  return (
    <Segmented
      label={t("Time format")}
      value={prefs.clock}
      onChange={(v) => setCalPrefs({ clock: v })}
      options={[
        { id: "auto", label: t("Automatic"), sub: fmtClock(sample, uses12h({ ...prefs, clock: "auto" })) },
        { id: "24", label: t("24-hour"), sub: fmtClock(sample, false) },
        { id: "12", label: t("12-hour"), sub: fmtClock(sample, true) },
      ]}
    />
  );
}

const field =
  "h-11 w-full rounded-xl border border-line bg-panel/60 px-4 text-sm outline-none transition focus:border-brand/50 focus:bg-surface focus:ring-4 focus:ring-brand/10";

/** "Asia/Jakarta" → "Jakarta"; "America/Argentina/Buenos_Aires" → "Buenos Aires". */
const cityOf = (zone: string) => zone.split("/").at(-1)!.replace(/_/g, " ");

export function TimeZoneControl() {
  const { t, locale } = useT();
  const prefs = useCalPrefs();
  // Zone names and the clock only exist in the browser: fill them after mounting (no hydration mismatch).
  const [mounted, setMounted] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only data, shown after mount
    setMounted(true);
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const zones = useMemo(() => (mounted ? allZones() : []), [mounted]);
  const groups = useMemo(() => {
    const g = new Map<string, string[]>();
    for (const z of zones) {
      const region = z.includes("/") ? z.split("/")[0] : t("Other");
      g.set(region, [...(g.get(region) ?? []), z]);
    }
    return [...g.entries()];
  }, [zones, t]);

  const device = mounted ? deviceZone() : "";
  const now = zonedNow(new Date(), prefs);
  const clock = fmtClock(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
  const day = now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  const label = (z: string) => `${cityOf(z)} (${zoneOffset(z)}) · ${z}`;

  return (
    <div className="space-y-2">
      <select
        value={prefs.timeZone}
        onChange={(e) => setCalPrefs({ timeZone: e.target.value })}
        aria-label={t("Time zone")}
        className={cn(field, "appearance-auto pr-3")}
      >
        <option value="auto">{mounted ? t("Automatic — {zone}", { zone: label(device) }) : t("Automatic")}</option>
        {groups.map(([region, list]) => (
          <optgroup key={region} label={region}>
            {list.map((z) => (
              <option key={z} value={z}>
                {label(z)}
              </option>
            ))}
          </optgroup>
        ))}
        {/* A saved zone this browser doesn't list (rare) still shows as chosen. */}
        {mounted && prefs.timeZone !== "auto" && !zones.includes(prefs.timeZone) && <option value={prefs.timeZone}>{label(prefs.timeZone)}</option>}
      </select>
      {mounted && (
        <p className="flex items-center gap-1.5 text-xs text-muted" aria-live="polite">
          <Globe className="size-3.5 shrink-0" />
          {t("Now: {time}, {day}", { time: clock, day })}
        </p>
      )}
    </div>
  );
}
