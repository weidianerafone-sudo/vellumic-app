"use client";

/**
 * Habits (with their daily ticks) and goals, loaded from Supabase.
 * Row-level security keeps every row private to its owner.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createClient } from "./supabase/client";
import { useVellumicData, type VellumicStore } from "./data-store";
import { DATA_CHANGED_EVENT } from "./lab-store";
import { translate, getLang } from "./i18n-core";
import { toast } from "./toast";
import type { DateKey } from "./dates";
import type { CategoryId } from "./mock-data";
import type { TableRow } from "./supabase/database.types";
import type { Goal, Habit, HabitChecks } from "./habits";

export type NewHabit = { name: string; emoji?: string; category: CategoryId };
export type NewGoal = { title: string; notes?: string; targetDate?: DateKey; category: CategoryId };

export type GoalsStore = {
  loading: boolean;
  habits: Habit[];
  checks: HabitChecks;
  goals: Goal[];
  addHabit: (h: NewHabit) => Promise<boolean>;
  updateHabit: (h: Habit, patch: Partial<Pick<Habit, "name" | "emoji" | "category" | "archived">>) => Promise<boolean>;
  /** Removed at once; deleted for good (with its ticks) when the Undo toast closes. */
  removeHabit: (h: Habit) => void;
  toggleCheck: (habitId: string, date: DateKey) => Promise<void>;
  addGoal: (g: NewGoal) => Promise<Goal | null>;
  updateGoal: (g: Goal, patch: Partial<Pick<Goal, "title" | "notes" | "targetDate" | "category">>) => Promise<boolean>;
  setGoalDone: (g: Goal, done: boolean) => Promise<void>;
  /** Removed at once; deleted for good when the Undo toast closes. Linked tasks are kept. */
  removeGoal: (g: Goal) => void;
};

export const GoalsContext = createContext<GoalsStore | null>(null);

const sb = () => createClient();
const tr = (text: string, vars?: Record<string, string | number>) => translate(getLang(), text, vars);
const fail = (what: string, err: { message: string } | null) =>
  toast({ message: `${tr(what)}: ${err?.message ?? tr("unknown error")}`, tone: "error" });

const habitFromRow = (r: TableRow<"habits">): Habit => ({
  id: r.id,
  name: r.name,
  emoji: r.emoji ?? undefined,
  category: r.category,
  archived: r.archived,
  sort: r.sort,
  createdOn: r.created_at.slice(0, 10),
});

const goalFromRow = (r: TableRow<"goals">): Goal => ({
  id: r.id,
  title: r.title,
  notes: r.notes ?? undefined,
  targetDate: r.target_date ?? undefined,
  category: r.category,
  doneAt: r.done_at ?? undefined,
  createdAt: r.created_at,
});

const bySort = (a: Habit, b: Habit) => a.sort - b.sort || a.createdOn.localeCompare(b.createdOn);

export function GoalsProvider({ children }: { children: ReactNode }) {
  const store = useVellumicData();
  const userId = store?.user.id;
  const storeRef = useRef<VellumicStore | null>(store);
  useEffect(() => {
    storeRef.current = store;
  });
  const [habits, setHabits] = useState<Habit[]>([]);
  const [checks, setChecks] = useState<HabitChecks>({});
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [h, c, g] = await Promise.all([
      sb().from("habits").select("*").order("sort").order("created_at"),
      sb().from("habit_checks").select("habit_id,date"),
      sb().from("goals").select("*").order("created_at"),
    ]);
    if (h.data) setHabits(h.data.map(habitFromRow));
    if (c.data) {
      const next: HabitChecks = {};
      for (const r of c.data) (next[r.habit_id] ??= new Set()).add(r.date);
      setChecks(next);
    }
    if (g.data) setGoals(g.data.map(goalFromRow));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!userId) return;
    void load();
    const onChange = () => void load();
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChange);
  }, [userId, load]);

  const habitsRef = useRef(habits);
  useEffect(() => {
    habitsRef.current = habits;
  });

  const addHabit = useCallback<GoalsStore["addHabit"]>(async (input) => {
    const name = input.name.trim().slice(0, 60);
    if (!name) return false;
    const sort = habitsRef.current.reduce((m, h) => Math.max(m, h.sort), 0) + 1;
    const { data, error } = await sb()
      .from("habits")
      .insert({ name, emoji: input.emoji?.trim() || null, category: input.category, sort })
      .select()
      .single();
    if (error || !data) {
      fail("Could not save", error);
      return false;
    }
    setHabits((list) => [...list, habitFromRow(data)].sort(bySort));
    return true;
  }, []);

  const updateHabit = useCallback<GoalsStore["updateHabit"]>(async (h, patch) => {
    const next = { ...h, ...patch, name: (patch.name ?? h.name).trim().slice(0, 60) };
    if (!next.name) return false;
    setHabits((list) => list.map((x) => (x.id === h.id ? next : x)));
    const { error } = await sb()
      .from("habits")
      .update({ name: next.name, emoji: next.emoji?.trim() || null, category: next.category, archived: next.archived })
      .eq("id", h.id);
    if (error) {
      setHabits((list) => list.map((x) => (x.id === h.id ? h : x)));
      fail("Could not save", error);
      return false;
    }
    return true;
  }, []);

  const pending = useRef(new Set<string>());
  const removeHabit = useCallback<GoalsStore["removeHabit"]>((h) => {
    setHabits((list) => list.filter((x) => x.id !== h.id));
    pending.current.add(h.id);
    toast({
      message: tr("Deleted “{title}”", { title: h.name }),
      duration: 6000,
      action: {
        label: tr("Undo"),
        onClick: () => {
          pending.current.delete(h.id);
          setHabits((list) => [...list.filter((x) => x.id !== h.id), h].sort(bySort));
        },
      },
      onClose: async () => {
        if (!pending.current.delete(h.id)) return;
        const { error } = await sb().from("habits").delete().eq("id", h.id);
        if (error) {
          setHabits((list) => [...list, h].sort(bySort));
          fail("Could not delete item", error);
          return;
        }
        setChecks(({ [h.id]: _gone, ...rest }) => (void _gone, rest));
      },
    });
  }, []);

  const checksRef = useRef(checks);
  useEffect(() => {
    checksRef.current = checks;
  });
  const toggleCheck = useCallback<GoalsStore["toggleCheck"]>(async (habitId, date) => {
    const was = !!checksRef.current[habitId]?.has(date);
    const flip = (on: boolean) =>
      setChecks((c) => {
        const days = new Set(c[habitId]);
        if (on) days.add(date);
        else days.delete(date);
        return { ...c, [habitId]: days };
      });
    flip(!was);
    const { error } = was
      ? await sb().from("habit_checks").delete().eq("habit_id", habitId).eq("date", date)
      : await sb().from("habit_checks").upsert({ habit_id: habitId, date }, { onConflict: "habit_id,date", ignoreDuplicates: true });
    if (error) {
      flip(was);
      fail("Could not save", error);
    }
  }, []);

  const addGoal = useCallback<GoalsStore["addGoal"]>(async (input) => {
    const title = input.title.trim().slice(0, 120);
    if (!title) return null;
    const { data, error } = await sb()
      .from("goals")
      .insert({ title, notes: input.notes?.trim().slice(0, 1000) || null, target_date: input.targetDate ?? null, category: input.category })
      .select()
      .single();
    if (error || !data) {
      fail("Could not save", error);
      return null;
    }
    const g = goalFromRow(data);
    setGoals((list) => [...list, g]);
    return g;
  }, []);

  const updateGoal = useCallback<GoalsStore["updateGoal"]>(async (g, patch) => {
    const next = { ...g, ...patch, title: (patch.title ?? g.title).trim().slice(0, 120) };
    if (!next.title) return false;
    setGoals((list) => list.map((x) => (x.id === g.id ? next : x)));
    const { error } = await sb()
      .from("goals")
      .update({
        title: next.title,
        notes: next.notes?.trim().slice(0, 1000) || null,
        target_date: next.targetDate ?? null,
        category: next.category,
      })
      .eq("id", g.id);
    if (error) {
      setGoals((list) => list.map((x) => (x.id === g.id ? g : x)));
      fail("Could not save", error);
      return false;
    }
    return true;
  }, []);

  const setGoalDone = useCallback<GoalsStore["setGoalDone"]>(async (g, done) => {
    const doneAt = done ? new Date().toISOString() : undefined;
    setGoals((list) => list.map((x) => (x.id === g.id ? { ...x, doneAt } : x)));
    const { error } = await sb().from("goals").update({ done_at: doneAt ?? null }).eq("id", g.id);
    if (error) {
      setGoals((list) => list.map((x) => (x.id === g.id ? g : x)));
      fail("Could not save", error);
    }
  }, []);

  const removeGoal = useCallback<GoalsStore["removeGoal"]>((g) => {
    setGoals((list) => list.filter((x) => x.id !== g.id));
    pending.current.add(g.id);
    toast({
      message: tr("Deleted “{title}”", { title: g.title }),
      duration: 6000,
      action: {
        label: tr("Undo"),
        onClick: () => {
          pending.current.delete(g.id);
          setGoals((list) => [...list.filter((x) => x.id !== g.id), g].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
        },
      },
      onClose: async () => {
        if (!pending.current.delete(g.id)) return;
        const { error } = await sb().from("goals").delete().eq("id", g.id);
        if (error) {
          setGoals((list) => [...list, g]);
          fail("Could not delete item", error);
          return;
        }
        // The database unlinked its tasks; show that too.
        await storeRef.current?.reload();
      },
    });
  }, []);

  const value = useMemo<GoalsStore>(
    () => ({ loading, habits, checks, goals, addHabit, updateHabit, removeHabit, toggleCheck, addGoal, updateGoal, setGoalDone, removeGoal }),
    [loading, habits, checks, goals, addHabit, updateHabit, removeHabit, toggleCheck, addGoal, updateGoal, setGoalDone, removeGoal],
  );
  return <GoalsContext.Provider value={value}>{children}</GoalsContext.Provider>;
}

/** Habits and goals (null outside the app). */
export function useGoals() {
  return useContext(GoalsContext);
}
