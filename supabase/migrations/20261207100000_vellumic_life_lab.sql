-- Life Lab: small personal experiments and the rules learned from them.

-- ---------- Experiments ----------
-- "Walk 20 minutes every morning, for 14 days": the daily habit is a normal repeating task
-- (same title, tagged "Lab"); results are measured from tasks, moods and journal days.
create table public.lab_experiments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  metric text not null check (metric in ('mood', 'completion', 'journal')),
  start_date date not null,
  days integer not null check (days in (7, 14, 21)),
  status text not null default 'active' check (status in ('active', 'paused', 'ended')),
  ended_on date,
  -- The pattern it came from, e.g. "busy-days" (null when made by hand).
  source text check (char_length(source) <= 80),
  -- The archive "finding" saved from its result, if any.
  archive_item_id uuid references public.archive_items (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index lab_experiments_user_idx on public.lab_experiments (user_id, start_date desc);

create trigger lab_experiments_updated_at before update on public.lab_experiments
  for each row execute function public.set_updated_at();

alter table public.lab_experiments enable row level security;
revoke all on public.lab_experiments from anon;
grant select, insert, update, delete on public.lab_experiments to authenticated;
revoke truncate, trigger, references on public.lab_experiments from authenticated;

create policy "Users can view their own experiments" on public.lab_experiments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own experiments" on public.lab_experiments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own experiments" on public.lab_experiments
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own experiments" on public.lab_experiments
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- Rules ("My rulebook") ----------
-- Gentle nudges based on what the user's own data showed, e.g. "keep days at 6 tasks or fewer".
create table public.lab_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('max_tasks')),
  value integer not null check (value between 1 and 30),
  note text not null check (char_length(note) between 1 and 300),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind)
);

create trigger lab_rules_updated_at before update on public.lab_rules
  for each row execute function public.set_updated_at();

alter table public.lab_rules enable row level security;
revoke all on public.lab_rules from anon;
grant select, insert, update, delete on public.lab_rules to authenticated;
revoke truncate, trigger, references on public.lab_rules from authenticated;

create policy "Users can view their own rules" on public.lab_rules
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own rules" on public.lab_rules
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own rules" on public.lab_rules
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own rules" on public.lab_rules
  for delete to authenticated using ((select auth.uid()) = user_id);
