-- Tag management: custom tags, colours, hidden built-in tags, and rename/delete across every item.

create table public.user_tags (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40 and name = btrim(name)),
  color text check (color in ('gray', 'red', 'orange', 'amber', 'green', 'teal', 'blue', 'violet', 'pink')),
  -- A built-in tag the user deleted or renamed: no longer suggested.
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, name)
);

alter table public.user_tags enable row level security;
revoke all on public.user_tags from anon;
grant select, insert, update, delete on public.user_tags to authenticated;
revoke truncate, trigger, references on public.user_tags from authenticated;
create policy "Owner can view" on public.user_tags for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner can add" on public.user_tags for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner can update" on public.user_tags for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owner can delete" on public.user_tags for delete to authenticated using ((select auth.uid()) = user_id);

-- Replace a tag on all of the caller's tasks, logs and archive items (no duplicates).
-- SECURITY INVOKER: row-level security limits it to the caller's own rows.
create or replace function public.rename_tag(p_old text, p_new text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n integer := 0;
  c integer;
  v_new text := btrim(p_new);
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if v_new = '' or char_length(v_new) > 40 then
    raise exception 'tag must be 1-40 characters';
  end if;
  if p_old = v_new then
    return 0;
  end if;

  update public.tasks set tags = array(select u.x from unnest(array_replace(tags, p_old, v_new)) with ordinality u(x, i) group by u.x order by min(u.i))
    where user_id = auth.uid() and p_old = any (tags);
  get diagnostics c = row_count; n := n + c;
  update public.log_entries set tags = array(select u.x from unnest(array_replace(tags, p_old, v_new)) with ordinality u(x, i) group by u.x order by min(u.i))
    where user_id = auth.uid() and p_old = any (tags);
  get diagnostics c = row_count; n := n + c;
  update public.archive_items set tags = array(select u.x from unnest(array_replace(tags, p_old, v_new)) with ordinality u(x, i) group by u.x order by min(u.i))
    where user_id = auth.uid() and p_old = any (tags);
  get diagnostics c = row_count; n := n + c;

  -- Keep the colour with the new name.
  insert into public.user_tags (user_id, name, color)
    select auth.uid(), v_new, (select color from public.user_tags where user_id = auth.uid() and name = p_old)
    on conflict (user_id, name) do update set hidden = false,
      color = coalesce(public.user_tags.color, excluded.color);
  return n;
end;
$$;

-- Remove a tag from all of the caller's tasks, logs and archive items.
create or replace function public.delete_tag(p_name text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n integer := 0;
  c integer;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  update public.tasks set tags = array_remove(tags, p_name) where user_id = auth.uid() and p_name = any (tags);
  get diagnostics c = row_count; n := n + c;
  update public.log_entries set tags = array_remove(tags, p_name) where user_id = auth.uid() and p_name = any (tags);
  get diagnostics c = row_count; n := n + c;
  update public.archive_items set tags = array_remove(tags, p_name) where user_id = auth.uid() and p_name = any (tags);
  get diagnostics c = row_count; n := n + c;
  return n;
end;
$$;

revoke all on function public.rename_tag(text, text) from public, anon;
revoke all on function public.delete_tag(text) from public, anon;
grant execute on function public.rename_tag(text, text) to authenticated;
grant execute on function public.delete_tag(text) to authenticated;
