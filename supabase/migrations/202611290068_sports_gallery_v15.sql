begin;
alter table public.sports_gallery_photos
  add column if not exists thumbnail_drive_id text,
  add column if not exists upload_key uuid;
create unique index if not exists sports_gallery_upload_key_idx
  on public.sports_gallery_photos(uploader_id,upload_key) where upload_key is not null;
create table if not exists public.sports_gallery_settings (
  id smallint primary key check (id=1),
  school_upload boolean not null default true,
  home_visible boolean not null default true
);
alter table public.sports_gallery_settings enable row level security;
revoke all on public.sports_gallery_settings from public, anon, authenticated;
grant select,insert,update on public.sports_gallery_settings to service_role;
insert into public.sports_gallery_settings(id) values (1) on conflict (id) do nothing;
commit;
notify pgrst, 'reload schema';
