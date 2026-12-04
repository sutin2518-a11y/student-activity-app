-- v33.59.3h.3. Existing returned rows are not automatically promoted.
begin;
create or replace function public.sports_opening_school_resubmit_v1(
  p_comp uuid, p_school uuid, p_revision integer, p_word_path text, p_word_name text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_old public.sports_school_submissions%rowtype;
  v_new public.sports_school_submissions%rowtype;
  v_prefix text := p_comp::text||'/'||p_school::text||'/';
begin
  if auth.uid() is null or not exists (
    select 1 from public.sports_school_accounts sa
    join public.sports_user_roles r on r.user_id=sa.user_id and r.school_id=sa.school_id
    join public.sports_competitions c on c.id=sa.competition_id
    join public.sports_competition_schools cs on cs.competition_id=c.id and cs.school_id=sa.school_id
    where sa.user_id=auth.uid() and sa.is_active and sa.competition_id=p_comp
      and sa.school_id=p_school and r.is_active and r.role='school_manager'
      and (r.competition_id=p_comp or r.competition_id is null)
      and c.slug='phayao-secondary-group-sports-2569'
  ) then raise exception 'ส่งใหม่ได้เฉพาะบัญชีโรงเรียนของตนเอง' using errcode='42501'; end if;
  if p_revision is null or p_revision<0 or p_word_path is null or p_word_name is null
    or left(p_word_path,length(v_prefix)) is distinct from v_prefix
    or substring(p_word_path from length(v_prefix)+1) !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.docx$'
    or length(p_word_name)>255 or btrim(p_word_name)='' or p_word_name !~* '\.docx$'
  then raise exception 'ไฟล์ Word หรือฉบับเอกสารไม่ถูกต้อง'; end if;
  select s.* into v_old from public.sports_school_submissions s
    where s.competition_id=p_comp and s.school_id=p_school and s.revision=p_revision
      and s.status='returned' for update;
  if not found then raise exception 'สถานะหรือฉบับเปลี่ยนแล้ว กรุณารีเฟรชก่อนส่งใหม่' using errcode='40001'; end if;
  if v_old.word_path is not distinct from p_word_path then raise exception 'กรุณาอัปโหลดไฟล์ฉบับใหม่'; end if;
  -- Check actual private Storage object and uploader, not merely a client path.
  if not exists (select 1 from storage.objects o
    where o.bucket_id='sports-school-submissions' and o.name=p_word_path
      and coalesce(to_jsonb(o)->>'owner_id',to_jsonb(o)->>'owner')=auth.uid()::text
      and case when (o.metadata->>'size') ~ '^[0-9]{1,12}$' then (o.metadata->>'size')::bigint between 1 and 10485760 else false end
      and o.created_at >= coalesce(v_old.submitted_at,'-infinity'::timestamptz)
      and not exists (select 1 from public.sports_opening_review_audit a
        where a.competition_id=p_comp and a.school_id=p_school and a.revision=p_revision
          and a.new_status='returned' and a.created_at>o.created_at)
  ) then raise exception 'ไม่พบไฟล์ใหม่ที่บัญชีโรงเรียนนี้อัปโหลด กรุณาเลือกไฟล์และส่งใหม่'; end if;
  update public.sports_school_submissions s
    set status='submitted', review_note='', word_path=p_word_path, word_name=p_word_name,
        revision=p_revision+1, submitted_at=clock_timestamp()
    where s.competition_id=p_comp and s.school_id=p_school and s.revision=p_revision and s.status='returned'
    returning s.* into v_new;
  if not found or v_new.status::text is distinct from 'submitted' or v_new.word_path is distinct from p_word_path
    or v_new.revision is distinct from p_revision+1 then
    raise exception 'บันทึกสถานะส่งใหม่ไม่สำเร็จ' using errcode='40001';
  end if;
  return jsonb_build_object('school_id',p_school,'status',v_new.status,'revision',v_new.revision,'submitted_at',v_new.submitted_at);
end;
$$;
revoke all on function public.sports_opening_school_resubmit_v1(uuid,uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.sports_opening_school_resubmit_v1(uuid,uuid,integer,text,text) to authenticated;

-- Preserve the existing progress function's authorization and expose revision only, no paths/names.
create or replace function public.sports_school_submission_progress_v2(p_comp uuid)
returns table(school_id uuid,school_name text,submission_status text,submitted_at timestamptz,revision integer)
language sql stable security definer set search_path = '' as $$
  select p.school_id,p.school_name,p.submission_status,p.submitted_at,s.revision
  from public.sports_school_submission_progress(p_comp) p
  left join lateral (select x.revision from public.sports_school_submissions x
    where x.competition_id=p_comp and x.school_id=p.school_id
    order by x.submitted_at desc nulls last limit 1) s on true;
$$;
revoke all on function public.sports_school_submission_progress_v2(uuid) from public,anon,authenticated;
grant execute on function public.sports_school_submission_progress_v2(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
select 'READY: v33.59.3h.3' as status;
