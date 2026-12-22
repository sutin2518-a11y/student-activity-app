create or replace function public.sa_rotc_append_evidence(p_id uuid,p_path text)
returns integer language plpgsql security definer set search_path=public as $$
declare v_size integer;
begin
 update public.sa_rotc_volunteers
 set evidence_paths=array_append(evidence_paths,p_path),post_status='REVIEW',updated_at=now()
 where id=p_id and pre_status='APPROVED' and post_status in ('NOT_SUBMITTED','REVIEW') and cardinality(evidence_paths)<15
 returning cardinality(evidence_paths) into v_size;
 if not found then raise exception 'ไม่พบกิจกรรมหรือแนบหลักฐานเกินจำนวน'; end if;
 return v_size;
end $$;
revoke all on function public.sa_rotc_append_evidence(uuid,text) from public,anon,authenticated;
grant execute on function public.sa_rotc_append_evidence(uuid,text) to service_role;
