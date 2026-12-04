"use client";

import { useEffect, useRef, useState } from "react";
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
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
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
  { href: "/search", label: "Search (Ctrl+K)", icon: Search },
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
  return (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Vellumic home"
      className={cn(
        "grid size-10 place-items-center rounded-xl bg-gradient-to-br from-[#6d64ff] to-brand text-lg font-extrabold text-white shadow-[0_6px_16px_-4px_rgb(79_70_229/0.6)]",
        className,
      )}
    >
      V
    </Link>
  );
}

/** Narrow icon sidebar on desktop and tablet. */
export function IconRail() {
  const isActive = useIsActive();
  useSearchShortcut();
  return (
    <nav
      aria-label="Main"
      className="hidden w-[76px] shrink-0 flex-col items-center gap-2 border-r border-line bg-surface py-5 md:flex"
    >
      <Logo className="mb-6" />
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          title={label}
          aria-label={label}
          aria-current={isActive(href) ? "page" : undefined}
          className={cn(
            "grid size-11 place-items-center rounded-full transition-colors",
            isActive(href)
              ? "bg-brand-soft text-brand"
              : "text-ink/70 hover:bg-panel hover:text-ink",
          )}
        >
          <Icon className="size-[21px]" strokeWidth={2} />
        </Link>
      ))}
      <div className="mt-auto flex flex-col items-center gap-3">
        <ThemeToggleButton />
        <Link
          href="/settings"
          title="Settings"
          aria-label="Settings"
          className={cn(
            "grid size-11 place-items-center rounded-full transition-colors",
            isActive("/settings")
              ? "bg-brand-soft text-brand"
              : "text-ink/70 hover:bg-panel hover:text-ink",
          )}
        >
          <Settings className="size-[21px]" />
        </Link>
        <AccountMenu />
      </div>
    </nav>
  );
}

/** Avatar button with the signed-in email and a sign-out option. */
export function AccountMenu({ placement = "right" }: { placement?: "right" | "top" }) {
  const user = useCurrentUser();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const initial = (user?.email[0] ?? "?").toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Your account"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-sm font-bold text-white ring-2 ring-surface"
      >
        {initial}
      </button>
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute z-50 w-64 rounded-2xl border border-line bg-surface p-2 shadow-[0_16px_40px_-12px_rgb(17_24_39/0.3)]",
            placement === "right" ? "bottom-0 left-full ml-3" : "bottom-full right-0 mb-3",
          )}
        >
          <div className="px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Signed in as</p>
            <p className="truncate text-sm font-semibold">{user?.email ?? "…"}</p>
          </div>
          <div className="px-3 pb-2 pt-1">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">Theme</p>
            <ThemePicker />
          </div>
          <div className="mx-2 my-1 h-px bg-line" />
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
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

/** Bottom tab bar on phones. */
export function MobileTabBar() {
  const isActive = useIsActive();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-line bg-surface/95 px-2 backdrop-blur md:hidden"
    >
      {NAV.filter((n) => n.mobile).map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(href) ? "page" : undefined}
          className={cn(
            "flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10.5px] font-semibold",
            isActive(href) ? "text-brand" : "text-muted",
          )}
        >
          <Icon className="size-5" />
          {label}
        </Link>
      ))}
      <AccountMenu placement="top" />
    </nav>
  );
}
