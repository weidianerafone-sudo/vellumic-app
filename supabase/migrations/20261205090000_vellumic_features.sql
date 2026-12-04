-- Vellumic features: repeating tasks, checklists, priority, photos, account deletion, error log.

-- ---------- Tasks: priority, checklist, repeat ----------
alter table public.tasks
  add column priority text check (priority in ('low', 'medium', 'high')),
  add column subtasks jsonb not null default '[]'::jsonb
    check (jsonb_typeof(subtasks) = 'array' and jsonb_array_length(subtasks) <= 50 and pg_column_size(subtasks) <= 20000),
  -- Every task created from one "repeat" setting shares a series id.
  add column series_id uuid,
  add column repeat text check (repeat in ('daily', 'weekdays', 'weekly', 'monthly'));

create index tasks_series_idx on public.tasks (user_id, series_id) where series_id is not null;

-- ---------- Photos on archive items and journal days ----------
-- The path points into the private "attachments" storage bucket: "<user id>/<file>".
alter table public.archive_items
  add column image_path text check (char_length(image_path) <= 300);
alter table public.journal_entries
  add column image_path text check (char_length(image_path) <= 300);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Each user can only touch files inside their own folder.
create policy "Users can view their own attachments" on storage.objects
  for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users can upload their own attachments" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users can update their own attachments" on storage.objects
  for update to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users can delete their own attachments" on storage.objects
  for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------- Delete my account ----------
-- Removes the signed-in user. All their rows go with it (on delete cascade).
-- Their photos are removed by the app through the storage API first.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- Error log (write-only from the app) ----------
create table public.client_errors (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 1000),
  stack text check (char_length(stack) <= 4000),
  url text check (char_length(url) <= 500),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index client_errors_created_idx on public.client_errors (created_at desc);
create index client_errors_user_idx on public.client_errors (user_id);

alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
grant insert (message, stack, url, user_agent) on public.client_errors to authenticated;
-- Users can report errors but never read them back; the owner reads them in the Supabase dashboard.
create policy "Users can report their own errors" on public.client_errors
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
