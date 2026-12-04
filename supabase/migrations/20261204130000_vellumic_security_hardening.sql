-- 1) Signed-in users only need select/insert/update/delete. TRUNCATE would bypass
--    row-level security, so remove it (and the unneeded TRIGGER / REFERENCES).
revoke truncate, trigger, references on
  public.tasks, public.log_entries, public.journal_entries, public.archive_items, public.summaries
from authenticated, anon;

-- 2) A daily log may only link to one of the user's own tasks.
drop policy "Users can add their own log_entries" on public.log_entries;
drop policy "Users can update their own log_entries" on public.log_entries;

create policy "Users can add their own log_entries" on public.log_entries
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid())))
  );

create policy "Users can update their own log_entries" on public.log_entries
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid())))
  );

-- 3) The trigger function is only used by triggers; nobody needs to call it directly.
revoke execute on function public.set_updated_at() from anon, authenticated, public;
