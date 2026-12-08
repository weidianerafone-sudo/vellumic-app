"use client";

import { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  Check,
  ChevronDown,
  Flame,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Repeat2,
  RotateCcw,
  Target,
  Trash2,
  Trophy,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, fromKey, toKey, type DateKey } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { useVellumicData, type VellumicStore } from "@/lib/data-store";
import { useGoals, type GoalsStore } from "@/lib/goals-store";
import { CATEGORIES, type CategoryId } from "@/lib/mock-data";
import { bestStreak, daysLeft, doneInLast, goalProgress, habitStreak, type Goal, type Habit } from "@/lib/habits";
import { Card, EmptyNote, PageSkeleton, btnPrimary, btnSecondary } from "@/components/shell/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SmartTaskInput, smartToNewEvent } from "@/components/ui/smart-task-input";
import { CAT_SOLID, HabitGrid, StreakBadge, TickButton } from "./HabitParts";

const shift = (k: DateKey, n: number) => toKey(addDays(fromKey(k), n));
const EMOJIS = ["💧", "📖", "🏃", "🧘", "🥗", "😴", "✍️", "🎸", "💊", "🧹", "🌱", "📵"];

export function GoalsView() {
  const store = useVellumicData();
  const goals = useGoals();
  if (!store || !goals) return <PageSkeleton />;
  return <GoalsScreen store={store} g={goals} />;
}

type HabitDraft = { id?: string; name: string; emoji: string; category: CategoryId };
type GoalDraft = { id?: string; title: string; notes: string; targetDate: DateKey | ""; category: CategoryId };

export function GoalsScreen({ store, g }: { store: VellumicStore; g: GoalsStore }) {
  const { t, locale } = useT();
  const [habitDraft, setHabitDraft] = useState<HabitDraft | null>(null);
  const [goalDraft, setGoalDraft] = useState<GoalDraft | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const active = g.habits.filter((h) => !h.archived);
  const archived = g.habits.filter((h) => h.archived);
  const openGoals = g.goals.filter((x) => !x.doneAt);
  const reached = g.goals.filter((x) => x.doneAt);

  return (
    <div className="scroll-slim h-full overflow-y-auto overflow-x-hidden">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 md:px-8">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <h1 className="text-[24px] font-extrabold tracking-tight md:text-[30px]">{t("Habits & Goals")}</h1>
          <p className="mt-1 text-sm text-muted">{t("Tick off small daily habits and move bigger goals forward with tasks.")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setHabitDraft({ name: "", emoji: "", category: "personal" })} className={btnSecondary}>
            <Repeat2 className="size-4" />
            {t("New habit")}
          </button>
          <button type="button" onClick={() => setGoalDraft({ title: "", notes: "", targetDate: "", category: "work" })} className={btnPrimary}>
            <Target className="size-4" />
            {t("New goal")}
          </button>
        </div>
      </header>

      <div className="grid gap-6 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* ---------- Habits ---------- */}
        <div className="min-w-0 space-y-6">
          <Card title="Habits" icon={Repeat2}>
            {g.loading ? (
              <div className="h-24 animate-pulse rounded-2xl bg-panel" />
            ) : active.length ? (
              <HabitList habits={active} g={g} todayKey={store.todayKey} onEdit={(h) => setHabitDraft({ id: h.id, name: h.name, emoji: h.emoji ?? "", category: h.category })} />
            ) : (
              <EmptyHabits onPick={(name, emoji, category) => void g.addHabit({ name, emoji, category })} onNew={() => setHabitDraft({ name: "", emoji: "", category: "personal" })} />
            )}
            {archived.length > 0 && (
              <div className="mt-4 border-t border-line pt-3">
                <button type="button" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived} className="flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
                  <ChevronDown className={cn("size-3.5 transition-transform", showArchived && "rotate-180")} />
                  {t("Archived habits ({n})", { n: archived.length })}
                </button>
                {showArchived && (
                  <ul className="mt-2 space-y-1.5">
                    {archived.map((h) => (
                      <li key={h.id} className="flex items-center gap-2 rounded-xl bg-panel px-3 py-2 text-sm">
                        <span aria-hidden>{h.emoji || "•"}</span>
                        <span className="min-w-0 flex-1 truncate text-muted">{h.name}</span>
                        <button type="button" onClick={() => void g.updateHabit(h, { archived: false })} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold hover:bg-surface">
                          <ArchiveRestore className="size-3.5" />
                          {t("Restore")}
                        </button>
                        <button type="button" onClick={() => g.removeHabit(h)} aria-label={t("Delete “{title}”", { title: h.name })} className="grid size-7 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink">
                          <Trash2 className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Card>

          {active.length > 0 && (
            <Card title="Streak grid" icon={Flame}>
              <HabitGrid habits={active} checks={g.checks} todayKey={store.todayKey} />
              <p className="mt-3 text-xs text-muted">{t("Each square is a day. Darker means more habits done.")}</p>
            </Card>
          )}
        </div>

        {/* ---------- Goals ---------- */}
        <div className="min-w-0 space-y-6">
          <Card title="Goals" icon={Target}>
            {g.loading ? (
              <div className="h-24 animate-pulse rounded-2xl bg-panel" />
            ) : openGoals.length ? (
              <ul className="space-y-3">
                {openGoals.map((x) => (
                  <li key={x.id}>
                    <GoalCard goal={x} store={store} g={g} onEdit={() => setGoalDraft({ id: x.id, title: x.title, notes: x.notes ?? "", targetDate: x.targetDate ?? "", category: x.category })} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyNote>{t("No goals yet. Add one, then link tasks to it. Progress fills in as you tick them off.")}</EmptyNote>
            )}
          </Card>

          {reached.length > 0 && (
            <Card title="Reached" icon={Trophy}>
              <ul className="space-y-2">
                {reached.map((x) => {
                  const p = goalProgress(x, store.events);
                  return (
                    <li key={x.id} className="flex items-center gap-3 rounded-2xl bg-panel px-3 py-2.5">
                      <span className="grid size-8 place-items-center rounded-full text-white" style={{ background: CAT_SOLID[x.category] }}>
                        <Check className="size-4" strokeWidth={3} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{x.title}</span>
                        <span className="block text-[11px] text-muted">
                          {t("{n}/{m} tasks", { n: p.done, m: p.total })} · {fromKey(x.doneAt!.slice(0, 10)).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}
                        </span>
                      </span>
                      <button type="button" onClick={() => void g.setGoalDone(x, false)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-muted hover:bg-surface hover:text-ink">
                        <RotateCcw className="size-3.5" />
                        {t("Reopen")}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <HabitDialog draft={habitDraft} setDraft={setHabitDraft} g={g} />
      <GoalDialog draft={goalDraft} setDraft={setGoalDraft} g={g} todayKey={store.todayKey} />
    </div>
  );
}

// ---------- Habits ----------

function HabitList({ habits, g, todayKey, onEdit }: { habits: Habit[]; g: GoalsStore; todayKey: DateKey; onEdit: (h: Habit) => void }) {
  const { t, locale } = useT();
  const days = Array.from({ length: 7 }, (_, i) => shift(todayKey, i - 6));
  const dayLabel = (k: DateKey) => fromKey(k).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });

  return (
    <div>
      {/* Day names above the ticks (sm and up) */}
      <div className="mb-2 hidden items-center gap-3 pr-11 sm:flex" aria-hidden>
        <span className="flex-1" />
        <div className="flex gap-1.5">
          {days.map((k) => (
            <span key={k} className={cn("w-8 text-center text-[10px] font-bold uppercase text-muted", k === todayKey && "text-ink")}>
              {fromKey(k).toLocaleDateString(locale, { weekday: "narrow" })}
            </span>
          ))}
        </div>
      </div>
      <ul className="space-y-2.5">
        {habits.map((h) => {
          const set = g.checks[h.id];
          const streak = habitStreak(set, todayKey);
          return (
            <li key={h.id} className="rounded-2xl bg-panel p-3 sm:flex sm:items-center sm:gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-xl ring-1 ring-line" aria-hidden>
                  {h.emoji || <span className="size-2.5 rounded-full" style={{ background: CAT_SOLID[h.category] }} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{h.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                    <StreakBadge n={streak} />
                    <span>{t("{n}/7 this week", { n: doneInLast(set, todayKey, 7) })}</span>
                    <span aria-hidden>·</span>
                    <span>{t("Best {n}", { n: bestStreak(set) })}</span>
                  </p>
                </div>
                <HabitMenu habit={h} g={g} onEdit={() => onEdit(h)} className="sm:hidden" />
              </div>
              <div className="mt-3 flex items-center justify-between gap-1.5 sm:mt-0 sm:justify-start">
                {days.map((k) => {
                  const on = !!set?.has(k);
                  return (
                    <div key={k} className="flex flex-col items-center gap-1">
                      <span className={cn("text-[10px] font-bold uppercase text-muted sm:hidden", k === todayKey && "text-ink")} aria-hidden>
                        {fromKey(k).toLocaleDateString(locale, { weekday: "narrow" })}
                      </span>
                      <TickButton
                        habit={h}
                        date={k}
                        on={on}
                        onToggle={g.toggleCheck}
                        size="sm"
                        label={`${h.name} · ${dayLabel(k)} · ${on ? t("Done") : t("Not done")}`}
                      />
                    </div>
                  );
                })}
              </div>
              <HabitMenu habit={h} g={g} onEdit={() => onEdit(h)} className="hidden sm:grid" />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HabitMenu({ habit, g, onEdit, className }: { habit: Habit; g: GoalsStore; onEdit: () => void; className?: string }) {
  const { t } = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={t("More for “{title}”", { title: habit.name })} className={cn("size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink", className)}>
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil className="size-4" />
          {t("Edit")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void g.updateHabit(habit, { archived: true })}>
          <Archive className="size-4" />
          {t("Archive")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => g.removeHabit(habit)} className="text-[var(--ev-health-ink)]">
          <Trash2 className="size-4" />
          {t("Delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const STARTERS: [string, string, CategoryId][] = [
  ["Drink 8 glasses of water", "💧", "health"],
  ["Read 10 pages", "📖", "study"],
  ["Walk 20 minutes", "🏃", "health"],
  ["Write in my journal", "✍️", "personal"],
];

function EmptyHabits({ onPick, onNew }: { onPick: (name: string, emoji: string, category: CategoryId) => void; onNew: () => void }) {
  const { t } = useT();
  return (
    <div className="rounded-2xl border border-dashed border-line p-4 text-center">
      <p className="text-sm text-muted">{t("No habits yet. Start with one small thing you want to do every day.")}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {STARTERS.map(([name, emoji, cat]) => (
          <button key={name} type="button" onClick={() => onPick(t(name), emoji, cat)} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold hover:bg-panel">
            <span aria-hidden>{emoji}</span>
            {t(name)}
          </button>
        ))}
        <button type="button" onClick={onNew} className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-on-brand">
          <Plus className="size-3.5" />
          {t("Your own")}
        </button>
      </div>
    </div>
  );
}

function CategoryPills({ value, onChange }: { value: CategoryId; onChange: (c: CategoryId) => void }) {
  const { t } = useT();
  return (
    <div role="radiogroup" aria-label={t("Category")} className="flex flex-wrap gap-1.5">
      {CATEGORIES.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          onClick={() => onChange(c.id)}
          className={cn(
            "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors",
            value === c.id ? "border-ink bg-ink text-surface" : "border-line hover:bg-panel",
          )}
        >
          <span className="size-2 rounded-full" style={{ background: c.color }} aria-hidden />
          {t(c.label)}
        </button>
      ))}
    </div>
  );
}

const field = "h-11 w-full rounded-xl border border-line bg-surface px-3 text-base outline-none focus:border-brand sm:text-sm";

function HabitDialog({ draft, setDraft, g }: { draft: HabitDraft | null; setDraft: (d: HabitDraft | null) => void; g: GoalsStore }) {
  const { t } = useT();
  const [saving, setSaving] = useState(false);
  const d = draft ?? { name: "", emoji: "", category: "personal" as CategoryId };
  const set = (patch: Partial<HabitDraft>) => setDraft({ ...d, ...patch });

  async function save() {
    if (!d.name.trim()) return;
    setSaving(true);
    const old = d.id ? g.habits.find((h) => h.id === d.id) : undefined;
    const ok = old ? await g.updateHabit(old, { name: d.name, emoji: d.emoji, category: d.category }) : await g.addHabit(d);
    setSaving(false);
    if (ok) setDraft(null);
  }

  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto bg-surface">
        <DialogHeader>
          <DialogTitle>{d.id ? t("Edit habit") : t("New habit")}</DialogTitle>
          <DialogDescription className="text-muted">{t("Something small you want to do every day. Tick it off here or on Today.")}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{t("Habit")}</span>
            <input autoFocus value={d.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} placeholder={t("e.g. Read 10 pages")} className={field} />
          </label>
          <div>
            <span className="mb-1.5 block text-sm font-semibold">{t("Icon")}</span>
            <div role="radiogroup" aria-label={t("Icon")} className="flex flex-wrap gap-1.5">
              <button type="button" role="radio" aria-checked={!d.emoji} onClick={() => set({ emoji: "" })} className={cn("grid size-10 place-items-center rounded-xl border text-xs font-semibold", !d.emoji ? "border-ink bg-panel" : "border-line hover:bg-panel")}>
                {t("None")}
              </button>
              {EMOJIS.map((e) => (
                <button key={e} type="button" role="radio" aria-checked={d.emoji === e} aria-label={e} onClick={() => set({ emoji: e })} className={cn("grid size-10 place-items-center rounded-xl border text-lg", d.emoji === e ? "border-ink bg-panel" : "border-line hover:bg-panel")}>
                  {e}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-semibold">{t("Category")}</span>
            <CategoryPills value={d.category} onChange={(c) => set({ category: c })} />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setDraft(null)} className={btnSecondary}>
              {t("Cancel")}
            </button>
            <button type="submit" disabled={!d.name.trim() || saving} className={btnPrimary}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {t("Save")}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Goals ----------

function GoalCard({ goal, store, g, onEdit }: { goal: Goal; store: VellumicStore; g: GoalsStore; onEdit: () => void }) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const p = goalProgress(goal, store.events);
  const left = goal.targetDate ? daysLeft(goal.targetDate, store.todayKey) : null;
  const upcoming = [...p.tasks].sort((a, b) => Number(!!a.done) - Number(!!b.done) || a.date.localeCompare(b.date));
  const color = CAT_SOLID[goal.category];

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-snug">{goal.title}</p>
          {goal.notes && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{goal.notes}</p>}
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-muted">
            {goal.targetDate && (
              <span className={cn("inline-flex items-center gap-1", left !== null && left < 0 && "text-[var(--ev-health-ink)]")}>
                <CalendarDays className="size-3" aria-hidden />
                {fromKey(goal.targetDate).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}
                {" · "}
                {left === 0 ? t("Due today") : left! < 0 ? t("{n} days late", { n: -left! }) : t(left === 1 ? "1 day left" : "{n} days left", { n: left! })}
              </span>
            )}
            <span>{t("{n}/{m} tasks", { n: p.done, m: p.total })}</span>
          </p>
        </div>
        <span className="text-xl font-extrabold tabular-nums">{p.pct}%</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label={t("More for “{title}”", { title: goal.title })} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink">
              <MoreHorizontal className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil className="size-4" />
              {t("Edit")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void g.setGoalDone(goal, true)}>
              <Trophy className="size-4" />
              {t("Mark as reached")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => g.removeGoal(goal)} className="text-[var(--ev-health-ink)]">
              <Trash2 className="size-4" />
              {t("Delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-panel"
        role="progressbar"
        aria-label={t("Progress of “{title}”", { title: goal.title })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={p.pct}
      >
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${p.pct}%`, background: color }} />
      </div>

      {p.total > 0 && p.done === p.total && (
        <button type="button" onClick={() => void g.setGoalDone(goal, true)} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-on-brand">
          <Trophy className="size-3.5" />
          {t("All tasks done. Mark as reached?")}
        </button>
      )}

      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        {open ? t("Hide tasks") : t("Show tasks")}
      </button>

      {open && (
        <div className="mt-2 space-y-2 animate-in fade-in slide-in-from-top-1">
          {upcoming.length > 0 && (
            <ul className="space-y-1">
              {upcoming.slice(0, 30).map((e) => (
                <li key={e.id} className="flex items-center gap-2.5 rounded-xl px-1 py-1">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={!!e.done}
                    aria-label={e.done ? t("Mark as not done") : t("Mark as done")}
                    onClick={() => void store.toggleDone(e.id)}
                    className={cn("grid size-5 shrink-0 place-items-center rounded-md border", e.done ? "border-transparent text-white" : "border-line")}
                    style={e.done ? { background: color } : undefined}
                  >
                    {e.done && <Check className="size-3.5" strokeWidth={3} />}
                  </button>
                  <span className={cn("min-w-0 flex-1 truncate text-sm", e.done && "text-muted line-through")}>{e.title}</span>
                  <span className="shrink-0 text-[11px] text-muted">{fromKey(e.date).toLocaleDateString(locale, { day: "numeric", month: "short" })}</span>
                </li>
              ))}
            </ul>
          )}
          <SmartTaskInput
            defaultDate={store.todayKey}
            todayKey={store.todayKey}
            placeholder={t("Add a task for this goal")}
            onSubmit={(task) => void store.addEvent(task.date, { ...smartToNewEvent(task, goal.category), goalId: goal.id })}
          />
        </div>
      )}
    </div>
  );
}

function GoalDialog({ draft, setDraft, g, todayKey }: { draft: GoalDraft | null; setDraft: (d: GoalDraft | null) => void; g: GoalsStore; todayKey: DateKey }) {
  const { t } = useT();
  const [saving, setSaving] = useState(false);
  const d = draft ?? { title: "", notes: "", targetDate: "" as const, category: "work" as CategoryId };
  const set = (patch: Partial<GoalDraft>) => setDraft({ ...d, ...patch });

  async function save() {
    if (!d.title.trim()) return;
    setSaving(true);
    const input = { title: d.title, notes: d.notes, targetDate: d.targetDate || undefined, category: d.category };
    const old = d.id ? g.goals.find((x) => x.id === d.id) : undefined;
    const ok = old ? await g.updateGoal(old, input) : !!(await g.addGoal(input));
    setSaving(false);
    if (ok) setDraft(null);
  }

  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto bg-surface">
        <DialogHeader>
          <DialogTitle>{d.id ? t("Edit goal") : t("New goal")}</DialogTitle>
          <DialogDescription className="text-muted">{t("Link tasks to it (here or in the task editor). Progress fills in as you tick them off.")}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{t("Goal")}</span>
            <input autoFocus value={d.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder={t("e.g. Launch my portfolio site")} className={field} />
          </label>
          <div>
            <span className="mb-1.5 block text-sm font-semibold">{t("Target date (optional)")}</span>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <DatePicker value={d.targetDate} todayKey={todayKey} portal={false} onChange={(v) => set({ targetDate: v })} />
              </div>
              {d.targetDate && (
                <button type="button" onClick={() => set({ targetDate: "" })} className={btnSecondary}>
                  {t("Clear")}
                </button>
              )}
            </div>
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-semibold">{t("Category")}</span>
            <CategoryPills value={d.category} onChange={(c) => set({ category: c })} />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{t("Why it matters (optional)")}</span>
            <textarea value={d.notes} maxLength={1000} rows={3} onChange={(e) => set({ notes: e.target.value })} className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-base outline-none focus:border-brand sm:text-sm" />
          </label>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setDraft(null)} className={btnSecondary}>
              {t("Cancel")}
            </button>
            <button type="submit" disabled={!d.title.trim() || saving} className={btnPrimary}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {t("Save")}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
