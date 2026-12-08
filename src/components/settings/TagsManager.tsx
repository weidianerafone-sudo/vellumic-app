"use client";

/** Settings → Tags: add, rename, delete and colour tags (applies to every item). */
import { useState } from "react";
import { Check, Loader2, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { useTags, type TagsStore } from "@/lib/tags-store";
import { cleanTagName, tagLabel, TAG_COLOR_IDS, TAG_COLORS, type TagColor, type TagInfo } from "@/lib/tags";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const COLOR_NAMES: Record<TagColor, string> = {
  gray: "Gray",
  red: "Red",
  orange: "Orange",
  amber: "Amber",
  green: "Green",
  teal: "Teal",
  blue: "Blue",
  violet: "Violet",
  pink: "Pink",
};

export function TagsManager() {
  const { t } = useT();
  const store = useTags();
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  if (!store) return null;
  const existing = new Set(store.tags.map((x) => x.name.toLowerCase()));
  const clean = cleanTagName(name);
  const dup = !!clean && existing.has(clean.toLowerCase());

  return (
    <div className="px-5 py-4 md:px-6">
      <form
        className="mb-4 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!clean || dup) return;
          setAdding(true);
          const ok = await store.addTag(clean);
          setAdding(false);
          if (ok) setName("");
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder={t("New tag, e.g. Client A")}
          aria-label={t("New tag")}
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-panel/60 px-3 text-base outline-none transition focus:border-brand/50 focus:bg-surface sm:text-sm"
        />
        <button type="submit" disabled={!clean || dup || adding} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-on-brand disabled:opacity-50">
          {adding ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          {t("Add")}
        </button>
      </form>
      {dup && <p className="-mt-2 mb-3 text-xs text-muted">{t("That tag already exists.")}</p>}

      <ul className="divide-y divide-line rounded-2xl border border-line">
        {store.tags.map((tag) => (
          <TagRow key={tag.name} tag={tag} store={store} taken={existing} />
        ))}
      </ul>
    </div>
  );
}

function TagRow({ tag, store, taken }: { tag: TagInfo; store: TagsStore; taken: Set<string> }) {
  const { t } = useT();
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [value, setValue] = useState(tag.name);
  const [busy, setBusy] = useState(false);
  const label = tagLabel(tag.name, t);
  const clean = cleanTagName(value);
  // Renaming onto another existing tag merges them; that's allowed but worth saying.
  const merges = !!clean && clean !== tag.name && taken.has(clean.toLowerCase());

  async function run(fn: () => Promise<boolean>) {
    setBusy(true);
    const ok = await fn();
    setBusy(false);
    if (ok) setMode("view");
  }

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
      <ColorButton tag={tag} store={store} />

      {mode === "edit" ? (
        <form
          className="flex min-w-0 flex-1 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!clean || clean === tag.name) return setMode("view");
            void run(() => store.renameTag(tag.name, clean));
          }}
        >
          <input
            autoFocus
            value={value}
            maxLength={40}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && (setValue(tag.name), setMode("view"))}
            aria-label={t("New name for “{title}”", { title: label })}
            className="h-9 min-w-0 flex-1 rounded-lg border border-brand/50 bg-surface px-2.5 text-base outline-none sm:text-sm"
          />
          <button type="submit" disabled={busy} aria-label={t("Save")} className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-on-brand disabled:opacity-50">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          </button>
          <button type="button" onClick={() => (setValue(tag.name), setMode("view"))} aria-label={t("Cancel")} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink">
            <X className="size-4" />
          </button>
          {merges && <p className="basis-full text-xs text-muted">{t("A tag with this name exists. They will be merged.")}</p>}
        </form>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{label}</span>
          <span className="shrink-0 text-xs tabular-nums text-muted">{t(tag.count === 1 ? "1 item" : "{n} items", { n: tag.count })}</span>
          {tag.locked ? (
            <span className="grid size-8 place-items-center text-muted" title={t("Used by Life Lab, can't be renamed or deleted")}>
              <Lock className="size-3.5" aria-hidden />
              <span className="sr-only">{t("Used by Life Lab, can't be renamed or deleted")}</span>
            </span>
          ) : (
            <span className="flex shrink-0">
              <button type="button" onClick={() => setMode("edit")} aria-label={t("Rename “{title}”", { title: label })} className="grid size-8 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink">
                <Pencil className="size-3.5" />
              </button>
              <button type="button" onClick={() => setMode("delete")} aria-label={t("Delete “{title}”", { title: label })} className="grid size-8 place-items-center rounded-full text-muted hover:bg-panel hover:text-[var(--ev-health-ink)]">
                <Trash2 className="size-3.5" />
              </button>
            </span>
          )}
        </>
      )}

      {mode === "delete" && (
        <div role="alert" className="flex basis-full flex-wrap items-center gap-2 rounded-xl bg-panel px-3 py-2 text-xs">
          <span className="flex-1">
            {tag.count
              ? t(tag.count === 1 ? "Remove “{title}” from 1 item?" : "Remove “{title}” from {n} items?", { title: label, n: tag.count })
              : t("Delete “{title}”?", { title: label })}
          </span>
          <button type="button" onClick={() => setMode("view")} className="rounded-full px-3 py-1.5 font-semibold hover:bg-surface">
            {t("Cancel")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => store.deleteTag(tag.name))}
            className={cn("inline-flex items-center gap-1 rounded-full bg-[var(--ev-health-solid)] px-3 py-1.5 font-semibold text-white disabled:opacity-60")}
          >
            {busy && <Loader2 className="size-3.5 animate-spin" />}
            {t("Delete")}
          </button>
        </div>
      )}
    </li>
  );
}

function ColorButton({ tag, store }: { tag: TagInfo; store: TagsStore }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const label = tagLabel(tag.name, t);
  const pick = (c: TagColor | null) => {
    setOpen(false);
    void store.setColor(tag.name, c);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("Colour of “{title}”", { title: label })}
          className="grid size-8 shrink-0 place-items-center rounded-full ring-1 ring-line transition hover:ring-faint"
        >
          <span className={cn("size-3.5 rounded-full", !tag.color && "border border-dashed border-faint")} style={tag.color ? { background: TAG_COLORS[tag.color] } : undefined} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto bg-surface p-2">
        <div role="radiogroup" aria-label={t("Colour of “{title}”", { title: label })} className="grid grid-cols-5 gap-1.5">
          <button
            type="button"
            role="radio"
            aria-checked={!tag.color}
            aria-label={t("No colour")}
            title={t("No colour")}
            onClick={() => pick(null)}
            className={cn("grid size-8 place-items-center rounded-full ring-1 ring-line", !tag.color && "ring-2 ring-ink")}
          >
            <X className="size-3.5 text-muted" />
          </button>
          {TAG_COLOR_IDS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={tag.color === c}
              aria-label={t(COLOR_NAMES[c])}
              title={t(COLOR_NAMES[c])}
              onClick={() => pick(c)}
              className={cn("grid size-8 place-items-center rounded-full", tag.color === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")}
              style={{ background: TAG_COLORS[c] }}
            >
              {tag.color === c && <Check className="size-3.5 text-white" strokeWidth={3} />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
