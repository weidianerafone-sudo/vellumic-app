import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { buildIcs } from "@/lib/ics";
import type { CalEvent, CategoryId, EventKind, Subtask } from "@/lib/mock-data";

/**
 * GET /api/calendar/<token>.ics
 * The secret calendar subscription link. Calendar apps fetch it without signing in;
 * calendar_feed() only returns the items of the user that owns the token.
 */
const KINDS: EventKind[] = ["tasks", "log", "moments", "projects", "findings"];

export async function GET(_req: Request, ctx: RouteContext<"/api/calendar/[token]">) {
  const { token: raw } = await ctx.params;
  const token = raw.replace(/\.ics$/i, "").toLowerCase();
  if (!/^[0-9a-f]{48}$/.test(token)) return new Response("Not found", { status: 404 });

  const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.rpc("calendar_feed", { p_token: token });
  if (error) return new Response("Try again later", { status: 503 });
  // A turned-off or unknown link gives an empty calendar, so nothing can be learned by guessing.

  const events: CalEvent[] = (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    date: r.date,
    time: r.time?.slice(0, 5) || undefined,
    endTime: r.end_time?.slice(0, 5) || undefined,
    notes: r.notes ?? undefined,
    tags: r.tags ?? [],
    kind: KINDS.includes(r.kind as EventKind) ? (r.kind as EventKind) : "tasks",
    category: r.category as CategoryId,
    done: r.done,
    subtasks: Array.isArray(r.subtasks) ? (r.subtasks as Subtask[]).filter((s) => s && typeof s.text === "string") : [],
  }));

  return new Response(buildIcs(events, "Vellumic"), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="vellumic.ics"',
      // Calendar apps poll; never let a shared cache keep someone's calendar.
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
