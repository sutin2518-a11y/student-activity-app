-- v33.50 — Dedicated opening ceremony reviewers and Word-only submission export.
-- Run once after migration 071. Does NOT alter school-submission records,
-- existing reviewer RPCs, match results, medals, or the Word template.
begin;

create table if not exists public.sports_opening_managers (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.sports_competitions(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and length(email) between 6 and 254),
  is_active boolean not null default true,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (competition_id, email)
);
create index if not exists sports_opening_managers_comp_idx
  on public.sports_opening_managers(competition_id, is_active);

create table if not exists public.sports_opening_manager_audit (
  id bigint generated always as identity primary key,
  competition_id uuid not null references public.sports_competitions(id) on delete cascade,
  target_email text not null,
  old_active boolean,
  new_active boolean not null,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.sports_opening_review_audit (
  id bigint generated always as identity primary key,
  competition_id uuid not null references public.sports_competitions(id) on delete cascade,
  school_id uuid not null references public.sports_schools(id) on delete cascade,
  revision integer not null,
  old_status text not null,
  new_status text not null check (new_status in ('accepted','returned')),
  review_note text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.sports_opening_managers enable row level security;
alter table public.sports_opening_manager_audit enable row level security;
alter table public.sports_opening_review_audit enable row level security;
revoke all on public.sports_opening_managers from public, anon, authenticated;
revoke all on public.sports_opening_manager_audit from public, anon, authenticated;
revoke all on public.sports_opening_review_audit from public, anon, authenticated;
-- No browser-facing table policies: server access requires validated JWT and
-- the service-role key remains server-side. DB reviewer functions are audited.

create or replace function public.sports_opening_can_manage(p_comp uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select coalesce(public.sports_stage3_admin(p_comp), false)
   or (auth.uid() is not null and exists (
     select 1 from public.sports_opening_managers m
     join auth.users u on u.id=auth.uid()
     where m.competition_id=p_comp and m.is_active
       and m.email=lower(btrim(u.email))
       and u.email_confirmed_at is not null
       and exists (select 1 from auth.identities i
                   where i.user_id=u.id and i.provider='google')
   ));
$$;
revoke all on function public.sports_opening_can_manage(uuid) from public, anon, authenticated;
grant execute on function public.sports_opening_can_manage(uuid) to authenticated;

create or replace function public.sports_opening_set_manager(
  p_comp uuid, p_email text, p_active boolean default true
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_email text := lower(btrim(coalesce(p_email,'')));
 v_old boolean;
 v_id uuid;
begin
 if not coalesce(public.sports_stage3_admin(p_comp),false) then
   raise exception 'เฉพาะผู้ดูแลการแข่งขันหลักเท่านั้นที่มอบหมายผู้ดูแลพิธีเปิดได้' using errcode='42501';
 end if;
 if not exists (select 1 from public.sports_competitions c where c.id=p_comp
      and c.slug='phayao-secondary-group-sports-2569') then
   raise exception 'ไม่พบการแข่งขัน';
 end if;
 if v_email !~ '^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$' or length(v_email)>254 or p_active is null then
   raise exception 'อีเมลหรือสถานะไม่ถูกต้อง';
 end if;
 select m.is_active into v_old from public.sports_opening_managers m
   where m.competition_id=p_comp and m.email=v_email for update;
 insert into public.sports_opening_managers (competition_id,email,is_active,granted_by)
 values (p_comp,v_email,p_active,auth.uid())
 on conflict (competition_id,email) do update
   set is_active=excluded.is_active,updated_at=now(),granted_by=auth.uid()
 returning id into v_id;
 if v_old is distinct from p_active then
   insert into public.sports_opening_manager_audit
     (competition_id,target_email,old_active,new_active,actor_id)
   values(p_comp,v_email,v_old,p_active,auth.uid());
 end if;
 return jsonb_build_object('id',v_id,'email',v_email,'is_active',p_active);
end;
$$;
revoke all on function public.sports_opening_set_manager(uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.sports_opening_set_manager(uuid,text,boolean) to authenticated;

create or replace function public.sports_opening_review(
  p_comp uuid, p_school uuid, p_revision integer,
  p_status text, p_note text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_count integer;
 v_note text := left(btrim(coalesce(p_note,'')),2000);
begin
 if not coalesce(public.sports_opening_can_manage(p_comp),false) then
   raise exception 'ไม่มีสิทธิ์ตรวจเอกสารพิธีเปิด' using errcode='42501';
 end if;
 if p_status not in ('accepted','returned') then
   raise exception 'สถานะตรวจรับไม่ถูกต้อง';
 end if;
 if p_status='returned' and v_note='' then
   raise exception 'กรุณาระบุเหตุผลส่งคืนแก้ไข';
 end if;
 if not exists (select 1 from public.sports_competitions c
    join public.sports_competition_schools cs on cs.competition_id=c.id
    where c.id=p_comp and c.slug='phayao-secondary-group-sports-2569'
      and cs.school_id=p_school) then
   raise exception 'ไม่พบโรงเรียนในการแข่งขัน';
 end if;
 update public.sports_school_submissions
    set status=p_status,
        review_note=case when p_status='returned' then v_note else null end
  where competition_id=p_comp and school_id=p_school
    and revision=p_revision and status='submitted';
 get diagnostics v_count=row_count;
 if v_count<>1 then
   raise exception 'เอกสารฉบับนี้เปลี่ยนแปลงแล้ว กรุณารีเฟรชก่อนตรวจรับ' using errcode='40001';
 end if;
 insert into public.sports_opening_review_audit
    (competition_id,school_id,revision,old_status,new_status,review_note,actor_id)
 values (p_comp,p_school,p_revision,'submitted',p_status,
    case when p_status='returned' then v_note else null end,auth.uid());
 return jsonb_build_object('school_id',p_school,'status',p_status,'revision',p_revision);
end;
$$;
revoke all on function public.sports_opening_review(uuid,uuid,integer,text,text) from public, anon, authenticated;
grant execute on function public.sports_opening_review(uuid,uuid,integer,text,text) to authenticated;
commit;
