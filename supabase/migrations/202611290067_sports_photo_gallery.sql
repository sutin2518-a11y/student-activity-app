begin;
-- New isolated tables; no existing sports tables or policies are changed.
create table if not exists public.sports_gallery_photographers (
 email text primary key check (email=lower(trim(email)) and length(email) between 3 and 254),
 created_at timestamptz not null default now()
);
create table if not exists public.sports_gallery_photos (
 id uuid primary key default gen_random_uuid(),
 drive_id text not null unique,
 sport text not null check (sport in ('football','futsal','basketball','volleyball','takraw','petanque','table-tennis','boxing','athletics','esports','opening','awards','general')),
 photo_date date not null,
 caption text not null default '' check (char_length(caption)<=250),
 bytes integer not null check (bytes between 1 and 500000),
 uploader_id uuid not null,
 status text not null default 'pending' check (status in ('pending','published','hidden','deleted')),
 created_at timestamptz not null default now(),
 published_at timestamptz
);
create index if not exists sports_gallery_public_idx on public.sports_gallery_photos (published_at desc,id) where status='published';
create index if not exists sports_gallery_sport_idx on public.sports_gallery_photos (sport,photo_date,published_at desc) where status='published';
create index if not exists sports_gallery_uploader_idx on public.sports_gallery_photos (uploader_id,created_at desc);
alter table public.sports_gallery_photographers enable row level security;
alter table public.sports_gallery_photos enable row level security;
revoke all on public.sports_gallery_photographers,public.sports_gallery_photos from public,anon,authenticated;
grant select,insert,update,delete on public.sports_gallery_photographers,public.sports_gallery_photos to service_role;
commit;
notify pgrst,'reload schema';
select 'READY' as photo_gallery_v1;
