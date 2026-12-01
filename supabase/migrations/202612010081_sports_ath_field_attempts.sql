-- v33.57.8: store field-event measurement attempts without changing existing result/award logic.
-- Run on a TEST database first; review backups of public.sports_ath_people before Production.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $preflight$
BEGIN
  IF to_regprocedure('public.sports_ath_action(uuid,text,jsonb,timestamp with time zone)') IS NULL
    OR to_regprocedure('public.sports_ath_access(uuid,text)') IS NULL
    OR to_regprocedure('public.sports_ath_roster(uuid)') IS NULL
    OR to_regclass('public.sports_ath_people') IS NULL
    OR to_regclass('public.sports_ath_rounds') IS NULL
    OR to_regclass('public.sports_schedule_sessions') IS NULL
  THEN RAISE EXCEPTION 'STOP: athletics SQL 047 dependencies are missing'; END IF;
END $preflight$;

CREATE TABLE IF NOT EXISTS public.sports_ath_field_attempts_v1 (
 person_id uuid NOT NULL REFERENCES public.sports_ath_people(id) ON DELETE RESTRICT,
 attempt_no smallint NOT NULL CHECK(attempt_no BETWEEN 1 AND 6),
 status text NOT NULL CHECK(status IN ('valid','foul','pass')),
 mark numeric(12,3),
 saved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 saved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(person_id,attempt_no),
 CONSTRAINT field_attempt_valid_mark CHECK(
   (status='valid' AND mark IS NOT NULL AND mark>0 AND mark<1000000)
   OR (status IN ('foul','pass') AND mark IS NULL)
 )
);
ALTER TABLE public.sports_ath_field_attempts_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sports_ath_field_attempts_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.sports_ath_read_field_attempts_v1(p_person uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $read$
DECLARE v_event uuid; v_kind text; v_output jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501';END IF;
 SELECT r.event_id,r.kind INTO v_event,v_kind
 FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id WHERE p.id=p_person;
 IF v_event IS NULL OR v_kind<>'field' OR NOT public.sports_ath_access(v_event,'field')
 THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ดูผลกีฬาลาน' USING ERRCODE='42501';END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('no',attempt_no,'status',status,'mark',mark) ORDER BY attempt_no),'[]'::jsonb)
 INTO v_output FROM public.sports_ath_field_attempts_v1 WHERE person_id=p_person;
 RETURN v_output;
END $read$;
REVOKE ALL ON FUNCTION public.sports_ath_read_field_attempts_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_read_field_attempts_v1(uuid) TO authenticated;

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
 IF per.attendance<>'present' OR per.received_at IS NULL OR per.roster<>public.sports_ath_roster(per.entry_id) THEN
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
REVOKE ALL ON FUNCTION public.sports_ath_save_field_attempts_v1(uuid,uuid,jsonb,timestamptz,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_save_field_attempts_v1(uuid,uuid,jsonb,timestamptz,text) TO authenticated;

-- Explain why submitted entries have not been assigned to this round.
-- Read-only RPC; available to authorised officials/admins, not public browsers.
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
    WHEN jsonb_array_length(public.sports_ath_roster(e.id)) <> CASE WHEN rr.kind='relay' THEN 4 ELSE 1 END THEN 'ใบสมัครมีจำนวนสมาชิกไม่ครบ'
    WHEN rr.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state<>'finished') THEN 'รอบคัดเลือกยังไม่เสร็จ'
    WHEN rr.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying')
     AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
       WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=e.id AND p.qualified
        AND p.roster=public.sports_ath_roster(e.id)) THEN 'ยังไม่ได้ยืนยันผ่านรอบคัดเลือก'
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
REVOKE ALL ON FUNCTION public.sports_ath_registration_gaps_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_registration_gaps_v1(uuid) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
