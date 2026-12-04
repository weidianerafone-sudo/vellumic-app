-- End times, notes and tags for the calendar's event manager.
alter table public.tasks
  add column end_time time,
  add column tags text[] not null default '{}' check (cardinality(tags) <= 20);

alter table public.log_entries
  add column end_time time,
  add column notes text check (char_length(notes) <= 10000),
  add column tags text[] not null default '{}' check (cardinality(tags) <= 20);

alter table public.archive_items
  add column tags text[] not null default '{}' check (cardinality(tags) <= 20);
