-- Vellumic core schema: tasks (calendar jobs), daily logs, journal, archive.
-- Every row belongs to one user, and row-level security limits each user to their own rows.
-- Applied to Supabase project mpnoaicaydndqtsoemsq on 2026-12-04.

create type public.category as enum ('work', 'personal', 'study', 'health');
create type public.archive_type as enum ('moment', 'project', 'finding');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Calendar jobs / tasks
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  date date not null,
  time time,
  category public.category not null default 'work',
  done boolean not null default false,
  notes text check (char_length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Daily log entries ("what I worked on")
create table public.log_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 2000),
  date date not null,
  time time,
  category public.category not null default 'work',
  task_id uuid references public.tasks (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One journal entry per user per day
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  mood smallint check (mood between 1 and 5),
  content text check (char_length(content) <= 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

-- Personal archive: moments, completed projects, findings
create table public.archive_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type public.archive_type not null,
  title text not null check (char_length(title) between 1 and 300),
  date date not null,
  category public.category not null default 'personal',
  description text check (char_length(description) <= 20000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Fast "this user's items by date" lookups
create index tasks_user_date_idx on public.tasks (user_id, date);
create index log_entries_user_date_idx on public.log_entries (user_id, date);
create index log_entries_task_idx on public.log_entries (task_id);
create index archive_items_user_date_idx on public.archive_items (user_id, date);

-- Keep updated_at current
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();
create trigger log_entries_updated_at before update on public.log_entries
  for each row execute function public.set_updated_at();
create trigger journal_entries_updated_at before update on public.journal_entries
  for each row execute function public.set_updated_at();
create trigger archive_items_updated_at before update on public.archive_items
  for each row execute function public.set_updated_at();

-- Row-level security: signed-in users can only see and change their own rows.
-- Visitors who are not signed in get nothing.
do $$
declare
  t text;
begin
  foreach t in array array['tasks', 'log_entries', 'journal_entries', 'archive_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy "Users can view their own %1$s" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "Users can add their own %1$s" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "Users can update their own %1$s" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "Users can delete their own %1$s" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;
