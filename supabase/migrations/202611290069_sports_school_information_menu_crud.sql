-- v33.39: Admin-managed dynamic menus for the Group Sports "ข้อมูลทั่วไป" hub.
-- Existing fixed sections and all current information rows remain intact.
-- Custom menu content reuses sports_school_information with section='announcements'
-- and is linked by menu_id, so existing file storage and publication behavior is retained.
begin;

create table if not exists public.sports_school_information_menus (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.sports_competitions(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 240),
  sort_order integer not null default 100 check (sort_order between 0 and 999),
  is_active boolean not null default true,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sports_school_information_menus_id_competition_unique unique (id, competition_id)
);

create unique index if not exists sports_school_information_menus_title_unique
  on public.sports_school_information_menus (competition_id, lower(btrim(title)));
create index if not exists sports_school_information_menus_public_order_idx
  on public.sports_school_information_menus (competition_id, is_active, sort_order, created_at);

alter table public.sports_school_information_menus enable row level security;
revoke all on public.sports_school_information_menus from public, anon, authenticated;
grant select on public.sports_school_information_menus to anon, authenticated;
grant insert, update, delete on public.sports_school_information_menus to authenticated;

drop policy if exists sports_school_information_menus_read on public.sports_school_information_menus;
create policy sports_school_information_menus_read
  on public.sports_school_information_menus for select to anon, authenticated
  using (is_active or public.sports_stage3_admin(competition_id));

drop policy if exists sports_school_information_menus_insert on public.sports_school_information_menus;
create policy sports_school_information_menus_insert
  on public.sports_school_information_menus for insert to authenticated
  with check (public.sports_stage3_admin(competition_id));

drop policy if exists sports_school_information_menus_update on public.sports_school_information_menus;
create policy sports_school_information_menus_update
  on public.sports_school_information_menus for update to authenticated
  using (public.sports_stage3_admin(competition_id))
  with check (public.sports_stage3_admin(competition_id));

drop policy if exists sports_school_information_menus_delete on public.sports_school_information_menus;
create policy sports_school_information_menus_delete
  on public.sports_school_information_menus for delete to authenticated
  using (public.sports_stage3_admin(competition_id));

create or replace function public.sports_school_information_menus_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
drop trigger if exists sports_school_information_menus_touch on public.sports_school_information_menus;
create trigger sports_school_information_menus_touch
  before update on public.sports_school_information_menus
  for each row execute function public.sports_school_information_menus_touch();

alter table public.sports_school_information
  add column if not exists menu_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sports_school_information_menu_competition_fk'
      and conrelid = 'public.sports_school_information'::regclass
  ) then
    alter table public.sports_school_information
      add constraint sports_school_information_menu_competition_fk
      foreign key (menu_id, competition_id)
      references public.sports_school_information_menus(id, competition_id)
      on delete cascade;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'sports_school_information_custom_menu_section_check'
      and conrelid = 'public.sports_school_information'::regclass
  ) then
    alter table public.sports_school_information
      add constraint sports_school_information_custom_menu_section_check
      check (menu_id is null or section = 'announcements');
  end if;
end;
$$;

create index if not exists sports_school_information_menu_content_idx
  on public.sports_school_information (competition_id, menu_id, is_published, created_at desc)
  where menu_id is not null;

-- Published content inside a disabled custom menu is hidden from public viewers;
-- administrators retain access for editing and reactivation.
drop policy if exists sports_school_information_read on public.sports_school_information;
create policy sports_school_information_read
  on public.sports_school_information for select to anon, authenticated
  using (
    (
      is_published
      and (
        menu_id is null
        or exists (
          select 1 from public.sports_school_information_menus m
          where m.id = menu_id
            and m.competition_id = sports_school_information.competition_id
            and m.is_active
        )
      )
    )
    or public.sports_stage3_admin(competition_id)
  );

-- Keep attachment access aligned with menu visibility. A disabled custom menu
-- hides both its content rows and their private files from public viewers.
create or replace function public.sports_school_information_file_allowed(p_path text,p_write boolean)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_comp uuid; v_notice uuid; v_published boolean; v_menu uuid;
begin
  if p_path !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(pdf|jpg|png|webp)$' then return false; end if;
  v_comp := split_part(p_path,'/',1)::uuid;
  v_notice := split_part(p_path,'/',2)::uuid;
  select is_published, menu_id into v_published, v_menu
    from public.sports_school_information
    where competition_id=v_comp and id=v_notice;
  if not found then return false; end if;
  if public.sports_stage3_admin(v_comp) then return true; end if;
  return not p_write and v_published and (
    v_menu is null or exists (
      select 1 from public.sports_school_information_menus m
      where m.id=v_menu and m.competition_id=v_comp and m.is_active
    )
  );
end;
$$;
revoke all on function public.sports_school_information_file_allowed(text,boolean) from public,anon;
grant execute on function public.sports_school_information_file_allowed(text,boolean) to anon,authenticated;

-- The admin UI removes private attachments before deleting a custom menu and its
-- cascading content rows. The existing path validator still requires an associated
-- content row and a competition-admin role before allowing deletion.
drop policy if exists sports_school_information_file_delete on storage.objects;
create policy sports_school_information_file_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'sports-school-information'
    and public.sports_school_information_file_allowed(name, true)
  );

commit;
notify pgrst, 'reload schema';
