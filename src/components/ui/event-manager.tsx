"use client";

/**
 * Event manager calendar (month / week / day / list), adapted from the
 * shadcn "event-manager" component for Vellumic:
 * - events are Vellumic items (tasks, daily logs, moments, projects, findings)
 *   saved through the callbacks (Supabase in the app),
 * - week/day views draw events by their real start and end time,
 * - colours follow the Vellumic category colours and the black/white theme.
 */
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { endOf } from "@/lib/time";
import {
  CalendarArrowDown,
  CalendarArrowRight,
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Grid3x3,
  List,
  PanelLeft,
  Plus,
  Search,
  Tag,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  addDays,
  addMonths,
  fromKey,
  isSameMonth,
  monthGrid,
  toKey,
  weekdays,
  type DateKey,
} from "@/lib/dates";
import { currentLocale, useT, type T } from "@/lib/i18n";
import {
  CATEGORIES,
  MOODS,
  SCHEDULES,
  TAGS,
  categoryColor, categoryOf,
  type CalEvent,
  type CategoryId,
  type EventKind,
  type JournalEntry,
  type Mood,
  type ScheduleId,
} from "@/lib/mock-data";
import type { EventPatch, NewEvent, SeriesScope } from "@/lib/data-store";
import { EventMeta } from "@/components/ui/event-meta";
import { downloadIcs } from "@/lib/ics";
import { toast } from "@/lib/toast";
import { useCoarsePointer } from "@/lib/use-coarse-pointer";
import {
  EventEditor,
  draftFromEvent,
  draftToFields,
  newDraft,
  repeatOf,
  TYPE_LABEL,
  type DeleteScope,
  type Draft,
} from "@/components/ui/event-editor";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type Event = CalEvent;
export type CalendarView = "month" | "week" | "day" | "list";

export interface EventManagerProps {
  /** Items to show (already filtered by type/category). */
  events: CalEvent[];
  todayKey: DateKey;
  /** The date the calendar is looking at (controlled). */
  date: Date;
  onDateChange: (d: Date) => void;
  /** Journal entries, to show a mood dot on each day. Pass null to hide. */
  journal?: Record<DateKey, JournalEntry> | null;
  onEventCreate: (date: DateKey, e: NewEvent) => void;
  onEventUpdate: (id: string, patch: EventPatch, scope?: SeriesScope) => void;
  onEventDelete: (id: string, scope?: SeriesScope) => void;
  /** The day whose sheet is open (controlled), or null. Clicking a day opens it. */
  dayKey: DateKey | null;
  onDayKeyChange: (key: DateKey | null) => void;
  /** Set the journal mood from the day sheet. */
  onSetMood?: (date: DateKey, mood: Mood) => void;
  /** Shown on tablets/phones to open the calendar side panel. */
  onOpenSidebar?: () => void;
  /** Type and category filters, shared with the side panel. */
  types: Set<ScheduleId>;
  onToggleType: (id: ScheduleId) => void;
  categories: Set<CategoryId>;
  onToggleCategory: (id: CategoryId) => void;
  onClearFilters: () => void;
  defaultView?: CalendarView;
  className?: string;
}

// ------------------------------------------------------------------ helpers

const HOUR_PX = 52;
const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (t?: string) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : 0);
const fromMin = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const isArchive = (k: EventKind) => k === "moments" || k === "projects" || k === "findings";

const EVENT_TYPES = SCHEDULES.filter((s) => s.id !== "journal");

/** Start and end in minutes after midnight (end defaults to +1h, or +30m for logs). */
function span(e: CalEvent): [number, number] {
  const start = toMin(e.time);
  let end = e.endTime ? toMin(e.endTime) : start + (e.kind === "log" ? 30 : 60);
  if (end <= start) end = start + 30;
  return [start, Math.min(end, 24 * 60)];
}

function durationLabel(e: CalEvent, t: T) {
  if (!e.time) return t("All day");
  const [s, en] = span(e);
  const mins = en - s;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${e.time} – ${fromMin(en)} · ${h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`}`;
}

/** Side-by-side columns for overlapping timed events in one day. */
function layoutDay(events: CalEvent[]) {
  const sorted = [...events].sort((a, b) => span(a)[0] - span(b)[0] || span(b)[1] - span(a)[1]);
  const out: { e: CalEvent; lane: number; lanes: number }[] = [];
  let cluster: { e: CalEvent; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    out.push(...cluster.map((c) => ({ ...c, lanes: laneEnds.length })));
    cluster = [];
    laneEnds = [];
  };
  for (const e of sorted) {
    const [s, en] = span(e);
    if (s >= clusterEnd && cluster.length) flush();
    let lane = laneEnds.findIndex((end) => end <= s);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(en);
    } else laneEnds[lane] = en;
    cluster.push({ e, lane });
    clusterEnd = Math.max(clusterEnd, en);
  }
  flush();
  return out;
}

function startOfWeek(d: Date) {
  return addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -d.getDay());
}

function readDraggedId(ev: DragEvent) {
  return ev.dataTransfer.getData("text/vellumic-event") || ev.dataTransfer.getData("text/plain");
}

// ------------------------------------------------------------------ main

export function EventManager(p: EventManagerProps) {
  const { t } = useT();
  const [view, setView] = useState<CalendarView>(p.defaultView ?? "month");
  const coarse = useCoarsePointer();
  const [query, setQuery] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [hover, setHover] = useState<{ e: CalEvent; rect: DOMRect } | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return p.events.filter((e) => {
      if (tags.length && !e.tags?.some((tag) => tags.includes(tag))) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.notes?.toLowerCase().includes(q) ||
        e.tags?.some((tag) => tag.toLowerCase().includes(q)) ||
        TYPE_LABEL[e.kind].toLowerCase().includes(q) ||
        t(TYPE_LABEL[e.kind]).toLowerCase().includes(q)
      );
    });
  }, [p.events, query, tags, t]);

  const byDay = useMemo(() => {
    const map = new Map<DateKey, CalEvent[]>();
    for (const e of [...filtered].sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""))) {
      map.set(e.date, [...(map.get(e.date) ?? []), e]);
    }
    return map;
  }, [filtered]);

  const typeOff = EVENT_TYPES.length - EVENT_TYPES.filter((x) => p.types.has(x.id)).length;
  const catOff = CATEGORIES.length - p.categories.size;
  const hasFilters = typeOff > 0 || catOff > 0 || tags.length > 0 || !!query;

  // ---- navigation ----
  function navigate(dir: -1 | 1) {
    if (view === "month" || view === "list") p.onDateChange(addMonths(p.date, dir));
    else p.onDateChange(addDays(p.date, view === "week" ? 7 * dir : dir));
  }

  const title =
    view === "day"
      ? p.date.toLocaleDateString(currentLocale(), { weekday: "long", month: "long", day: "numeric" })
      : view === "week"
        ? weekTitle(p.date, currentLocale())
        : p.date.toLocaleDateString(currentLocale(), { month: "long", year: "numeric" });
  // Phones: a shorter title so the arrows stay on the same row.
  const shortTitle =
    view === "day"
      ? p.date.toLocaleDateString(currentLocale(), { weekday: "short", day: "numeric", month: "short" })
      : view === "week"
        ? weekTitle(p.date, currentLocale(), false)
        : p.date.toLocaleDateString(currentLocale(), { month: "short", year: "numeric" });

  // ---- create / edit ----
  function openCreate(date: DateKey, time?: string) {
    setHover(null);
    setDraft(newDraft(date, time));
  }

  function openEdit(e: CalEvent) {
    // A finished touch drag also fires a click: don't open the editor for it.
    if (touch.current.justDropped) return;
    setHover(null);
    setDraft(draftFromEvent(e));
  }

  function save(d: Draft, scope: DeleteScope) {
    const fields = draftToFields(d);
    if (d.id) p.onEventUpdate(d.id, { ...fields, date: d.date }, { series: scope === "following" });
    else p.onEventCreate(d.date, { ...fields, ...repeatOf(d) });
    setDraft(null);
  }

  // ---- drag & drop (mouse: native drag; touch: press and hold, then move) ----
  function moveToDay(id: string, key: DateKey) {
    const e = p.events.find((x) => x.id === id);
    if (e && e.date !== key) p.onEventUpdate(id, { date: key });
  }

  /** Drop in the hour grid: snap to 30 minutes and keep the duration. */
  function moveToTime(id: string, key: DateKey, clientY: number, column: HTMLElement) {
    const e = p.events.find((x) => x.id === id);
    if (!e) return;
    if (isArchive(e.kind)) return moveToDay(id, key);
    const rect = column.getBoundingClientRect();
    const minutes = Math.max(0, Math.min(23 * 60 + 30, Math.round(((clientY - rect.top) / HOUR_PX) * 2) * 30));
    const [s, en] = e.time ? span(e) : [0, 60];
    const start = fromMin(minutes);
    const end = fromMin(Math.min(minutes + (en - s), 23 * 60 + 59));
    if (e.date === key && e.time === start && e.endTime === end) return;
    p.onEventUpdate(id, { date: key, time: start, endTime: end });
  }

  const root = useRef<HTMLDivElement>(null);
  const touch = useRef<{
    id: string | null;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout> | null;
    active: boolean;
    justDropped: boolean;
  }>({ id: null, x: 0, y: 0, timer: null, active: false, justDropped: false });
  const [ghost, setGhost] = useState<{ e: CalEvent; x: number; y: number } | null>(null);

  /** The drop zone under a finger, if any. */
  function zoneAt(x: number, y: number) {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const time = el?.closest<HTMLElement>("[data-drop-time]");
    if (time) return { key: time.dataset.dropTime as DateKey, time: time as HTMLElement | null, el };
    const day = el?.closest<HTMLElement>("[data-drop-day]");
    if (day) return { key: day.dataset.dropDay as DateKey, time: null, el };
    return null;
  }

  // Touch moves are handled on the calendar itself, not passively, so the page
  // doesn't scroll while an item is being dragged.
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const t = touch.current;
    let scrollBy = 0;
    let scroller: HTMLElement | null = null;
    let frame = 0;
    const autoScroll = () => {
      if (scroller && scrollBy) scroller.scrollTop += scrollBy;
      frame = t.active ? requestAnimationFrame(autoScroll) : 0;
    };
    const cancel = () => {
      if (t.timer) clearTimeout(t.timer);
      t.timer = null;
      t.id = null;
      t.active = false;
      scrollBy = 0;
      cancelAnimationFrame(frame);
      frame = 0;
      setGhost(null);
      setDragOverKey(null);
    };
    const onMove = (ev: TouchEvent) => {
      if (!t.id) return;
      const point = ev.touches[0];
      if (!point) return;
      if (!t.active) {
        // Moved before the hold finished: this is a scroll, not a drag.
        if (Math.hypot(point.clientX - t.x, point.clientY - t.y) > 10) cancel();
        return;
      }
      if (ev.cancelable) ev.preventDefault();
      if (!frame) frame = requestAnimationFrame(autoScroll);
      setGhost((g) => (g ? { ...g, x: point.clientX, y: point.clientY } : g));
      const zone = zoneAt(point.clientX, point.clientY);
      setDragOverKey(zone ? (zone.time ? `${zone.key}-t` : zone.key) : null);
      // Scroll the hour grid (or list) when the finger nears its edge.
      scroller = zone?.el?.closest<HTMLElement>(".overflow-y-auto, .overflow-auto") ?? null;
      scrollBy = 0;
      if (scroller) {
        const r = scroller.getBoundingClientRect();
        if (point.clientY < r.top + 48) scrollBy = -8;
        else if (point.clientY > r.bottom - 48) scrollBy = 8;
      }
    };
    const onEnd = (ev: TouchEvent) => {
      if (!t.id) return;
      if (t.active) {
        const point = ev.changedTouches[0];
        const id = t.id;
        const zone = point ? zoneAt(point.clientX, point.clientY) : null;
        if (zone && point) {
          if (zone.time) moveToTime(id, zone.key, point.clientY, zone.time);
          else moveToDay(id, zone.key);
        }
        t.justDropped = true;
        setTimeout(() => (t.justDropped = false), 400);
      }
      cancel();
    };
    node.addEventListener("touchmove", onMove, { passive: false });
    node.addEventListener("touchend", onEnd);
    node.addEventListener("touchcancel", cancel);
    return () => {
      node.removeEventListener("touchmove", onMove);
      node.removeEventListener("touchend", onEnd);
      node.removeEventListener("touchcancel", cancel);
      cancel();
    };
    // moveToDay/moveToTime read the latest props through p; re-binding on every change is fine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.events]);

  function dragProps(e: CalEvent) {
    const movable = !e.id.startsWith("temp-");
    return {
      // Phones use the press-and-hold drag below; the browser's own drag would cancel it.
      draggable: movable && !coarse,
      "data-touch-drag": movable ? "" : undefined,
      onDragStart: (ev: DragEvent) => {
        setHover(null);
        ev.dataTransfer.setData("text/vellumic-event", e.id);
        ev.dataTransfer.effectAllowed = "move";
      },
      onDragEnd: () => setDragOverKey(null),
      onTouchStart: (ev: React.TouchEvent) => {
        const point = ev.touches[0];
        if (!movable || !point || ev.touches.length > 1) return;
        const t = touch.current;
        if (t.timer) clearTimeout(t.timer);
        t.id = e.id;
        t.x = point.clientX;
        t.y = point.clientY;
        t.active = false;
        t.timer = setTimeout(() => {
          t.timer = null;
          t.active = true;
          setHover(null);
          setGhost({ e, x: t.x, y: t.y });
          // Browsers only allow a buzz after the page has been tapped once.
          if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
        }, 380);
      },
      // Long-press would otherwise open the phone's context menu.
      onContextMenu: (ev: React.MouseEvent) => {
        if (touch.current.id) ev.preventDefault();
      },
    };
  }

  function dropOnDay(key: DateKey) {
    return {
      "data-drop-day": key,
      onDragOver: (ev: DragEvent) => {
        ev.preventDefault();
        setDragOverKey(key);
      },
      onDragLeave: () => setDragOverKey((k) => (k === key ? null : k)),
      onDrop: (ev: DragEvent) => {
        ev.preventDefault();
        setDragOverKey(null);
        moveToDay(readDraggedId(ev), key);
      },
    };
  }

  function dropOnTime(key: DateKey) {
    return {
      "data-drop-time": key,
      onDragOver: (ev: DragEvent) => {
        ev.preventDefault();
        setDragOverKey(`${key}-t`);
      },
      onDragLeave: () => setDragOverKey(null),
      onDrop: (ev: DragEvent) => {
        ev.preventDefault();
        setDragOverKey(null);
        moveToTime(readDraggedId(ev), key, ev.clientY, ev.currentTarget as HTMLElement);
      },
    };
  }

  const showHover = (e: CalEvent) => (ev: React.MouseEvent) =>
    setHover({ e, rect: (ev.currentTarget as HTMLElement).getBoundingClientRect() });

  const shared = { byDay, dragProps, openEdit, showHover, hideHover: () => setHover(null), dragOverKey };

  // ---- swipe left / right on phones to go to the next / previous period ----
  const swipe = useRef<{ x: number; y: number; at: number; skip: boolean } | null>(null);
  function onSwipeStart(ev: React.TouchEvent) {
    const pt = ev.touches[0];
    if (!pt || ev.touches.length > 1) return (swipe.current = null);
    // Rows that scroll sideways keep their own swipe.
    const row = (ev.target as HTMLElement).closest<HTMLElement>(".overflow-x-auto, .overflow-auto");
    swipe.current = { x: pt.clientX, y: pt.clientY, at: Date.now(), skip: !!row && row.scrollWidth > row.clientWidth + 1 };
  }
  function onSwipeEnd(ev: React.TouchEvent) {
    const s = swipe.current;
    swipe.current = null;
    const pt = ev.changedTouches[0];
    if (!s || !pt || s.skip || touch.current.active || touch.current.justDropped) return;
    const dx = pt.clientX - s.x;
    const dy = pt.clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - s.at < 700) navigate(dx < 0 ? 1 : -1);
  }

  return (
    <div ref={root} className={cn("flex min-h-0 flex-col", p.className)}>
      {ghost && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[60] w-44 -translate-x-1/2 -translate-y-[130%] rotate-[-3deg] animate-in zoom-in-95"
          style={{ left: ghost.x, top: ghost.y }}
        >
          <div
            className="flex items-center gap-1.5 truncate rounded-lg px-2.5 py-1.5 text-xs font-bold text-white shadow-[0_16px_32px_-8px_rgb(0_0_0/0.45)] ring-2 ring-white/70"
            style={{ backgroundColor: categoryColor(ghost.e.category) }}
          >
            {ghost.e.time && <span className="opacity-80 tabular-nums">{ghost.e.time}</span>}
            <span className="truncate">{ghost.e.title}</span>
          </div>
        </div>
      )}
      {/* ---------------- toolbar ---------------- */}
      <div className="space-y-3 border-b border-line px-4 py-4 md:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none sm:gap-3">
          {p.onOpenSidebar && (
            <Button variant="outline" size="icon" onClick={p.onOpenSidebar} aria-label={t("Open calendar panel")} className="lg:hidden">
              <PanelLeft className="h-4 w-4" />
            </Button>
          )}
          <DatePicker
            value={toKey(p.date)}
            onChange={(k) => p.onDateChange(fromKey(k))}
            todayKey={p.todayKey}
            className="group -mx-2 flex min-w-0 items-center gap-1.5 rounded-2xl px-2 py-1 text-left transition-colors hover:bg-panel"
            trigger={
              <>
                <h1 className="min-w-0 truncate text-[20px] font-extrabold tracking-tight sm:text-[22px] md:text-[28px]">
                  <span className="sm:hidden">{shortTitle}</span>
                  <span className="hidden sm:inline">{view === "list" ? `${title} · ${t("List")}` : title}</span>
                </h1>
                <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-data-[state=open]:rotate-180" />
              </>
            }
          />
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:ml-0">
            <Button variant="outline" size="icon" onClick={() => navigate(-1)} aria-label={t("Previous")} className="h-9 w-9">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => p.onDateChange(fromKey(p.todayKey))}>
              {t("Today")}
            </Button>
            <Button variant="outline" size="icon" onClick={() => navigate(1)} aria-label={t("Next")} className="h-9 w-9">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          </div>

          <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
            {/* Phones: full-width segmented control with labels */}
            <div className="flex h-10 min-w-0 flex-1 items-center gap-0.5 rounded-full border border-line bg-panel p-1 sm:hidden" role="tablist" aria-label={t("View")}>
              {VIEWS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={view === id}
                  onClick={() => setView(id)}
                  className={cn(
                    "flex h-full min-w-0 flex-1 items-center justify-center gap-1 rounded-full text-[11px] font-semibold transition-colors",
                    view === id ? "bg-surface text-ink shadow-sm" : "text-muted",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span className="truncate">{t(label)}</span>
                </button>
              ))}
            </div>
            {/* Larger screens: segmented buttons */}
            <div className="hidden items-center gap-0.5 rounded-full border border-line bg-panel p-1 sm:flex" role="tablist">
              {VIEWS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={view === id}
                  onClick={() => setView(id)}
                  className={cn(
                    "flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors",
                    view === id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{t(label)}</span>
                </button>
              ))}
            </div>
            <Button
              variant="outline"
              size="icon"
              className="size-10 shrink-0 sm:size-9"
              disabled={!filtered.length}
              aria-label={t("Export to Google Calendar (.ics)")}
              title={t("Export what you see to Google Calendar (.ics)")}
              onClick={() => {
                downloadIcs(filtered, `vellumic-${p.todayKey}.ics`);
                toast({
                  message: t(filtered.length === 1 ? "Calendar file downloaded ({n} item)" : "Calendar file downloaded ({n} items)", {
                    n: filtered.length,
                  }),
                  tone: "success",
                });
              }}
            >
              <CalendarArrowDown className="size-4" />
            </Button>
            <Button
              onClick={() => openCreate(p.dayKey ?? (view === "day" ? toKey(p.date) : p.todayKey))}
              className="h-10 w-10 shrink-0 px-0 sm:h-9 sm:w-auto sm:px-4"
              aria-label={t("New event")}
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">{t("New event")}</span>
            </Button>
          </div>
        </div>

        {/* Search + filters */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Search events, notes or tags…")}
              aria-label={t("Search events")}
              className="h-9 rounded-full bg-panel pl-10"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t("Clear search")}
                className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-line hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <FilterMenu label={t("Types")} count={typeOff ? EVENT_TYPES.length - typeOff : 0}>
              <DropdownMenuLabel>{t("Show types")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {SCHEDULES.map((s) => (
                <DropdownMenuCheckboxItem
                  key={s.id}
                  checked={p.types.has(s.id)}
                  onCheckedChange={() => p.onToggleType(s.id)}
                  onSelect={(e) => e.preventDefault()}
                >
                  {t(s.label)}
                </DropdownMenuCheckboxItem>
              ))}
            </FilterMenu>
            <FilterMenu label={t("Categories")} count={catOff ? p.categories.size : 0}>
              <DropdownMenuLabel>{t("Show categories")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {CATEGORIES.map((c) => (
                <DropdownMenuCheckboxItem
                  key={c.id}
                  checked={p.categories.has(c.id)}
                  onCheckedChange={() => p.onToggleCategory(c.id)}
                  onSelect={(e) => e.preventDefault()}
                >
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                    {t(c.label)}
                  </span>
                </DropdownMenuCheckboxItem>
              ))}
            </FilterMenu>
            <FilterMenu label={t("Tags")} icon={Tag} count={tags.length}>
              <DropdownMenuLabel>{t("Only with tag")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {TAGS.map((tag) => (
                <DropdownMenuCheckboxItem
                  key={tag}
                  checked={tags.includes(tag)}
                  onCheckedChange={(on) => setTags((prev) => (on ? [...prev, tag] : prev.filter((x) => x !== tag)))}
                  onSelect={(e) => e.preventDefault()}
                >
                  {tag}
                </DropdownMenuCheckboxItem>
              ))}
            </FilterMenu>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-9 shrink-0"
                onClick={() => {
                  setQuery("");
                  setTags([]);
                  p.onClearFilters();
                }}
              >
                <X className="h-4 w-4" /> {t("Clear")}
              </Button>
            )}
          </div>
        </div>

        {/* Active filter chips */}
        {(tags.length > 0 || typeOff > 0 || catOff > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted">{t("Showing:")}</span>
            {typeOff > 0 &&
              EVENT_TYPES.filter((x) => p.types.has(x.id)).map((x) => (
                <Chip key={x.id} onRemove={() => p.onToggleType(x.id)}>
                  {t(x.label)}
                </Chip>
              ))}
            {catOff > 0 &&
              CATEGORIES.filter((c) => p.categories.has(c.id)).map((c) => (
                <Chip key={c.id} onRemove={() => p.onToggleCategory(c.id)}>
                  <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} /> {t(c.label)}
                </Chip>
              ))}
            {tags.map((tag) => (
              <Chip key={tag} onRemove={() => setTags((prev) => prev.filter((x) => x !== tag))}>
                #{tag}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {/* ---------------- views ---------------- */}
      <div className="flex min-h-0 flex-1 flex-col" onTouchStart={onSwipeStart} onTouchEnd={onSwipeEnd}>
        {view === "month" && (
          <MonthView
            {...shared}
            month={p.date}
            todayKey={p.todayKey}
            journal={p.journal ?? null}
            activeKey={p.dayKey}
            onOpenDay={p.onDayKeyChange}
            dropOnDay={dropOnDay}
          />
        )}
        {view === "day" && <DayStrip date={p.date} todayKey={p.todayKey} byDay={byDay} onPick={p.onDateChange} />}
        {(view === "week" || view === "day") && (
          <div className={cn("flex min-h-0 flex-1", view === "day" && "lg:divide-x lg:divide-line")}>
          <TimeGridView
            {...shared}
            days={view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(p.date), i)) : [p.date]}
            todayKey={p.todayKey}
            journal={p.journal ?? null}
            activeKey={p.dayKey}
            onOpenDay={p.onDayKeyChange}
            onCreate={openCreate}
            dropOnDay={dropOnDay}
            dropOnTime={dropOnTime}
            detailed={view === "day"}
          />
          {view === "day" && (
            <DaySummary
              dayKey={toKey(p.date)}
              events={byDay.get(toKey(p.date)) ?? []}
              journal={p.journal ?? null}
              onOpen={openEdit}
              onNew={() => openCreate(toKey(p.date))}
              onToggleDone={(e) => p.onEventUpdate(e.id, { done: !e.done })}
            />
          )}
          </div>
        )}
        {view === "list" && (
          <ListView
            events={filtered.filter((e) => isSameMonth(fromKey(e.date), p.date))}
            todayKey={p.todayKey}
            onOpen={openEdit}
            onToggleDone={(e) => p.onEventUpdate(e.id, { done: !e.done })}
          />
        )}
      </div>

      {hover && <HoverCard e={hover.e} rect={hover.rect} />}

      {/* ---------------- day sheet: everything for one day in one place ---------------- */}
      <DaySheet
        dayKey={p.dayKey}
        todayKey={p.todayKey}
        events={p.dayKey ? (p.events.filter((e) => e.date === p.dayKey)) : []}
        journal={p.dayKey && p.journal ? p.journal[p.dayKey] : undefined}
        showMood={!!p.journal && !!p.onSetMood}
        editing={!!draft}
        onClose={() => p.onDayKeyChange(null)}
        onMove={(delta) => p.dayKey && p.onDayKeyChange(toKey(addDays(fromKey(p.dayKey), delta)))}
        onNew={() => p.dayKey && openCreate(p.dayKey)}
        onOpen={openEdit}
        onToggleDone={(e) => p.onEventUpdate(e.id, { done: !e.done })}
        onQuickAdd={(title) => p.dayKey && p.onEventCreate(p.dayKey, { title, kind: "tasks", category: "work" })}
        onSetMood={(m) => p.dayKey && p.onSetMood?.(p.dayKey, m)}
        onMoveItem={(e, date) => {
          if (date === e.date) return;
          p.onEventUpdate(e.id, { date });
          toast({ message: t("Moved to {date}", { date: fromKey(date).toLocaleDateString(currentLocale(), { weekday: "short", day: "numeric", month: "short" }) }), tone: "success" });
        }}
      />

      {/* ---------------- create / edit dialog ---------------- */}
      <EventEditor
        draft={draft}
        setDraft={setDraft}
        todayKey={p.todayKey}
        onSave={save}
        onClose={() => setDraft(null)}
        onDelete={
          draft?.id
            ? (scope) => {
                p.onEventDelete(draft.id!, { series: scope === "following" });
                setDraft(null);
              }
            : undefined
        }
      />
    </div>
  );
}

const VIEWS: { id: CalendarView; label: string; icon: typeof CalendarIcon }[] = [
  { id: "month", label: "Month", icon: CalendarIcon },
  { id: "week", label: "Week", icon: Grid3x3 },
  { id: "day", label: "Day", icon: Clock },
  { id: "list", label: "List", icon: List },
];

/** "Dec 1 – 7, 2026" (English) or "1–7 Des 2026" (Indonesian). */
function weekTitle(d: Date, locale: string, withYear = true) {
  const s = startOfWeek(d);
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", ...(withYear && { year: "numeric" }) }).formatRange(
    s,
    addDays(s, 6),
  );
}

function FilterMenu({
  label,
  count,
  icon: Icon = Filter,
  children,
}: {
  label: string;
  count: number;
  icon?: typeof Filter;
  children: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 shrink-0 bg-transparent">
          <Icon className="h-4 w-4" />
          {label}
          {count > 0 && (
            <Badge variant="default" className="ml-0.5 h-5 px-1.5">
              {count}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Chip({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  const { t } = useT();
  return (
    <Badge variant="secondary" className="gap-1.5 py-1 font-medium">
      {children}
      <button type="button" onClick={onRemove} aria-label={t("Remove filter")} className="text-muted hover:text-ink">
        <X className="h-3 w-3" />
      </button>
    </Badge>
  );
}

// ------------------------------------------------------------------ event chip

type Shared = {
  byDay: Map<DateKey, CalEvent[]>;
  dragProps: (e: CalEvent) => object;
  openEdit: (e: CalEvent) => void;
  showHover: (e: CalEvent) => (ev: React.MouseEvent) => void;
  hideHover: () => void;
  dragOverKey: string | null;
};

function EventChip({ e, shared, className }: { e: CalEvent; shared: Shared; className?: string }) {
  const Icon = e.done ? Check : KIND_ICON[e.kind];
  return (
    <button
      type="button"
      {...shared.dragProps(e)}
      onClick={(ev) => {
        ev.stopPropagation();
        shared.openEdit(e);
      }}
      onMouseEnter={shared.showHover(e)}
      onMouseLeave={shared.hideHover}
      className={cn(
        "flex w-full cursor-pointer items-center gap-1 rounded-md px-1.5 py-[3px] text-left text-[11.5px] font-semibold leading-tight text-white shadow-[0_1px_2px_rgb(0_0_0/0.12)] transition-transform animate-in fade-in slide-in-from-top-1 hover:-translate-y-px hover:shadow-md active:cursor-grabbing",
        e.done && "opacity-60",
        className,
      )}
      style={{ backgroundColor: categoryColor(e.category) }}
    >
      {Icon && <Icon className="size-3 shrink-0" strokeWidth={2.5} />}
      {e.time && (
        <span className="shrink-0 font-medium tabular-nums opacity-80">
          {e.time}
          <span className="hidden 2xl:inline">–{endOf(e)}</span>
        </span>
      )}
      <span className={cn("truncate", e.done && "line-through")}>{e.title}</span>
    </button>
  );
}

/** Details card that follows the hovered event (fixed, so cells never clip it). */
function HoverCard({ e, rect }: { e: CalEvent; rect: DOMRect }) {
  const width = 272;
  const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
  const below = rect.bottom + 8 + 180 < window.innerHeight;
  const top = below ? rect.bottom + 6 : undefined;
  const bottom = below ? undefined : window.innerHeight - rect.top + 6;
  const cat = categoryOf(e.category);
  const Icon = KIND_ICON[e.kind] ?? Check;
  const { t, locale } = useT();
  return (
    <div className="pointer-events-none fixed z-50 animate-in fade-in zoom-in-95 duration-150" style={{ left, top, bottom, width }}>
      <Card className="space-y-2.5 p-3.5 shadow-[0_20px_50px_-15px_rgb(0_0_0/0.4)]">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md text-white" style={{ backgroundColor: cat.color }}>
            <Icon className="size-3.5" />
          </span>
          <div className="min-w-0">
            <p className={cn("text-sm font-bold leading-snug", e.done && "line-through opacity-70")}>{e.title}</p>
            <p className="text-[11px] text-muted">
              {t(TYPE_LABEL[e.kind])} · {t(cat.label)}
              {e.kind === "tasks" ? ` · ${e.done ? t("Done") : t("Open")}` : ""}
            </p>
          </div>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Clock className="size-3.5" />
          {fromKey(e.date).toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric" })} · {durationLabel(e, t)}
        </p>
        {e.notes && <p className="line-clamp-3 text-xs leading-relaxed">{e.notes}</p>}
        {!!e.tags?.length && (
          <div className="flex flex-wrap gap-1">
            {e.tags.map((tag) => (
              <Badge key={tag} variant="outline" className="h-5 px-2 text-[10px]">
                {tag}
              </Badge>
            ))}
          </div>
        )}
        <EventMeta e={e} />
        <p className="text-[10px] text-faint">{t("Click to edit · drag to move")}</p>
      </Card>
    </div>
  );
}

/** A small coloured dot on days with a journal entry (colour = mood). */
function MoodDot({ entry }: { entry?: JournalEntry }) {
  const { t } = useT();
  if (!entry || (!entry.mood && !entry.excerpt)) return null;
  const mood = entry.mood ? MOODS[entry.mood - 1] : undefined;
  return (
    <span
      title={`${t("Journal written")}${mood ? ` · ${t(mood.label)}` : ""}`}
      className="size-1.5 rounded-full"
      style={{ backgroundColor: mood?.color ?? "var(--muted)" }}
    />
  );
}

// ------------------------------------------------------------------ month

function MonthView({
  month,
  todayKey,
  journal,
  activeKey,
  onOpenDay,
  dropOnDay,
  ...shared
}: Shared & {
  month: Date;
  todayKey: DateKey;
  journal: Record<DateKey, JournalEntry> | null;
  activeKey: DateKey | null;
  onOpenDay: (k: DateKey) => void;
  dropOnDay: (k: DateKey) => object;
}) {
  const days = monthGrid(month);
  const rows = days.length / 7;
  const { t, locale } = useT();
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid grid-cols-7 border-b border-line bg-panel/60">
        {weekdays("short").map((d) => (
          <div key={d} className="px-2 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-muted">
            <span className="hidden sm:inline">{d}</span>
            <span className="sm:hidden">{d[0]}</span>
          </div>
        ))}
      </div>
      <div
        className="grid min-h-0 flex-1 grid-cols-7 [--row:3.75rem] sm:[--row:5.5rem]"
        style={{ gridTemplateRows: `repeat(${rows}, minmax(var(--row), 1fr))` }}
      >
        {days.map((day, i) => {
          const key = toKey(day);
          const items = shared.byDay.get(key) ?? [];
          const inMonth = isSameMonth(day, month);
          const isToday = key === todayKey;
          const isActive = key === activeKey;
          const max = 3;
          return (
            <div
              key={key}
              {...dropOnDay(key)}
              role="button"
              tabIndex={0}
              aria-label={t(items.length === 1 ? "{date}, {n} item. Open day" : "{date}, {n} items. Open day", {
                date: day.toLocaleDateString(locale, { dateStyle: "full" }),
                n: items.length,
              })}
              onClick={() => onOpenDay(key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenDay(key);
                }
              }}
              className={cn(
                "group relative flex min-h-0 cursor-pointer flex-col gap-1 overflow-hidden border-b border-line p-1.5 outline-none transition-colors duration-150 sm:p-2",
                i % 7 !== 6 && "border-r",
                !inMonth && "bg-panel/50",
                // Hover / keyboard focus: clear grey fill and an outline in the accent colour.
                "hover:bg-brand-soft hover:shadow-[inset_0_0_0_1.5px_var(--brand)] focus-visible:bg-brand-soft focus-visible:shadow-[inset_0_0_0_1.5px_var(--brand)]",
                isActive && "bg-brand-soft shadow-[inset_0_0_0_2px_var(--brand)]",
                shared.dragOverKey === key && "bg-brand-soft shadow-[inset_0_0_0_2px_var(--brand)]",
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-semibold transition-colors duration-150 sm:text-[13px]",
                    !inMonth && "text-faint",
                    // The day number turns solid on hover, like "today".
                    isToday || isActive
                      ? "bg-brand text-on-brand"
                      : "group-hover:bg-brand group-hover:text-on-brand group-focus-visible:bg-brand group-focus-visible:text-on-brand",
                  )}
                >
                  {day.getDate()}
                </span>
                {journal && <MoodDot entry={journal[key]} />}
              </div>
              {/* Phones: coloured dots (titles don't fit); tapping opens the day. */}
              {items.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-[3px] pt-0.5 sm:hidden" aria-hidden>
                  {items.slice(0, 4).map((e) => (
                    <span
                      key={e.id}
                      className={cn("size-[6px] rounded-full", e.done && "opacity-40")}
                      style={{ backgroundColor: categoryColor(e.category) }}
                    />
                  ))}
                  {items.length > 4 && <span className="text-[9px] font-bold leading-none text-muted">+{items.length - 4}</span>}
                </div>
              )}
              <div className="hidden min-h-0 flex-col gap-1 sm:flex">
                {items.slice(0, max).map((e) => (
                  <EventChip key={e.id} e={e} shared={shared} />
                ))}
                {items.length > max && (
                  <span className="px-1 text-[11px] font-semibold text-muted group-hover:text-ink">
                    {t("+{n} more", { n: items.length - max })}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ week / day

function TimeGridView({
  days,
  todayKey,
  journal,
  activeKey,
  onOpenDay,
  onCreate,
  dropOnDay,
  dropOnTime,
  detailed,
  ...shared
}: Shared & {
  days: Date[];
  todayKey: DateKey;
  journal: Record<DateKey, JournalEntry> | null;
  activeKey: DateKey | null;
  onOpenDay: (k: DateKey) => void;
  onCreate: (k: DateKey, time?: string) => void;
  dropOnDay: (k: DateKey) => object;
  dropOnTime: (k: DateKey) => object;
  detailed: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const { t, locale } = useT();
  const [nowMin, setNowMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  // Ghost slot that follows the mouse in empty space: "click to add at 10:30".
  const [ghost, setGhost] = useState<{ key: DateKey; min: number } | null>(null);
  const slotAt = (ev: React.MouseEvent) => {
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    return Math.max(0, Math.min(23 * 60 + 30, Math.floor(((ev.clientY - rect.top) / HOUR_PX) * 2) * 30));
  };

  useEffect(() => {
    // Start scrolled to 7:00.
    scroller.current?.scrollTo({ top: HOUR_PX * 7 - 8 });
    const id = setInterval(() => setNowMin(new Date().getHours() * 60 + new Date().getMinutes()), 60_000);
    return () => clearInterval(id);
  }, []);

  const keys = days.map(toKey);
  // One column template shared by the header, all-day row and hour grid, all inside
  // the same scroller, so every vertical line lines up exactly.
  const cols = { gridTemplateColumns: `4rem repeat(${days.length}, minmax(0, 1fr))` };

  return (
    <div ref={scroller} className="scroll-slim relative min-h-0 flex-1 overflow-y-auto">
      {/* Sticky header: day names + all-day row */}
      <div className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="grid bg-panel/60" style={cols}>
          <div />
          {days.map((d, i) => {
            const isToday = keys[i] === todayKey;
            const isActive = keys[i] === activeKey;
            return (
              <button
                key={keys[i]}
                type="button"
                onClick={() => onOpenDay(keys[i])}
                aria-label={t("Open {name}", { name: d.toLocaleDateString(locale, { dateStyle: "full" }) })}
                className={cn(
                  "group flex flex-col items-center gap-0.5 border-l border-line py-2 outline-none transition-colors duration-150 hover:bg-brand-soft focus-visible:bg-brand-soft",
                  (d.getDay() === 0 || d.getDay() === 6) && "bg-panel/70",
                  isActive && "bg-brand-soft",
                )}
              >
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted group-hover:text-ink">
                  {d.toLocaleDateString(currentLocale(), { weekday: "short" })}
                </span>
                <span className="relative flex items-center">
                  <span
                    className={cn(
                      "grid size-8 place-items-center rounded-full text-sm font-bold transition-colors duration-150",
                      isToday || isActive ? "bg-brand text-on-brand" : "bg-panel group-hover:bg-brand group-hover:text-on-brand",
                    )}
                  >
                    {d.getDate()}
                  </span>
                  {journal && (
                    <span className="absolute -right-2.5 top-1/2 -translate-y-1/2">
                      <MoodDot entry={journal[keys[i]]} />
                    </span>
                  )}
                </span>
                <DayLoad items={shared.byDay.get(keys[i]) ?? []} wide={detailed} />
              </button>
            );
          })}
        </div>

        <div className="grid border-t border-line" style={cols}>
          <div className="flex items-center justify-end pr-3 text-right text-[10px] font-semibold uppercase leading-tight tracking-wider text-muted">
            {t("All day")}
          </div>
          {keys.map((k) => {
            const items = (shared.byDay.get(k) ?? []).filter((e) => !e.time);
            return (
              <div
                key={k}
                {...dropOnDay(k)}
                className={cn("flex min-h-9 flex-col gap-1 border-l border-line p-1", shared.dragOverKey === k && "bg-brand-soft")}
              >
                {items.map((e) => (
                  <EventChip key={e.id} e={e} shared={shared} />
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Hour grid */}
      <div className="relative grid" style={{ ...cols, height: HOUR_PX * 24 }}>
        {/* hour labels */}
        <div className="relative">
          {Array.from({ length: 24 }, (_, h) => (
            <span
              key={h}
              className="absolute right-3 -translate-y-1/2 text-[11px] font-medium tabular-nums text-muted"
              style={{ top: h * HOUR_PX }}
            >
              {h === 0 ? "" : `${pad(h)}:00`}
            </span>
          ))}
          {keys.includes(todayKey) && (
            <span
              className="absolute right-1.5 z-20 -translate-y-1/2 rounded-full bg-[var(--ev-health-solid)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white"
              style={{ top: (nowMin / 60) * HOUR_PX }}
            >
              {fromMin(nowMin)}
            </span>
          )}
        </div>

        {keys.map((k) => {
          const timed = (shared.byDay.get(k) ?? []).filter((e) => e.time);
          const laid = layoutDay(timed);
          const isToday = k === todayKey;
          return (
            <div
              key={k}
              {...dropOnTime(k)}
              onMouseMove={(ev) => {
                const min = slotAt(ev);
                if (!ghost || ghost.key !== k || ghost.min !== min) setGhost({ key: k, min });
              }}
              onMouseLeave={() => setGhost(null)}
              onClick={(ev) => onCreate(k, fromMin(slotAt(ev)))}
              className={cn(
                "relative cursor-pointer border-l border-line",
                (fromKey(k).getDay() === 0 || fromKey(k).getDay() === 6) && "bg-panel/40",
                isToday && "bg-panel/60",
                shared.dragOverKey === `${k}-t` && "bg-brand-soft/70",
              )}
            >
              {ghost?.key === k && (
                <div
                  className="pointer-events-none absolute inset-x-1 z-[5] flex items-start rounded-xl border-2 border-dashed border-brand/40 bg-brand-soft/70 px-2 py-1 text-[11px] font-semibold text-ink/70"
                  style={{ top: (ghost.min / 60) * HOUR_PX + 2, height: HOUR_PX / 2 + HOUR_PX / 2 - 4 }}
                >
                  + {fromMin(ghost.min)}
                </div>
              )}
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-line" style={{ top: h * HOUR_PX }} />
              ))}
              {isToday && (
                <div className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: (nowMin / 60) * HOUR_PX }}>
                  <span className="-ml-1 size-2.5 rounded-full bg-[var(--ev-health)] ring-2 ring-surface" />
                  <span className="h-0.5 flex-1 bg-[var(--ev-health)]" />
                </div>
              )}
              {laid.map(({ e, lane, lanes }) => {
                const [s, en] = span(e);
                const Icon = e.done ? Check : KIND_ICON[e.kind];
                const short = en - s < 45;
                const range = `${e.time} – ${fromMin(en)}`;
                return (
                  <button
                    key={e.id}
                    type="button"
                    {...shared.dragProps(e)}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      shared.openEdit(e);
                    }}
                    onMouseMove={(ev) => {
                      ev.stopPropagation();
                      if (ghost) setGhost(null);
                    }}
                    onMouseEnter={shared.showHover(e)}
                    onMouseLeave={shared.hideHover}
                    className={cn(
                      "absolute z-10 overflow-hidden rounded-2xl px-2.5 text-left text-white shadow-[0_4px_12px_-4px_rgb(0_0_0/0.35)] ring-1 ring-black/5 transition-all animate-in fade-in hover:z-30 hover:-translate-y-px hover:shadow-lg",
                      short ? "flex items-center py-0.5" : "py-2",
                      e.done && "opacity-60",
                    )}
                    style={{
                      top: (s / 60) * HOUR_PX + 2,
                      height: Math.max(((en - s) / 60) * HOUR_PX - 4, 22),
                      left: `calc(${(lane / lanes) * 100}% + 3px)`,
                      width: `calc(${100 / lanes}% - 6px)`,
                      backgroundColor: categoryColor(e.category),
                    }}
                  >
                    {detailed ? (
                      // Day view: title on the left, time range in a pill on the right (like a timeline).
                      <span className="flex min-w-0 items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-sm font-semibold leading-tight">
                            {Icon && <Icon className="size-3.5 shrink-0" strokeWidth={2.5} />}
                            <span className={cn("truncate", e.done && "line-through")}>{e.title}</span>
                          </span>
                          {!short && e.notes && <span className="mt-1 line-clamp-2 block text-xs opacity-90">{e.notes}</span>}
                        </span>
                        <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">{range}</span>
                      </span>
                    ) : (
                      <>
                        <span className="flex items-center gap-1 text-[11.5px] font-semibold leading-tight">
                          {Icon && <Icon className="size-3 shrink-0" strokeWidth={2.5} />}
                          <span className={cn("truncate", e.done && "line-through")}>{e.title}</span>
                        </span>
                        {!short && (
                          <span className="mt-1 inline-block rounded-full bg-white/20 px-1.5 py-px text-[10px] font-semibold tabular-nums">
                            {range}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ week/day extras

const fmtDuration = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
};

/** Minutes covered by timed items (overlaps counted once). */
function bookedMinutes(items: CalEvent[]) {
  const spans = items.filter((e) => e.time).map(span).sort((a, b) => a[0] - b[0]);
  let total = 0;
  let end = -1;
  for (const [s, e] of spans) {
    if (s >= end) {
      total += e - s;
      end = e;
    } else if (e > end) {
      total += e - end;
      end = e;
    }
  }
  return total;
}

/** "3 · 2h 30m" under each day name in week/day view. */
function DayLoad({ items, wide }: { items: CalEvent[]; wide: boolean }) {
  const { t } = useT();
  if (!items.length) return <span className="mt-0.5 text-[10px] text-faint">{t("Free")}</span>;
  const mins = bookedMinutes(items);
  return (
    <span className="mt-0.5 text-[10px] font-semibold tabular-nums text-muted">
      {wide ? t(items.length === 1 ? "{n} item" : "{n} items", { n: items.length }) : items.length}
      {mins ? ` · ${fmtDuration(mins)}` : ""}
    </span>
  );
}

/** Day view: a strip of 15 days around the selected one. One click picks a day. */
function DayStrip({
  date,
  todayKey,
  byDay,
  onPick,
}: {
  date: Date;
  todayKey: DateKey;
  byDay: Map<DateKey, CalEvent[]>;
  onPick: (d: Date) => void;
}) {
  const selKey = toKey(date);
  const days = Array.from({ length: 15 }, (_, i) => addDays(date, i - 7));
  const arrow = "grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink/80 hover:bg-panel";
  const { t, locale } = useT();
  return (
    <div className="flex items-center gap-2 border-b border-line px-3 py-3 md:px-6">
      <button type="button" aria-label={t("Previous week")} onClick={() => onPick(addDays(date, -7))} className={arrow}>
        <ChevronLeft className="size-4" />
      </button>
      <div className="scrollbar-hide flex flex-1 gap-1.5 overflow-x-auto">
        {days.map((d) => {
          const k = toKey(d);
          const items = byDay.get(k) ?? [];
          const sel = k === selKey;
          const cats = [...new Set(items.map((e) => e.category))].slice(0, 3);
          return (
            <button
              key={k}
              type="button"
              onClick={() => onPick(d)}
              aria-pressed={sel}
              aria-label={d.toLocaleDateString(locale, { dateStyle: "full" })}
              className={cn(
                "flex min-w-[52px] flex-1 flex-col items-center gap-1 rounded-2xl py-2 transition-colors",
                sel ? "bg-brand text-on-brand shadow-md" : "hover:bg-panel",
                k === todayKey && !sel && "ring-2 ring-inset ring-brand",
              )}
            >
              <span className={cn("text-[10px] font-bold uppercase tracking-wider", sel ? "opacity-80" : "text-muted")}>
                {d.toLocaleDateString(currentLocale(), { weekday: "short" })}
              </span>
              <span className="text-base font-extrabold leading-none tabular-nums">{d.getDate()}</span>
              <span className="flex h-1.5 gap-0.5">
                {cats.map((c) => (
                  <span key={c} className={cn("size-1.5 rounded-full", sel && "ring-1 ring-on-brand/60")} style={{ backgroundColor: categoryColor(c) }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" aria-label={t("Next week")} onClick={() => onPick(addDays(date, 7))} className={arrow}>
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}

/** Day view side panel: progress, time booked, free time, mood and the agenda. */
function DaySummary({
  dayKey,
  events,
  journal,
  onOpen,
  onNew,
  onToggleDone,
}: {
  dayKey: DateKey;
  events: CalEvent[];
  journal: Record<DateKey, JournalEntry> | null;
  onOpen: (e: CalEvent) => void;
  onNew: () => void;
  onToggleDone: (e: CalEvent) => void;
}) {
  const tasks = events.filter((e) => e.kind === "tasks");
  const done = tasks.filter((x) => x.done).length;
  const pct = tasks.length ? done / tasks.length : 0;
  const booked = bookedMinutes(events);
  const { t, locale } = useT();

  // Largest free block between 08:00 and 20:00.
  const spans = events.filter((e) => e.time).map(span).sort((a, b) => a[0] - b[0]);
  let cursor = 8 * 60;
  let best: [number, number] = [0, 0];
  for (const [s, e] of [...spans, [20 * 60, 20 * 60] as [number, number]]) {
    const gapEnd = Math.min(s, 20 * 60);
    if (gapEnd - cursor > best[1] - best[0]) best = [cursor, gapEnd];
    cursor = Math.max(cursor, e);
  }
  const free = best[1] - best[0];
  const mood = journal?.[dayKey]?.mood ? MOODS[journal[dayKey]!.mood! - 1] : undefined;
  const agenda = [...events].sort((a, b) => (a.time ?? "00").localeCompare(b.time ?? "00"));

  const R = 34;
  const C = 2 * Math.PI * R;

  return (
    <aside className="scroll-slim hidden w-[320px] shrink-0 overflow-y-auto p-5 lg:block">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("Day overview")}</p>
      <h3 className="mt-0.5 text-lg font-extrabold tracking-tight">
        {fromKey(dayKey).toLocaleDateString(locale, { weekday: "long", month: "short", day: "numeric" })}
      </h3>

      <div className="mt-4 flex items-center gap-4 rounded-3xl border border-line p-4">
        <svg viewBox="0 0 80 80" className="size-20 shrink-0 -rotate-90" aria-hidden>
          <circle cx="40" cy="40" r={R} fill="none" stroke="var(--line)" strokeWidth="8" />
          <circle
            cx="40"
            cy="40"
            r={R}
            fill="none"
            stroke="var(--brand)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - pct)}
            className="transition-[stroke-dashoffset] duration-500"
          />
        </svg>
        <div>
          <p className="text-2xl font-extrabold tabular-nums leading-none">
            {done}
            <span className="text-base text-muted">/{tasks.length}</span>
          </p>
          <p className="mt-1 text-xs text-muted">{tasks.length ? t("tasks done") : t("no tasks")}</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          ["Items", String(events.length)],
          ["Booked", booked ? fmtDuration(booked) : "–"],
          ["Mood", mood ? mood.emoji : "–"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-panel px-2 py-3">
            <div className="text-base font-extrabold tabular-nums">{value}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{t(label)}</div>
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-2xl bg-panel px-4 py-3 text-sm">
        <span className="text-muted">{t("Longest free time")} </span>
        <span className="font-semibold tabular-nums">
          {free >= 30 ? `${fromMin(best[0])} – ${fromMin(best[1])} (${fmtDuration(free)})` : t("none between 08:00 and 20:00")}
        </span>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <p className="text-sm font-bold">{t("Agenda")}</p>
        <button type="button" onClick={onNew} className="inline-flex items-center gap-1 text-xs font-semibold hover:underline">
          <Plus className="size-3.5" /> {t("Add")}
        </button>
      </div>
      {agenda.length ? (
        <ul className="mt-2 space-y-1.5">
          {agenda.map((e) => (
            <li key={e.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => onOpen(e)}
                onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && onOpen(e)}
                className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line px-3 py-2.5 transition-colors hover:border-brand"
              >
                {e.kind === "tasks" ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={!!e.done}
                    aria-label={e.done ? t("Mark as not done") : t("Mark as done")}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onToggleDone(e);
                    }}
                    className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", e.done ? "border-transparent text-white" : "border-faint")}
                    style={e.done ? { backgroundColor: categoryColor(e.category) } : undefined}
                  >
                    {e.done && <Check className="size-3" strokeWidth={3.5} />}
                  </button>
                ) : (
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: categoryColor(e.category) }} />
                )}
                <span className={cn("min-w-0 flex-1 truncate text-sm font-medium", e.done && "text-muted line-through")}>{e.title}</span>
                <span className="shrink-0 text-[11px] tabular-nums text-muted">{e.time ? `${e.time}–${endOf(e)}` : t("All day")}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
          {t("Nothing planned. Click a time on the left to add something.")}
        </p>
      )}
    </aside>
  );
}

// ------------------------------------------------------------------ day sheet

/**
 * Slide-in sheet for one day: its events (click to edit, tick tasks),
 * "New event", a quick task add and the journal mood. Opened by clicking a day.
 */
function DaySheet({
  dayKey,
  todayKey,
  events,
  journal,
  showMood,
  editing,
  onClose,
  onMove,
  onNew,
  onOpen,
  onToggleDone,
  onQuickAdd,
  onSetMood,
  onMoveItem,
}: {
  dayKey: DateKey | null;
  todayKey: DateKey;
  events: CalEvent[];
  journal?: JournalEntry;
  showMood: boolean;
  editing: boolean;
  onClose: () => void;
  onMove: (delta: number) => void;
  onNew: () => void;
  onOpen: (e: CalEvent) => void;
  onToggleDone: (e: CalEvent) => void;
  onQuickAdd: (title: string) => void;
  onSetMood: (m: Mood) => void;
  onMoveItem: (e: CalEvent, date: DateKey) => void;
}) {
  const open = dayKey !== null;
  const [quick, setQuick] = useState("");
  // Swipe right to close, like other phone panels.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const { t, locale } = useT();

  // Escape closes the sheet, but not while the event dialog is on top of it.
  // Listen in the capture phase so this runs before the dialog closes itself.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !editing && onClose();
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, editing, onClose]);

  const sorted = [...events].sort((a, b) => {
    if (!!a.time !== !!b.time) return a.time ? -1 : 1; // timed first
    return (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title);
  });
  const tasks = events.filter((e) => e.kind === "tasks");
  const d = dayKey ? fromKey(dayKey) : null;

  return (
    <div className={cn("fixed inset-0 z-40", !open && "pointer-events-none")} aria-hidden={!open}>
      <div
        onClick={onClose}
        className={cn("absolute inset-0 bg-black/30 backdrop-blur-[2px] transition-opacity duration-200", open ? "opacity-100" : "opacity-0")}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t("Day")}
        className={cn(
          "absolute inset-y-0 right-0 flex w-full flex-col bg-surface shadow-[0_24px_60px_-12px_rgb(0_0_0/0.4)] transition-transform duration-300 ease-out sm:w-[420px]",
          open ? "translate-x-0" : "translate-x-full",
        )}
        onTouchStart={(ev) => {
          const pt = ev.touches[0];
          swipe.current = pt && ev.touches.length === 1 ? { x: pt.clientX, y: pt.clientY } : null;
        }}
        onTouchEnd={(ev) => {
          const s = swipe.current;
          const pt = ev.changedTouches[0];
          swipe.current = null;
          if (s && pt && pt.clientX - s.x > 80 && Math.abs(pt.clientX - s.x) > Math.abs(pt.clientY - s.y) * 1.6) onClose();
        }}
      >
        {d && dayKey && (
          <>
            {/* Header */}
            <div className="flex items-center gap-2 border-b border-line px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  {dayKey === todayKey ? t("Today") : d.toLocaleDateString(locale, { weekday: "long" })}
                </p>
                <h2 className="text-xl font-extrabold tracking-tight">
                  {d.toLocaleDateString(locale, { month: "long", day: "numeric", year: "numeric" })}
                </h2>
              </div>
              <Button variant="outline" size="icon" className="h-9 w-9" aria-label={t("Previous day")} onClick={() => onMove(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" className="h-9 w-9" aria-label={t("Next day")} onClick={() => onMove(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={t("Close")} onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="scroll-slim flex-1 space-y-6 overflow-y-auto p-5">
              <Button onClick={onNew} className="h-11 w-full">
                <Plus className="h-4 w-4" /> {t("New event on this day")}
              </Button>

              {/* Events */}
              <section>
                <div className="mb-2 flex items-baseline justify-between">
                  <h3 className="text-sm font-bold">{t("Schedule")}</h3>
                  <span className="text-xs text-muted">
                    {t(events.length === 1 ? "{n} item" : "{n} items", { n: events.length })}
                    {tasks.length > 0 &&
                      ` · ${t("{done}/{total} tasks done", { done: tasks.filter((x) => x.done).length, total: tasks.length })}`}
                  </span>
                </div>
                {sorted.length ? (
                  <ul className="space-y-1.5">
                    {sorted.map((e) => {
                      const Icon = KIND_ICON[e.kind];
                      return (
                        <li key={e.id}>
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => onOpen(e)}
                            onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && onOpen(e)}
                            className="group flex cursor-pointer items-center gap-3 rounded-xl border border-line p-2.5 transition-colors hover:border-brand hover:bg-brand-soft"
                          >
                            {e.kind === "tasks" ? (
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={!!e.done}
                                aria-label={e.done ? t("Mark as not done") : t("Mark as done")}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  onToggleDone(e);
                                }}
                                className={cn(
                                  "grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors",
                                  e.done ? "border-transparent text-white" : "border-faint hover:border-ink",
                                )}
                                style={e.done ? { backgroundColor: categoryColor(e.category) } : undefined}
                              >
                                {e.done && <Check className="size-3" strokeWidth={3.5} />}
                              </button>
                            ) : (
                              <span
                                className="grid size-5 shrink-0 place-items-center rounded-md text-white"
                                style={{ backgroundColor: categoryColor(e.category) }}
                              >
                                {Icon && <Icon className="size-3" />}
                              </span>
                            )}
                            <span className="min-w-0 flex-1">
                              <span className={cn("block truncate text-sm font-semibold", e.done && "text-muted line-through")}>
                                {e.title}
                              </span>
                              <span className="block text-[11px] text-muted">
                                {t(TYPE_LABEL[e.kind])} · {durationLabel(e, t)}
                                <EventMeta e={e} className="ml-1.5 align-middle" />
                              </span>
                            </span>
                            <span onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => ev.stopPropagation()} className="shrink-0">
                              <DatePicker
                                value={e.date}
                                todayKey={todayKey}
                                onChange={(k) => onMoveItem(e, k)}
                                align="end"
                                className="grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-panel hover:text-ink"
                                trigger={
                                  <>
                                    <CalendarArrowRight className="size-4" />
                                    <span className="sr-only">{t("Move to another day")}</span>
                                  </>
                                }
                              />
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                    {t("Nothing on this day yet.")}
                  </p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const title = quick.trim();
                    if (!title) return;
                    onQuickAdd(title);
                    setQuick("");
                  }}
                  className="mt-2 flex items-center gap-2 rounded-xl border border-dashed border-line px-3 focus-within:border-brand"
                >
                  <Plus className="size-4 text-muted" />
                  <input
                    value={quick}
                    onChange={(e) => setQuick(e.target.value)}
                    placeholder={t("Quick add a task, press Enter")}
                    aria-label={t("Quick add a task")}
                    className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
                  />
                </form>
              </section>

              {/* Mood + journal */}
              {showMood && (
                <section className="rounded-2xl border border-line bg-panel p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-bold">{t("How did this day feel?")}</h3>
                    <Link href={`/journal?date=${dayKey}`} className="text-xs font-semibold underline-offset-2 hover:underline">
                      {journal?.excerpt ? t("Open journal") : t("Write journal")}
                    </Link>
                  </div>
                  <div className="flex justify-between gap-1" role="radiogroup" aria-label={t("Mood")}>
                    {MOODS.map((m) => {
                      const active = journal?.mood === m.value;
                      return (
                        <button
                          key={m.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          title={t(m.label)}
                          aria-label={t(m.label)}
                          onClick={() => onSetMood(m.value)}
                          className={cn(
                            "grid size-11 place-items-center rounded-xl text-xl transition-all",
                            active
                              ? "scale-110 bg-surface shadow-md ring-2 ring-brand"
                              : "opacity-50 grayscale-[40%] hover:bg-surface hover:opacity-100 hover:grayscale-0",
                          )}
                        >
                          {m.emoji}
                        </button>
                      );
                    })}
                  </div>
                  {journal?.excerpt && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted">{journal.excerpt}</p>}
                </section>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

// ------------------------------------------------------------------ list

function ListView({
  events,
  todayKey,
  onOpen,
  onToggleDone,
}: {
  events: CalEvent[];
  todayKey: DateKey;
  onOpen: (e: CalEvent) => void;
  onToggleDone: (e: CalEvent) => void;
}) {
  const groups = useMemo(() => {
    const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
    const map = new Map<DateKey, CalEvent[]>();
    for (const e of sorted) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return [...map.entries()];
  }, [events]);
  const { t, locale } = useT();

  if (!groups.length) {
    return <div className="grid flex-1 place-items-center p-10 text-sm text-muted">{t("No events this month.")}</div>;
  }

  return (
    <div className="scroll-slim min-h-0 flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-4 py-5 md:px-6 lg:px-8">
      {groups.map(([key, items]) => {
        const d = fromKey(key);
        const isToday = key === todayKey;
        const past = key < todayKey;
        return (
          <section key={key} className={cn(past && "opacity-70")}>
            <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
              {isToday && <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] text-on-brand">{t("Today")}</span>}
              {d.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" })}
            </h3>
            <div className="space-y-2">
              {items.map((e) => {
                const Icon = KIND_ICON[e.kind];
                return (
                  <div
                    key={e.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpen(e)}
                    onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && onOpen(e)}
                    className="group flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface p-3 transition-all animate-in fade-in slide-in-from-bottom-1 hover:border-faint hover:shadow-md sm:p-4"
                  >
                    {e.kind === "tasks" ? (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={!!e.done}
                        aria-label={e.done ? t("Mark as not done") : t("Mark as done")}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onToggleDone(e);
                        }}
                        className={cn(
                          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors",
                          e.done ? "border-transparent text-white" : "border-faint hover:border-muted",
                        )}
                        style={e.done ? { backgroundColor: categoryColor(e.category) } : undefined}
                      >
                        {e.done && <Check className="size-3" strokeWidth={3.5} />}
                      </button>
                    ) : (
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md text-white" style={{ backgroundColor: categoryColor(e.category) }}>
                        {Icon && <Icon className="size-3" />}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className={cn("text-sm font-semibold sm:text-[15px]", e.done && "text-muted line-through")}>{e.title}</p>
                        <Badge variant="secondary" className="shrink-0 text-[11px]">
                          {t(TYPE_LABEL[e.kind])}
                        </Badge>
                      </div>
                      {e.notes && <p className="mt-1 line-clamp-2 text-xs text-muted sm:text-sm">{e.notes}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                        <span className="flex items-center gap-1">
                          <Clock className="size-3" /> {durationLabel(e, t)}
                        </span>
                        <EventMeta e={e} />
                        <span className="flex items-center gap-1">
                          <span className="size-2 rounded-full" style={{ backgroundColor: categoryColor(e.category) }} />
                          {t(categoryOf(e.category).label)}
                        </span>
                        {e.tags?.map((tag) => (
                          <Badge key={tag} variant="outline" className="h-5 px-2 text-[10px]">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default EventManager;
