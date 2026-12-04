"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Database, Download, LoaderCircle, LogOut, Palette, ShieldCheck, Sparkles, Trash2, UserRound } from "lucide-react";
import { signOut, useVellumicData, type VellumicStore } from "@/lib/data-store";
import { createClient } from "@/lib/supabase/client";
import { Card, PageHeader, PageSkeleton, btnSecondary } from "@/components/shell/ui";
import { ThemePicker } from "@/components/shell/ThemeControls";

export function SettingsView() {
  const store = useVellumicData();
  if (!store) return <PageSkeleton />;
  return <Settings store={store} />;
}

/** Edit the display name shown in greetings ("Hello, …"). */
function NameForm({ current, onSave }: { current: string; onSave: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState(current);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const changed = name.trim() !== current && name.trim().length > 0;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!changed) return;
        setState("saving");
        const ok = await onSave(name);
        setState(ok ? "saved" : "idle");
      }}
      className="mt-5 border-t border-line pt-5"
    >
      <label htmlFor="display-name" className="mb-1.5 block text-sm font-semibold">
        Your name
      </label>
      <p className="mb-2 text-xs text-muted">Used to greet you on the Today page.</p>
      <div className="flex gap-2">
        <input
          id="display-name"
          value={name}
          maxLength={60}
          onChange={(e) => {
            setName(e.target.value);
            setState("idle");
          }}
          placeholder="e.g. Weidian"
          className="h-10 flex-1 rounded-full border border-line bg-panel px-4 text-sm outline-none focus:border-brand focus:bg-surface"
        />
        <button
          type="submit"
          disabled={!changed || state === "saving"}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:opacity-40"
        >
          {state === "saving" && <LoaderCircle className="size-4 animate-spin" />}
          {state === "saved" ? <Check className="size-4" /> : null}
          {state === "saved" ? "Saved" : "Save"}
        </button>
      </div>
    </form>
  );
}

function Settings({ store }: { store: VellumicStore }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"sample" | "delete" | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const counts = {
    tasks: store.events.filter((e) => e.kind === "tasks").length,
    logs: store.events.filter((e) => e.kind === "log").length,
    journal: Object.keys(store.journal).length,
    archive: store.events.filter((e) => e.kind === "moments" || e.kind === "projects" || e.kind === "findings").length,
  };
  const total = counts.tasks + counts.logs + counts.journal + counts.archive;

  async function exportData() {
    // Saved AI reviews live in their own table; include them so the export is complete.
    const { data: reviews } = await createClient().from("summaries").select("period, start_date, end_date, headline, summary, highlights, mood_trend, next_focus, item_count, updated_at").order("start_date");
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            account: { name: store.user.name, email: store.user.email },
            events: store.events,
            journal: store.journal,
            aiReviews: reviews ?? [],
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vellumic-export-${store.todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="scroll-slim h-full overflow-y-auto">
      <PageHeader title="Settings" subtitle="Your account, appearance and data." />
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 md:px-8">
        <Card title="Account" icon={UserRound}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="grid size-12 place-items-center rounded-full bg-brand text-lg font-bold text-on-brand">
              {(store.user.name || store.user.email)[0]?.toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{store.user.name || "No name yet"}</p>
              <p className="truncate text-sm text-muted">{store.user.email}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                router.replace("/login");
                router.refresh();
              }}
              className={btnSecondary}
            >
              <LogOut className="size-4" /> Sign out
            </button>
          </div>
          <NameForm current={store.user.name} onSave={store.updateName} />
        </Card>

        <Card title="Appearance" icon={Palette}>
          <p className="mb-3 text-sm text-muted">
            Choose light or dark, or follow your device&apos;s setting. Saved on this device.
          </p>
          <ThemePicker size="md" />
        </Card>

        <Card title="Privacy" icon={ShieldCheck}>
          <p className="text-sm text-muted">
            Your entries are private to your account. Read how Vellumic handles your data, including the optional AI
            features.
          </p>
          <Link href="/privacy" className={`${btnSecondary} mt-4`}>
            <ShieldCheck className="size-4" /> Read the Privacy Policy
          </Link>
        </Card>

        <Card title="Your data" icon={Database}>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Tasks", counts.tasks],
              ["Log entries", counts.logs],
              ["Journal days", counts.journal],
              ["Archive items", counts.archive],
            ].map(([label, n]) => (
              <div key={label} className="rounded-2xl bg-panel p-3 text-center">
                <div className="text-xl font-extrabold">{n}</div>
                <div className="text-[11px] font-semibold text-muted">{label}</div>
              </div>
            ))}
          </div>
          <p className="mb-4 text-sm text-muted">
            Everything is stored in your private Supabase database. Only you can see it.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void exportData()} className={btnSecondary}>
              <Download className="size-4" /> Export as JSON
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={async () => {
                setBusy("sample");
                await store.loadSampleData();
                setBusy(null);
                setMessage("Sample data added.");
              }}
              className={btnSecondary}
            >
              {busy === "sample" ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              Add sample data
            </button>
          </div>
          {message && <p className="mt-3 text-sm font-medium text-brand" aria-live="polite">{message}</p>}
        </Card>

        <section className="rounded-3xl border border-[color-mix(in_oklab,var(--ev-health)_35%,transparent)] p-5 md:p-6">
          <h2 className="mb-1 flex items-center gap-2 text-[15px] font-bold text-[var(--ev-health)]">
            <Trash2 className="size-4" /> Delete all my data
          </h2>
          <p className="mb-4 text-sm text-muted">
            Permanently deletes all {total} of your tasks, log entries, journal days and archive items, plus your saved AI
            reviews. Your account stays. <strong className="text-ink">This cannot be undone</strong>, so export first if you want a copy.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder='Type "DELETE" to confirm'
              aria-label='Type DELETE to confirm'
              className="h-10 flex-1 rounded-full border border-line bg-surface px-4 text-sm outline-none focus:border-[var(--ev-health)]"
            />
            <button
              type="button"
              disabled={confirmText !== "DELETE" || busy !== null}
              onClick={async () => {
                setBusy("delete");
                const ok = await store.deleteAllData();
                setBusy(null);
                setConfirmText("");
                setMessage(ok ? "All your data was deleted." : null);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--ev-health)] px-5 text-sm font-semibold text-white transition-opacity disabled:opacity-40"
            >
              {busy === "delete" && <LoaderCircle className="size-4 animate-spin" />}
              Delete everything
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
