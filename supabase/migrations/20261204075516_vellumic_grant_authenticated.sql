-- Signed-in users may use these tables through the API.
-- Row-level security policies still restrict them to their own rows.
grant select, insert, update, delete on
  public.tasks, public.log_entries, public.journal_entries, public.archive_items
to authenticated;

grant usage on type public.category, public.archive_type to authenticated;
