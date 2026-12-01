-- v33.50.2 / SQL 078 — Opening ceremony approval review_note NOT NULL hotfix.
-- Based on the v33.50 SQL 072 review function. Applies only to future approvals/returns.
-- The sports_school_submissions table requires review_note to be non-NULL.
-- For accepted submissions use an empty string; returned submissions still require a reason.
-- No table alterations, no data rewrite, no change to Word files or scores.
-- Test against staging/backup before production.

begin;

-- Safety guard: do not overwrite an unknown or customized review implementation.
do $preflight$
declare
  v_definition text;
  v_normalized text;
begin
  select pg_get_functiondef(to_regprocedure(
    'public.sports_opening_review(uuid,uuid,integer,text,text)'
  )) into v_definition;
  if v_definition is null then
    raise exception 'STOP: SQL 072 sports_opening_review is not installed';
  end if;
  v_normalized := regexp_replace(lower(v_definition), '[[:space:]]+', '', 'g');
  if position('review_note=casewhenp_status=''returned''thenv_noteelsenullend' in v_normalized)=0
     and position('review_note=casewhenp_status=''returned''thenv_noteelse''''end' in v_normalized)=0 then
    raise exception 'STOP: sports_opening_review has different implementation; no changes committed';
  end if;
  if position('sports_opening_can_manage' in v_normalized)=0
     or position('sports_opening_review_audit' in v_normalized)=0 then
    raise exception 'STOP: review permissions/audit implementation differs; no changes committed';
  end if;
end
$preflight$;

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
        review_note=case when p_status='returned' then v_note else '' end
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


-- Preserve existing authenticated-only execution policy.
revoke all on function public.sports_opening_review(uuid,uuid,integer,text,text) from public, anon, authenticated;
grant execute on function public.sports_opening_review(uuid,uuid,integer,text,text) to authenticated;

commit;

select 'SQL 078 READY: opening approval no longer writes NULL review_note; no documents changed' as status;
