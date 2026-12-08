-- SECURITY DEFINER functions skip row-level security, so they need the same
-- two-step check as the tables: with 2FA on, only a session that gave the code may call them.

create or replace function public.create_calendar_feed()
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  uid uuid := auth.uid();
  token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if not private.mfa_satisfied() then
    raise exception 'two-step sign-in required' using errcode = '42501';
  end if;
  insert into public.calendar_feeds (user_id, token_hash)
  values (uid, encode(extensions.digest(token, 'sha256'), 'hex'))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return token;
end;
$function$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  if not private.mfa_satisfied() then
    raise exception 'two-step sign-in required' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end;
$function$;

create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_journal boolean, p_journal_time time without time zone,
  p_tasks boolean, p_task_lead integer, p_timezone text, p_lang text)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if not private.mfa_satisfied() then
    raise exception 'two-step sign-in required' using errcode = '42501';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    p_timezone := 'UTC';
  end if;
  insert into public.push_subscriptions as s
    (user_id, endpoint, p256dh, auth, journal, journal_time, tasks, task_lead, timezone, lang)
  values
    (uid, p_endpoint, p_p256dh, p_auth, p_journal, p_journal_time, p_tasks, p_task_lead, p_timezone, p_lang)
  on conflict (endpoint) do update set
    user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    journal = excluded.journal, journal_time = excluded.journal_time, tasks = excluded.tasks,
    task_lead = excluded.task_lead, timezone = excluded.timezone, lang = excluded.lang;
end;
$function$;
