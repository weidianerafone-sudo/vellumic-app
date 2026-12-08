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
import {
  Outbox,
  clearOfflineData,
  isNetworkError,
  readLastUser,
  readSnapshot,
  writeLastUser,
  writeSnapshot,
  type EventTable,
  type Op,
  type OpResult,
  type SyncState,
} from "./offline";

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

// ---------- writes (all go through the offline outbox, in order) ----------

/** Send one change to the database (used by the outbox). */
async function execOp(op: Op): Promise<OpResult> {
  try {
    if (op.kind === "insert") {
      const { data, error } = await sb().from(op.table).insert(op.rows as never).select();
      // Sent before but the answer got lost (connection dropped): the rows are already saved.
      if (error?.code === "23505") return { error: null };
      return { data: data as OpResult["data"], error };
    }
    if (op.kind === "update") return await sb().from(op.table).update(op.cols as never).eq("id", op.id);
    if (op.kind === "update-series")
      return await sb().from("tasks").update(op.cols as never).eq("series_id", op.seriesId).gte("date", op.fromDate);
    if (op.kind === "delete") return await sb().from(op.table).delete().in("id", op.ids);
    return await sb()
      .from("journal_entries")
      .upsert({ ...op.cols, date: op.date } as never, { onConflict: "user_id,date" });
  } catch (e) {
    return { error: { message: String((e as Error)?.message ?? e) } };
  }
}

/** The signed-in user's outbox (null while signed out). */
let outbox: Outbox | null = null;
const syncListeners = new Set<() => void>();
const IDLE_STATE: SyncState = { online: true, pending: 0, syncing: false, failed: 0 };
let unsubscribeOutbox: (() => void) | null = null;
function setOutbox(next: Outbox | null) {
  unsubscribeOutbox?.();
  outbox?.dispose();
  outbox = next;
  unsubscribeOutbox = next ? next.subscribe(() => syncListeners.forEach((l) => l())) : null;
  syncListeners.forEach((l) => l());
}
/** Connection and sync status for the indicator. */
export const getSyncState = (): SyncState => outbox?.snapshot ?? IDLE_STATE;
export const getIdleSyncState = (): SyncState => IDLE_STATE;
export const subscribeSync = (l: () => void) => {
  syncListeners.add(l);
  return () => syncListeners.delete(l);
};

/** Fetch everything again after offline changes were synced (set by the provider). */
let reloadAfterSync: (() => Promise<boolean>) | null = null;

const send = (op: Op): Promise<OpResult> => (outbox ? outbox.run(op) : execOp(op));

/** Rows for new tasks (one day, or every copy of a repeat), with ids made here. */
function newTaskRows(dates: DateKey[], e: NewEvent) {
  const seriesId = dates.length > 1 ? crypto.randomUUID() : undefined;
  const repeat = seriesId ? e.repeat : undefined;
  return dates.map((date) => {
    const id = crypto.randomUUID();
    const local: CalEvent = { ...e, id, date, seriesId, repeat, done: e.done ?? false };
    if (!seriesId) {
      delete local.repeat;
      delete local.seriesId;
    }
    const row = { id, ...taskColumns({ ...e, date, seriesId, repeat }), title: e.title, date, done: e.done ?? false };
    return { row, local };
  });
}

/** Row for one new item of any type, with an id made here. */
function newRow(date: DateKey, e: NewEvent): { table: EventTable; row: Record<string, unknown>; local: CalEvent } {
  if (e.kind === "tasks") {
    const [{ row, local }] = newTaskRows([date], e);
    return { table: "tasks", row, local };
  }
  const id = crypto.randomUUID();
  const fields = { ...e, date };
  const local: CalEvent = { ...e, id, date };
  if (e.kind === "log") return { table: "log_entries", row: { id, ...logColumns(fields), content: e.title, date }, local };
  return { table: "archive_items", row: { id, ...archiveColumns(fields), type: ARCHIVE_TYPE[e.kind], title: e.title, date }, local };
}

/** A saved row as the calendar shows it. */
function rowToEvent(table: EventTable, r: Record<string, unknown>): CalEvent {
  if (table === "tasks") return taskToEvent(r as TableRow<"tasks">);
  if (table === "log_entries") return logToEvent(r as TableRow<"log_entries">);
  return archiveToEvent(r as TableRow<"archive_items">);
}

/** Save one new item. Returns the item (as stored, or as shown while offline). */
async function insertEvent(date: DateKey, e: NewEvent): Promise<{ event: CalEvent | null; error: DbError }> {
  const { table, row, local } = newRow(date, e);
  const res = await send({ kind: "insert", table, rows: [row] });
  if (res.error) return { event: null, error: res.error };
  return { event: res.data?.[0] ? rowToEvent(table, res.data[0]) : local, error: null };
}

/** Write changed fields of one item to its table. */
async function updateRow(kind: EventKind, id: string, patch: EventPatch) {
  const table = tableFor(kind);
  const cols = table === "tasks" ? taskColumns(patch) : table === "log_entries" ? logColumns(patch) : archiveColumns(patch);
  return send({ kind: "update", table, id, cols });
}

async function deleteRow(kind: EventKind, id: string) {
  return deleteRows([{ kind, id }]);
}

/** Delete many items (any mix of types). */
async function deleteRows(items: { kind: EventKind; id: string }[]) {
  const ids = (table: EventTable) => items.filter((x) => tableFor(x.kind) === table).map((x) => x.id);
  const jobs: Promise<OpResult>[] = [];
  for (const table of ["tasks", "log_entries", "archive_items"] as const) {
    if (ids(table).length) jobs.push(send({ kind: "delete", table, ids: ids(table) }));
  }
  const results = await Promise.all(jobs);
  return { error: results.find((r) => r.error)?.error ?? null };
}

/** Actions that need the server right now (bulk deletes, sample data, account changes). */
function needsConnection(): boolean {
  if (typeof navigator === "undefined" || navigator.onLine) return false;
  toast({ message: tr("You're offline. Try again when you're connected."), tone: "error" });
  return true;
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
      // Who is signed in: ask the server when online; offline, trust this browser's session.
      const online = navigator.onLine;
      const { data: sess } = await sb().auth.getSession();
      let authUser = sess.session?.user ?? null;
      if (online) {
        const { data: auth, error: authError } = await sb().auth.getUser();
        if (auth.user) authUser = auth.user;
        else if (!isNetworkError(authError)) authUser = null;
      }
      const last = readLastUser();
      const offlineUser = !authUser && !navigator.onLine && last ? last : null;
      if (!authUser && !offlineUser) {
        router.replace("/login");
        return;
      }
      // Two-step sign-in on but the code was not given yet: the database hides
      // everything until it is, so ask for it first.
      if (authUser && (await needsCode(sb()).catch(() => false))) {
        router.replace(`/auth/mfa?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      const meta = (authUser?.user_metadata ?? {}) as { full_name?: string };
      const user: VellumicUser = authUser
        ? { id: authUser.id, email: authUser.email ?? "", name: (meta.full_name ?? "").trim() }
        : offlineUser!;
      if (cancelled) return;
      writeLastUser(user);

      // Changes made offline (maybe in an earlier visit) go first, so the fresh load includes them.
      const box = new Outbox(user.id, execOp, ({ saved, refused }) => {
        if (saved) toast({ message: tr(saved === 1 ? "Synced 1 change made offline" : "Synced {n} changes made offline", { n: saved }), tone: "success" });
        if (refused.length) toast({ message: tr("{n} offline changes could not be saved: {reason}", { n: refused.length, reason: refused[0].message }), tone: "error", duration: 9000 });
        void reloadAfterSync?.();
      });
      setOutbox(box);
      if (navigator.onLine && box.snapshot.pending) await box.flush();

      const { data: rows, error } = await loadAll();
      if (cancelled) return;
      if (error || !rows) {
        // No connection: open the copy saved in this browser.
        const snap = readSnapshot<CalEvent, Record<DateKey, JournalEntry>>(user.id);
        if (isNetworkError(error, navigator.onLine) && snap) {
          setData({ user, events: snap.events, journal: snap.journal });
          return;
        }
        setError(`${tr("Could not load your data")}: ${error?.message ?? tr("unknown error")}`);
        setLoadFailed(true);
        return;
      }
      setData({ user, ...rows });
    })();

    const { data: sub } = sb().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setData(null);
        setOutbox(null);
        clearOfflineData();
        router.replace(afterSignOut);
        afterSignOut = "/login";
      }
    });
    const onNet = () => outbox?.setOnline(navigator.onLine);
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
      setOutbox(null);
    };
  }, [router]);

  // Keep a copy of what's on screen in this browser, so the app opens offline.
  useEffect(() => {
    if (!data) return;
    const id = setTimeout(() => writeSnapshot(data.user.id, data.events, data.journal), 800);
    return () => clearTimeout(id);
  }, [data]);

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
        const made = newTaskRows(dates, e);
        const ids = new Set(made.map((x) => x.local.id));
        patchEvents((list) => [...list, ...made.map((x) => x.local)]);
        const res = await send({ kind: "insert", table: "tasks", rows: made.map((x) => x.row) });
        if (res.error) {
          patchEvents((list) => list.filter((x) => !ids.has(x.id)));
          return fail("Could not save", res.error);
        }
        if (res.data?.length) {
          const saved = new Map(res.data.map((r) => [r.id as string, taskToEvent(r as TableRow<"tasks">)]));
          patchEvents((list) => list.map((x) => saved.get(x.id) ?? x));
        }
        if (made.length > 1) toast({ message: tr("Added {n} repeats of “{title}”", { n: made.length, title: short(e.title) }), tone: "success" });
        return;
      }
      const { table, row, local } = newRow(date, e);
      patchEvents((list) => [...list, local]);
      const res = await send({ kind: "insert", table, rows: [row] });
      if (res.error) {
        patchEvents((list) => list.filter((x) => x.id !== local.id));
        fail("Could not save", res.error);
        return;
      }
      if (res.data?.[0]) {
        const event = rowToEvent(table, res.data[0]);
        patchEvents((list) => list.map((x) => (x.id === local.id ? event : x)));
      }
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
            ? send({ kind: "update-series", seriesId, fromDate: ev.date, cols: taskColumns(shared) })
            : Promise.resolve({ error: null }),
          newDate !== undefined || patch.done !== undefined
            ? send({ kind: "update", table: "tasks", id, cols: taskColumns({ date: newDate, done: patch.done }) })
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
      const { error } = await send({ kind: "update", table: "tasks", id, cols: { done } });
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
      const { error } = await send({ kind: "journal", date, cols: { user_id: data.user.id, mood } });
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
      const { error } = await send({ kind: "journal", date, cols: { user_id: userId, content: content || null } });
      if (error) {
        fail("Could not save journal", error);
        return false;
      }
      return true;
    },
    [userId, fail],
  );

  const deleteAllData = useCallback<VellumicStore["deleteAllData"]>(async () => {
    if (needsConnection()) return false;
    await flushDeletes();
    await outbox?.flush();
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
      const { error } = await send({ kind: "journal", date, cols: { user_id: userId, image_path: path } });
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
    if (!userId || needsConnection()) return false;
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
    if (!data || !todayKey || needsConnection()) return;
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
    // Waiting offline changes go first, so the reload doesn't hide them.
    if (outbox?.snapshot.pending && navigator.onLine) await outbox.flush();
    if (outbox?.snapshot.pending) return false; // still offline: keep what's on screen
    const { data: rows, error } = await loadAll();
    if (error || !rows) {
      if (!isNetworkError(error, navigator.onLine)) fail("Could not reload data", error);
      return false;
    }
    setData((d) => (d ? { ...d, ...rows } : d));
    dataChanged();
    return true;
  }, [fail]);

  useEffect(() => {
    reloadAfterSync = reload;
    return () => {
      reloadAfterSync = null;
    };
  }, [reload]);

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
  // Send changes made offline before the session (and this browser's copy) goes away.
  if (outbox?.snapshot.pending && navigator.onLine) await outbox.flush();
  await sb().auth.signOut();
}
