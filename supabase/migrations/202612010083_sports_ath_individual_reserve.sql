-- v33.57.9 — one individual competitor + optional reserve per existing entry.
-- No existing registrations, results, medals, or certificates are modified by this migration.
-- Requires SQL 047, 080, 081, 082 and the certificate functions in the supplied baseline.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $verify$
DECLARE item record; actual text; proc regprocedure;
BEGIN
 FOR item IN SELECT * FROM (VALUES
 ('public.sports_ath_roster(uuid)','576017d7a0c969b04dc84ffa8e579c28','576017d7a0c969b04dc84ffa8e579c28'),
 ('public.sports_ath_private(uuid)','9401cc805a170893568b2b1fd94c796a','aca7903a212c2cb26632e468cdeb7e77'),
 ('public.sports_ath_action(uuid,text,jsonb,timestamptz)','ec9b18128da092ee36da77cba370f7c2','32802f66b4c8fb625b280f01f53cb011'),
 ('public.sports_ath_awards(uuid)','1e247728194889b8d9afce4cdc8c29c0','0cef0a37b0182068d2cf1d93b82422b7'),
 ('public.sports_ath_sync_registered_v1(uuid)','8ce3af8ab6142235be68b3e87df0bb71','d911855185477da67a320225345491e6'),
 ('public.sports_ath_registered_counts_v1(uuid)','134aa506178ac5c3eec125d89357b0c6','eea6c89a728fd4d4f06790ad580a6ff3'),
 ('public.sports_ath_registration_gaps_v1(uuid)','378573c06a29dfcc6ad9fd5468c558ca','3a3d0c93016531d91af09b3aab9e2f3f'),
 ('public.sports_ath_save_field_attempts_v1(uuid,uuid,jsonb,timestamptz,text)','aba080af9dd942db9ced7c427fc34afa','033e98783b237d72237972b87eb43a05'),
 ('public.sports_ath_import_lanes_v1(uuid,jsonb)','f51697aaf0d0131517881ebcadae15b3','0e9ffaacaa141a469a9990000005e113'),
 ('public.sports_cert_issue_internal(uuid,text)','78d92211a39a1b0a23eba5ed3a222f9a','09102c50c53975eb4bfc0dad2acc6a5c'),
 ('public.sports_cert_submit(uuid,jsonb)','5c23bbb0b108d3d2ff6f7d9414516df9','dfade48e335f1fd6672227f3c33ee21c'),
 ('public.sports_cert_event_entries(uuid)','c14cfc3b829463224b4630b61084463d','541ae6a3195edbdae6464a5d95e22629')
 ) AS v(signature,old_md5,new_md5) LOOP
   proc:=to_regprocedure(item.signature);
   IF proc IS NULL THEN RAISE EXCEPTION 'STOP: missing prerequisite %',item.signature; END IF;
   SELECT md5(replace(prosrc,chr(13),'')) INTO actual FROM pg_catalog.pg_proc WHERE oid=proc;
   IF actual NOT IN (item.old_md5,item.new_md5) THEN RAISE EXCEPTION 'STOP: function differs from supplied baseline: %',item.signature; END IF;
 END LOOP;
END $verify$;
-- The full registration roster remains untouched; only the active competition snapshot is selected.
CREATE OR REPLACE FUNCTION public.sports_ath_individual_v1(p_event uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.kind IN ('track','field'))
 AND NOT EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.kind='relay');
$$;
CREATE OR REPLACE FUNCTION public.sports_ath_primary_v1(p_roster jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN jsonb_typeof(p_roster) IS DISTINCT FROM 'array' THEN '[]'::jsonb
 WHEN jsonb_array_length(p_roster)=1 AND (p_roster->0->>'position' IS NULL OR p_roster->0->>'position'='1') THEN p_roster
 WHEN jsonb_array_length(p_roster)=2 AND p_roster->0->>'position'='1' AND p_roster->1->>'position'='2'
   AND (p_roster->0->>'id') IS DISTINCT FROM (p_roster->1->>'id') THEN jsonb_build_array(p_roster->0)
 ELSE '[]'::jsonb END;
$$;
CREATE OR REPLACE FUNCTION public.sports_ath_session_roster_v1(p_session uuid,p_entry uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rr public.sports_ath_rounds%ROWTYPE; raw jsonb; main jsonb; active jsonb; chosen jsonb; n int;
BEGIN
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session;
 IF NOT EXISTS(SELECT 1 FROM public.sports_entries e WHERE e.id=p_entry AND e.event_id=rr.event_id) THEN RETURN '[]'::jsonb; END IF;
 raw:=public.sports_ath_roster(p_entry);
 IF rr.kind='relay' THEN RETURN raw; END IF;
 main:=public.sports_ath_primary_v1(raw);
 IF jsonb_array_length(main)<>1 THEN RETURN '[]'::jsonb; END IF;
 -- A qualified individual, not the school slot, carries forward to the final.
 IF rr.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying') THEN
   SELECT count(*) INTO n FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
    WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=p_entry
      AND p.qualified AND p.result_status='OK' AND jsonb_array_length(p.roster)=1 AND raw @> p.roster;
   IF n<>1 THEN RETURN '[]'::jsonb; END IF;
   SELECT p.roster INTO active FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
    WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=p_entry
      AND p.qualified AND p.result_status='OK' AND jsonb_array_length(p.roster)=1 AND raw @> p.roster;
   RETURN active;
 END IF;
 SELECT p.roster INTO active FROM public.sports_ath_people p WHERE p.session_id=p_session AND p.entry_id=p_entry;
 -- A prior authorized substitution retains the selected identity. Changes to the
 -- registration snapshot remain detectable by the existing optimistic checks.
 IF jsonb_array_length(active)=1 THEN
   SELECT jsonb_build_array(a) INTO chosen FROM jsonb_array_elements(raw) a WHERE a->>'id'=active->0->>'id';
   IF chosen IS NOT NULL THEN RETURN chosen; END IF;
 END IF;
 RETURN main;
END $$;
CREATE OR REPLACE FUNCTION public.sports_ath_certificate_athlete_v1(p_event uuid,p_entry uuid,p_athlete uuid,p_kind text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT public.sports_ath_individual_v1(p_event) OR EXISTS(
   SELECT 1 FROM public.sports_ath_rounds r JOIN public.sports_ath_people p ON p.session_id=r.session_id
   WHERE r.event_id=p_event AND p.entry_id=p_entry AND r.state='finished'
     AND p.attendance='present' AND p.received_at IS NOT NULL AND p.result_status IS NOT NULL
     AND p.result_status<>'DNS' AND jsonb_array_length(p.roster)=1
     AND p.roster->0->>'id'=p_athlete::text
     AND (p_kind='participation' OR (p_kind='award' AND r.phase='final' AND p.result_status='OK'))
 );
$$;
REVOKE ALL ON FUNCTION public.sports_ath_individual_v1(uuid),public.sports_ath_primary_v1(jsonb),public.sports_ath_session_roster_v1(uuid,uuid),public.sports_ath_certificate_athlete_v1(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
create or replace function public.sports_ath_private(p_session uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.sports_ath_rounds%rowtype; ev public.sports_events%rowtype; adm boolean; can_read boolean;
begin
 select * into strict r from public.sports_ath_rounds where session_id=p_session;select * into strict ev from public.sports_events where id=r.event_id;
 adm:=public.sports_stage3_admin(ev.competition_id); can_read:=public.sports_ath_access(ev.id,'read');
 if not can_read and not exists(select 1 from public.sports_entries en where en.event_id=ev.id and public.sports_ath_school(ev.id,en.school_id)) then raise exception 'ไม่มีสิทธิ์อ่านรายชื่อนักกีฬา' using errcode='42501';end if;
 return jsonb_build_object('admin',adm,'call',public.sports_ath_access(ev.id,'call'),'field',public.sports_ath_access(ev.id,'field'),'award',public.sports_cert_can_record(ev.id),'ready',r.roster_ready,'state',r.state,'published',public.sports_award_is_published(ev.id),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'entry_id',en.id,'school',s.name,'coach',en.coach_name,'roster',p.roster,'registered_roster',public.sports_ath_roster(en.id),'can_replace',(r.kind<>'relay' AND r.state='open' AND NOT (r.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=r.event_id AND q.phase='qualifying'))),'attendance',p.attendance,'checked_at',p.checked_at,'heat',p.heat,'lane',p.lane,'received_at',p.received_at,'result_status',p.result_status,'mark',p.mark,'result_note',p.result_note,'qualified',p.qualified,'changed_at',p.changed_at,'current',p.roster=public.sports_ath_session_roster_v1(p.session_id,en.id)) order by s.name,en.id) from public.sports_ath_people p join public.sports_entries en on en.id=p.entry_id join public.sports_schools s on s.id=en.school_id where p.session_id=p_session and (can_read or public.sports_ath_school(ev.id,en.school_id))),'[]'::jsonb),
 'eligible',case when adm then coalesce((select jsonb_agg(jsonb_build_object('id',en.id,'school',s.name,'roster',public.sports_ath_session_roster_v1(p_session,en.id)) order by s.name,en.id) from public.sports_entries en join public.sports_schools s on s.id=en.school_id where en.event_id=ev.id and en.status='approved' and (r.phase='qualifying' or not exists(select 1 from public.sports_ath_rounds q where q.event_id=ev.id and q.phase='qualifying') or exists(select 1 from public.sports_ath_people p join public.sports_ath_rounds q on q.session_id=p.session_id where q.event_id=ev.id and q.phase='qualifying' and q.state='finished' and p.entry_id=en.id and p.qualified and p.roster=public.sports_ath_session_roster_v1(p.session_id,en.id)))),'[]'::jsonb) else '[]'::jsonb end,
 'duties',case when adm then coalesce((select jsonb_agg(jsonb_build_object('email',a.email,'duty',d.duty) order by a.email) from public.sports_event_referees a left join public.sports_ath_duties d on d.event_id=a.event_id and d.email=a.email where a.event_id=ev.id and a.competition_id=ev.competition_id and a.is_active),'[]'::jsonb) else '[]'::jsonb end);
end $$;

create or replace function public.sports_ath_action(p_session uuid,p_action text,p_payload jsonb default '{}',p_expected timestamptz default null) returns void language plpgsql security definer set search_path='' as $$
declare r public.sports_ath_rounds%rowtype; ss public.sports_schedule_sessions%rowtype; p public.sports_ath_people%rowtype; adm boolean; ent uuid; snap jsonb; st text; h int; l int; val numeric; mail text; d text; ids uuid[]; cnt int; raw jsonb; replacement jsonb; old_roster jsonb; replacement_reason text;
begin
 select * into strict r from public.sports_ath_rounds where session_id=p_session;
 -- Same lock order as registration: event row before advisory lock.
 if p_action='prepare' then perform 1 from public.sports_events where id=r.event_id for update;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(r.event_id::text),94723);
 select * into strict r from public.sports_ath_rounds where session_id=p_session for update;
 select * into strict ss from public.sports_schedule_sessions where id=p_session for share;
 if ss.event_id<>r.event_id or ss.round_name is distinct from (case when r.phase='qualifying' then 'คัดเลือก' else 'ชิงชนะเลิศ' end) then raise exception 'รายการกลางถูกเปลี่ยน กรุณาตรวจสอบ';end if;
 adm:=public.sports_stage3_admin(ss.competition_id);
 if not public.sports_ath_access(r.event_id,'read') then raise exception 'ไม่มีสิทธิ์ดำเนินการ' using errcode='42501';end if;
 if p_action<>'duty' and ss.status<>'published' then raise exception 'โปรแกรมต้องอยู่สถานะเผยแพร่';end if;
 if p_action='duty' then
  if not adm then raise exception 'เฉพาะผู้ดูแล';end if;
  mail:=lower(btrim(p_payload->>'email'));d:=p_payload->>'duty';
  if not exists(select 1 from public.sports_event_referees a where a.event_id=r.event_id and a.competition_id=ss.competition_id and a.email=mail and a.is_active) then raise exception 'ต้องมอบหมายกรรมการรายการนี้ในระบบกลางก่อน';end if;
  if d='none' then delete from public.sports_ath_duties where event_id=r.event_id and email=mail;elsif d in ('call','field','both') then insert into public.sports_ath_duties values(r.event_id,mail,d) on conflict(event_id,email) do update set duty=excluded.duty;else raise exception 'หน้าที่ไม่ถูกต้อง';end if;
 elsif p_action='prepare' then
  if public.sports_award_is_published(r.event_id) then raise exception 'รายการนี้เคยประกาศผลแล้ว กรุณาตรวจข้อมูลเดิมก่อน';end if;
  if not adm or r.state<>'waiting' or r.roster_ready then raise exception 'ต้องเป็นผู้ดูแลและยังไม่จัดรายชื่อ';end if;
  if ss.status<>'published' then raise exception 'เผยแพร่โปรแกรมในระบบกลางก่อน';end if;
  if r.phase='final' and exists(select 1 from public.sports_ath_rounds q where q.event_id=r.event_id and q.phase='qualifying' and q.state<>'finished') then raise exception 'รอผลคัดเลือกก่อน';end if;
  if r.phase='final' and exists(select 1 from public.sports_ath_people a join public.sports_ath_rounds q on q.session_id=a.session_id where q.event_id=r.event_id and q.phase='qualifying' and a.qualified and a.roster<>public.sports_ath_session_roster_v1(a.session_id,a.entry_id)) then raise exception 'รายชื่อผู้ผ่านรอบเปลี่ยน กรุณาตรวจสอบก่อน';end if;
  for ent in select en.id from public.sports_entries en where en.event_id=r.event_id and en.competition_id=ss.competition_id and en.status='approved' and (r.phase='qualifying' or not exists(select 1 from public.sports_ath_rounds q where q.event_id=r.event_id and q.phase='qualifying') or exists(select 1 from public.sports_ath_people a join public.sports_ath_rounds q on q.session_id=a.session_id where q.event_id=r.event_id and q.phase='qualifying' and q.state='finished' and a.entry_id=en.id and a.qualified and a.roster=public.sports_ath_session_roster_v1(a.session_id,en.id))) loop
   snap:=public.sports_ath_session_roster_v1(p_session,ent);
   if jsonb_array_length(snap)<>(case when r.kind='relay' then 4 else 1 end) then raise exception 'ใบสมัคร % ต้องมีนักกีฬาตามจำนวนจริง (เดี่ยว 1 ผลัด 4) กรุณาตรวจระบบทะเบียน',ent;end if;
   insert into public.sports_ath_people(session_id,entry_id,roster) values(p_session,ent,snap);
  end loop;
  if not exists(select 1 from public.sports_ath_people where session_id=p_session) then raise exception 'ไม่มีรายชื่อที่ผ่านการรับสมัครหรือคัดเลือก';end if;
  update public.sports_ath_rounds set roster_ready=true where session_id=p_session;
  update public.sports_events set status='closed',updated_at=now() where id=r.event_id and status='registration';
 elsif p_action='open' then
  if not public.sports_ath_access(r.event_id,'call') or not r.roster_ready or r.state<>'waiting' or ss.status<>'published' then raise exception 'ยังเปิดรายงานตัวไม่ได้';end if;
  update public.sports_ath_rounds set state='open' where session_id=p_session;
 elsif p_action='close' then
  if not public.sports_ath_access(r.event_id,'call') or r.state<>'open' then raise exception 'ไม่มีสิทธิ์ปิด';end if;
  -- Do not silently omit a newly registered individual or a valid qualified entrant.
  IF r.kind<>'relay' AND EXISTS(
    SELECT 1 FROM public.sports_entries e WHERE e.event_id=r.event_id AND e.status IN ('approved','submitted')
      AND (r.phase='qualifying' OR NOT EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=r.event_id AND q.phase='qualifying')
           OR EXISTS(SELECT 1 FROM public.sports_ath_people qperson JOIN public.sports_ath_rounds q ON q.session_id=qperson.session_id
             WHERE q.event_id=r.event_id AND q.phase='qualifying' AND q.state='finished' AND qperson.entry_id=e.id AND qperson.qualified))
      AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people a WHERE a.session_id=p_session AND a.entry_id=e.id)
  ) THEN RAISE EXCEPTION 'ยังมีใบสมัครที่ต้องตรวจหรือซิงก์เพิ่ม กรุณาโหลดรายชื่อให้ครบก่อนปิดรายงานตัว'; END IF;
  if exists(select 1 from public.sports_ath_people a where a.session_id=p_session and (a.attendance='pending' or a.roster<>public.sports_ath_session_roster_v1(a.session_id,a.entry_id) or (a.attendance='present' and (a.heat is null or a.lane is null)))) then raise exception 'ตรวจรายชื่อ สถานะ และชุด/ช่องวิ่งหรือลำดับให้ครบ';end if;
  update public.sports_ath_rounds set state='closed' where session_id=p_session;
  update public.sports_ath_people set result_status='DNS',changed_at=clock_timestamp() where session_id=p_session and attendance='absent';
 elsif p_action='finish' then
  if not public.sports_ath_access(r.event_id,'field') or r.state<>'closed' then raise exception 'ยังปิดผลไม่ได้';end if;
  if exists(select 1 from public.sports_ath_people a where a.session_id=p_session and (a.result_status is null or a.roster<>public.sports_ath_session_roster_v1(a.session_id,a.entry_id) or (a.attendance='present' and a.received_at is null))) then raise exception 'บันทึกผลและยืนยันรายชื่อให้ครบ';end if;
  if r.phase='qualifying' and not exists(select 1 from public.sports_ath_people where session_id=p_session and qualified) then raise exception 'ต้องยืนยันผู้ผ่านรอบตามกติกาจริงก่อน';end if;
  update public.sports_ath_rounds set state='finished' where session_id=p_session;
 elsif p_action in ('attendance','receive','result','qualify') then
  select * into strict p from public.sports_ath_people where session_id=p_session and id=(p_payload->>'id')::uuid for update;
  if p_expected is null or p_expected<>p.changed_at then raise exception 'ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่';end if;
  if p.roster<>public.sports_ath_session_roster_v1(p_session,p.entry_id) then raise exception 'ใบสมัครเปลี่ยนหลังจัดรายชื่อ กรุณาติดต่อผู้ดูแล';end if;
  if p_action='attendance' then
   if r.state<>'open' or not public.sports_ath_access(r.event_id,'call') then raise exception 'ยังไม่เปิดรายงานตัวหรือไม่มีสิทธิ์';end if;
   st:=p_payload->>'status'; h:=(p_payload->>'heat')::int;l:=(p_payload->>'lane')::int;
   if st not in ('present','absent','pending') or st is null then raise exception 'สถานะไม่ถูกต้อง';end if;
   -- Substitution is a single atomic attendance action; the assigned heat/lane and person ID stay with the entry.
   IF p_payload ? 'competitor_id' AND p_payload->>'competitor_id' IS DISTINCT FROM p.roster->0->>'id' THEN
     IF st<>'present' OR r.kind='relay' OR jsonb_array_length(p.roster)<>1 OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL OR p.qualified
       OR (r.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=r.event_id AND q.phase='qualifying'))
       OR public.sports_award_is_published(r.event_id) THEN RAISE EXCEPTION 'ไม่อนุญาตเปลี่ยนตัวในรอบนี้'; END IF;
     raw:=public.sports_ath_roster(p.entry_id);
     IF jsonb_array_length(raw)<>2 OR jsonb_array_length(public.sports_ath_primary_v1(raw))<>1 THEN RAISE EXCEPTION 'ใบสมัครไม่มีตัวสำรองที่ตรวจสอบได้'; END IF;
     SELECT jsonb_build_array(a) INTO replacement FROM jsonb_array_elements(raw) a WHERE a->>'id'=p_payload->>'competitor_id';
     replacement_reason:=btrim(coalesce(p_payload->>'replacement_reason',''));
     IF replacement IS NULL OR length(replacement_reason) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'เลือกนักกีฬาในใบสมัครเดียวกันและระบุเหตุผลเปลี่ยนตัว'; END IF;
     old_roster:=p.roster;
     -- No write to the registration roster. The normal verified-ID check below still applies.
     UPDATE public.sports_ath_people SET roster=replacement WHERE id=p.id;
     p.roster:=replacement;
     p_payload:=p_payload||jsonb_build_object('previous_competitor',old_roster->0->>'id','new_competitor',replacement->0->>'id','replacement_reason',replacement_reason);
   END IF;
   if st='present' and (jsonb_typeof(p_payload->'verified') is distinct from 'array' or (select count(distinct v) from jsonb_array_elements_text(p_payload->'verified') v)<>jsonb_array_length(p.roster) or exists(select 1 from jsonb_array_elements(p.roster) a where not ((p_payload->'verified') ? (a->>'id')))) then raise exception 'ต้องตรวจสอบตัวนักกีฬาทุกคนก่อนยืนยัน';end if;
   if st='present' and (h is null or l is null or h<1 or l<1) then raise exception 'ระบุชุดและช่องวิ่ง/ลำดับ';end if;
   update public.sports_ath_people set attendance=st,heat=case when st='present' then h end,lane=case when st='present' then l end,checked_at=clock_timestamp(),checked_by=auth.uid(),changed_at=clock_timestamp() where id=p.id;
  elsif p_action='receive' then
   if r.state<>'closed' or not public.sports_ath_access(r.event_id,'field') or p.attendance<>'present' then raise exception 'ยังไม่ส่งนักกีฬาเข้าสนาม';end if;
   update public.sports_ath_people set received_at=clock_timestamp(),received_by=auth.uid(),changed_at=clock_timestamp() where id=p.id;
  elsif p_action='result' then
   if r.state<>'closed' or not public.sports_ath_access(r.event_id,'field') or p.attendance<>'present' or p.received_at is null then raise exception 'ต้องรับนักกีฬาเข้าสนามก่อน';end if;
   st:=p_payload->>'status';val:=(p_payload->>'mark')::numeric;
   if st is null or st not in ('OK','DNS','DNF','DQ','NM') or (st='NM' and r.kind<>'field') or (st='DNF' and r.kind='field') then raise exception 'สถานะผลไม่ถูกต้อง';end if;
   if st='OK' and (val is null or val::text in ('NaN','Infinity','-Infinity') or val<=0 or val>=1000000 or round(val,3)<>val) then raise exception 'กรอกเวลา (วินาที) หรือระยะ (เมตร) เป็นทศนิยมไม่เกิน 3 ตำแหน่ง';end if;
   if st<>'OK' and nullif(btrim(p_payload->>'note'),'') is null then raise exception 'ระบุเหตุผล';end if;
   update public.sports_ath_people set result_status=st,mark=case when st='OK' then val end,result_note=left(coalesce(p_payload->>'note',''),500),qualified=false,changed_at=clock_timestamp() where id=p.id;
  else
   if r.state<>'closed' or r.phase<>'qualifying' or not public.sports_ath_access(r.event_id,'field') or p.result_status is distinct from 'OK' then raise exception 'ต้องมีผลถูกต้องก่อนคัดเลือก';end if;
   update public.sports_ath_people set qualified=coalesce((p_payload->>'qualified')::boolean,false),changed_at=clock_timestamp() where id=p.id;
  end if;
 else raise exception 'ไม่รองรับคำสั่ง';end if;
 update public.sports_ath_rounds set changed_at=clock_timestamp(),changed_by=auth.uid() where session_id=p_session;
 insert into public.sports_ath_audit(session_id,actor,action,detail) values(p_session,auth.uid(),p_action,p_payload);
end $$;

create or replace function public.sports_ath_awards(p_event uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.sports_ath_rounds%rowtype; arr jsonb; n int;
begin
 if not public.sports_ath_access(p_event,'field') and not public.sports_cert_can_record(p_event) then raise exception 'ไม่มีสิทธิ์';end if;
 select * into r from public.sports_ath_rounds where event_id=p_event and phase='final' and state='finished';
 if not found or exists(select 1 from public.sports_ath_people where session_id=r.session_id and roster<>public.sports_ath_session_roster_v1(r.session_id,entry_id)) then return jsonb_build_object('status','incomplete','placements','[]'::jsonb);end if;
 if (select count(*) from public.sports_ath_people where session_id=r.session_id and result_status='OK')<3 then return jsonb_build_object('status','incomplete','placements','[]'::jsonb);end if;
 -- Equal marks require official tie-breaking rules not provided by this PDF. Do not guess.
 if exists(select 1 from (select mark,rank() over(order by case when r.kind='field' then -mark else mark end) pos,count(*) over(partition by mark) ties from public.sports_ath_people where session_id=r.session_id and result_status='OK') x where pos<=3 and ties>1) then return jsonb_build_object('status','ambiguous','placements','[]'::jsonb);end if;
 select jsonb_agg(jsonb_build_object('rank',x.pos,'slot',1,'entry_id',x.entry_id) order by x.pos) into arr from (select entry_id,row_number() over(order by case when r.kind='field' then -mark else mark end) pos from public.sports_ath_people where session_id=r.session_id and result_status='OK') x where pos<=3;
 return jsonb_build_object('status','ready','source','athletics','placements',arr);
end $$;

CREATE OR REPLACE FUNCTION public.sports_ath_sync_registered_v1(p_session uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $sync$
DECLARE rr public.sports_ath_rounds%ROWTYPE; ss public.sports_schedule_sessions%ROWTYPE;
        en record; snap jsonb; created int:=0; skipped int:=0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'ต้องเข้าสู่ระบบก่อน' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session;
 IF NOT(public.sports_ath_access(rr.event_id,'call') OR public.sports_ath_access(rr.event_id,'field'))
 THEN RAISE EXCEPTION 'เฉพาะเจ้าหน้าที่รายงานตัวหรือกรรมการที่ได้รับมอบหมาย' USING ERRCODE='42501';END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(rr.event_id::text),94723);
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session FOR UPDATE;
 SELECT * INTO STRICT ss FROM public.sports_schedule_sessions WHERE id=p_session FOR SHARE;
 IF ss.event_id<>rr.event_id THEN RAISE EXCEPTION 'ข้อมูลรอบแข่งขันไม่ตรงกัน'; END IF;
 IF ss.status<>'published' OR rr.state IN ('closed','finished') THEN
   RETURN jsonb_build_object('added',0,'skipped',0,'state',rr.state,'blocked',true);
 END IF;
 IF rr.phase='final' AND EXISTS(
    SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state<>'finished'
 ) THEN
   RETURN jsonb_build_object('added',0,'skipped',0,'state',rr.state,'waiting_qualifying',true);
 END IF;
 -- If a school edited an unchecked waiting roster, refresh only the untouched
 -- snapshot. Never overwrite checked people, heats, marks, qualifications, or results.
 IF rr.state='waiting' THEN
   UPDATE public.sports_ath_people p SET roster=public.sports_ath_session_roster_v1(p_session,p.entry_id),changed_at=clock_timestamp()
   FROM public.sports_entries e
   WHERE p.session_id=p_session AND p.entry_id=e.id AND e.event_id=rr.event_id
     AND e.status IN ('approved','submitted')
     AND p.attendance='pending' AND p.checked_at IS NULL
     AND p.heat IS NULL AND p.lane IS NULL AND p.received_at IS NULL AND p.result_status IS NULL
     AND jsonb_array_length(public.sports_ath_session_roster_v1(p_session,p.entry_id))=(CASE WHEN rr.kind='relay' THEN 4 ELSE 1 END)
     AND p.roster IS DISTINCT FROM public.sports_ath_session_roster_v1(p_session,p.entry_id);
 END IF;
 FOR en IN SELECT e.id FROM public.sports_entries e
 WHERE e.event_id=rr.event_id AND e.competition_id=ss.competition_id
 AND e.status IN ('approved','submitted')
 AND (rr.phase='qualifying' OR NOT EXISTS(
    SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying'
 ) OR EXISTS(
    SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
    WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=e.id AND p.qualified
      AND p.roster=public.sports_ath_session_roster_v1(q.session_id,e.id)
 )) LOOP
    IF EXISTS(SELECT 1 FROM public.sports_ath_people p WHERE p.session_id=p_session AND p.entry_id=en.id) THEN CONTINUE;END IF;
    snap:=public.sports_ath_session_roster_v1(p_session,en.id);
    IF jsonb_array_length(snap)<>(CASE WHEN rr.kind='relay' THEN 4 ELSE 1 END)
       THEN skipped:=skipped+1;CONTINUE;END IF;
    INSERT INTO public.sports_ath_people(session_id,entry_id,roster)
       VALUES(p_session,en.id,snap) ON CONFLICT(session_id,entry_id) DO NOTHING;
    IF FOUND THEN created:=created+1;END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.sports_ath_people WHERE session_id=p_session)
   THEN UPDATE public.sports_ath_rounds SET roster_ready=true WHERE session_id=p_session AND NOT roster_ready;
 END IF;
 IF created>0 THEN
   INSERT INTO public.sports_ath_audit(session_id,actor,action,detail)
   VALUES(p_session,auth.uid(),'auto_sync_registration',jsonb_build_object('added',created,'invalid_count',skipped));
 END IF;
 RETURN jsonb_build_object('added',created,'skipped',skipped,'state',rr.state,'blocked',false);
END $sync$;

CREATE OR REPLACE FUNCTION public.sports_ath_registered_counts_v1(p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $counts$
DECLARE rr public.sports_ath_rounds%ROWTYPE; v_registered int; v_eligible int; v_assigned int; v_present int; v_main int:=0; v_reserve int:=0;
BEGIN
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session;
 IF NOT public.sports_ath_access(rr.event_id,'read') THEN
    RAISE EXCEPTION 'ไม่มีสิทธิ์ดูข้อมูลผู้สมัครรายการนี้' USING ERRCODE='42501'; END IF;
 SELECT count(*) INTO v_registered FROM public.sports_entries e
  WHERE e.event_id=rr.event_id AND e.status IN ('approved','submitted');
 SELECT count(*) INTO v_assigned FROM public.sports_ath_people p WHERE p.session_id=p_session;
 SELECT count(*) INTO v_present FROM public.sports_ath_people p WHERE p.session_id=p_session AND p.attendance='present';
 SELECT count(*) INTO v_eligible FROM public.sports_entries e WHERE e.event_id=rr.event_id
 AND e.status IN ('approved','submitted') AND (rr.phase='qualifying' OR NOT EXISTS(
    SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying'
 ) OR EXISTS(
    SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
    WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=e.id AND p.qualified
      AND p.roster=public.sports_ath_session_roster_v1(q.session_id,e.id)
 ));
 IF rr.kind<>'relay' THEN
   SELECT count(*) FILTER (WHERE jsonb_array_length(public.sports_ath_primary_v1(public.sports_ath_roster(e.id)))=1),
          count(*) FILTER (WHERE jsonb_array_length(public.sports_ath_roster(e.id))=2 AND jsonb_array_length(public.sports_ath_primary_v1(public.sports_ath_roster(e.id)))=1)
   INTO v_main,v_reserve FROM public.sports_entries e WHERE e.event_id=rr.event_id AND e.status IN ('approved','submitted');
 END IF;
 RETURN jsonb_build_object('main',v_main,'reserve',v_reserve,'registered' ,v_registered,'eligible',v_eligible,'assigned',v_assigned,
    'present',v_present,'not_synced',greatest(0,v_eligible-v_assigned),'phase',rr.phase,'state',rr.state);
END $counts$;

CREATE OR REPLACE FUNCTION public.sports_ath_registration_gaps_v1(p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $gaps$
DECLARE rr public.sports_ath_rounds%ROWTYPE; ss public.sports_schedule_sessions%ROWTYPE; out_rows jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session;
 SELECT * INTO STRICT ss FROM public.sports_schedule_sessions WHERE id=p_session;
 IF NOT(public.sports_ath_access(rr.event_id,'call') OR public.sports_ath_access(rr.event_id,'field')
     OR public.sports_stage3_admin(ss.competition_id))
 THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ดูรายชื่อที่ตกค้าง' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('entry_id',e.id,'school',sc.name,'roster_count',jsonb_array_length(public.sports_ath_roster(e.id)),
   'reason',CASE
    WHEN (CASE WHEN rr.kind='relay' THEN jsonb_array_length(public.sports_ath_roster(e.id))<>4 ELSE jsonb_array_length(public.sports_ath_primary_v1(public.sports_ath_roster(e.id)))<>1 END) THEN 'ตรวจจำนวนและลำดับนักกีฬา (เดี่ยว: ตัวจริง 1 สำรอง 0–1)'
    WHEN rr.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state<>'finished') THEN 'รอบคัดเลือกยังไม่เสร็จ'
    WHEN rr.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying')
     AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
       WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=e.id AND p.qualified
        AND p.roster=public.sports_ath_session_roster_v1(q.session_id,e.id)) THEN 'ยังไม่ได้ยืนยันผ่านรอบคัดเลือก'
    WHEN ss.status<>'published' THEN 'ยังไม่ได้เผยแพร่โปรแกรม'
    WHEN rr.state NOT IN ('waiting','open') THEN 'รอบปิดแล้ว ไม่สามารถซิงก์อัตโนมัติ'
    ELSE 'พร้อมซิงก์เพิ่มเติม'
   END) ORDER BY sc.name,e.id),'[]'::jsonb) INTO out_rows
 FROM public.sports_entries e JOIN public.sports_schools sc ON sc.id=e.school_id
 WHERE e.event_id=rr.event_id AND e.competition_id=ss.competition_id
   AND e.status IN ('approved','submitted')
   AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people p WHERE p.session_id=p_session AND p.entry_id=e.id);
 RETURN out_rows;
END $gaps$;

CREATE OR REPLACE FUNCTION public.sports_ath_save_field_attempts_v1(
 p_session uuid,p_person uuid,p_attempts jsonb,p_expected timestamptz,p_note text DEFAULT ''
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $save$
DECLARE rr public.sports_ath_rounds%ROWTYPE; ss public.sports_schedule_sessions%ROWTYPE;
 per public.sports_ath_people%ROWTYPE; item jsonb; v_no int; v_state text; v_mark numeric;
 v_num int:=0; v_valid int:=0; v_best numeric; v_note text:=left(coalesce(p_note,''),500);
 v_rows jsonb:='[]'::jsonb;v_seen int[]:=ARRAY[]::int[];
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501';END IF;
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session;
 IF NOT public.sports_ath_access(rr.event_id,'field') THEN RAISE EXCEPTION 'ไม่มีสิทธิ์กรรมการสนาม' USING ERRCODE='42501';END IF;
 -- Preserve existing global advisory lock order: event -> round -> person.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(rr.event_id::text),94723);
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session FOR UPDATE;
 SELECT * INTO STRICT ss FROM public.sports_schedule_sessions WHERE id=p_session FOR SHARE;
 SELECT * INTO STRICT per FROM public.sports_ath_people WHERE id=p_person AND session_id=p_session FOR UPDATE;
 IF ss.status<>'published' OR ss.event_id<>rr.event_id OR rr.kind<>'field' OR rr.state<>'closed' THEN
   RAISE EXCEPTION 'รายการไม่ใช่กีฬาลานที่พร้อมบันทึกผล'; END IF;
 IF per.attendance<>'present' OR per.received_at IS NULL OR per.roster<>public.sports_ath_session_roster_v1(p_session,per.entry_id) THEN
   RAISE EXCEPTION 'ต้องตรวจรายงานตัวและรับเข้าสนามก่อน'; END IF;
 IF p_expected IS NULL OR per.changed_at<>p_expected THEN RAISE EXCEPTION 'ข้อมูลมีการเปลี่ยนแปลง กรุณาโหลดใหม่'; END IF;
 IF jsonb_typeof(p_attempts) IS DISTINCT FROM 'array' OR jsonb_array_length(p_attempts) NOT BETWEEN 1 AND 6 THEN
   RAISE EXCEPTION 'ต้องมีข้อมูลครั้งแข่งขัน 1–6 ครั้ง'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_attempts) LOOP
   IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'no')<>'number'
       OR jsonb_typeof(item->'status')<>'string' THEN RAISE EXCEPTION 'รูปแบบครั้งแข่งขันไม่ถูกต้อง'; END IF;
   v_no:=(item->>'no')::int;
   v_state:=item->>'status';
   IF v_no NOT BETWEEN 1 AND 6 OR v_state NOT IN ('valid','foul','pass')
     THEN RAISE EXCEPTION 'สถานะหรือเลขครั้งไม่ถูกต้อง'; END IF;
   IF v_state='valid' THEN
     IF jsonb_typeof(item->'mark') NOT IN ('number','string') THEN RAISE EXCEPTION 'ระยะไม่ถูกต้อง'; END IF;
     v_mark:=(item->>'mark')::numeric;
     IF v_mark IS NULL OR v_mark::text IN ('NaN','Infinity','-Infinity') OR v_mark<=0 OR v_mark>=1000000 OR round(v_mark,3)<>v_mark
       THEN RAISE EXCEPTION 'ระยะต้องมากกว่า 0 และมีทศนิยมไม่เกิน 3 ตำแหน่ง'; END IF;
   ELSE
     IF item->'mark' IS NOT NULL AND item->'mark'<>'null'::jsonb AND item->>'mark'<>'' THEN
       RAISE EXCEPTION 'รายการฟาวล์/ผ่าน ต้องไม่กรอกระยะ'; END IF;
     v_mark:=NULL;
   END IF;
   IF v_no=ANY(v_seen) THEN RAISE EXCEPTION 'พบเลขครั้งซ้ำ'; END IF;
   v_seen:=array_append(v_seen,v_no);
   v_rows:=v_rows || jsonb_build_array(jsonb_build_object('no',v_no,'status',v_state,'mark',v_mark));
   IF v_state='valid' THEN v_valid:=v_valid+1;v_best:=greatest(coalesce(v_best,0),v_mark); END IF;
   v_num:=v_num+1;
 END LOOP;
 IF v_num=0 THEN RAISE EXCEPTION 'กรุณากรอกผลอย่างน้อย 1 ครั้ง'; END IF;
 IF v_valid=0 AND nullif(btrim(v_note),'') IS NULL THEN v_note:='ไม่มีสถิติที่ใช้จัดอันดับ (NM)'; END IF;
 -- Reuse the existing official field-result RPC, including all permission checks,
 -- concurrency check, audit, and the canonical sports_ath_people.mark for awards.
 PERFORM public.sports_ath_action(p_session,'result',jsonb_build_object(
   'id',p_person,'status',CASE WHEN v_valid>0 THEN 'OK' ELSE 'NM' END,
   'mark',v_best,'note',v_note
 ),p_expected);
 DELETE FROM public.sports_ath_field_attempts_v1 WHERE person_id=p_person;
 INSERT INTO public.sports_ath_field_attempts_v1(person_id,attempt_no,status,mark,saved_by)
   SELECT p_person,(x.value->>'no')::int,x.value->>'status',
      NULLIF(x.value->>'mark','')::numeric,auth.uid()
   FROM jsonb_array_elements(v_rows) AS x(value);
 INSERT INTO public.sports_ath_audit(session_id,actor,action,detail)
 VALUES(p_session,auth.uid(),'field_attempts_saved',jsonb_build_object('person_id',p_person,'count',v_num,'best',v_best,'valid',v_valid));
 RETURN jsonb_build_object('best',v_best,'valid',v_valid,'attempts',v_num);
END $save$;

CREATE OR REPLACE FUNCTION public.sports_ath_import_lanes_v1(p_session uuid,p_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
DECLARE
 rr public.sports_ath_rounds%ROWTYPE;
 ss public.sports_schedule_sessions%ROWTYPE;
 p public.sports_ath_people%ROWTYPE;
 entry jsonb; pid uuid; h integer; l integer;
 slot text; slots text[]:=ARRAY[]::text[];
 ids uuid[]:=ARRAY[]::uuid[];
 updated_n integer:=0; same_n integer:=0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 400
 THEN RAISE EXCEPTION 'ข้อมูลนำเข้าต้องมี 1–400 แถว'; END IF;
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session;
 IF NOT public.sports_ath_access(rr.event_id,'call') THEN
   RAISE EXCEPTION 'เฉพาะผู้ดูแลหรือเจ้าหน้าที่รายงานตัวที่ได้รับมอบหมาย' USING ERRCODE='42501';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(rr.event_id::text),94723);
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session FOR UPDATE;
 SELECT * INTO STRICT ss FROM public.sports_schedule_sessions WHERE id=p_session FOR SHARE;
 IF rr.kind NOT IN ('track','relay') OR ss.event_id<>rr.event_id
    OR ss.status<>'published' OR rr.state NOT IN ('waiting','open')
 THEN RAISE EXCEPTION 'รายการนี้ไม่พร้อมนำเข้าฮีตหรือช่องวิ่ง'; END IF;
 -- Validate every row first. The function is atomic; any invalid row rolls back all changes.
 FOR entry IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    IF jsonb_typeof(entry) IS DISTINCT FROM 'object' OR
      jsonb_typeof(entry->'person_id') IS DISTINCT FROM 'string' OR
      jsonb_typeof(entry->'heat') IS DISTINCT FROM 'number' OR
      jsonb_typeof(entry->'lane') IS DISTINCT FROM 'number'
    THEN RAISE EXCEPTION 'รูปแบบข้อมูลนำเข้าไม่ถูกต้อง'; END IF;
    pid:=(entry->>'person_id')::uuid;
    IF (entry->>'heat') !~ '^([1-9][0-9]?)$' OR (entry->>'lane') !~ '^([1-9][0-9]?)$'
      THEN RAISE EXCEPTION 'ฮีต/ช่องวิ่งต้องเป็นจำนวนเต็ม 1–99'; END IF;
    h:=(entry->>'heat')::int;l:=(entry->>'lane')::int;
    IF pid=ANY(ids) THEN RAISE EXCEPTION 'พบรายชื่อนักกีฬาซ้ำในไฟล์'; END IF;
    ids:=array_append(ids,pid);
    slot:=h::text||':'||l::text;
    IF slot=ANY(slots) THEN RAISE EXCEPTION 'ฮีต/ช่องวิ่งซ้ำภายในไฟล์'; END IF;
    slots:=array_append(slots,slot);
    SELECT * INTO STRICT p FROM public.sports_ath_people WHERE id=pid AND session_id=p_session FOR UPDATE;
    IF p.attendance<>'pending' OR p.checked_at IS NOT NULL OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL
       OR p.roster IS DISTINCT FROM public.sports_ath_session_roster_v1(p_session,p.entry_id)
    THEN RAISE EXCEPTION 'มีนักกีฬาที่เริ่มตรวจรับแล้วหรือใบสมัครเปลี่ยน กรุณาส่งออกเทมเพลตใหม่'; END IF;
    IF (p.heat IS NOT NULL OR p.lane IS NOT NULL) AND (p.heat IS DISTINCT FROM h OR p.lane IS DISTINCT FROM l)
    THEN RAISE EXCEPTION 'มีฮีต/ช่องวิ่งเดิมที่ต่างจากไฟล์ ระบบไม่เขียนทับ'; END IF;
    IF EXISTS(SELECT 1 FROM public.sports_ath_people q WHERE q.session_id=p_session AND q.id<>pid AND q.heat=h AND q.lane=l)
    THEN RAISE EXCEPTION 'ฮีต % ช่อง % มีผู้อื่นอยู่แล้ว',h,l;END IF;
 END LOOP;
 -- All rows validated; write only previously unassigned rows.
 FOR entry IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    pid:=(entry->>'person_id')::uuid;
    h:=(entry->>'heat')::int;l:=(entry->>'lane')::int;
    UPDATE public.sports_ath_people p
     SET heat=h,lane=l,changed_at=clock_timestamp()
     WHERE p.id=pid AND p.session_id=p_session AND p.heat IS NULL AND p.lane IS NULL;
    IF FOUND THEN updated_n:=updated_n+1; ELSE same_n:=same_n+1; END IF;
 END LOOP;
 IF updated_n>0 THEN
    INSERT INTO public.sports_ath_audit(session_id,actor,action,detail)
       VALUES(p_session,auth.uid(),'import_track_heats',jsonb_build_object('updated',updated_n,'same',same_n));
 END IF;
 RETURN jsonb_build_object('updated',updated_n,'same',same_n);
END $body$;

create or replace function public.sports_cert_issue_internal(p_event uuid,p_kind text)
returns integer language plpgsql security definer set search_path='' as $$
declare v_event public.sports_events%rowtype; v_count int:=0;
begin
 select * into strict v_event from public.sports_events where id=p_event;
 if p_kind='award' and not exists(select 1 from public.sports_certificate_results r where r.event_id=p_event and r.status='published') then
   raise exception 'ยังไม่เผยแพร่ผลอย่างเป็นทางการ'; end if;
 if p_kind='participation' and not exists(select 1 from public.sports_certificate_event_settings s
   where s.event_id=p_event and s.participation_released) then raise exception 'ยังไม่เปิดเกียรติบัตรเข้าร่วม'; end if;
 if p_kind not in ('award','participation') then raise exception 'ประเภทเกียรติบัตรไม่ถูกต้อง'; end if;
 -- Athletes: stable roster-position identity; snapshots cannot be overwritten.
 with eligible as (
  select en.id entry_id,en.school_id,s.name school_name,
   a.full_name recipient_name,
   'athlete:'||coalesce(a.roster_position::text,
     row_number() over(partition by en.id order by a.roster_position nulls last,a.full_name)::text) recipient_key,
   p.rank award_rank
  from public.sports_entries en
  join public.sports_schools s on s.id=en.school_id
  join public.sports_athletes a on a.entry_id=en.id
  left join public.sports_certificate_placements p on p.entry_id=en.id and p.event_id=p_event
  where en.event_id=p_event and en.competition_id=v_event.competition_id and (en.status='approved' OR (public.sports_ath_individual_v1(p_event) AND en.status='submitted'))
    and (p_kind='participation' or p.rank is not null)
    and public.sports_ath_certificate_athlete_v1(p_event,en.id,a.id,p_kind)
 )
 insert into public.sports_certificates_issued(competition_id,event_id,entry_id,school_id,
  recipient_type,recipient_key,recipient_name,school_name,event_name,competition_name,certificate_title,
  award_rank,certificate_kind,signer_name,signer_position)
 select v_event.competition_id,p_event,a.entry_id,a.school_id,'athlete',a.recipient_key,
  a.recipient_name,a.school_name,v_event.sport_name,c.name,coalesce(cfg.title,'เกียรติบัตร'),
  case when p_kind='award' then a.award_rank else null end,p_kind,
  coalesce(cfg.signer_name,''),coalesce(cfg.signer_position,'')
 from eligible a join public.sports_competitions c on c.id=v_event.competition_id
 left join public.sports_certificate_settings cfg on cfg.competition_id=v_event.competition_id
 on conflict(event_id,entry_id,recipient_type,recipient_key,certificate_kind) do nothing;
 get diagnostics v_count = row_count;
 -- Coaching staff of ALL registered/received teams also receive participation
 -- certificates; award-winning teams' staff additionally receive ranked ones.
 -- Deduplicate participation coaches across multiple individual entries from
 -- the same school and event (e.g. a track coach with ten athletes).
 with ranked as (
  select en.id entry_id,en.school_id,s.name school_name,p.rank award_rank,
    coalesce(nullif(st.coaches,'[]'::jsonb),
      case when nullif(btrim(coalesce(en.coach_name,'')),'') is not null
        then jsonb_build_array(jsonb_build_object('name',en.coach_name)) else '[]'::jsonb end) staff
  from public.sports_entries en
  join public.sports_schools s on s.id=en.school_id
  left join public.sports_certificate_placements p on p.entry_id=en.id and p.event_id=p_event
  left join public.sports_roster_staff st on st.entry_id=en.id
  where en.event_id=p_event and en.competition_id=v_event.competition_id and (en.status='approved' OR (public.sports_ath_individual_v1(p_event) AND en.status='submitted'))
    and (p_kind='participation' or p.rank is not null)
 ),expanded as (
  select en.*,staff.pos,btrim(coalesce(staff.person->>'name','')) coach_name,
    row_number() over(partition by en.school_id,lower(btrim(coalesce(staff.person->>'name','')))
                     order by en.entry_id,staff.pos) coach_repeat
  from ranked en cross join lateral jsonb_array_elements(en.staff) with ordinality staff(person,pos)
 )
 insert into public.sports_certificates_issued(competition_id,event_id,entry_id,school_id,
   recipient_type,recipient_key,recipient_name,school_name,event_name,competition_name,certificate_title,
   award_rank,certificate_kind,signer_name,signer_position)
 select v_event.competition_id,p_event,en.entry_id,en.school_id,'coach',
   'coach:'||en.pos::text,en.coach_name,en.school_name,v_event.sport_name,c.name,
   coalesce(cfg.title,'เกียรติบัตร'),case when p_kind='award' then en.award_rank else null end,p_kind,
   coalesce(cfg.signer_name,''),coalesce(cfg.signer_position,'')
 from expanded en join public.sports_competitions c on c.id=v_event.competition_id
 left join public.sports_certificate_settings cfg on cfg.competition_id=v_event.competition_id
 where en.coach_name<>'' and (p_kind='award' or en.coach_repeat=1)
 on conflict(event_id,entry_id,recipient_type,recipient_key,certificate_kind) do nothing;
 return v_count;
end; $$;

create or replace function public.sports_cert_submit(p_event uuid,p_awards jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_event public.sports_events%rowtype;
 v_expected int;
 v_num int;
 v_status text;
 v_box jsonb;
begin
 if not public.sports_cert_can_record(p_event) then
   raise exception 'ไม่มีสิทธิ์ประกาศผลรายการนี้' using errcode='42501';
 end if;
 select * into strict v_event from public.sports_events where id=p_event for share;
 if public.sports_ath_managed(p_event) then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
   v_box:=public.sports_ath_awards(p_event);
   if v_box->>'status'<>'ready' or p_awards is null or not (p_awards @> (v_box->'placements') and (v_box->'placements') @> p_awards) then raise exception 'อันดับกรีฑาต้องตรงกับผลรอบชิงที่ยืนยันแล้ว';end if;
 end if;
 if public.sports_is_boxing(p_event) then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
   v_box:=public.sports_boxing_awards(p_event);
   if v_box->>'status'<>'ready' then raise exception 'ยังไม่พร้อมประกาศผลมวยหรือกติการางวัลยังไม่ได้รับการยืนยัน';end if;
   v_expected:=jsonb_array_length(v_box->'placements');
   if p_awards is null or jsonb_typeof(p_awards)<>'array' or jsonb_array_length(p_awards)<>v_expected or not (p_awards @> (v_box->'placements') and (v_box->'placements') @> p_awards) then raise exception 'อันดับมวยต้องตรงกับผลที่ยืนยัน';end if;
 else
 v_expected:=case when (v_event.event_type='athletics' or (public.sports_is_basketball(v_event.id) and v_event.event_code<>'GS3-BB-UM')) then 3 else 4 end;
 if p_awards is null or jsonb_typeof(p_awards)<>'array' or jsonb_array_length(p_awards)<>v_expected then
   raise exception 'จำนวนอันดับไม่ครบตามประเภทการแข่งขัน';
 end if;
 if exists(
   select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid)
   where x.rank is null or x.slot is null or x.entry_id is null
      or x.rank not between 1 and 3 or x.slot not between 1 and 2
      or (x.rank<>3 and x.slot<>1)
      or ((v_event.event_type='athletics' or (public.sports_is_basketball(v_event.id) and v_event.event_code<>'GS3-BB-UM')) and x.slot<>1)
 ) then raise exception 'ข้อมูลอันดับไม่ถูกต้อง'; end if;
 if (select count(distinct (x.rank,x.slot)) from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid)) <> v_expected
   or (select count(distinct x.entry_id) from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid)) <> v_expected
   or not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=1 and slot=1)
   or not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=2 and slot=1)
   or not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=3 and slot=1)
   or (v_expected=4 and not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=3 and slot=2))
 then raise exception 'อันดับซ้ำหรือผู้ได้รับรางวัลซ้ำ กรุณาตรวจสอบ'; end if;

 end if;

 -- Registration is considered received when the school submits it. The existing
 -- auto-receive trigger normalizes new sports_entries to status='approved'.
 select count(*) into v_num from public.sports_entries en
 where en.event_id=p_event and en.competition_id=v_event.competition_id
   and (en.status='approved' OR (public.sports_ath_individual_v1(p_event) AND en.status='submitted'))
   and en.id in (select x.entry_id from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid));
 if v_num<>v_expected then
   raise exception 'ต้องเลือกใบสมัครที่โรงเรียนส่งข้อมูลแล้วจากรายการนี้เท่านั้น';
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 if public.sports_is_volleyball(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and volleyball_reviewed)<>public.sports_volleyball_expected(p_event) then raise exception 'วอลเลย์บอลยังแข่งขันไม่ครบหรือโปรแกรมยังไม่ได้ยืนยัน'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงวอลเลย์บอล'; end if;
 end if;
 if public.sports_is_petanque(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and not petanque_bye and status='completed' and petanque_reviewed)<>public.sports_petanque_expected(p_event) then raise exception 'เปตองยังแข่งขันไม่ครบ'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงเปตอง'; end if;
 end if;
 if public.sports_is_tabletennis(p_event) then
  if (select count(distinct en.school_id) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id)<>4 then raise exception 'อันดับเทเบิลเทนนิสต้องเป็นผู้เข้าแข่งขัน 4 รายที่แตกต่างกันตามสาย'; end if;
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and tt_reviewed)<>public.sports_tt_expected(p_event) then raise exception 'เทเบิลเทนนิสยังแข่งขันไม่ครบ'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงเทเบิลเทนนิส'; end if;
 end if;
 if public.sports_is_takraw(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and takraw_reviewed)<>public.sports_takraw_expected(p_event) then raise exception 'เซปักตะกร้อยังแข่งขันไม่ครบหรือโปรแกรมยังไม่ได้ยืนยัน'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงเซปักตะกร้อ'; end if;
 end if;
 if public.sports_is_basketball(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and basketball_reviewed)<>(case v_event.event_code when 'GS3-BB-15M' then 7 when 'GS3-BB-UM' then 25 else 11 end) then raise exception 'บาสเกตบอลยังแข่งขันไม่ครบหรือโปรแกรมยังไม่ได้ยืนยัน'; end if;
  if not exists(select 1 from public.sports_football_matches m join jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) on x.rank=1 join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where m.event_id=p_event and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or not exists(select 1 from public.sports_football_matches m join jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) on x.rank=2 join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where m.event_id=p_event and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) then raise exception 'อันดับ 1–2 ไม่ตรงกับผลรอบชิง'; end if;
  if v_event.event_code='GS3-BB-UM' and (select count(*) from public.sports_football_matches m join jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) on x.rank=3 join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where m.event_id=p_event and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end)<>2 then raise exception 'อันดับ 3 ร่วมต้องตรงกับผู้แพ้รอบรอง'; end if;
  if v_event.event_code<>'GS3-BB-UM' and exists(
    with points as (select t.school_name,2*(select count(*) from public.sports_football_matches m where m.event_id=p_event and m.stage='group' and m.status='completed' and t.school_name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) points from public.sports_football_group_teams t where t.event_id=p_event),
    picked as (select x.rank,sc.name from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id)
    select 1 from points other where other.school_name not in(select name from picked where rank in (1,2)) and other.points>coalesce((select points.points from points join picked on picked.name=points.school_name and picked.rank=3),-1)
  ) then raise exception 'อันดับ 3 ต้องมาจากทีมที่มีคะแนนสะสมสูงสุดในทีมที่ไม่ได้ชิงอันดับ 1–2'; end if;
 end if;
 select status into v_status from public.sports_certificate_results where event_id=p_event for update;
 if v_status='published' then
   raise exception 'รายการนี้ประกาศผลแล้ว หากต้องแก้ไขให้ใช้กระบวนการยกเลิก/ออกเกียรติบัตรฉบับใหม่';
 end if;
 if v_status is not null and v_status not in ('submitted','rejected','approved') then
   raise exception 'ไม่สามารถประกาศผลจากสถานะปัจจุบันได้';
 end if;

 -- Publish immediately in the same transaction as the placements.
 insert into public.sports_certificate_results(
   event_id,competition_id,status,rejection_reason,submitted_by,submitted_at,
   approved_by,approved_at,published_at,updated_at
 ) values(p_event,v_event.competition_id,'published','',auth.uid(),now(),null,null,now(),now())
 on conflict(event_id) do update set
   status='published',rejection_reason='',submitted_by=auth.uid(),submitted_at=now(),
   approved_by=null,approved_at=null,published_at=now(),updated_at=now();

 delete from public.sports_certificate_placements where event_id=p_event;
 insert into public.sports_certificate_placements(event_id,competition_id,entry_id,rank,slot)
 select p_event,v_event.competition_id,x.entry_id,x.rank,x.slot
 from jsonb_to_recordset(p_awards) x(rank smallint,slot smallint,entry_id uuid);

 -- Sync the central individual/athletics results shown on the public results page.
 -- Clear only the previous rank, retaining any previously recorded performance data.
 update public.sports_event_results set rank=null where event_id=p_event;
 insert into public.sports_event_results(event_id,entry_id,school_id,entry_name,rank,recorded_at)
 select p_event,en.id,en.school_id,en.entry_name,p.rank,now()
 from public.sports_certificate_placements p
 join public.sports_entries en on en.id=p.entry_id
 where p.event_id=p_event
 on conflict(event_id,entry_id) do update set
   school_id=excluded.school_id,
   entry_name=excluded.entry_name,
   rank=excluded.rank,
   recorded_at=now();

 if public.sports_ath_managed(p_event) then
  insert into public.sports_event_results(event_id,entry_id,school_id,entry_name,rank,performance_value,performance_unit,result_text,recorded_at)
  select p_event,en.id,en.school_id,case when r.kind<>'relay' then p.roster->0->>'name' else en.entry_name end,pl.rank,p.mark,case when r.kind='field' then 'เมตร' else 'วินาที' end,p.result_status,now()
  from public.sports_ath_rounds r join public.sports_ath_people p on p.session_id=r.session_id join public.sports_entries en on en.id=p.entry_id left join public.sports_certificate_placements pl on pl.event_id=p_event and pl.entry_id=p.entry_id where r.event_id=p_event and r.phase='final' and r.state='finished'
  on conflict(event_id,entry_id) do update set entry_name=excluded.entry_name,rank=excluded.rank,performance_value=excluded.performance_value,performance_unit=excluded.performance_unit,result_text=excluded.result_text,recorded_at=excluded.recorded_at;
 end if;
 -- Replace the medal rows for this event from the committee's submitted placements.
 delete from public.sports_medals where event_id=p_event;
 insert into public.sports_medals(competition_id,event_id,school_id,medal_type)
 select v_event.competition_id,p_event,en.school_id,
   case p.rank when 1 then 'gold' when 2 then 'silver' else 'bronze' end
 from public.sports_certificate_placements p
 join public.sports_entries en on en.id=p.entry_id
 where p.event_id=p_event
 on conflict do nothing;

 -- Awards become available to each school's certificate-print page immediately.
 perform public.sports_cert_issue_internal(p_event,'award');
 if not coalesce((public.sports_award_receipt(p_event)->>'consistent')::boolean,false) then
   raise exception 'ผลอันดับ เหรียญ หรือเกียรติบัตรไม่ครบ ระบบยกเลิกการบันทึกทั้งหมด กรุณาตรวจใบสมัครและติดต่อผู้ดูแล';
 end if;
 return jsonb_build_object('status','published','count',v_expected,'published_at',now());
end; $$;

create or replace function public.sports_cert_event_entries(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
 if not public.sports_award_can_inspect(p_event) then raise exception 'ไม่มีสิทธิ์ดูรายชื่อทีมเพื่อส่งผล' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',en.id,'school_name',s.name,
   'entry_name',coalesce((SELECT p.roster->0->>'name' FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id WHERE r.event_id=p_event AND r.phase='final' AND r.kind<>'relay' AND p.entry_id=en.id AND r.state='finished' LIMIT 1),en.entry_name),'athlete_count',(
     select count(*) from public.sports_athletes a where a.entry_id=en.id
   )) order by s.name,en.entry_name),'[]'::jsonb) into v_result
 from public.sports_entries en join public.sports_schools s on s.id=en.school_id
 where en.event_id=p_event and (en.status='approved' OR (public.sports_ath_individual_v1(p_event) AND en.status='submitted'));
 return v_result;
end; $$;
NOTIFY pgrst,'reload schema';
COMMIT;
