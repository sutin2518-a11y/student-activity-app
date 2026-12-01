-- v33.57.8.1 optional track/relay heat-lane import from a teacher's exported worksheet.
-- NO auto allocation. No match/result edits. Testing on Staging and backup required.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $preflight$
BEGIN
 IF to_regclass('public.sports_ath_people') IS NULL OR
    to_regclass('public.sports_ath_rounds') IS NULL OR
    to_regclass('public.sports_schedule_sessions') IS NULL OR
    to_regprocedure('public.sports_ath_access(uuid,text)') IS NULL OR
    to_regprocedure('public.sports_ath_roster(uuid)') IS NULL
 THEN RAISE EXCEPTION 'STOP: install SQL 047 and 080 first'; END IF;
END $preflight$;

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
       OR p.roster IS DISTINCT FROM public.sports_ath_roster(p.entry_id)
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
REVOKE ALL ON FUNCTION public.sports_ath_import_lanes_v1(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_import_lanes_v1(uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
