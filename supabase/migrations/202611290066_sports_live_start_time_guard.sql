-- LIVE ONLY: guard the existing RPC; preserve grants, authorization, fixture locks,
-- scores and official results. No table data changes during installation.
BEGIN;
SET LOCAL lock_timeout = '3s';
DO $patch$
DECLARE
  target regprocedure := to_regprocedure('public.sports_live_action_v1(text,uuid,text,integer,integer,timestamptz,timestamptz)');
  definition text;
  old_start text := $old$   IF f.day IS DISTINCT FROM (clock_timestamp() AT TIME ZONE 'Asia/Bangkok')::date THEN RAISE EXCEPTION 'เริ่ม LIVE ได้เฉพาะคู่ที่กำหนดแข่งขันวันนี้ หากเลื่อนวันให้แก้โปรแกรมก่อน'; END IF;
   IF v_previous.state='live' THEN RAISE EXCEPTION 'คู่นี้กำลังแข่งขันแล้ว'; END IF;
   v_state:='live'; v_a:=v_previous.score_a; v_b:=v_previous.score_b;$old$;
  new_start text := $new$   -- live_start_time_guard_v4
   IF f.day IS DISTINCT FROM (clock_timestamp() AT TIME ZONE 'Asia/Bangkok')::date THEN RAISE EXCEPTION 'เริ่ม LIVE ได้เฉพาะคู่ที่กำหนดแข่งขันวันนี้ หากเลื่อนวันให้แก้โปรแกรมก่อน'; END IF;
   IF f.start_time IS NULL OR clock_timestamp() < ((f.day+f.start_time) AT TIME ZONE 'Asia/Bangkok') THEN RAISE EXCEPTION 'ยังไม่ถึงเวลาแข่งขัน หรือยังไม่ได้กำหนดเวลา'; END IF;
   IF v_previous.changed_at < ((f.day+f.start_time) AT TIME ZONE 'Asia/Bangkok') THEN
     -- An old premature LIVE is not a valid start. Only explicit start after
     -- the scheduled time replaces its provisional scores. No official writes.
     v_previous.state:=NULL; v_previous.score_a:=NULL; v_previous.score_b:=NULL;
   END IF;
   IF v_previous.state='live' THEN RAISE EXCEPTION 'คู่นี้กำลังแข่งขันแล้ว'; END IF;
   v_state:='live'; v_a:=v_previous.score_a; v_b:=v_previous.score_b;$new$;
  old_score text := $old$ ELSIF p_action='score' THEN
   IF v_previous.state IS DISTINCT FROM 'live'$old$;
  new_score text := $new$ ELSIF p_action='score' THEN
   -- live_score_time_guard_v4
   IF f.day IS NULL OR f.start_time IS NULL OR clock_timestamp() < ((f.day+f.start_time) AT TIME ZONE 'Asia/Bangkok') OR v_previous.changed_at IS NULL OR v_previous.changed_at < ((f.day+f.start_time) AT TIME ZONE 'Asia/Bangkok') THEN RAISE EXCEPTION 'ยังไม่ถึงเวลาแข่งขัน หรือกรุณาเริ่ม LIVE ใหม่'; END IF;
   IF v_previous.state IS DISTINCT FROM 'live'$new$;
BEGIN
  IF target IS NULL THEN RAISE EXCEPTION 'ไม่พบ RPC เดิม SQL 059'; END IF;
  SELECT pg_get_functiondef(target) INTO definition;
  IF position(new_start in definition)>0 AND position(new_score in definition)>0 THEN
    RAISE NOTICE 'Already installed'; RETURN;
  END IF;
  IF position(old_start in definition)=0 OR position(old_score in definition)=0 OR
    (length(definition)-length(replace(definition,old_start,'')))/length(old_start)<>1 OR
    (length(definition)-length(replace(definition,old_score,'')))/length(old_score)<>1 THEN
    RAISE EXCEPTION 'RPC ไม่ตรง SQL 059 ที่ตรวจสอบไว้ — หยุดโดยไม่แก้ไข';
  END IF;
  IF position('sports_live_can_manage_v1' in definition)=0 OR position('p_expected' in definition)=0 OR position('pg_advisory_xact_lock' in definition)=0 THEN
    RAISE EXCEPTION 'ไม่พบเงื่อนไขความปลอดภัยเดิม — หยุด';
  END IF;
  EXECUTE replace(replace(definition,old_start,new_start),old_score,new_score);
END;
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT CASE WHEN position('live_start_time_guard_v4' in pg_get_functiondef('public.sports_live_action_v1(text,uuid,text,integer,integer,timestamptz,timestamptz)'::regprocedure))>0 AND position('live_score_time_guard_v4' in pg_get_functiondef('public.sports_live_action_v1(text,uuid,text,integer,integer,timestamptz,timestamptz)'::regprocedure))>0 THEN 'READY' ELSE 'CHECK' END AS live_time_guard;
