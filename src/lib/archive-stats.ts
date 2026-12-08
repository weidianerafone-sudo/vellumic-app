/** Small summaries of archive items for the Archive page (pure, so they can be tested). */

type Item = { date: string; tags?: string[]; category: string };

/** Items per month for the last `n` months, oldest first, ending with today's month. */
export function monthlyCounts(items: Item[], todayKey: string, n = 12): { month: string; count: number }[] {
  let y = Number(todayKey.slice(0, 4));
  let m = Number(todayKey.slice(5, 7));
  const months: string[] = [];
  for (let i = 0; i < n; i++) {
    months.unshift(`${y}-${String(m).padStart(2, "0")}`);
    m--;
    if (m === 0) {
      m = 12;
      y--;
    }
  }
  const counts = new Map(months.map((k) => [k, 0]));
  for (const it of items) {
    const k = it.date.slice(0, 7);
    if (counts.has(k)) counts.set(k, counts.get(k)! + 1);
  }
  return months.map((month) => ({ month, count: counts.get(month)! }));
}

/** The most used tags, most used first (ties: A–Z). Tags are compared without case. */
export function topTags(items: Item[], n = 8): { tag: string; count: number }[] {
  const counts = new Map<string, { tag: string; count: number }>();
  for (const it of items) {
    const seen = new Set<string>();
    for (const tag of it.tags ?? []) {
      const key = tag.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const hit = counts.get(key);
      if (hit) hit.count++;
      else counts.set(key, { tag, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)).slice(0, n);
}

/** How many items each category has, biggest first. */
export function categoryCounts(items: Item[]): { category: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const it of items) counts.set(it.category, (counts.get(it.category) ?? 0) + 1);
  return [...counts.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
}

/** Days in a row (ending today or yesterday) with at least one saved item. */
export function saveStreak(items: Item[], todayKey: string): number {
  const days = new Set(items.map((i) => i.date));
  const d = new Date(`${todayKey}T12:00:00Z`);
  const key = () => d.toISOString().slice(0, 10);
  if (!days.has(key())) d.setUTCDate(d.getUTCDate() - 1);
  let n = 0;
  while (days.has(key())) {
    n++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
}
