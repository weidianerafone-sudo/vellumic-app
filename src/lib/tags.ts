/** Tags: the built-in suggestions, the user's own tags and colours, and the merged list. */
import { TAGS, type CalEvent } from "./mock-data";
import { LAB_TAG } from "./lab";
import type { T } from "./i18n-core";

/** Dot colours (text stays in the normal ink colour, so contrast is fine in light and dark). */
export const TAG_COLORS = {
  gray: "#8b8d98",
  red: "#e5484d",
  orange: "#f76b15",
  amber: "#e2a336",
  green: "#30a46c",
  teal: "#12a594",
  blue: "#3e63dd",
  violet: "#8e4ec6",
  pink: "#d6409f",
} as const;
export type TagColor = keyof typeof TAG_COLORS;
export const TAG_COLOR_IDS = Object.keys(TAG_COLORS) as TagColor[];

export type UserTagRow = { name: string; color: TagColor | null; hidden: boolean };

export type TagInfo = {
  name: string;
  color?: TagColor;
  /** Items using it. */
  count: number;
  /** One of the suggestions every account starts with (shown translated). */
  builtin: boolean;
  /** Used by Vellumic itself (Life Lab): can't be renamed or deleted. */
  locked: boolean;
};

export const MAX_TAG_LENGTH = 40;
export const isBuiltinTag = (name: string) => TAGS.includes(name);

/** Built-in tags are shown in the user's language; the user's own tags as typed. */
export const tagLabel = (name: string, t: T) => (isBuiltinTag(name) ? t(name) : name);

export function cleanTagName(name: string) {
  return name.replace(/\s+/g, " ").trim().slice(0, MAX_TAG_LENGTH);
}

/**
 * Every tag to offer: built-ins (unless the user removed them), the user's own tags,
 * and any tag still used on an item. Most used first, then A–Z.
 */
export function tagList(events: CalEvent[], rows: UserTagRow[]): TagInfo[] {
  const counts = new Map<string, number>();
  for (const e of events) for (const tag of e.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const byName = new Map(rows.map((r) => [r.name, r]));
  const names = new Set<string>();
  for (const tag of TAGS) if (!byName.get(tag)?.hidden) names.add(tag);
  for (const r of rows) if (!r.hidden) names.add(r.name);
  for (const tag of counts.keys()) names.add(tag);
  return [...names]
    .map((name) => ({
      name,
      color: byName.get(name)?.color ?? undefined,
      count: counts.get(name) ?? 0,
      builtin: isBuiltinTag(name),
      locked: name === LAB_TAG,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
