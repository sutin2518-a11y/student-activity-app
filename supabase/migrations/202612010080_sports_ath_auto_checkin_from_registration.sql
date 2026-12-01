-- v33.57.7 — athletics check-in directly from school submitted entries.
-- NO approval step and NO results/match modifications.
-- REVIEW ON STAGING FIRST. This migration aborts if legacy registration gates differ.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $verify$
BEGIN
 IF to_regprocedure('public.sports_ath_private(uuid)') IS NULL OR
    to_regprocedure('public.sports_ath_roster(uuid)') IS NULL OR
    to_regprocedure('public.sports_ath_access(uuid,text)') IS NULL OR
    to_regprocedure('public.sports_ath_lock_roster()') IS NULL OR
    to_regclass('public.sports_ath_people') IS NULL OR
    to_regclass('public.sports_ath_rounds') IS NULL OR
    to_regclass('public.sports_schedule_sessions') IS NULL
 THEN RAISE EXCEPTION 'STOP: SQL 047 athletics prerequisites missing'; END IF;
END $verify$;

-- Allow submitted school registration to be considered received, not needing admin approval.
-- Preserve roster JSON shape and snapshot comparison for existing rows.
DO $patch_roster$
DECLARE src text; needle text := 'en.status=''approved''';
BEGIN
 SELECT pg_get_functiondef('public.sports_ath_roster(uuid)'::regprocedure) INTO src;
 IF position('en.status IN (''approved'',''submitted'')' in src)>0 THEN RETURN; END IF;
 IF length(src)-length(replace(src,needle,'')) <> length(needle) THEN
    RAISE EXCEPTION 'STOP: existing sports_ath_roster differs; no changes applied'; END IF;
 EXECUTE replace(src,needle,'en.status IN (''approved'',''submitted'')');
END $patch_roster$;

-- Remove ONLY the obsolete roster-ready rejection from the current multi-event and relay
-- registration RPCs, if those RPCs are installed. Everything else remains intact.
DO $patch_late_registration$
DECLARE src text; needle text; proc regprocedure;
BEGIN
 proc := to_regprocedure('public.sports_ath_school_register_many_v1(uuid,jsonb,uuid[],jsonb)');
 IF proc IS NOT NULL THEN
    needle := $gate$IF EXISTS (SELECT 1 FROM public.sports_ath_rounds r
               WHERE r.event_id=v_event_id AND r.roster_ready) THEN
       RAISE EXCEPTION '% จัดบัญชีรายตัวเข้าสู่สนามแล้ว ไม่สามารถเพิ่มใบสมัครได้',v_event.sport_name;
    END IF;$gate$;
    src:=pg_get_functiondef(proc);
    IF length(src)-length(replace(src,needle,'')) = length(needle) THEN
      EXECUTE replace(src,needle,'');
    ELSIF position('จัดบัญชีรายตัวเข้าสู่สนามแล้ว ไม่สามารถเพิ่มใบสมัครได้' IN src)>0 THEN
      RAISE EXCEPTION 'STOP: SQL 076 function changed; do not modify blindly';
    END IF;
 END IF;
 proc := to_regprocedure('public.sports_ath_register_relay_shared_v1(uuid,uuid,jsonb,jsonb)');
 IF proc IS NOT NULL THEN
    needle := $gate$IF EXISTS (SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.roster_ready)
  THEN RAISE EXCEPTION 'รายการนี้จัดบัญชีเข้าสนามแล้ว กรุณาติดต่อผู้จัด'; END IF;$gate$;
    src:=pg_get_functiondef(proc);
    IF length(src)-length(replace(src,needle,'')) = length(needle) THEN
      EXECUTE replace(src,needle,'');
    ELSIF position('รายการนี้จัดบัญชีเข้าสนามแล้ว กรุณาติดต่อผู้จัด' IN src)>0 THEN
      RAISE EXCEPTION 'STOP: SQL 079 function changed; do not modify blindly';
    END IF;
 END IF;
END $patch_late_registration$;

-- Append-only registrations are allowed, even if other athletes are checked.
-- Existing entries that already have a call-room person are frozen as before.
DO $verify_lock$
DECLARE src text;
BEGIN
 src:=pg_get_functiondef('public.sports_ath_lock_roster()'::regprocedure);
 IF position('sports_ath_people' in src)>0 AND position('ใบสมัครที่เข้าสู่จุดรายงานตัวแล้ว' in src)>0 THEN RETURN; END IF;
 IF position('sports_ath_rounds' in src)=0 OR position('roster_ready' in src)=0 OR position('94723' in src)=0 THEN
    RAISE EXCEPTION 'STOP: registration lock differs from SQL 047; do not replace';
 END IF;
END $verify_lock$;
CREATE OR REPLACE FUNCTION public.sports_ath_lock_roster()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $lock$
DECLARE ev uuid; oldev uuid; v_entry uuid; v_old_entry uuid;
BEGIN
 IF TG_TABLE_NAME='sports_entries' THEN
   IF TG_OP<>'DELETE' THEN ev:=NEW.event_id; v_entry:=NEW.id; END IF;
   IF TG_OP<>'INSERT' THEN oldev:=OLD.event_id;v_old_entry:=OLD.id; END IF;
 ELSE
   IF TG_OP<>'DELETE' THEN SELECT event_id INTO ev FROM public.sports_entries WHERE id=NEW.entry_id;v_entry:=NEW.entry_id; END IF;
   IF TG_OP<>'INSERT' THEN SELECT event_id INTO oldev FROM public.sports_entries WHERE id=OLD.entry_id;v_old_entry:=OLD.entry_id; END IF;
 END IF;
 IF ev IS NOT NULL AND public.sports_ath_managed(ev) THEN
   PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(ev::text),94723);
 END IF;
 IF oldev IS DISTINCT FROM ev AND oldev IS NOT NULL AND public.sports_ath_managed(oldev) THEN
   PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(oldev::text),94723);
 END IF;
 -- Freeze only materialized entrants that officials have begun processing.
 -- A waiting, unchecked roster can still be edited by the school's normal RPC
 -- (subject to existing school/date/eligibility checks), and safely refreshed on sync.
 IF TG_OP<>'INSERT' AND v_old_entry IS NOT NULL AND EXISTS(
   SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds rr ON rr.session_id=p.session_id
   WHERE p.entry_id=v_old_entry
     AND (rr.state<>'waiting' OR p.attendance<>'pending' OR p.checked_at IS NOT NULL
       OR p.heat IS NOT NULL OR p.lane IS NOT NULL OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL)
 ) THEN RAISE EXCEPTION 'ใบสมัครที่เข้าสู่จุดรายงานตัวและเริ่มตรวจแล้วแก้ไขไม่ได้'; END IF;
 IF TG_TABLE_NAME='sports_athletes' AND TG_OP='INSERT' AND EXISTS(
   SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds rr ON rr.session_id=p.session_id
   WHERE p.entry_id=v_entry
     AND (rr.state<>'waiting' OR p.attendance<>'pending' OR p.checked_at IS NOT NULL
       OR p.heat IS NOT NULL OR p.lane IS NOT NULL OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL)
 ) THEN RAISE EXCEPTION 'ใบสมัครที่เข้าสู่จุดรายงานตัวและเริ่มตรวจแล้วเพิ่มนักกีฬาไม่ได้'; END IF;
 -- Prevent moving a prepared entry between events.
 IF TG_TABLE_NAME='sports_entries' AND TG_OP='UPDATE'
   AND oldev IS DISTINCT FROM ev
   AND EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id IN (oldev,ev) AND r.roster_ready)
 THEN RAISE EXCEPTION 'ไม่อนุญาตย้ายใบสมัครหลังเริ่มกระบวนรายงานตัว'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $lock$;
REVOKE ALL ON FUNCTION public.sports_ath_lock_roster() FROM PUBLIC,anon,authenticated;

-- Caller is a competition admin or an assigned call/field referee.
-- A refresh inserts only newly received entries, never updates check-in or scores.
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
   UPDATE public.sports_ath_people p SET roster=public.sports_ath_roster(p.entry_id),changed_at=clock_timestamp()
   FROM public.sports_entries e
   WHERE p.session_id=p_session AND p.entry_id=e.id AND e.event_id=rr.event_id
     AND e.status IN ('approved','submitted')
     AND p.attendance='pending' AND p.checked_at IS NULL
     AND p.heat IS NULL AND p.lane IS NULL AND p.received_at IS NULL AND p.result_status IS NULL
     AND jsonb_array_length(public.sports_ath_roster(p.entry_id))=(CASE WHEN rr.kind='relay' THEN 4 ELSE 1 END)
     AND p.roster IS DISTINCT FROM public.sports_ath_roster(p.entry_id);
 END IF;
 FOR en IN SELECT e.id FROM public.sports_entries e
 WHERE e.event_id=rr.event_id AND e.competition_id=ss.competition_id
 AND e.status IN ('approved','submitted')
 AND (rr.phase='qualifying' OR NOT EXISTS(
    SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying'
 ) OR EXISTS(
    SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
    WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=e.id AND p.qualified
      AND p.roster=public.sports_ath_roster(e.id)
 )) LOOP
    IF EXISTS(SELECT 1 FROM public.sports_ath_people p WHERE p.session_id=p_session AND p.entry_id=en.id) THEN CONTINUE;END IF;
    snap:=public.sports_ath_roster(en.id);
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
REVOKE ALL ON FUNCTION public.sports_ath_sync_registered_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_sync_registered_v1(uuid) TO authenticated;

-- Safe counters for authorized referees/admins (not the public or other schools).
CREATE OR REPLACE FUNCTION public.sports_ath_registered_counts_v1(p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $counts$
DECLARE rr public.sports_ath_rounds%ROWTYPE; v_registered int; v_eligible int; v_assigned int; v_present int;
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
      AND p.roster=public.sports_ath_roster(e.id)
 ));
 RETURN jsonb_build_object('registered',v_registered,'eligible',v_eligible,'assigned',v_assigned,
    'present',v_present,'not_synced',greatest(0,v_eligible-v_assigned),'phase',rr.phase,'state',rr.state);
END $counts$;
REVOKE ALL ON FUNCTION public.sports_ath_registered_counts_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_registered_counts_v1(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
