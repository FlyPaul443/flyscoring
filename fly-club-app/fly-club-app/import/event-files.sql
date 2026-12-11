-- Fly Club: attach files (e.g. the rimfire bay/target PDF) to an event.
-- Run ONCE in Supabase > SQL Editor.

-- Storage bucket for the files. Public read so the results page can link to them;
-- only signed-in admins can upload or delete.
insert into storage.buckets (id, name, public)
values ('event-files', 'event-files', true)
on conflict (id) do nothing;

drop policy if exists "event files upload" on storage.objects;
drop policy if exists "event files update" on storage.objects;
drop policy if exists "event files delete" on storage.objects;
create policy "event files upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-files');
create policy "event files update" on storage.objects for update to authenticated
  using (bucket_id = 'event-files');
create policy "event files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'event-files');

-- One row per attached file.
create table if not exists event_files (
  id serial primary key,
  event_id int not null references events(id) on delete cascade,
  name text not null,
  path text not null unique,
  uploaded_at timestamptz not null default now()
);

alter table event_files enable row level security;
drop policy if exists "read event files" on event_files;
drop policy if exists "public read event files" on event_files;
drop policy if exists "write event files" on event_files;
create policy "read event files" on event_files for select to authenticated using (true);
create policy "public read event files" on event_files for select to anon using (true);
create policy "write event files" on event_files for all to authenticated using (true) with check (true);
