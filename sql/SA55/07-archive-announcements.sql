-- SA55.6: Archive finished ROTC announcements without deleting history.
-- Run once in Supabase SQL Editor before installing the source patch.
-- Existing rows stay visible; their archived_at value is NULL.
begin;
alter table public.sa_rotc_activities
  add column if not exists archived_at timestamptz;
create index if not exists sa_rotc_activities_archive_idx
  on public.sa_rotc_activities (academic_year, archived_at, created_at desc, activity_date desc);
commit;
