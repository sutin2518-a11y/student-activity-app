-- v33.57.10.1: cancel unused call room, preserve official track/relay/field plans.
-- No data update during installation. Requires v33.57.9 / migration 083.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $verify$
DECLARE proc regprocedure; actual text; import_proc regprocedure; import_actual text;
BEGIN
 proc:=to_regprocedure('public.sports_ath_action(uuid,text,jsonb,timestamptz)');
 IF proc IS NULL OR to_regclass('public.sports_ath_field_attempts_v1') IS NULL OR to_regprocedure('public.sports_ath_session_roster_v1(uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'STOP: install migrations 081-083 first'; END IF;
 SELECT md5(replace(prosrc,chr(13),'')) INTO actual FROM pg_catalog.pg_proc WHERE oid=proc;
 IF actual NOT IN ('32802f66b4c8fb625b280f01f53cb011','2518810fca90d3cbbb5c88fa3ec10a5a') THEN RAISE EXCEPTION 'STOP: sports_ath_action differs from v33.57.9/v33.57.10.1'; END IF;
 import_proc:=to_regprocedure('public.sports_ath_import_lanes_v1(uuid,jsonb)');
 IF import_proc IS NULL THEN RAISE EXCEPTION 'STOP: import RPC missing; install 083 first'; END IF;
 SELECT md5(replace(prosrc,chr(13),'')) INTO import_actual FROM pg_catalog.pg_proc WHERE oid=import_proc;
 IF import_actual NOT IN ('0e9ffaacaa141a469a9990000005e113','ca9829d5050d0248256a7a2d62c9707e') THEN RAISE EXCEPTION 'STOP: import RPC differs from v33.57.9/v33.57.10.1'; END IF;
END $verify$;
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
 elsif p_action='cancel_open' then
  -- Only the competition's main administrator may undo an unused call room.
  IF auth.uid() IS NULL OR adm IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินที่ยกเลิกการเปิดรายงานตัวได้' USING ERRCODE='42501'; END IF;
  IF r.state<>'open' OR public.sports_award_is_published(r.event_id) THEN RAISE EXCEPTION 'ยกเลิกได้เฉพาะรอบที่กำลังเรียกรายงานตัวและยังไม่มีประกาศผล'; END IF;
  IF EXISTS(SELECT 1 FROM public.sports_ath_people a WHERE a.session_id=p_session AND
    (a.attendance<>'pending' OR a.checked_at IS NOT NULL OR a.checked_by IS NOT NULL OR a.received_at IS NOT NULL OR a.received_by IS NOT NULL OR a.result_status IS NOT NULL OR a.mark IS NOT NULL OR a.qualified))
    OR EXISTS(SELECT 1 FROM public.sports_ath_field_attempts_v1 f JOIN public.sports_ath_people a ON a.id=f.person_id WHERE a.session_id=p_session)
  THEN RAISE EXCEPTION 'มีการตรวจรายงานตัวหรือบันทึกผลแล้ว ไม่สามารถย้อนสถานะด้วยปุ่มนี้'; END IF;
  UPDATE public.sports_ath_rounds SET state='waiting' WHERE session_id=p_session;
  p_payload:=jsonb_build_object('from','open','to','waiting','reason','ยกเลิกการเปิดรายงานตัวก่อนตรวจนักกีฬา');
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
   -- All athletics slots are the official teacher's plan, not editable at check-in.
   -- Refuse conflicting stale/old UI values; never clear a slot on absence/pending.
   IF r.kind IN ('track','relay','field') THEN
     IF (p_payload ? 'heat' AND h IS DISTINCT FROM p.heat) OR (p_payload ? 'lane' AND l IS DISTINCT FROM p.lane) THEN
       RAISE EXCEPTION 'ห้ามแก้ฮีต/ลู่วิ่ง หรือกลุ่ม/ลำดับที่จุดรายงานตัว กรุณาใช้แผนของครูกรีฑา';
     END IF;
     h:=p.heat; l:=p.lane;
     IF st='present' AND (h IS NULL OR l IS NULL) THEN RAISE EXCEPTION 'ยังไม่มีฮีต/ลู่วิ่ง หรือกลุ่ม/ลำดับจากครูกรีฑา กรุณานำเข้าแผนก่อนยืนยันรายงานตัว'; END IF;
   END IF;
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
   if st='present' and (h is null or l is null or h<1 or l<1) then raise exception 'กรุณานำเข้าแผนจัดการแข่งขันก่อน';end if;
   update public.sports_ath_people set attendance=st,checked_at=clock_timestamp(),checked_by=auth.uid(),changed_at=clock_timestamp() where id=p.id;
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
REVOKE ALL ON FUNCTION public.sports_ath_action(uuid,text,jsonb,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_action(uuid,text,jsonb,timestamptz) TO authenticated;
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
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(rr.event_id::text),94723);
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session FOR UPDATE;
 SELECT * INTO STRICT ss FROM public.sports_schedule_sessions WHERE id=p_session FOR SHARE;
 IF public.sports_stage3_admin(ss.competition_id) IS DISTINCT FROM true OR NOT public.sports_ath_access(rr.event_id,'read') THEN
   RAISE EXCEPTION 'เฉพาะแม่แอดมินที่นำเข้าแผนของครูกรีฑาได้' USING ERRCODE='42501';
 END IF;
 IF rr.kind NOT IN ('track','relay','field') OR ss.event_id<>rr.event_id
    OR ss.round_name IS DISTINCT FROM (CASE WHEN rr.phase='qualifying' THEN 'คัดเลือก' ELSE 'ชิงชนะเลิศ' END)
    OR NOT rr.roster_ready OR public.sports_award_is_published(rr.event_id)
    OR ss.status<>'published' OR rr.state NOT IN ('waiting','open')
 THEN RAISE EXCEPTION 'รายการนี้ไม่พร้อมนำเข้าแผนจัดการแข่งขัน'; END IF;
 -- Validate every row first. The function is atomic; any invalid row rolls back all changes.
 FOR entry IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    IF jsonb_typeof(entry) IS DISTINCT FROM 'object' OR
      jsonb_typeof(entry->'person_id') IS DISTINCT FROM 'string' OR
      jsonb_typeof(entry->'heat') IS DISTINCT FROM 'number' OR
      jsonb_typeof(entry->'lane') IS DISTINCT FROM 'number'
    THEN RAISE EXCEPTION 'รูปแบบข้อมูลนำเข้าไม่ถูกต้อง'; END IF;
    pid:=(entry->>'person_id')::uuid;
    IF (entry->>'heat') !~ '^([1-9][0-9]?)$' OR (entry->>'lane') !~ '^([1-9][0-9]?)$'
      THEN RAISE EXCEPTION 'ฮีต/ลู่ หรือกลุ่ม/ลำดับต้องเป็นจำนวนเต็ม 1–99'; END IF;
    h:=(entry->>'heat')::int;l:=(entry->>'lane')::int;
    IF pid=ANY(ids) THEN RAISE EXCEPTION 'พบรายชื่อนักกีฬาซ้ำในไฟล์'; END IF;
    ids:=array_append(ids,pid);
    slot:=h::text||':'||l::text;
    IF slot=ANY(slots) THEN RAISE EXCEPTION 'ฮีต/ลู่ หรือกลุ่ม/ลำดับซ้ำภายในไฟล์'; END IF;
    slots:=array_append(slots,slot);
    SELECT * INTO STRICT p FROM public.sports_ath_people WHERE id=pid AND session_id=p_session FOR UPDATE;
    IF p.attendance<>'pending' OR p.checked_at IS NOT NULL OR p.checked_by IS NOT NULL OR p.received_at IS NOT NULL OR p.received_by IS NOT NULL OR p.result_status IS NOT NULL OR p.mark IS NOT NULL OR p.qualified
       OR p.roster IS DISTINCT FROM public.sports_ath_session_roster_v1(p_session,p.entry_id)
    THEN RAISE EXCEPTION 'มีนักกีฬาที่เริ่มตรวจรับแล้วหรือใบสมัครเปลี่ยน กรุณาส่งออกเทมเพลตใหม่'; END IF;
    IF (p.heat IS NOT NULL OR p.lane IS NOT NULL) AND (p.heat IS DISTINCT FROM h OR p.lane IS DISTINCT FROM l)
    THEN RAISE EXCEPTION 'มีแผนเดิมที่ต่างจากไฟล์ ระบบไม่เขียนทับ'; END IF;
    IF EXISTS(SELECT 1 FROM public.sports_ath_people q WHERE q.session_id=p_session AND q.id<>pid AND q.heat=h AND q.lane=l)
    THEN RAISE EXCEPTION 'ฮีต/กลุ่ม % ลู่/ลำดับ % มีผู้อื่นอยู่แล้ว',h,l;END IF;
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
       VALUES(p_session,auth.uid(),'import_official_plan',jsonb_build_object('kind',rr.kind,'updated',updated_n,'same',same_n,'rows',p_rows));
 END IF;
 RETURN jsonb_build_object('updated',updated_n,'same',same_n);
END $body$;
REVOKE ALL ON FUNCTION public.sports_ath_import_lanes_v1(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_import_lanes_v1(uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
