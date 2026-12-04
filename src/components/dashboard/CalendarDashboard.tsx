"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import { fromKey, isSameMonth, startOfMonth, toKey, type DateKey } from "@/lib/dates";
import { CATEGORIES, SCHEDULES, type CategoryId, type Mood, type ScheduleId } from "@/lib/mock-data";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { EventManager } from "@/components/ui/event-manager";
import { SidePanel } from "./SidePanel";
import { useT } from "@/lib/i18n";

/** Waits until the shared data is ready, then shows the calendar. */
export function CalendarApp() {
  const store = useVellumicData();
  if (!store) return <DashboardSkeleton />;
  return <CalendarDashboard store={store} />;
}

function toggleInSet<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

const ALL_TYPES = () => new Set<ScheduleId>(SCHEDULES.map((s) => s.id));
const ALL_CATEGORIES = () => new Set<CategoryId>(CATEGORIES.map((c) => c.id));

function CalendarDashboard({ store }: { store: VellumicStore }) {
  const { t } = useT();
  // ---- data (saved in Supabase; see lib/data-store.tsx) ----
  const { todayKey, events, journal, addEvent, updateEvent, deleteEvent, setMood } = store;
  const isEmpty = events.length === 0 && Object.keys(journal).length === 0;

  // ---- view state ----
  const [date, setDate] = useState(() => fromKey(todayKey));
  const [miniMonth, setMiniMonth] = useState(() => startOfMonth(fromKey(todayKey)));
  const [panelKey, setPanelKey] = useState<DateKey | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [types, setTypes] = useState<Set<ScheduleId>>(ALL_TYPES);
  const [categories, setCategories] = useState<Set<CategoryId>>(ALL_CATEGORIES);

  const changeDate = (d: Date) => {
    setDate(d);
    if (!isSameMonth(d, miniMonth)) setMiniMonth(startOfMonth(d));
  };

  // ---- filtering by type & category (search and tags live in the event manager) ----
  const visible = useMemo(
    () => events.filter((e) => types.has(e.kind) && categories.has(e.category)),
    [events, types, categories],
  );
  const showJournal = types.has("journal");

  const markedKeys = useMemo(() => {
    const keys = new Set(visible.map((e) => e.date));
    if (showJournal) for (const k of Object.keys(journal)) keys.add(k);
    return keys;
  }, [visible, journal, showJournal]);

  const categoryCounts = useMemo(() => {
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])) as Record<CategoryId, number>;
    for (const e of events) counts[e.category]++;
    return counts;
  }, [events]);


  const sidePanel = (
    <SidePanel
      miniMonth={miniMonth}
      onMiniMonthChange={setMiniMonth}
      todayKey={todayKey}
      selectedKey={toKey(date)}
      markedKeys={markedKeys}
      onSelectDay={(d) => {
        changeDate(d);
        setDrawerOpen(false);
      }}
      schedules={types}
      onToggleSchedule={(id) => setTypes((s) => toggleInSet(s, id))}
      categories={categories}
      onToggleCategory={(id) => setCategories((s) => toggleInSet(s, id))}
      categoryCounts={categoryCounts}
      onAdd={() => {
        setDrawerOpen(false);
        setPanelKey(toKey(date));
      }}
    />
  );

  return (
    <div className="flex h-full">
      {/* Secondary panel: always visible on large screens */}
      <aside className="scroll-slim hidden w-[288px] shrink-0 overflow-y-auto border-r border-line bg-panel lg:block">
        {sidePanel}
      </aside>

      {/* Same panel as a drawer on tablets / phones */}
      <Overlay open={drawerOpen} onClose={() => setDrawerOpen(false)} side="left" label={t("Calendar panel")}>
        {sidePanel}
      </Overlay>

      <section className="flex min-w-0 flex-1 flex-col bg-surface">
        {isEmpty && <WelcomeBanner onLoadSample={store.loadSampleData} />}
        <EventManager
          className="flex-1"
          events={visible}
          todayKey={todayKey}
          date={date}
          onDateChange={changeDate}
          journal={showJournal ? journal : null}
          onEventCreate={(day, e) => void addEvent(day, e)}
          onEventUpdate={(id, patch, scope) => void updateEvent(id, patch, scope)}
          onEventDelete={(id, scope) => void deleteEvent(id, scope)}
          dayKey={panelKey}
          onDayKeyChange={(key) => {
            setPanelKey(key);
            if (key) changeDate(fromKey(key));
          }}
          onSetMood={(day, mood: Mood) => void setMood(day, mood)}
          onOpenSidebar={() => setDrawerOpen(true)}
          types={types}
          onToggleType={(id) => setTypes((s) => toggleInSet(s, id))}
          categories={categories}
          onToggleCategory={(id) => setCategories((s) => toggleInSet(s, id))}
          onClearFilters={() => {
            setTypes(ALL_TYPES());
            setCategories(ALL_CATEGORIES());
          }}
        />
      </section>

    </div>
  );
}

/** Slide-in panel with a dimmed backdrop. Closes on Escape or backdrop click. */
function Overlay({
  open,
  onClose,
  side,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  side: "left" | "right";
  label: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div
      className={`fixed inset-0 z-40 ${open ? "" : "pointer-events-none"} ${side === "left" ? "lg:hidden" : ""}`}
      aria-hidden={!open}
    >
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-black/30 backdrop-blur-[2px] transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`scroll-slim absolute inset-y-0 overflow-y-auto bg-surface shadow-[0_24px_60px_-12px_rgb(0_0_0/0.35)] transition-transform duration-300 ease-out ${
          side === "left"
            ? `left-0 w-[300px] bg-panel ${open ? "translate-x-0" : "-translate-x-full"}`
            : `right-0 w-full sm:w-[420px] ${open ? "translate-x-0" : "translate-x-full"}`
        }`}
      >
        {open && children}
      </div>
    </div>
  );
}

/** Shown to new users whose calendar is still empty. */
function WelcomeBanner({ onLoadSample }: { onLoadSample: () => Promise<void> }) {
  const [loading, setLoading] = useState(false);
  const { t } = useT();
  return (
    <div className="mx-4 mt-4 flex flex-col gap-3 rounded-2xl border border-line bg-brand-soft p-4 sm:flex-row sm:items-center md:mx-6 lg:mx-8">
      <Sparkles className="hidden size-5 shrink-0 text-brand sm:block" />
      <p className="flex-1 text-sm">
        <span className="font-bold">{t("Welcome to Vellumic!")}</span>{" "}
        <span className="text-muted">
          {t("Click “New event” or the + on any day to add something. Or load some sample data to explore.")}
        </span>
      </p>
      <button
        type="button"
        disabled={loading}
        onClick={async () => {
          setLoading(true);
          await onLoadSample();
          setLoading(false);
        }}
        className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:opacity-60"
      >
        {loading && <LoaderCircle className="size-4 animate-spin" />}
        {t("Load sample data")}
      </button>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex h-full animate-pulse">
      <div className="hidden w-[288px] border-r border-line bg-panel lg:block" />
      <div className="flex-1 p-8">
        <div className="mb-8 h-9 w-64 rounded-xl bg-line" />
        <div className="grid h-[70%] grid-cols-7 gap-px rounded-xl bg-line" />
      </div>
    </div>
  );
}
