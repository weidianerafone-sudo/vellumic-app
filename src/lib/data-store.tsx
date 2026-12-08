"use client";

/**
 * The signed-in user's data, loaded from Supabase and shared by every page.
 *
 * Changes show up on screen immediately and are then saved to the database.
 * If saving fails, the change is undone and an error message appears.
 * Row-level security in the database makes sure each user only ever reads
 * and writes their own rows.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import type { DateKey } from "./dates";
import {
  makeMockData,
  type CalEvent,
  type CategoryId,
  type EventKind,
  type JournalEntry,
  type Mood,
  type Priority,
  type Subtask,
} from "./mock-data";
import { repeatDates, type Repeat } from "./repeat";
import { toast } from "./toast";
import { needsCode } from "./mfa";
import { getLang, translate } from "./i18n";
import { removeAllAttachments, removeAttachment } from "./attachments";
import { createClient } from "./supabase/client";
import type { TableRow } from "./supabase/database.types";
import {
  ARCHIVE_TYPE,
  archiveColumns,
  archiveToEvent,
  isArchiveKind,
  journalRowsToMap,
  logColumns,
  logToEvent,
  taskColumns,
  taskToEvent,
} from "./db-mappers";
import { useTodayKey } from "./use-today";

export type VellumicUser = { id: string; email: string; /** Display name from sign-up (may be empty). */ name: string };

export type NewEvent = {
  title: string;
  kind: EventKind;
  category: CategoryId;
  time?: string;
  endTime?: string;
  notes?: string;
  tags?: string[];
  done?: boolean;
  priority?: Priority;
  subtasks?: Subtask[];
  /** Tasks: repeat until `repeatUntil` (creates one task per matching day). */
  repeat?: Repeat;
  repeatUntil?: DateKey;
  /** Tasks: the goal it counts towards. */
  goalId?: string;
  /** Archive items: photo path in storage. */
  imagePath?: string;
};

/** Apply to this item only, or to it and every later copy in its repeat series. */
export type SeriesScope = { series?: boolean };

export type EventPatch = Partial<Omit<CalEvent, "id">>;

export type VellumicStore = {
  todayKey: DateKey;
  user: VellumicUser;
  events: CalEvent[];
  journal: Record<DateKey, JournalEntry>;
  addEvent: (date: DateKey, e: NewEvent) => Promise<void>;
  moveEvent: (id: string, date: DateKey) => Promise<void>;
  /** Change any fields of an item (title, date, times, notes, tags, category, type…). */
  updateEvent: (id: string, patch: EventPatch, scope?: SeriesScope) => Promise<void>;
  toggleDone: (id: string) => Promise<void>;
  /** Removes it from the screen right away; it is deleted for good after a few seconds unless "Undo" is clicked. */
  deleteEvent: (id: string, scope?: SeriesScope) => Promise<void>;
  /** Set or clear the photo of a journal day. */
  setJournalImage: (date: DateKey, path: string | null) => Promise<boolean>;
  setMood: (date: DateKey, mood: Mood) => Promise<void>;
  /** Update the journal text on screen right away (no saving). */
  editJournalText: (date: DateKey, content: string) => void;
  /** Save the journal text for a day to the database. */
  saveJournalText: (date: DateKey, content: string) => Promise<boolean>;
  loadSampleData: () => Promise<void>;
  /** Fetch everything again from the database (pull to refresh). Resolves to false on failure. */
  reload: () => Promise<boolean>;
  /** Permanently delete all of this user's tasks, logs, journal and archive items. */
  deleteAllData: () => Promise<boolean>;
  /** Change the display name. */
  updateName: (name: string) => Promise<boolean>;
  /** Delete the account, every item and every photo, then sign out. */
  deleteAccount: () => Promise<boolean>;
};

type Loaded = {
  user: VellumicUser;
  events: CalEvent[];
  journal: Record<DateKey, JournalEntry>;
};

type DbError = { message: string } | null;

export const StoreContext = createContext<VellumicStore | null>(null);
export const UserContext = createContext<VellumicUser | null>(null);

let browserClient: ReturnType<typeof createClient> | null = null;
/** Created on first use, in the browser only. */
const sb = () => (browserClient ??= createClient());

function tableFor(kind: EventKind) {
  if (kind === "tasks") return "tasks" as const;
  if (kind === "log") return "log_entries" as const;
  return "archive_items" as const;
}

/** Save a new task on each of the given days (one day, or every copy of a repeat). */
async function insertTasks(dates: DateKey[], e: NewEvent): Promise<{ events: CalEvent[] | null; error: DbError }> {
  const seriesId = dates.length > 1 ? crypto.randomUUID() : undefined;
  const rows = dates.map((date) => ({
    ...taskColumns({ ...e, date, seriesId, repeat: seriesId ? e.repeat : undefined }),
    title: e.title,
    date,
    done: e.done ?? false,
  }));
  const { data, error } = await sb().from("tasks").insert(rows).select();
  return { events: data ? data.map(taskToEvent) : null, error };
}

/** Save one new item and return it as the database stored it. */
async function insertEvent(date: DateKey, e: NewEvent): Promise<{ event: CalEvent | null; error: DbError }> {
  const fields = { ...e, date };
  if (e.kind === "tasks") {
    const { events, error } = await insertTasks([date], e);
    return { event: events?.[0] ?? null, error };
  }
  if (e.kind === "log") {
    const { data, error } = await sb()
      .from("log_entries")
      .insert({ ...logColumns(fields), content: e.title, date })
      .select()
      .single();
    return { event: data && logToEvent(data), error };
  }
  const { data, error } = await sb()
    .from("archive_items")
    .insert({ ...archiveColumns(fields), type: ARCHIVE_TYPE[e.kind], title: e.title, date })
    .select()
    .single();
  return { event: data && archiveToEvent(data), error };
}

/** Write changed fields of one item to its table. */
async function updateRow(kind: EventKind, id: string, patch: EventPatch) {
  const table = tableFor(kind);
  if (table === "tasks") return sb().from("tasks").update(taskColumns(patch)).eq("id", id);
  if (table === "log_entries") return sb().from("log_entries").update(logColumns(patch)).eq("id", id);
  return sb().from("archive_items").update(archiveColumns(patch)).eq("id", id);
}

async function deleteRow(kind: EventKind, id: string) {
  return deleteRows([{ kind, id }]);
}

/** Delete many items (any mix of types). */
async function deleteRows(items: { kind: EventKind; id: string }[]) {
  const ids = (table: ReturnType<typeof tableFor>) => items.filter((x) => tableFor(x.kind) === table).map((x) => x.id);
  const jobs = [];
  if (ids("tasks").length) jobs.push(sb().from("tasks").delete().in("id", ids("tasks")));
  if (ids("log_entries").length) jobs.push(sb().from("log_entries").delete().in("id", ids("log_entries")));
  if (ids("archive_items").length) jobs.push(sb().from("archive_items").delete().in("id", ids("archive_items")));
  const results = await Promise.all(jobs);
  return { error: results.find((r) => r.error)?.error ?? null };
}

/** Text in the user's language, for toasts shown from here. */
/** Tell other parts of the app (e.g. Life Lab) that everything was reloaded. */
const dataChanged = () => window.dispatchEvent(new Event("vellumic:data-changed"));

const tr = (text: string, vars?: Record<string, string | number>) => translate(getLang(), text, vars);
const short = (s: string) => (s.length > 40 ? `${s.slice(0, 38)}…` : s);

type TableName = "tasks" | "log_entries" | "archive_items" | "journal_entries";
const PAGE = 1000; // Supabase returns at most 1000 rows per request

/** Read every row of a table (in pages of 1000), ordered so pages never overlap. */
async function fetchAll<T extends TableName>(table: T) {
  const rows: TableRow<T>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb()
      .from(table)
      .select("*")
      .order("date", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    rows.push(...((data ?? []) as unknown as TableRow<T>[]));
    if (!data || data.length < PAGE) return { data: rows, error: null };
  }
}

async function loadAll(): Promise<{ data: Omit<Loaded, "user"> | null; error: DbError }> {
  const [tasks, logs, archive, journal] = await Promise.all([
    fetchAll("tasks"),
    fetchAll("log_entries"),
    fetchAll("archive_items"),
    fetchAll("journal_entries"),
  ]);
  const error = tasks.error ?? logs.error ?? archive.error ?? journal.error;
  if (error) return { data: null, error };
  return {
    data: {
      events: [
        ...(tasks.data ?? []).map(taskToEvent),
        ...(logs.data ?? []).map(logToEvent),
        ...(archive.data ?? []).map(archiveToEvent),
      ],
      journal: journalRowsToMap(journal.data ?? []),
    },
    error: null,
  };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const todayKey = useTodayKey();
  const router = useRouter();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  // ---- load the signed-in user's data ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: auth } = await sb().auth.getUser();
      if (!auth.user) {
        router.replace("/login");
        return;
      }
      // Two-step sign-in on but the code was not given yet: the database hides
      // everything until it is, so ask for it first.
      if (await needsCode(sb())) {
        router.replace(`/auth/mfa?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      const { data: rows, error } = await loadAll();
      if (cancelled) return;
      if (error || !rows) {
        setError(`${tr("Could not load your data")}: ${error?.message ?? tr("unknown error")}`);
        setLoadFailed(true);
        return;
      }
      const meta = (auth.user.user_metadata ?? {}) as { full_name?: string };
      setData({ user: { id: auth.user.id, email: auth.user.email ?? "", name: (meta.full_name ?? "").trim() }, ...rows });
    })();

    const { data: sub } = sb().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setData(null);
        router.replace(afterSignOut);
        afterSignOut = "/login";
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  const fail = useCallback((what: string, err: DbError) => {
    setError(`${tr(what)}: ${err?.message ?? tr("unknown error")}`);
  }, []);

  const patchEvents = useCallback(
    (fn: (events: CalEvent[]) => CalEvent[]) =>
      setData((d) => (d ? { ...d, events: fn(d.events) } : d)),
    [],
  );

  const findEvent = useCallback(
    (id: string) => data?.events.find((e) => e.id === id),
    [data],
  );

  // ---- actions ----
  const addEvent = useCallback<VellumicStore["addEvent"]>(
    async (date, input) => {
      const { repeatUntil, ...e } = input;
      // Repeating task: one task per matching day, all saved together.
      if (e.kind === "tasks" && e.repeat && repeatUntil) {
        const dates = repeatDates(date, e.repeat, repeatUntil);
        const temps = dates.map((d) => ({ ...e, id: `temp-${crypto.randomUUID()}`, date: d }));
        const tempIds = new Set(temps.map((x) => x.id));
        patchEvents((list) => [...list, ...temps]);
        const { events, error } = await insertTasks(dates, e);
        patchEvents((list) => [...list.filter((x) => !tempIds.has(x.id)), ...(events ?? [])]);
        if (error || !events) return fail("Could not save", error);
        if (events.length > 1) toast({ message: tr("Added {n} repeats of “{title}”", { n: events.length, title: short(e.title) }), tone: "success" });
        return;
      }
      const tempId = `temp-${crypto.randomUUID()}`;
      patchEvents((list) => [...list, { ...e, id: tempId, date }]);
      const { event, error } = await insertEvent(date, e);
      if (error || !event) {
        patchEvents((list) => list.filter((x) => x.id !== tempId));
        fail("Could not save", error);
        return;
      }
      patchEvents((list) => list.map((x) => (x.id === tempId ? event : x)));
    },
    [patchEvents, fail],
  );

  const updateEvent = useCallback<VellumicStore["updateEvent"]>(
    async (id, patch, scope) => {
      const ev = findEvent(id);
      if (!ev || id.startsWith("temp-")) return;

      // This copy and every later copy of a repeating task (the date and type stay per copy).
      if (scope?.series && ev.seriesId && ev.kind === "tasks" && !(patch.kind && patch.kind !== ev.kind)) {
        const { date: newDate, done: _done, ...shared } = patch;
        void _done;
        const seriesId = ev.seriesId;
        const before = data?.events ?? [];
        const inSeries = (x: CalEvent) => x.seriesId === seriesId && x.date >= ev.date;
        patchEvents((list) =>
          list.map((x) => (x.id === id ? { ...x, ...patch } : inSeries(x) ? { ...x, ...shared } : x)),
        );
        const results = await Promise.all([
          Object.keys(shared).length
            ? sb().from("tasks").update(taskColumns(shared)).eq("series_id", seriesId).gte("date", ev.date)
            : Promise.resolve({ error: null }),
          newDate !== undefined || patch.done !== undefined
            ? sb().from("tasks").update(taskColumns({ date: newDate, done: patch.done })).eq("id", id)
            : Promise.resolve({ error: null }),
        ]);
        const error = results.find((r) => r.error)?.error;
        if (error) {
          patchEvents(() => before);
          fail("Could not save changes", error);
        }
        return;
      }

      const next: CalEvent = { ...ev, ...patch, id };
      // Archive items have no times.
      if (isArchiveKind(next.kind)) {
        delete next.time;
        delete next.endTime;
      }
      patchEvents((list) => list.map((x) => (x.id === id ? next : x)));

      // Changing the type moves the item to another table: add the new row, then remove the old one.
      if (patch.kind && patch.kind !== ev.kind) {
        const { id: _old, date, ...rest } = next;
        void _old;
        const { event, error } = await insertEvent(date, rest);
        if (error || !event) {
          patchEvents((list) => list.map((x) => (x.id === id ? ev : x)));
          return fail("Could not change type", error);
        }
        await deleteRow(ev.kind, id);
        patchEvents((list) => list.map((x) => (x.id === id ? event : x)));
        // Only archive items keep photos; drop the old one if it didn't move along.
        if (ev.imagePath && event.imagePath !== ev.imagePath) void removeAttachment(ev.imagePath);
        return;
      }

      const { error } = await updateRow(ev.kind, id, patch);
      if (error) {
        patchEvents((list) => list.map((x) => (x.id === id ? ev : x)));
        fail("Could not save changes", error);
        return;
      }
      // A replaced or removed photo is not needed any more.
      if ("imagePath" in patch && ev.imagePath && ev.imagePath !== patch.imagePath) void removeAttachment(ev.imagePath);
    },
    [data, findEvent, patchEvents, fail],
  );

  const moveEvent = useCallback<VellumicStore["moveEvent"]>(
    async (id, date) => {
      const ev = findEvent(id);
      if (!ev || ev.date === date) return;
      await updateEvent(id, { date });
    },
    [findEvent, updateEvent],
  );

  const toggleDone = useCallback<VellumicStore["toggleDone"]>(
    async (id) => {
      const ev = findEvent(id);
      if (!ev || ev.kind !== "tasks" || id.startsWith("temp-")) return;
      const done = !ev.done;
      patchEvents((list) => list.map((x) => (x.id === id ? { ...x, done } : x)));
      const { error } = await sb().from("tasks").update({ done }).eq("id", id);
      if (error) {
        patchEvents((list) => list.map((x) => (x.id === id ? { ...x, done: !done } : x)));
        fail("Could not update task", error);
      }
    },
    [findEvent, patchEvents, fail],
  );

  // Deletes wait a few seconds so they can be undone. Each pending delete is kept here.
  const pendingDeletes = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => Promise<void> }>());

  /** Do every waiting delete now (when the tab is hidden, or before signing out). */
  const flushDeletes = useCallback(async () => {
    const jobs = [...pendingDeletes.current.values()];
    jobs.forEach((j) => clearTimeout(j.timer));
    await Promise.all(jobs.map((j) => j.run()));
  }, []);

  useEffect(() => {
    flushBeforeSignOut = flushDeletes;
    const onHide = () => document.visibilityState === "hidden" && void flushDeletes();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flushDeletes);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flushDeletes);
      flushBeforeSignOut = null;
    };
  }, [flushDeletes]);

  const deleteEvent = useCallback<VellumicStore["deleteEvent"]>(
    async (id, scope) => {
      const ev = findEvent(id);
      if (!ev || id.startsWith("temp-")) return;
      const targets =
        scope?.series && ev.seriesId
          ? (data?.events ?? []).filter((x) => x.seriesId === ev.seriesId && x.date >= ev.date && !x.id.startsWith("temp-"))
          : [ev];
      const ids = new Set(targets.map((x) => x.id));
      patchEvents((list) => list.filter((x) => !ids.has(x.id)));

      const key = crypto.randomUUID();
      const run = async () => {
        if (!pendingDeletes.current.delete(key)) return; // already done or undone
        const { error } = await deleteRows(targets);
        if (error) {
          patchEvents((list) => [...list, ...targets]);
          return fail("Could not delete item", error);
        }
        // Photos of deleted archive items are not needed any more.
        for (const t of targets) if (t.imagePath) void removeAttachment(t.imagePath);
      };
      // The delete happens when the toast closes (hovering it pauses the countdown).
      // The long timer is only a safety net.
      pendingDeletes.current.set(key, { timer: setTimeout(run, 60_000), run });

      toast({
        message:
          targets.length > 1
            ? tr("Deleted {n} repeats of “{title}”", { n: targets.length, title: short(ev.title) })
            : tr("Deleted “{title}”", { title: short(ev.title) }),
        duration: 6000,
        onClose: () => void run(),
        action: {
          label: tr("Undo"),
          onClick: () => {
            const job = pendingDeletes.current.get(key);
            if (!job) return;
            clearTimeout(job.timer);
            pendingDeletes.current.delete(key);
            patchEvents((list) => [...list.filter((x) => !ids.has(x.id)), ...targets]);
          },
        },
      });
    },
    [data, findEvent, patchEvents, fail],
  );

  const setMood = useCallback<VellumicStore["setMood"]>(
    async (date, mood) => {
      if (!data) return;
      const previous = data.journal[date];
      setData((d) => (d ? { ...d, journal: { ...d.journal, [date]: { ...d.journal[date], mood } } } : d));
      const { error } = await sb()
        .from("journal_entries")
        .upsert({ user_id: data.user.id, date, mood }, { onConflict: "user_id,date" });
      if (error) {
        setData((d) => {
          if (!d) return d;
          const journal = { ...d.journal };
          if (previous) journal[date] = previous;
          else delete journal[date];
          return { ...d, journal };
        });
        fail("Could not save mood", error);
      }
    },
    [data, fail],
  );

  const editJournalText = useCallback<VellumicStore["editJournalText"]>((date, content) => {
    setData((d) => {
      if (!d) return d;
      const entry = { ...d.journal[date] };
      if (content) entry.excerpt = content;
      else delete entry.excerpt;
      return { ...d, journal: { ...d.journal, [date]: entry } };
    });
  }, []);

  const userId = data?.user.id;
  const saveJournalText = useCallback<VellumicStore["saveJournalText"]>(
    async (date, content) => {
      if (!userId) return false;
      const { error } = await sb()
        .from("journal_entries")
        .upsert({ user_id: userId, date, content: content || null }, { onConflict: "user_id,date" });
      if (error) {
        fail("Could not save journal", error);
        return false;
      }
      return true;
    },
    [userId, fail],
  );

  const deleteAllData = useCallback<VellumicStore["deleteAllData"]>(async () => {
    await flushDeletes();
    // Row-level security limits these deletes to the signed-in user's own rows.
    const results = await Promise.all([
      userId ? removeAllAttachments(userId) : Promise.resolve({ error: null }),
      sb().from("log_entries").delete().not("id", "is", null),
      sb().from("archive_items").delete().not("id", "is", null),
      sb().from("journal_entries").delete().not("id", "is", null),
      sb().from("summaries").delete().not("id", "is", null),
      sb().from("lab_experiments").delete().not("id", "is", null),
      sb().from("lab_rules").delete().not("id", "is", null),
      sb().from("habits").delete().not("id", "is", null),
      sb().from("goals").delete().not("id", "is", null),
      sb().from("user_tags").delete().not("name", "is", null),
    ]);
    const tasks = await sb().from("tasks").delete().not("id", "is", null);
    const err = [...results, tasks].find((r) => r.error)?.error;
    const { data: rows } = await loadAll();
    if (rows) setData((d) => (d ? { ...d, ...rows } : d));
    dataChanged();
    if (err) {
      fail("Could not delete everything", err);
      return false;
    }
    return true;
  }, [fail, flushDeletes, userId]);

  const setJournalImage = useCallback<VellumicStore["setJournalImage"]>(
    async (date, path) => {
      if (!userId) return false;
      const previous = data?.journal[date]?.imagePath;
      const apply = (p: string | null | undefined) =>
        setData((d) => {
          if (!d) return d;
          const entry = { ...d.journal[date] };
          if (p) entry.imagePath = p;
          else delete entry.imagePath;
          return { ...d, journal: { ...d.journal, [date]: entry } };
        });
      apply(path);
      const { error } = await sb()
        .from("journal_entries")
        .upsert({ user_id: userId, date, image_path: path }, { onConflict: "user_id,date" });
      if (error) {
        apply(previous);
        fail("Could not save photo", error);
        return false;
      }
      if (previous && previous !== path) void removeAttachment(previous);
      return true;
    },
    [userId, data, fail],
  );

  const deleteAccount = useCallback<VellumicStore["deleteAccount"]>(async () => {
    if (!userId) return false;
    await flushDeletes();
    const files = await removeAllAttachments(userId);
    if (files.error) {
      fail("Could not delete your photos", files.error);
      return false;
    }
    const { error } = await sb().rpc("delete_my_account");
    if (error) {
      fail("Could not delete your account", error);
      return false;
    }
    // The account is gone; clear the session in this browser and show the goodbye page.
    afterSignOut = "/welcome?deleted=1";
    await sb().auth.signOut({ scope: "local" });
    return true;
  }, [userId, flushDeletes, fail]);

  const updateName = useCallback<VellumicStore["updateName"]>(
    async (name) => {
      const clean = name.trim().slice(0, 60);
      const { error } = await sb().auth.updateUser({ data: { full_name: clean } });
      if (error) {
        fail("Could not update your name", error);
        return false;
      }
      setData((d) => (d ? { ...d, user: { ...d.user, name: clean } } : d));
      return true;
    },
    [fail],
  );

  const loadSampleData = useCallback<VellumicStore["loadSampleData"]>(async () => {
    if (!data || !todayKey) return;
    const sample = makeMockData(todayKey);
    const pick = (kind: EventKind) => sample.events.filter((e) => e.kind === kind);

    const results = await Promise.all([
      sb().from("tasks").insert(
        pick("tasks").map((e) => ({ title: e.title, date: e.date, time: e.time ?? null, category: e.category, done: !!e.done })),
      ),
      sb().from("log_entries").insert(
        pick("log").map((e) => ({ content: e.title, date: e.date, time: e.time ?? null, category: e.category })),
      ),
      sb().from("archive_items").insert(
        sample.events
          .filter((e) => isArchiveKind(e.kind))
          .map((e) => ({
            type: ARCHIVE_TYPE[e.kind as "moments" | "projects" | "findings"],
            title: e.title,
            date: e.date,
            category: e.category,
          })),
      ),
      sb().from("journal_entries").upsert(
        Object.entries(sample.journal).map(([date, j]) => ({
          user_id: data.user.id,
          date,
          mood: j.mood ?? null,
          content: j.excerpt ?? null,
        })),
        { onConflict: "user_id,date" },
      ),
    ]);
    const err = results.find((r) => r.error)?.error;
    if (err) fail("Could not add sample data", err);

    const { data: rows, error } = await loadAll();
    if (error || !rows) return fail("Could not reload data", error);
    setData((d) => (d ? { ...d, ...rows } : d));
  }, [data, todayKey, fail]);

  const reload = useCallback<VellumicStore["reload"]>(async () => {
    const { data: rows, error } = await loadAll();
    if (error || !rows) {
      fail("Could not reload data", error);
      return false;
    }
    setData((d) => (d ? { ...d, ...rows } : d));
    dataChanged();
    return true;
  }, [fail]);

  const value = useMemo<VellumicStore | null>(
    () =>
      data && todayKey
        ? {
            todayKey,
            ...data,
            addEvent,
            moveEvent,
            updateEvent,
            toggleDone,
            deleteEvent,
            setMood,
            editJournalText,
            saveJournalText,
            loadSampleData,
            reload,
            deleteAllData,
            updateName,
            setJournalImage,
            deleteAccount,
          }
        : null,
    [data, todayKey, addEvent, moveEvent, updateEvent, toggleDone, deleteEvent, setMood, editJournalText, saveJournalText, loadSampleData, reload, deleteAllData, updateName, setJournalImage, deleteAccount],
  );

  return (
    <UserContext.Provider value={data?.user ?? null}>
      <StoreContext.Provider value={value}>
        {children}
        {error && (
          <div
            role="alert"
            className="fixed bottom-20 right-4 z-50 flex max-w-sm items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-sm shadow-[0_16px_40px_-12px_rgb(17_24_39/0.35)] md:bottom-6"
          >
            <span className="mt-1 size-2 shrink-0 rounded-full bg-[var(--ev-health)]" />
            <span className="flex-1">
              {error}
              {loadFailed && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="ml-2 font-semibold text-brand hover:underline"
                >
                  {tr("Retry")}
                </button>
              )}
            </span>
            <button type="button" aria-label={tr("Dismiss")} onClick={() => setError(null)} className="text-muted hover:text-ink">
              <X className="size-4" />
            </button>
          </div>
        )}
      </StoreContext.Provider>
    </UserContext.Provider>
  );
}

/** The signed-in user's data and actions, or null while loading. */
export function useVellumicData() {
  return useContext(StoreContext);
}

/** The signed-in user (id and email), or null while loading. */
export function useCurrentUser() {
  return useContext(UserContext);
}

/** Where to go after signing out (the login page, or the goodbye page after deleting the account). */
let afterSignOut = "/login";

/** Waiting deletes are finished before signing out (they need the session). */
let flushBeforeSignOut: (() => Promise<void>) | null = null;

/** Sign out and go to the login page. */
export async function signOut() {
  await flushBeforeSignOut?.();
  await sb().auth.signOut();
}
