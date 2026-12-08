-- Web Push: reminders that arrive even when Vellumic is closed.
--
-- Each browser that turns on reminders saves one row (its push address + its reminder settings).
-- Every minute pg_cron calls the "send-reminders" Edge Function, which asks
-- claim_push_reminders() what is due, sends it, and forgets dead subscriptions.

-- ---------- Subscriptions (one per browser) ----------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 10 and 1000 and endpoint like 'https://%'),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  -- Reminder settings for this browser (same as the Reminders page).
  journal boolean not null default false,
  journal_time time not null default '21:00',
  tasks boolean not null default false,
  task_lead integer not null default 10 check (task_lead between 0 and 120),
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  lang text not null default 'en' check (lang in ('en', 'id')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create trigger push_subscriptions_updated_at before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
grant select, update, delete on public.push_subscriptions to authenticated;
revoke truncate, trigger, references on public.push_subscriptions from authenticated;

create policy "Users can view their own push subscriptions" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can update their own push subscriptions" on public.push_subscriptions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own push subscriptions" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Save (or move) this browser's subscription to the signed-in user.
-- A browser has one push address; if someone else used it before on this device, it moves to you.
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_journal boolean,
  p_journal_time time,
  p_tasks boolean,
  p_task_lead integer,
  p_timezone text,
  p_lang text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  -- Unknown time zones would break the reminder time maths.
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    p_timezone := 'UTC';
  end if;
  insert into public.push_subscriptions as s
    (user_id, endpoint, p256dh, auth, journal, journal_time, tasks, task_lead, timezone, lang)
  values
    (uid, p_endpoint, p_p256dh, p_auth, p_journal, p_journal_time, p_tasks, p_task_lead, p_timezone, p_lang)
  on conflict (endpoint) do update set
    user_id = excluded.user_id,
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    journal = excluded.journal,
    journal_time = excluded.journal_time,
    tasks = excluded.tasks,
    task_lead = excluded.task_lead,
    timezone = excluded.timezone,
    lang = excluded.lang;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, boolean, time, boolean, integer, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, boolean, time, boolean, integer, text, text) to authenticated;

-- ---------- What was already sent (so nothing arrives twice) ----------
create table public.push_sent (
  subscription_id uuid not null references public.push_subscriptions (id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (subscription_id, key)
);

alter table public.push_sent enable row level security;
revoke all on public.push_sent from anon, authenticated;
-- No policies: only the server (service role) reads or writes it.

-- ---------- The cron job's password ----------
-- A random secret only the database knows. The cron job sends it to the Edge Function,
-- and the function checks it with verify_cron_secret(), so nobody else can trigger sends.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.cron_secret (
  id boolean primary key default true check (id),
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
insert into private.cron_secret default values on conflict do nothing;

create or replace function public.verify_cron_secret(p_secret text) returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select exists (select 1 from private.cron_secret where secret = p_secret);
$$;

revoke all on function public.verify_cron_secret(text) from public, anon, authenticated;
grant execute on function public.verify_cron_secret(text) to service_role;

-- ---------- Due reminders ----------
-- Returns the reminders due right now and marks them as sent in the same step
-- (so two runs at once can never send the same one twice).
create or replace function public.claim_push_reminders()
returns table (
  subscription_id uuid,
  endpoint text,
  p256dh text,
  auth text,
  title text,
  body text,
  tag text,
  url text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- Old "already sent" marks are no longer needed.
  delete from public.push_sent where sent_at < now() - interval '3 days';

  return query
  with subs as (
    select s.*, (now() at time zone s.timezone) as local_now
    from public.push_subscriptions s
    where s.journal or s.tasks
  ),
  due as (
    -- Tasks with a start time, from `task_lead` minutes before until they start.
    select
      s.id as sid,
      'task:' || t.id || ':' || t.date as k,
      t.title as title,
      case
        when (t.date + t.time) - s.local_now < interval '1 minute' then
          case when s.lang = 'id' then 'Mulai sekarang (' || to_char(t.time, 'HH24:MI') || ').'
               else 'Starts now (' || to_char(t.time, 'HH24:MI') || ').' end
        else
          case when s.lang = 'id'
            then 'Mulai dalam ' || ceil(extract(epoch from ((t.date + t.time) - s.local_now)) / 60)::int || ' mnt (' || to_char(t.time, 'HH24:MI') || ').'
            else 'Starts in ' || ceil(extract(epoch from ((t.date + t.time) - s.local_now)) / 60)::int || ' min (' || to_char(t.time, 'HH24:MI') || ').' end
      end as body,
      'vellumic-task-' || t.id as tag,
      '/today' as url
    from subs s
    join public.tasks t on t.user_id = s.user_id
    where s.tasks
      and not t.done
      and t.time is not null
      and t.date = s.local_now::date
      and (t.date + t.time) >= s.local_now - interval '1 minute'
      and (t.date + t.time) <= s.local_now + make_interval(mins => s.task_lead)

    union all

    -- Journal nudge: from the chosen time for 3 hours, only if today's journal is still empty.
    select
      s.id,
      'journal:' || s.local_now::date,
      case when s.lang = 'id' then 'Waktunya menulis ✍️' else 'Time to write ✍️' end,
      case when s.lang = 'id' then 'Beberapa baris tentang hari ini menjaga beruntunmu.'
           else 'A few lines about today keeps your streak going.' end,
      'vellumic-journal',
      '/journal'
    from subs s
    where s.journal
      and s.local_now::time >= s.journal_time
      and s.local_now < s.local_now::date + s.journal_time + interval '3 hours'
      and not exists (
        select 1 from public.journal_entries j
        where j.user_id = s.user_id
          and j.date = s.local_now::date
          and (coalesce(btrim(j.content), '') <> '' or j.mood is not null or j.image_path is not null)
      )
  ),
  claimed as (
    insert into public.push_sent (subscription_id, key)
    select d.sid, d.k from due d
    on conflict do nothing
    returning push_sent.subscription_id as sid, push_sent.key as k
  )
  select s.id, s.endpoint, s.p256dh, s.auth, d.title, d.body, d.tag, d.url
  from claimed c
  join due d on d.sid = c.sid and d.k = c.k
  join public.push_subscriptions s on s.id = c.sid;
end;
$$;

revoke all on function public.claim_push_reminders() from public, anon, authenticated;
grant execute on function public.claim_push_reminders() to service_role;

-- ---------- Every minute ----------
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

select cron.schedule(
  'vellumic-send-reminders',
  '* * * * *',
  $cron$
  select net.http_post(
    url := 'https://mpnoaicaydndqtsoemsq.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select secret from private.cron_secret)),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $cron$
);
