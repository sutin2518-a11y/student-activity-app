-- v33.59.3h: optional correction request, including historically accepted files.
-- No existing rows, roles, uploads, Storage policies or existing RPCs are changed.
begin;
create or replace function public.sports_opening_return_document_v1(
  p_comp uuid, p_school uuid, p_revision integer, p_note text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
  v_note text := btrim(coalesce(p_note,''));
  v_count integer;
begin
  if auth.uid() is null or not coalesce(public.sports_opening_can_manage(p_comp),false) then
    raise exception 'ไม่มีสิทธิ์จัดการเอกสารพิธีเปิด' using errcode='42501';
  end if;
  if p_revision is null or p_revision < 0 or v_note='' or length(v_note)>2000 then
    raise exception 'กรุณาระบุเหตุผลส่งคืนและฉบับเอกสารให้ถูกต้อง';
  end if;
  if not exists (select 1 from public.sports_competitions c
    join public.sports_competition_schools cs on cs.competition_id=c.id
    where c.id=p_comp and c.slug='phayao-secondary-group-sports-2569'
    and cs.school_id=p_school) then
    raise exception 'ไม่พบโรงเรียนในการแข่งขัน';
  end if;
  select s.status::text into v_old from public.sports_school_submissions s
    where s.competition_id=p_comp and s.school_id=p_school and s.revision=p_revision
    and s.status in ('submitted','accepted')
    and s.word_path like (p_comp::text||'/'||p_school::text||'/%.docx')
    for update;
  if not found then
    raise exception 'เอกสารเปลี่ยนแปลงแล้วหรือไม่มีไฟล์ กรุณารีเฟรชก่อนส่งคืน' using errcode='40001';
  end if;
  update public.sports_school_submissions s set status='returned', review_note=v_note
    where s.competition_id=p_comp and s.school_id=p_school and s.revision=p_revision
    and s.status::text=v_old;
  get diagnostics v_count=row_count;
  if v_count<>1 then
    raise exception 'เอกสารเปลี่ยนแปลงแล้ว กรุณารีเฟรช' using errcode='40001';
  end if;
  insert into public.sports_opening_review_audit
    (competition_id,school_id,revision,old_status,new_status,review_note,actor_id)
    values(p_comp,p_school,p_revision,v_old,'returned',v_note,auth.uid());
  return jsonb_build_object('school_id',p_school,'status','returned','revision',p_revision);
end;
$$;
revoke all on function public.sports_opening_return_document_v1(uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.sports_opening_return_document_v1(uuid,uuid,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
select 'READY: v33.59.3h' as status;
