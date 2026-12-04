-- v33.59.3h.2: own-school cancellation, no file deletion or migration-time data changes.
begin;
create or replace function public.sports_opening_school_reopen_v1(
  p_comp uuid, p_school uuid, p_revision integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
  v_count integer;
  v_note constant text := 'โรงเรียนยกเลิกการส่งเอกสารของตนเองเพื่อส่งฉบับใหม่';
begin
  -- The actual active account AND active role must match the requested school.
  -- Never rely on UI metadata, email, or a school ID supplied by the browser alone.
  if auth.uid() is null or not exists (
    select 1 from public.sports_school_accounts sa
    join public.sports_user_roles r on r.user_id=sa.user_id and r.school_id=sa.school_id
    join public.sports_competitions c on c.id=sa.competition_id
    join public.sports_competition_schools cs on cs.competition_id=c.id and cs.school_id=sa.school_id
    where sa.user_id=auth.uid() and sa.is_active and sa.competition_id=p_comp
      and sa.school_id=p_school and r.is_active and r.role='school_manager'
      and (r.competition_id=p_comp or r.competition_id is null)
      and c.slug='phayao-secondary-group-sports-2569'
  ) then
    raise exception 'ยกเลิกได้เฉพาะเอกสารของโรงเรียนตนเองด้วยบัญชีโรงเรียนที่เปิดใช้งาน' using errcode='42501';
  end if;
  if p_revision is null or p_revision<0 then
    raise exception 'ฉบับเอกสารไม่ถูกต้อง';
  end if;
  select s.status::text into v_old from public.sports_school_submissions s
    where s.competition_id=p_comp and s.school_id=p_school and s.revision=p_revision
      and s.status in ('submitted','accepted')
      and s.word_path like (p_comp::text||'/'||p_school::text||'/%.docx')
    for update;
  if not found then
    raise exception 'เอกสารเปลี่ยนแปลงแล้วหรือยังไม่มีไฟล์ กรุณารีเฟรช' using errcode='40001';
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
revoke all on function public.sports_opening_school_reopen_v1(uuid,uuid,integer) from public, anon, authenticated;
grant execute on function public.sports_opening_school_reopen_v1(uuid,uuid,integer) to authenticated;
notify pgrst,'reload schema';
commit;
select 'READY: v33.59.3h.2' as status;
