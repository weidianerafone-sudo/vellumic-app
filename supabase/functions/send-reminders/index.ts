// Sends Vellumic reminders by Web Push. Called every minute by pg_cron (see the web_push migration).
//
// Secrets (Supabase → Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY  – from `npx web-push generate-vapid-keys`
//   VAPID_SUBJECT                        – "mailto:you@example.com"
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type Due = {
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  title: string;
  body: string;
  tag: string;
  url: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Only the database's own cron job knows this secret.
  const secret = req.headers.get("x-cron-secret") ?? "";
  const { data: ok } = await db.rpc("verify_cron_secret", { p_secret: secret });
  if (!secret || ok !== true) return json({ error: "forbidden" }, 403);

  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:hello@vellumic.app";
  // Not set up yet: do nothing (and claim nothing, so reminders aren't lost later today).
  if (!publicKey || !privateKey) return json({ sent: 0, note: "VAPID keys are not set" });
  webpush.setVapidDetails(subject, publicKey, privateKey);

  const { data, error } = await db.rpc("claim_push_reminders");
  if (error) return json({ error: error.message }, 500);
  const due = (data ?? []) as Due[];

  let sent = 0;
  const dead: string[] = [];
  await Promise.all(
    due.map(async (d) => {
      try {
        await webpush.sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          JSON.stringify({ title: d.title, body: d.body, tag: d.tag, url: d.url }),
          { TTL: 60 * 30, urgency: "high" },
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        // 404/410: the browser unsubscribed or the app was removed.
        if (code === 404 || code === 410) dead.push(d.subscription_id);
        else console.error("push failed", code, (e as Error).message);
      }
    }),
  );
  if (dead.length) await db.from("push_subscriptions").delete().in("id", dead);

  return json({ due: due.length, sent, removed: dead.length });
});
