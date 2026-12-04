-- v33.59.3h.1: principal-only reopen, reuses migration 103's locked and audited return.
begin;
do $$
begin
 if to_regprocedure('public.sports_opening_return_document_v1(uuid,uuid,integer,text)') is null then
  raise exception 'STOP: install migration 103 first';
 end if;
end;
$$;
create or replace function public.sports_opening_reopen_submission_v1(
 p_comp uuid, p_school uuid, p_revision integer, p_note text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_note text := btrim(coalesce(p_note,''));
 v_prefix constant text := 'ยกเลิกการส่งโดยแม่แอดมิน: ';
begin
 if auth.uid() is null or not coalesce(public.sports_stage3_admin(p_comp),false) then
  raise exception 'เฉพาะแม่แอดมินเท่านั้นที่ยกเลิกการส่งได้' using errcode='42501';
 end if;
 if v_note='' then v_note := 'โรงเรียนขอส่งเอกสารฉบับใหม่'; end if;
 if length(v_prefix||v_note)>2000 then
  raise exception 'เหตุผลยาวเกินกำหนด';
 end if;
 return public.sports_opening_return_document_v1(p_comp,p_school,p_revision,v_prefix||v_note);
end;
$$;
revoke all on function public.sports_opening_reopen_submission_v1(uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.sports_opening_reopen_submission_v1(uuid,uuid,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
select 'READY: v33.59.3h.1' as status;
