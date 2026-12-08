-- Two-step sign-in (TOTP): once a user has turned it on, their data is only
-- reachable from a session that passed the second step (aal2).
-- Users without 2FA are not affected.

-- auth.mfa_factors is not readable by the "authenticated" role, so the check
-- lives in a small SECURITY DEFINER helper in the non-exposed "private" schema.
create or replace function private.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
      or not exists (
        select 1
        from auth.mfa_factors f
        where f.user_id = (select auth.uid())
          and f.status = 'verified'
      );
$$;

revoke all on function private.mfa_satisfied() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.mfa_satisfied() to authenticated;

-- RESTRICTIVE: applies on top of the owner-only policies, for every command.
do $$
declare
  t text;
begin
  foreach t in array array[
    'tasks', 'journal_entries', 'archive_items', 'log_entries', 'summaries',
    'lab_experiments', 'lab_rules', 'push_subscriptions', 'calendar_feeds',
    'habits', 'habit_checks', 'goals', 'user_tags', 'client_errors'
  ] loop
    execute format('drop policy if exists "Require 2FA when turned on" on public.%I', t);
    execute format(
      'create policy "Require 2FA when turned on" on public.%I as restrictive for all to authenticated '
      'using ((select private.mfa_satisfied())) with check ((select private.mfa_satisfied()))',
      t
    );
  end loop;
end
$$;

-- Attachments (journal photos, archive files).
drop policy if exists "Require 2FA when turned on" on storage.objects;
create policy "Require 2FA when turned on" on storage.objects
  as restrictive for all to authenticated
  using (bucket_id <> 'attachments' or (select private.mfa_satisfied()))
  with check (bucket_id <> 'attachments' or (select private.mfa_satisfied()));
