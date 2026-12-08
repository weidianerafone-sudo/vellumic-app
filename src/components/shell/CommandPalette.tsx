"use client";

/**
 * Ctrl+K command palette and the global keyboard shortcuts (N, T, ← →, /, ?).
 * Shortcuts never fire while the user is typing or while a dialog is open.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { stripMarkdown } from "@/lib/markdown";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  Bell,
  BookOpen,
  CalendarDays,
  ChartColumn,
  CircleCheck,
  CircleHelp,
  CornerDownLeft,
  FlaskConical,
  House,
  Keyboard,
  Languages,
  Moon,
  PenLine,
  Plus,
  Search,
  Settings,
  Sun,
  Target,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fromKey } from "@/lib/dates";
import { setLang, useT } from "@/lib/i18n";
import { setTheme, useIsDark } from "@/lib/theme";
import { useVellumicData } from "@/lib/data-store";
import { isTypingTarget, sendPeriod, shortcutFor, SHORTCUTS } from "@/lib/shortcuts";
import { newDraft, type Draft } from "@/components/ui/event-editor";
import { KIND_ICON } from "@/components/dashboard/EventPill";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { QuickEditor } from "./MobileNav";

type Command = {
  id: string;
  group: "Actions" | "Go to" | "Items";
  label: string;
  hint?: string;
  icon: LucideIcon;
  keys?: string[];
  keywords?: string;
  run: () => void;
};

const PAGES: { href: string; label: string; icon: LucideIcon; keywords: string }[] = [
  { href: "/today", label: "Today", icon: House, keywords: "home hari ini beranda" },
  { href: "/", label: "Calendar", icon: CalendarDays, keywords: "kalender month week" },
  { href: "/insights", label: "Insights", icon: ChartColumn, keywords: "wawasan stats charts" },
  { href: "/journal", label: "Journal", icon: BookOpen, keywords: "jurnal diary mood" },
  { href: "/archive", label: "Archive", icon: Archive, keywords: "arsip moments projects findings" },
  { href: "/goals", label: "Habits & Goals", icon: Target, keywords: "kebiasaan target habit goal streak" },
  { href: "/lab", label: "Lab", icon: FlaskConical, keywords: "life lab experiment eksperimen" },
  { href: "/reminders", label: "Reminders", icon: Bell, keywords: "pengingat notifications" },
  { href: "/search", label: "Search", icon: Search, keywords: "cari find" },
  { href: "/ai", label: "Ask AI", icon: WandSparkles, keywords: "tanya ai gemini chat assistant asisten" },
  { href: "/settings", label: "Settings", icon: Settings, keywords: "pengaturan account akun" },
  { href: "/guide", label: "Guide", icon: CircleHelp, keywords: "panduan help bantuan" },
];

/** A dialog or sheet is open on top of the page (shortcuts must leave it alone). */
function modalOpen() {
  return [...document.querySelectorAll<HTMLElement>("[role='dialog'], [role='alertdialog']")].some(
    (el) => !el.closest("[aria-hidden='true']") && el.getClientRects().length > 0,
  );
}

const norm = (s: string) => s.toLocaleLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function CommandLayer() {
  const router = useRouter();
  const pathname = usePathname();
  const store = useVellumicData();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const todayKey = store?.todayKey;

  const ctx = useRef({ pathname, todayKey, router });
  useEffect(() => {
    ctx.current = { pathname, todayKey, router };
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const action = shortcutFor(e);
      if (!action) return;
      if (action === "palette") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (isTypingTarget(e.target) || modalOpen()) return;
      const { pathname, todayKey, router } = ctx.current;
      switch (action) {
        case "new":
          if (!todayKey) return;
          e.preventDefault();
          setDraft(newDraft(todayKey));
          break;
        case "today":
          e.preventDefault();
          if (!sendPeriod("today")) router.push("/today");
          break;
        case "prev":
        case "next":
          if (sendPeriod(action)) e.preventDefault();
          break;
        case "search": {
          e.preventDefault();
          const box = document.querySelector<HTMLInputElement>("[data-search-input]");
          if (pathname.startsWith("/search") && box) box.focus();
          else router.push("/search");
          break;
        }
        case "help":
          e.preventDefault();
          setHelpOpen(true);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onNewTask={() => todayKey && setDraft(newDraft(todayKey))}
        onHelp={() => setHelpOpen(true)}
      />
      <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
      {store && <QuickEditor store={store} draft={draft} setDraft={(fn) => setDraft(fn)} />}
    </>
  );
}

function CommandPalette({
  open,
  onOpenChange,
  onNewTask,
  onHelp,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onNewTask: () => void;
  onHelp: () => void;
}) {
  const { t, lang, locale } = useT();
  const router = useRouter();
  const store = useVellumicData();
  const isDark = useIsDark();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);

  // Start fresh each time it opens (state reset during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQ("");
      setActive(0);
    }
  }

  const close = () => onOpenChange(false);
  const go = (href: string) => {
    close();
    router.push(href);
  };

  const commands = useMemo<Command[]>(() => {
    const query = norm(q.trim());
    const actions: Command[] = [
      { id: "new-task", group: "Actions", label: t("New task"), icon: Plus, keys: ["N"], keywords: "add tambah tugas task baru", run: () => (close(), onNewTask()) },
      { id: "journal", group: "Actions", label: t("Write journal"), icon: PenLine, keywords: "jurnal tulis write diary", run: () => go("/journal") },
      {
        id: "theme",
        group: "Actions",
        label: isDark ? t("Switch to light mode") : t("Switch to dark mode"),
        icon: isDark ? Sun : Moon,
        keywords: "theme tema dark light gelap terang",
        run: () => (close(), setTheme(isDark ? "light" : "dark")),
      },
      {
        id: "lang",
        group: "Actions",
        label: lang === "id" ? "Switch to English" : "Ganti ke Bahasa Indonesia",
        icon: Languages,
        keywords: "language bahasa english indonesia",
        run: () => (close(), setLang(lang === "id" ? "en" : "id")),
      },
      { id: "help", group: "Actions", label: t("Keyboard shortcuts"), icon: Keyboard, keys: ["?"], keywords: "shortcut pintasan keys tombol", run: () => (close(), onHelp()) },
    ];
    const pages: Command[] = PAGES.map((p) => ({
      id: `page-${p.href}`,
      group: "Go to",
      label: t(p.label),
      icon: p.icon,
      keywords: `${p.label} ${p.keywords}`,
      run: () => go(p.href),
    }));
    const match = (c: Command) => !query || norm(`${c.label} ${c.keywords ?? ""}`).includes(query);
    const out = [...actions.filter(match), ...pages.filter(match)];

    if (store && query.length >= 2) {
      const items: Command[] = [];
      for (const e of store.events) {
        if (!norm(`${e.title} ${e.notes ?? ""} ${(e.tags ?? []).join(" ")}`).includes(query)) continue;
        const archive = e.kind === "moments" || e.kind === "projects" || e.kind === "findings";
        items.push({
          id: `item-${e.id}`,
          group: "Items",
          label: e.title,
          hint: fromKey(e.date).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }),
          icon: e.kind === "tasks" ? CircleCheck : KIND_ICON[e.kind]!,
          run: () => go(archive ? "/archive" : `/search?q=${encodeURIComponent(q.trim())}`),
        });
      }
      for (const [date, j] of Object.entries(store.journal)) {
        if (!j.excerpt || !norm(j.excerpt).includes(query)) continue;
        items.push({
          id: `journal-${date}`,
          group: "Items",
          label: stripMarkdown(j.excerpt).slice(0, 120),
          hint: `${t("Journal")} · ${fromKey(date).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}`,
          icon: BookOpen,
          run: () => go(`/journal?date=${date}`),
        });
      }
      out.push(...items.slice(0, 8));
      out.push({
        id: "search-all",
        group: "Items",
        label: t("Search everything for “{q}”", { q: q.trim() }),
        icon: Search,
        run: () => go(`/search?q=${encodeURIComponent(q.trim())}`),
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- close/go/onNewTask/onHelp only use stable setters
  }, [q, t, lang, locale, isDark, store]);

  const safeActive = Math.min(active, Math.max(0, commands.length - 1));
  const optionId = (i: number) => `${listId}-opt-${i}`;

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${safeActive}"]`)?.scrollIntoView({ block: "nearest" });
  }, [safeActive]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((safeActive + 1) % Math.max(1, commands.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((safeActive - 1 + commands.length) % Math.max(1, commands.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      commands[safeActive]?.run();
    }
  }

  let lastGroup = "";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12%] max-w-[calc(100%-1.5rem)] translate-y-0 gap-0 overflow-hidden bg-surface p-0 sm:max-w-xl [&>button:last-child]:hidden">
        <DialogTitle className="sr-only">{t("Command palette")}</DialogTitle>
        <DialogDescription className="sr-only">{t("Type to find a page, an action or an item. Use the arrow keys and Enter.")}</DialogDescription>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 shrink-0 text-muted" aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={commands.length ? optionId(safeActive) : undefined}
            aria-autocomplete="list"
            aria-label={t("Command palette")}
            placeholder={t("Type a command or search…")}
            maxLength={200}
            className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
          />
          <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 text-[10px] font-semibold text-muted sm:inline">Esc</kbd>
        </div>
        <div ref={listRef} id={listId} role="listbox" aria-label={t("Results")} className="scroll-slim max-h-[min(60dvh,420px)] overflow-y-auto p-2">
          {commands.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted">{t("Nothing found.")}</p>}
          {commands.map((c, i) => {
            const header = c.group !== lastGroup ? ((lastGroup = c.group), c.group) : null;
            const on = i === safeActive;
            return (
              <div key={c.id}>
                {header && (
                  <div role="presentation" className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-wider text-muted first:pt-1">
                    {t(header)}
                  </div>
                )}
                <div
                  id={optionId(i)}
                  data-index={i}
                  role="option"
                  aria-selected={on}
                  onMouseMove={() => active !== i && setActive(i)}
                  onClick={() => c.run()}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm", on ? "bg-panel text-ink" : "text-ink/85")}
                >
                  <c.icon className="size-4 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium">{c.label}</span>
                  {c.hint && <span className="shrink-0 text-[11px] text-muted">{c.hint}</span>}
                  {c.keys?.map((k) => (
                    <kbd key={k} className="hidden rounded-md border border-line px-1.5 py-0.5 text-[10px] font-semibold text-muted sm:inline">
                      {k}
                    </kbd>
                  ))}
                  {on && <CornerDownLeft className="hidden size-3.5 shrink-0 text-muted sm:block" aria-hidden />}
                </div>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useT();
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-surface sm:max-w-md">
        <DialogTitle>{t("Keyboard shortcuts")}</DialogTitle>
        <DialogDescription className="text-muted">{t("They don't work while you're typing in a field.")}</DialogDescription>
        <ul className="mt-2 divide-y divide-line">
          {SHORTCUTS.map((s) => (
            <li key={s.label} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="flex-1">{t(s.label)}</span>
              <span className="flex gap-1">
                {s.keys.map((k) => (
                  <kbd key={k} className="min-w-7 rounded-md border border-line bg-panel px-1.5 py-0.5 text-center text-xs font-semibold">
                    {k === "Ctrl" && mac ? "⌘" : k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
