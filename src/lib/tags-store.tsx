"use client";

/** The user's tags (colours, own tags, removed built-ins) plus rename / delete across all items. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createClient } from "./supabase/client";
import { useVellumicData, type VellumicStore } from "./data-store";
import { DATA_CHANGED_EVENT } from "./lab-store";
import { translate, getLang } from "./i18n-core";
import { toast } from "./toast";
import { cleanTagName, isBuiltinTag, tagList, TAG_COLOR_IDS, type TagColor, type TagInfo, type UserTagRow } from "./tags";

export type TagsStore = {
  tags: TagInfo[];
  colorOf: (name: string) => TagColor | undefined;
  /** Create a tag of your own (so it is offered in the editor). */
  addTag: (name: string, color?: TagColor) => Promise<boolean>;
  setColor: (name: string, color: TagColor | null) => Promise<void>;
  /** Rename on every task, log and archive item. */
  renameTag: (from: string, to: string) => Promise<boolean>;
  /** Remove from every task, log and archive item. */
  deleteTag: (name: string) => Promise<boolean>;
};

export const TagsContext = createContext<TagsStore | null>(null);

const sb = () => createClient();
const tr = (text: string, vars?: Record<string, string | number>) => translate(getLang(), text, vars);
const fail = (what: string, err: { message: string } | null) =>
  toast({ message: `${tr(what)}: ${err?.message ?? tr("unknown error")}`, tone: "error" });

const asColor = (c: string | null): TagColor | null => (c && (TAG_COLOR_IDS as string[]).includes(c) ? (c as TagColor) : null);

export function TagsProvider({ children }: { children: ReactNode }) {
  const store = useVellumicData();
  const userId = store?.user.id;
  const storeRef = useRef<VellumicStore | null>(store);
  useEffect(() => {
    storeRef.current = store;
  });
  const [rows, setRows] = useState<UserTagRow[]>([]);

  const load = useCallback(async () => {
    const { data } = await sb().from("user_tags").select("name,color,hidden");
    if (data) setRows(data.map((r) => ({ name: r.name, color: asColor(r.color), hidden: r.hidden })));
  }, []);

  useEffect(() => {
    if (!userId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching from the database
    void load();
    const onChange = () => void load();
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChange);
  }, [userId, load]);

  const events = store?.events;
  const tags = useMemo(() => tagList(events ?? [], rows), [events, rows]);
  const colors = useMemo(() => new Map(rows.map((r) => [r.name, r.color])), [rows]);
  const colorOf = useCallback((name: string) => colors.get(name) ?? undefined, [colors]);

  /** Forget the old name: hide a built-in, drop an own tag's row. */
  const forget = async (name: string) =>
    isBuiltinTag(name)
      ? sb().from("user_tags").upsert({ name, hidden: true, color: null }, { onConflict: "user_id,name" })
      : sb().from("user_tags").delete().eq("name", name);

  const addTag = useCallback<TagsStore["addTag"]>(
    async (raw, color) => {
      const name = cleanTagName(raw);
      if (!name) return false;
      const { error } = await sb()
        .from("user_tags")
        .upsert({ name, hidden: false, ...(color && { color }) }, { onConflict: "user_id,name" });
      if (error) {
        fail("Could not save", error);
        return false;
      }
      await load();
      return true;
    },
    [load],
  );

  const setColor = useCallback<TagsStore["setColor"]>(
    async (name, color) => {
      const before = rows;
      setRows((list) => (list.some((r) => r.name === name) ? list.map((r) => (r.name === name ? { ...r, color } : r)) : [...list, { name, color, hidden: false }]));
      const { error } = await sb().from("user_tags").upsert({ name, color, hidden: false }, { onConflict: "user_id,name" });
      if (error) {
        setRows(before);
        fail("Could not save", error);
      }
    },
    [rows],
  );

  const renameTag = useCallback<TagsStore["renameTag"]>(
    async (from, raw) => {
      const to = cleanTagName(raw);
      if (!to || to === from) return false;
      const { error } = await sb().rpc("rename_tag", { p_old: from, p_new: to });
      if (error) {
        fail("Could not rename tag", error);
        return false;
      }
      await forget(from);
      await Promise.all([load(), storeRef.current?.reload()]);
      return true;
    },
    [load],
  );

  const deleteTag = useCallback<TagsStore["deleteTag"]>(
    async (name) => {
      const { error } = await sb().rpc("delete_tag", { p_name: name });
      if (error) {
        fail("Could not delete tag", error);
        return false;
      }
      await forget(name);
      await Promise.all([load(), storeRef.current?.reload()]);
      return true;
    },
    [load],
  );

  const value = useMemo<TagsStore>(
    () => ({ tags, colorOf, addTag, setColor, renameTag, deleteTag }),
    [tags, colorOf, addTag, setColor, renameTag, deleteTag],
  );
  return <TagsContext.Provider value={value}>{children}</TagsContext.Provider>;
}

/** Tags with colours (null outside the app). */
export function useTags() {
  return useContext(TagsContext);
}
