"use client";

/**
 * Life Lab data: the user's experiments and rules, loaded from Supabase.
 * Row-level security makes sure each user only reads and writes their own rows.
 *
 * An experiment's daily habit is an ordinary repeating task (same title, tagged "Lab"),
 * so it shows up in Today, the calendar and reminders like any other task.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createClient } from "./supabase/client";
import { useVellumicData, type VellumicStore } from "./data-store";
import { translate, getLang } from "./i18n-core";
import { toast } from "./toast";
import type { DateKey } from "./dates";
import type { CategoryId } from "./mock-data";
import {
  experimentFromRow,
  labSample,
  LAB_TAG,
  plannedEnd,
  shiftKey,
  type Experiment,
  type ExperimentMetric,
  type ExperimentStatus,
  type LabRule,
  type RuleKind,
} from "./lab";

/** Fired by the main data store after a reload or "delete all", so Lab data reloads too. */
export const DATA_CHANGED_EVENT = "vellumic:data-changed";

export type NewExperiment = {
  title: string;
  metric: ExperimentMetric;
  days: number;
  startDate: DateKey;
  /** Reminder time for the daily task, "HH:MM" (optional). */
  time?: string;
  category: CategoryId;
  source?: string;
};

export type LabStore = {
  loading: boolean;
  experiments: Experiment[];
  rules: LabRule[];
  createExperiment: (x: NewExperiment) => Promise<boolean>;
  /** Pause, resume ("active") or end early. */
  setStatus: (x: Experiment, status: ExperimentStatus) => Promise<void>;
  /** Removed at once; deleted for good when the Undo toast closes. */
  removeExperiment: (x: Experiment) => void;
  /** Save a result as an archive finding linked to the experiment. */
  saveFinding: (x: Experiment, title: string, description: string) => Promise<boolean>;
  addRule: (kind: RuleKind, value: number, note: string) => Promise<boolean>;
  setRuleActive: (rule: LabRule, active: boolean) => Promise<void>;
  removeRule: (rule: LabRule) => Promise<void>;
  /** Add six weeks of example tasks and moods (existing journal days are kept). */
  loadSample: () => Promise<boolean>;
};

export const LabContext = createContext<LabStore | null>(null);

let client: ReturnType<typeof createClient> | null = null;
const sb = () => (client ??= createClient());

const tr = (text: string, vars?: Record<string, string | number>) => translate(getLang(), text, vars);

const fail = (what: string, err: { message: string } | null) =>
  toast({ message: `${tr(what)}: ${err?.message ?? tr("unknown error")}`, tone: "error" });

/** Delete the habit's tasks after `after` that aren't ticked off yet. */
async function deleteFutureHabitTasks(x: Experiment, after: DateKey) {
  return sb().from("tasks").delete().eq("title", x.title).contains("tags", [LAB_TAG]).eq("done", false).gt("date", after);
}

export function LabProvider({ children }: { children: ReactNode }) {
  const store = useVellumicData();
  const userId = store?.user.id;
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [rules, setRules] = useState<LabRule[]>([]);
  const [loading, setLoading] = useState(true);
  const storeRef = useRef<VellumicStore | null>(store);
  useEffect(() => {
    storeRef.current = store;
  });

  const load = useCallback(async () => {
    const [ex, ru] = await Promise.all([
      sb().from("lab_experiments").select("*").order("start_date", { ascending: false }),
      sb().from("lab_rules").select("*").order("created_at"),
    ]);
    if (ex.data) setExperiments(ex.data.map(experimentFromRow));
    if (ru.data)
      setRules(ru.data.map((r) => ({ id: r.id, kind: r.kind as RuleKind, value: r.value, note: r.note, active: r.active })));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!userId) return;
    // Load once signed in; reload when the main data reloads.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching from the database
    void load();
    const onChange = () => void load();
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChange);
  }, [userId, load]);

  const addHabitTasks = useCallback(async (x: Pick<Experiment, "title">, from: DateKey, until: DateKey, category: CategoryId, time?: string) => {
    const s = storeRef.current;
    if (!s || until < from) return;
    await s.addEvent(from, {
      title: x.title,
      kind: "tasks",
      category,
      time: time || undefined,
      tags: [LAB_TAG],
      notes: tr("Life Lab experiment"),
      ...(until > from ? { repeat: "daily" as const, repeatUntil: until } : {}),
    });
  }, []);

  const createExperiment = useCallback<LabStore["createExperiment"]>(
    async (input) => {
      const title = input.title.trim().slice(0, 120);
      if (!title) return false;
      const { data, error } = await sb()
        .from("lab_experiments")
        .insert({ title, metric: input.metric, days: input.days, start_date: input.startDate, source: input.source ?? null })
        .select()
        .single();
      if (error || !data) {
        fail("Could not save", error);
        return false;
      }
      const x = experimentFromRow(data);
      setExperiments((list) => [x, ...list]);
      await addHabitTasks(x, x.startDate, plannedEnd(x), input.category, input.time);
      return true;
    },
    [addHabitTasks],
  );

  const setStatus = useCallback<LabStore["setStatus"]>(
    async (x, status) => {
      const s = storeRef.current;
      if (!s) return;
      const today = s.todayKey;
      const patch = { status, ended_on: status === "ended" ? today : null };
      setExperiments((list) => list.map((e) => (e.id === x.id ? { ...e, status, endedOn: patch.ended_on ?? undefined } : e)));
      const { error } = await sb().from("lab_experiments").update(patch).eq("id", x.id);
      if (error) {
        setExperiments((list) => list.map((e) => (e.id === x.id ? x : e)));
        fail("Could not save", error);
        return;
      }
      if (status === "active") {
        // Resume: put the daily task back from the first day that doesn't have one.
        const has = (d: DateKey) => s.events.some((e) => e.date === d && e.tags?.includes(LAB_TAG) && e.title === x.title);
        const from = has(today) ? shiftKey(today, 1) : today;
        const old = s.events.find((e) => e.tags?.includes(LAB_TAG) && e.title === x.title);
        await addHabitTasks(x, from < x.startDate ? x.startDate : from, plannedEnd(x), old?.category ?? "personal", old?.time);
      } else {
        // Paused or ended: remove the habit tasks still waiting in the future.
        await deleteFutureHabitTasks(x, today);
        await s.reload();
      }
    },
    [addHabitTasks],
  );

  const pending = useRef(new Set<string>());
  const removeExperiment = useCallback<LabStore["removeExperiment"]>((x) => {
    setExperiments((list) => list.filter((e) => e.id !== x.id));
    pending.current.add(x.id);
    toast({
      message: tr("Deleted “{title}”", { title: x.title }),
      duration: 6000,
      action: {
        label: tr("Undo"),
        onClick: () => {
          pending.current.delete(x.id);
          setExperiments((list) => [x, ...list.filter((e) => e.id !== x.id)].sort((a, b) => b.startDate.localeCompare(a.startDate)));
        },
      },
      onClose: async () => {
        if (!pending.current.delete(x.id)) return;
        const s = storeRef.current;
        const { error } = await sb().from("lab_experiments").delete().eq("id", x.id);
        if (error) {
          setExperiments((list) => [x, ...list]);
          fail("Could not delete item", error);
          return;
        }
        // Keep past days as history; remove what's still to come.
        if (s) {
          await deleteFutureHabitTasks(x, shiftKey(s.todayKey, -1));
          await s.reload();
        }
      },
    });
  }, []);

  const saveFinding = useCallback<LabStore["saveFinding"]>(async (x, title, description) => {
    const s = storeRef.current;
    if (!s) return false;
    const { data, error } = await sb()
      .from("archive_items")
      .insert({ type: "finding", title: title.slice(0, 200), description, date: s.todayKey, category: "personal", tags: [LAB_TAG] })
      .select("id")
      .single();
    if (error || !data) {
      fail("Could not save", error);
      return false;
    }
    await sb().from("lab_experiments").update({ archive_item_id: data.id }).eq("id", x.id);
    setExperiments((list) => list.map((e) => (e.id === x.id ? { ...e, archiveItemId: data.id } : e)));
    await s.reload();
    return true;
  }, []);

  const addRule = useCallback<LabStore["addRule"]>(async (kind, value, note) => {
    const { data, error } = await sb()
      .from("lab_rules")
      .upsert({ kind, value, note: note.slice(0, 300), active: true }, { onConflict: "user_id,kind" })
      .select()
      .single();
    if (error || !data) {
      fail("Could not save", error);
      return false;
    }
    const rule: LabRule = { id: data.id, kind: data.kind as RuleKind, value: data.value, note: data.note, active: data.active };
    setRules((list) => [...list.filter((r) => r.kind !== kind), rule]);
    return true;
  }, []);

  const setRuleActive = useCallback<LabStore["setRuleActive"]>(async (rule, active) => {
    setRules((list) => list.map((r) => (r.id === rule.id ? { ...r, active } : r)));
    const { error } = await sb().from("lab_rules").update({ active }).eq("id", rule.id);
    if (error) {
      setRules((list) => list.map((r) => (r.id === rule.id ? rule : r)));
      fail("Could not save", error);
    }
  }, []);

  const removeRule = useCallback<LabStore["removeRule"]>(async (rule) => {
    setRules((list) => list.filter((r) => r.id !== rule.id));
    const { error } = await sb().from("lab_rules").delete().eq("id", rule.id);
    if (error) {
      setRules((list) => [...list, rule]);
      fail("Could not delete item", error);
    }
  }, []);

  const loadSample = useCallback<LabStore["loadSample"]>(async () => {
    const s = storeRef.current;
    if (!s) return false;
    const { tasks, journal } = labSample(s.todayKey);
    const [a, b] = await Promise.all([
      sb().from("tasks").insert(tasks.map((t) => ({ ...t, time: t.time ?? null }))),
      sb()
        .from("journal_entries")
        .upsert(
          Object.entries(journal).map(([date, j]) => ({ user_id: s.user.id, date, mood: j.mood, content: j.excerpt ?? null })),
          { onConflict: "user_id,date", ignoreDuplicates: true },
        ),
    ]);
    const err = a.error ?? b.error;
    if (err) fail("Could not add sample data", err);
    await s.reload();
    return !err;
  }, []);

  const value = useMemo<LabStore>(
    () => ({ loading, experiments, rules, createExperiment, setStatus, removeExperiment, saveFinding, addRule, setRuleActive, removeRule, loadSample }),
    [loading, experiments, rules, createExperiment, setStatus, removeExperiment, saveFinding, addRule, setRuleActive, removeRule, loadSample],
  );

  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
}

/** Life Lab experiments and rules (null outside the app). */
export function useLab() {
  return useContext(LabContext);
}
