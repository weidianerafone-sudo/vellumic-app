-- Saved AI reviews (weekly / monthly summaries), one per user, period and start date.
create table public.summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  period text not null check (period in ('week', 'month')),
  start_date date not null,
  end_date date not null,
  headline text not null check (char_length(headline) <= 300),
  summary text not null check (char_length(summary) <= 5000),
  highlights text[] not null default '{}' check (cardinality(highlights) <= 10),
  mood_trend text check (char_length(mood_trend) <= 1000),
  next_focus text check (char_length(next_focus) <= 1000),
  item_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, period, start_date)
);

create index summaries_user_created_idx on public.summaries (user_id, created_at desc);

create trigger summaries_updated_at before update on public.summaries
  for each row execute function public.set_updated_at();

alter table public.summaries enable row level security;
revoke all on public.summaries from anon;
grant select, insert, update, delete on public.summaries to authenticated;

create policy "Users can view their own summaries" on public.summaries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own summaries" on public.summaries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own summaries" on public.summaries
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own summaries" on public.summaries
  for delete to authenticated using ((select auth.uid()) = user_id);
