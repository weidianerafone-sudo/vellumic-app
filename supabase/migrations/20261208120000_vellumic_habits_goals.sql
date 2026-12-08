-- Habits (daily ticks) and goals (tasks can be linked to a goal; progress = done linked tasks).

-- ---------- Habits ----------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  emoji text check (char_length(emoji) <= 16),
  category text not null default 'personal' check (category in ('work', 'personal', 'study', 'health')),
  archived boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Lets habit_checks point at (habit, owner) so a tick can never land on someone else's habit.
  unique (id, user_id)
);

create index habits_user_idx on public.habits (user_id, sort);

create trigger habits_updated_at before update on public.habits
  for each row execute function public.set_updated_at();

create table public.habit_checks (
  habit_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  created_at timestamptz not null default now(),
  primary key (habit_id, date),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);

create index habit_checks_user_idx on public.habit_checks (user_id, date);

-- ---------- Goals ----------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  notes text check (char_length(notes) <= 1000),
  target_date date,
  category text not null default 'personal' check (category in ('work', 'personal', 'study', 'health')),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index goals_user_idx on public.goals (user_id, created_at);

create trigger goals_updated_at before update on public.goals
  for each row execute function public.set_updated_at();

-- A task may belong to one of its owner's goals. Deleting the goal keeps the task.
alter table public.tasks add column goal_id uuid;
alter table public.tasks
  add constraint tasks_goal_fk foreign key (goal_id, user_id)
  references public.goals (id, user_id) on delete set null (goal_id);
create index tasks_goal_idx on public.tasks (goal_id) where goal_id is not null;

-- ---------- Access: owner only ----------
do $$
declare
  t text;
begin
  foreach t in array array['habits', 'habit_checks', 'goals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke truncate, trigger, references on public.%I from authenticated', t);
    execute format('create policy "Owner can view" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "Owner can add" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Owner can update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Owner can delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end
$$;
