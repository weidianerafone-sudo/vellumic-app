"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  Bell,
  BookOpen,
  CalendarDays,
  ChartColumn,
  CircleHelp,
  FlaskConical,
  FolderKanban,
  House,
  Lightbulb,
  LayoutGrid,
  ListChecks,
  LogOut,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Sparkles,
  type LucideIcon,
  Target,
  WandSparkles,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { signOut, useCurrentUser, useVellumicData, type VellumicStore } from "@/lib/data-store";
import type { EventKind } from "@/lib/mock-data";
import { toast } from "@/lib/toast";
import { draftToFields, EventEditor, newDraft, repeatOf, type Draft } from "@/components/ui/event-editor";
import { BottomSheet } from "./BottomSheet";
import { ThemePicker } from "./ThemeControls";
import { LanguageSwitch } from "./LanguageSwitch";

type Tab = { href: string; label: string; icon: LucideIcon };

const TABS_LEFT: Tab[] = [
  { href: "/today", label: "Today", icon: House },
  { href: "/", label: "Calendar", icon: CalendarDays },
];
const TABS_RIGHT: Tab[] = [{ href: "/journal", label: "Journal", icon: BookOpen }];

/** Everything else lives in the Menu sheet. */
const MENU: (Tab & { tone: string })[] = [
  { href: "/archive", label: "Archive", icon: Archive, tone: "var(--ev-personal)" },
  { href: "/insights", label: "Insights", icon: ChartColumn, tone: "var(--ev-work)" },
  { href: "/goals", label: "Habits & Goals", icon: Target, tone: "var(--ev-health)" },
  { href: "/lab", label: "Lab", icon: FlaskConical, tone: "var(--ev-study)" },
  { href: "/reminders", label: "Reminders", icon: Bell, tone: "var(--ev-health)" },
  { href: "/search", label: "Search", icon: Search, tone: "var(--ev-work)" },
  { href: "/ai", label: "Ask AI", icon: WandSparkles, tone: "var(--ev-study)" },
  { href: "/settings", label: "Settings", icon: Settings, tone: "var(--muted)" },
];

const CREATE: { kind: EventKind; label: string; hint: string; icon: LucideIcon }[] = [
  { kind: "tasks", label: "Task", hint: "Something to do, with a time if you like", icon: ListChecks },
  { kind: "log", label: "Daily log", hint: "What you worked on", icon: NotebookPen },
  { kind: "moments", label: "Moment", hint: "Something you want to remember", icon: Sparkles },
  { kind: "projects", label: "Project", hint: "Something you finished", icon: FolderKanban },
  { kind: "findings", label: "Finding", hint: "Something you learned", icon: Lightbulb },
];

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
}

function TabLink({ href, label, icon: Icon, active }: Tab & { active: boolean }) {
  const { t } = useT();
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[10.5px] font-semibold transition-colors",
        active ? "text-ink" : "text-muted",
      )}
    >
      <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", active && "bg-brand text-on-brand")}>
        <Icon className="size-[19px]" strokeWidth={active ? 2.4 : 1.9} />
      </span>
      <span className="max-w-full truncate">{t(label)}</span>
    </Link>
  );
}

/** Bottom tab bar on phones: Today · Calendar · + · Journal · Menu. */
export function MobileTabBar() {
  const isActive = useIsActive();
  const { t } = useT();
  const [sheet, setSheet] = useState<"create" | "menu" | null>(null);
  const menuActive = MENU.some((m) => isActive(m.href)) || isActive("/guide");
  const close = () => setSheet(null);

  return (
    <>
      <nav
        aria-label={t("Main")}
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex h-[66px] items-center gap-1 rounded-[28px] border border-line bg-surface/95 px-1.5 shadow-[0_16px_40px_-16px_rgb(0_0_0/0.45)] backdrop-blur md:hidden"
      >
        {TABS_LEFT.map((tab) => (
          <TabLink key={tab.href} {...tab} active={isActive(tab.href)} />
        ))}
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            onClick={() => setSheet("create")}
            aria-label={t("Create")}
            aria-haspopup="dialog"
            className="grid size-[52px] -translate-y-3 place-items-center rounded-full bg-brand text-on-brand shadow-[0_12px_24px_-8px_rgb(0_0_0/0.55)] ring-4 ring-canvas transition-transform active:scale-95"
          >
            <Plus className="size-6" strokeWidth={2.6} />
          </button>
        </div>
        {TABS_RIGHT.map((tab) => (
          <TabLink key={tab.href} {...tab} active={isActive(tab.href)} />
        ))}
        <button
          type="button"
          onClick={() => setSheet("menu")}
          aria-haspopup="dialog"
          className={cn(
            "flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[10.5px] font-semibold transition-colors",
            menuActive ? "text-ink" : "text-muted",
          )}
        >
          <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", menuActive && "bg-brand text-on-brand")}>
            <LayoutGrid className="size-[19px]" strokeWidth={menuActive ? 2.4 : 1.9} />
          </span>
          <span>{t("Menu")}</span>
        </button>
      </nav>

      <CreateSheet open={sheet === "create"} onClose={close} />
      <MenuSheet open={sheet === "menu"} onClose={close} isActive={isActive} />
    </>
  );
}

/** "+" button: pick what to add, then the usual editor opens right here. */
function CreateSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const store = useVellumicData();
  const [draft, setDraft] = useState<Draft | null>(null);

  function start(kind: EventKind) {
    if (!store) return;
    onClose();
    setDraft(newDraft(store.todayKey, undefined, kind));
  }

  return (
    <>
      <BottomSheet open={open} onClose={onClose} title={t("Create")}>
        <div className="px-5 pb-2">
          <h3 className="text-lg font-extrabold tracking-tight">{t("What do you want to add?")}</h3>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {[{ kind: "journal" as const, label: "Journal entry", hint: "Mood, a few lines and a photo", icon: BookOpen }, ...CREATE].map(
              ({ kind, label, hint, icon: Icon }) => (
                <button
                  key={kind}
                  type="button"
                  disabled={!store}
                  onClick={() => {
                    if (kind !== "journal") return start(kind);
                    onClose();
                    router.push("/journal");
                  }}
                  className={cn(
                    "flex min-h-[104px] flex-col items-start gap-2 rounded-2xl border p-3 text-left transition-colors active:bg-brand-soft disabled:opacity-50",
                    kind === "journal" ? "border-transparent bg-brand text-on-brand" : "border-line",
                  )}
                >
                  <span className={cn("grid size-9 place-items-center rounded-xl", kind === "journal" ? "bg-on-brand/15" : "bg-panel")}>
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{t(label)}</span>
                    <span className={cn("line-clamp-2 text-[11px] leading-snug", kind === "journal" ? "opacity-75" : "text-muted")}>{t(hint)}</span>
                  </span>
                </button>
              ),
            )}
          </div>
        </div>
      </BottomSheet>
      {store && <QuickEditor store={store} draft={draft} setDraft={setDraft} />}
    </>
  );
}

export function QuickEditor({
  store,
  draft,
  setDraft,
}: {
  store: VellumicStore;
  draft: Draft | null;
  setDraft: (fn: (d: Draft | null) => Draft | null) => void;
}) {
  const { t } = useT();
  return (
    <EventEditor
      draft={draft}
      setDraft={setDraft}
      todayKey={store.todayKey}
      onClose={() => setDraft(() => null)}
      onSave={(d) => {
        const fields = draftToFields(d);
        void store.addEvent(d.date, { ...fields, ...repeatOf(d) });
        if (!repeatOf(d).repeat) toast({ message: t("Added “{title}”", { title: fields.title }), tone: "success" });
        setDraft(() => null);
      }}
    />
  );
}

/** Menu: every other page, theme, language and the account. */
function MenuSheet({ open, onClose, isActive }: { open: boolean; onClose: () => void; isActive: (href: string) => boolean }) {
  const { t } = useT();
  const user = useCurrentUser();
  const router = useRouter();
  const initial = ((user?.name || user?.email || "?")[0] ?? "?").toUpperCase();

  return (
    <BottomSheet open={open} onClose={onClose} title={t("Menu")}>
      <div className="space-y-5 px-5 pb-2">
        <Link href="/settings" onClick={onClose} className="flex items-center gap-3 rounded-2xl bg-panel p-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-base font-bold text-on-brand">{initial}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{user?.name || t("Your account")}</span>
            <span className="block truncate text-xs text-muted">{user?.email ?? "…"}</span>
          </span>
          <span className="text-xs font-semibold text-muted">{t("Profile")}</span>
        </Link>

        <Link
          href="/guide"
          onClick={onClose}
          aria-current={isActive("/guide") ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-2xl border p-3 transition-colors active:bg-brand-soft",
            isActive("/guide") ? "border-brand bg-brand-soft" : "border-line",
          )}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-on-brand">
            <CircleHelp className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">{t("How to use Vellumic")}</span>
            <span className="block truncate text-xs text-muted">{t("A short guide to every page")}</span>
          </span>
        </Link>

        <div className="grid grid-cols-3 gap-2">
          {MENU.map(({ href, label, icon: Icon, tone }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={onClose}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-xs font-semibold transition-colors active:bg-brand-soft",
                  active ? "border-brand bg-brand-soft" : "border-line",
                )}
              >
                <span className="grid size-10 place-items-center rounded-xl bg-panel" style={{ color: tone }}>
                  <Icon className="size-5" />
                </span>
                <span className="max-w-full truncate">{t(label)}</span>
              </Link>
            );
          })}
        </div>

        <div className="space-y-3 rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">{t("Theme")}</span>
            <ThemePicker />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">{t("Language")}</span>
            <LanguageSwitch />
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            onClose();
            await signOut();
            router.replace("/login");
            router.refresh();
          }}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line text-sm font-semibold text-[var(--ev-health-ink)]"
        >
          <LogOut className="size-4" />
          {t("Sign out")}
        </button>
      </div>
    </BottomSheet>
  );
}
