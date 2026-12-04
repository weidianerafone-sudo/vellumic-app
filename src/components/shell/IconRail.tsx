"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  Bell,
  BookOpen,
  CalendarDays,
  ChartColumn,
  House,
  LogOut,
  Search,
  Settings,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { signOut, useCurrentUser } from "@/lib/data-store";
import { ThemePicker, ThemeToggleButton } from "./ThemeControls";

type NavItem = { href: string; label: string; icon: LucideIcon; mobile?: boolean };

const NAV: NavItem[] = [
  { href: "/today", label: "Today", icon: House, mobile: true },
  { href: "/insights", label: "Insights", icon: ChartColumn },
  { href: "/journal", label: "Journal", icon: BookOpen, mobile: true },
  { href: "/", label: "Calendar", icon: CalendarDays, mobile: true },
  { href: "/archive", label: "Archive", icon: Archive, mobile: true },
  { href: "/reminders", label: "Reminders", icon: Bell },
  { href: "/search", label: "Search", icon: Search },
];

/** Ctrl+K / Cmd+K opens Search from anywhere. */
function useSearchShortcut() {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        router.push("/search");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
}

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
}

/** The Vellumic logo tile. */
export function Logo({ className, size = 40 }: { className?: string; size?: number }) {
  const { t } = useT();
  return (
    <Link
      href="/"
      aria-label={t("Vellumic home")}
      className={cn(
        "block shrink-0 overflow-hidden rounded-[28%] shadow-[0_8px_20px_-6px_rgb(0_0_0/0.55)] ring-1 ring-black/10 transition-transform hover:scale-105",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Image src="/vellumic-mark.svg" unoptimized alt="Vellumic" width={size} height={size} priority className="size-full object-cover" />
    </Link>
  );
}

/** Desktop/tablet rail button. The current page is solid black (white in dark mode). */
function RailLink({ href, label, icon: Icon, active }: NavItem & { active: boolean }) {
  const { t } = useT();
  const name = href === "/search" ? `${t(label)} (Ctrl+K)` : t(label);
  return (
    <Link
      href={href}
      title={name}
      aria-label={name}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative grid size-11 place-items-center rounded-2xl transition-all duration-150",
        active
          ? "bg-brand text-on-brand shadow-[0_8px_18px_-8px_rgb(0_0_0/0.6)]"
          : "text-muted hover:bg-brand-soft hover:text-ink",
      )}
    >
      {active && <span aria-hidden className="absolute -left-[17px] h-6 w-1 rounded-r-full bg-brand" />}
      <Icon className="size-[21px]" strokeWidth={active ? 2.5 : 1.9} />
    </Link>
  );
}

/** Narrow icon sidebar on desktop and tablet. */
export function IconRail() {
  const isActive = useIsActive();
  const { t } = useT();
  useSearchShortcut();
  return (
    <nav
      aria-label={t("Main")}
      className="hidden w-[76px] shrink-0 flex-col items-center gap-2 border-r border-line bg-surface py-5 md:flex"
    >
      <Logo className="mb-6" />
      {NAV.map((item) => (
        <RailLink key={item.href} {...item} active={isActive(item.href)} />
      ))}
      <div className="mt-auto flex flex-col items-center gap-3">
        <ThemeToggleButton />
        <RailLink href="/settings" label="Settings" icon={Settings} active={isActive("/settings")} />
        <AccountMenu />
      </div>
    </nav>
  );
}

/** Avatar button with the signed-in name, theme and sign-out. */
export function AccountMenu({ placement = "right" }: { placement?: "right" | "top" }) {
  const user = useCurrentUser();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { t } = useT();

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const initial = ((user?.name || user?.email || "?")[0] ?? "?").toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={t("Your account")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid size-10 place-items-center rounded-full bg-brand text-sm font-bold text-on-brand ring-2 ring-surface transition-transform hover:scale-105"
      >
        {initial}
      </button>
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute z-50 w-64 rounded-2xl border border-line bg-surface p-2 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.3)] animate-in fade-in zoom-in-95",
            placement === "right" ? "bottom-0 left-full ml-3" : "bottom-full right-0 mb-3",
          )}
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-bold">{user?.name || t("Your account")}</p>
            <p className="truncate text-xs text-muted">{user?.email ?? "…"}</p>
          </div>
          <div className="px-3 pb-2 pt-1">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{t("Theme")}</p>
            <ThemePicker />
          </div>
          <div className="mx-2 my-1 h-px bg-line" />
          <Link
            href="/settings"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-panel"
          >
            <UserRound className="size-4 text-muted" />
            {t("Profile & settings")}
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              await signOut();
              router.replace("/login");
              router.refresh();
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-panel"
          >
            <LogOut className="size-4 text-muted" />
            {t("Sign out")}
          </button>
        </div>
      )}
    </div>
  );
}

/** Bottom tab bar on phones: the current page becomes a solid pill with its name. */
export function MobileTabBar() {
  const isActive = useIsActive();
  const { t } = useT();
  return (
    <nav
      aria-label={t("Main")}
      className="fixed inset-x-3 bottom-3 z-30 flex h-16 items-center justify-between gap-1 rounded-[28px] border border-line bg-surface/95 px-2 shadow-[0_16px_40px_-16px_rgb(0_0_0/0.45)] backdrop-blur md:hidden"
    >
      {NAV.filter((n) => n.mobile).map(({ href, label, icon: Icon }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-label={t(label)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-11 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-all duration-200",
              active ? "bg-brand px-4 text-on-brand" : "w-11 text-muted hover:text-ink",
            )}
          >
            <Icon className="size-5 shrink-0" strokeWidth={active ? 2.4 : 1.9} />
            {active && <span>{t(label)}</span>}
          </Link>
        );
      })}
      <AccountMenu placement="top" />
    </nav>
  );
}
