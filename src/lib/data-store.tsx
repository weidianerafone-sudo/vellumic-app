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
} from "./mock-data";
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
};

export type EventPatch = Partial<Omit<CalEvent, "id">>;

export type VellumicStore = {
  todayKey: DateKey;
  user: VellumicUser;
  events: CalEvent[];
  journal: Record<DateKey, JournalEntry>;
  addEvent: (date: DateKey, e: NewEvent) => Promise<void>;
  moveEvent: (id: string, date: DateKey) => Promise<void>;
  /** Change any fields of an item (title, date, times, notes, tags, category, type…). */
  updateEvent: (id: string, patch: EventPatch) => Promise<void>;
  toggleDone: (id: string) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  setMood: (date: DateKey, mood: Mood) => Promise<void>;
  /** Update the journal text on screen right away (no saving). */
  editJournalText: (date: DateKey, content: string) => void;
  /** Save the journal text for a day to the database. */
  saveJournalText: (date: DateKey, content: string) => Promise<boolean>;
  loadSampleData: () => Promise<void>;
  /** Permanently delete all of this user's tasks, logs, journal and archive items. */
  deleteAllData: () => Promise<boolean>;
  /** Change the display name. */
  updateName: (name: string) => Promise<boolean>;
};

type Loaded = {
  user: VellumicUser;
  events: CalEvent[];
  journal: Record<DateKey, JournalEntry>;
};

type DbError = { message: string } | null;

const StoreContext = createContext<VellumicStore | null>(null);
const UserContext = createContext<VellumicUser | null>(null);

let browserClient: ReturnType<typeof createClient> | null = null;
/** Created on first use, in the browser only. */
const sb = () => (browserClient ??= createClient());

function tableFor(kind: EventKind) {
  if (kind === "tasks") return "tasks" as const;
  if (kind === "log") return "log_entries" as const;
  return "archive_items" as const;
}

/** Save one new item and return it as the database stored it. */
async function insertEvent(date: DateKey, e: NewEvent): Promise<{ event: CalEvent | null; error: DbError }> {
  const fields = { ...e, date };
  if (e.kind === "tasks") {
    const { data, error } = await sb()
      .from("tasks")
      .insert({ ...taskColumns(fields), title: e.title, date, done: e.done ?? false })
      .select()
      .single();
    return { event: data && taskToEvent(data), error };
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
  const table = tableFor(kind);
  if (table === "tasks") return sb().from("tasks").delete().eq("id", id);
  if (table === "log_entries") return sb().from("log_entries").delete().eq("id", id);
  return sb().from("archive_items").delete().eq("id", id);
}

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
      const { data: rows, error } = await loadAll();
      if (cancelled) return;
      if (error || !rows) {
        setError(`Could not load your data: ${error?.message ?? "unknown error"}`);
        setLoadFailed(true);
        return;
      }
      const meta = (auth.user.user_metadata ?? {}) as { full_name?: string };
      setData({ user: { id: auth.user.id, email: auth.user.email ?? "", name: (meta.full_name ?? "").trim() }, ...rows });
    })();

    const { data: sub } = sb().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setData(null);
        router.replace("/login");
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  const fail = useCallback((what: string, err: DbError) => {
    setError(`${what}: ${err?.message ?? "unknown error"}`);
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
    async (date, e) => {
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
    async (id, patch) => {
      const ev = findEvent(id);
      if (!ev || id.startsWith("temp-")) return;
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
        return;
      }

      const { error } = await updateRow(ev.kind, id, patch);
      if (error) {
        patchEvents((list) => list.map((x) => (x.id === id ? ev : x)));
        fail("Could not save changes", error);
      }
    },
    [findEvent, patchEvents, fail],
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

  const deleteEvent = useCallback<VellumicStore["deleteEvent"]>(
    async (id) => {
      const ev = findEvent(id);
      if (!ev || id.startsWith("temp-")) return;
      patchEvents((list) => list.filter((x) => x.id !== id));
      const { error } = await deleteRow(ev.kind, id);
      if (error) {
        patchEvents((list) => [...list, ev]);
        fail("Could not delete item", error);
      }
    },
    [findEvent, patchEvents, fail],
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
    // Row-level security limits these deletes to the signed-in user's own rows.
    const results = await Promise.all([
      sb().from("log_entries").delete().not("id", "is", null),
      sb().from("archive_items").delete().not("id", "is", null),
      sb().from("journal_entries").delete().not("id", "is", null),
      sb().from("summaries").delete().not("id", "is", null),
    ]);
    const tasks = await sb().from("tasks").delete().not("id", "is", null);
    const err = [...results, tasks].find((r) => r.error)?.error;
    const { data: rows } = await loadAll();
    if (rows) setData((d) => (d ? { ...d, ...rows } : d));
    if (err) {
      fail("Could not delete everything", err);
      return false;
    }
    return true;
  }, [fail]);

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
            deleteAllData,
            updateName,
          }
        : null,
    [data, todayKey, addEvent, moveEvent, updateEvent, toggleDone, deleteEvent, setMood, editJournalText, saveJournalText, loadSampleData, deleteAllData, updateName],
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
                  Retry
                </button>
              )}
            </span>
            <button type="button" aria-label="Dismiss" onClick={() => setError(null)} className="text-muted hover:text-ink">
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

/** Sign out and go to the login page. */
export async function signOut() {
  await sb().auth.signOut();
}
