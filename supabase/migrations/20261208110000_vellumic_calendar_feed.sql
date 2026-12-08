-- Calendar subscription link: a secret .ics address per user for Google / Apple Calendar.
-- Only a SHA-256 hash of the token is stored. Calendar apps fetch the feed without signing in,
-- through calendar_feed(), which returns the owner's items and nothing else (no service role key).

create table public.calendar_feeds (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.calendar_feeds enable row level security;
revoke all on public.calendar_feeds from anon;
grant select, delete on public.calendar_feeds to authenticated;
revoke truncate, trigger, references on public.calendar_feeds from authenticated;

create policy "Users can view their own calendar feed" on public.calendar_feeds
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can turn off their own calendar feed" on public.calendar_feeds
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Make (or replace) the signed-in user's link. Returns the token once; it can't be read back later.
create or replace function public.create_calendar_feed() returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  insert into public.calendar_feeds (user_id, token_hash)
  values (uid, encode(extensions.digest(token, 'sha256'), 'hex'))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return token;
end;
$$;

revoke all on function public.create_calendar_feed() from public, anon;
grant execute on function public.create_calendar_feed() to authenticated;

-- The feed itself: items from a year ago to a year ahead, for the owner of the token only.
create or replace function public.calendar_feed(p_token text)
returns table (
  id uuid,
  kind text,
  title text,
  date date,
  "time" time,
  end_time time,
  notes text,
  category text,
  done boolean,
  tags text[],
  subtasks jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  owner uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then
    return;
  end if;
  update public.calendar_feeds f
     set last_used_at = now()
   where f.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  returning f.user_id into owner;
  if owner is null then
    return;
  end if;

  return query
    select t.id, 'tasks'::text, t.title, t.date, t.time, t.end_time, t.notes, t.category::text, t.done, t.tags, t.subtasks
    from public.tasks t
    where t.user_id = owner and t.date between current_date - 365 and current_date + 365
    union all
    select l.id, 'log'::text, l.content, l.date, l.time, l.end_time, l.notes, l.category::text, false, l.tags, '[]'::jsonb
    from public.log_entries l
    where l.user_id = owner and l.date between current_date - 365 and current_date + 365
    union all
    select a.id, a.type::text || 's', a.title, a.date, null::time, null::time, a.description, a.category::text, false, a.tags, '[]'::jsonb
    from public.archive_items a
    where a.user_id = owner and a.date between current_date - 365 and current_date + 365;
end;
$$;

revoke all on function public.calendar_feed(text) from public;
grant execute on function public.calendar_feed(text) to anon, authenticated;
