-- v33.59.4g | CKW parade registration open/close controls
-- Test first with ROLLBACK. No existing registration rows or quotas are changed.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
SELECT pg_catalog.pg_advisory_xact_lock(2569,174089);
DO $guard$
BEGIN
 IF to_regclass('public.ckw_parade_slots_2569') IS NULL
 OR to_regclass('public.ckw_parade_registrations_2569') IS NULL
 OR to_regprocedure('public.ckw_parade_actor_2569()') IS NULL
 OR to_regprocedure('public.ckw_parade_status_2569()') IS NULL
 OR to_regprocedure('public.ckw_parade_register_2569(text,text,boolean)') IS NULL THEN
  RAISE EXCEPTION 'STOP: missing existing parade schema or RPC';
 END IF;
 IF (SELECT count(*) FROM public.ckw_parade_slots_2569) <> 10
 OR (SELECT count(*) FROM public.ckw_parade_slots_2569 WHERE slot IN ('national','games','national_ribbon','royal_ribbon','school','motto','athlete_m','athlete_f','school_flag','other_help')) <> 10 THEN
  RAISE EXCEPTION 'STOP: unexpected parade slots; review current schema';
 END IF;
END;
$guard$;
ALTER TABLE public.ckw_parade_slots_2569 ADD COLUMN IF NOT EXISTS registration_open boolean NOT NULL DEFAULT true;
ALTER TABLE public.ckw_parade_slots_2569 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ckw_parade_slots_2569 FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS public.ckw_parade_registration_control_audit_2569 (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 slot text NOT NULL REFERENCES public.ckw_parade_slots_2569(slot),
 was_open boolean NOT NULL,
 is_open boolean NOT NULL,
 actor uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.ckw_parade_registration_control_audit_2569 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ckw_parade_registration_control_audit_2569 FROM PUBLIC,anon,authenticated;
-- Modify the existing RPC definitions in place rather than overwrite unrelated live changes.
DO $patch$
DECLARE
 status_def text;
 register_def text;
 status_anchor text := $a$'registered',n.total$a$;
 status_replacement text := $a$'registration_open',s.registration_open,'registered',n.total$a$;
 register_anchor text := $a$IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบตำแหน่ง'; END IF;$a$;
 register_guard text := $a$IF q.registration_open IS DISTINCT FROM true THEN RAISE EXCEPTION 'กิจกรรมนี้ปิดรับสมัครแล้ว กรุณาติดต่อผู้ดูแล'; END IF;$a$;
BEGIN
 SELECT pg_get_functiondef('public.ckw_parade_status_2569()'::regprocedure) INTO status_def;
 SELECT pg_get_functiondef('public.ckw_parade_register_2569(text,text,boolean)'::regprocedure) INTO register_def;
 IF strpos(register_def,'pg_catalog.pg_advisory_xact_lock(2569,174089)')=0 OR strpos(register_def,'SELECT * INTO q FROM public.ckw_parade_slots_2569 WHERE slot=p_slot;')=0 THEN
  RAISE EXCEPTION 'STOP: registration lock or slot lookup changed; review before applying';
 END IF;
 IF strpos(status_def,status_replacement)=0 THEN
  IF strpos(status_def,'registration_open')>0 OR length(status_def)-length(replace(status_def,status_anchor,''))<>length(status_anchor) THEN
   RAISE EXCEPTION 'STOP: status RPC differs from expected; review before applying';
  END IF;
  EXECUTE replace(status_def,status_anchor,status_replacement);
 END IF;
 IF strpos(register_def,register_guard)=0 THEN
  IF strpos(register_def,'registration_open')>0 OR length(register_def)-length(replace(register_def,register_anchor,''))<>length(register_anchor) THEN
   RAISE EXCEPTION 'STOP: registration RPC differs from expected; review before applying';
  END IF;
  EXECUTE replace(register_def,register_anchor,register_anchor||E'\n '||register_guard);
 END IF;
END;
$patch$;
CREATE OR REPLACE FUNCTION public.ckw_parade_set_registration_open_2569(p_slot text,p_open boolean,p_expected_open boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a jsonb; old_open boolean;
BEGIN
 a:=public.ckw_parade_actor_2569();
 IF a->>'role' IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'เฉพาะผู้ดูแลระบบเท่านั้น' USING ERRCODE='42501'; END IF;
 IF p_slot IS NULL OR p_open IS NULL OR p_expected_open IS NULL THEN RAISE EXCEPTION 'ข้อมูลสถานะไม่ครบถ้วน'; END IF;
 -- Share the existing registration/cancellation transaction lock.
 PERFORM pg_catalog.pg_advisory_xact_lock(2569,174089);
 SELECT s.registration_open INTO old_open FROM public.ckw_parade_slots_2569 s WHERE s.slot=p_slot FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบกิจกรรม'; END IF;
 IF old_open IS DISTINCT FROM p_expected_open THEN RAISE EXCEPTION 'สถานะถูกเปลี่ยนจากเครื่องอื่น กรุณาโหลดล่าสุดแล้วลองใหม่'; END IF;
 IF old_open IS DISTINCT FROM p_open THEN
  UPDATE public.ckw_parade_slots_2569 SET registration_open=p_open WHERE slot=p_slot;
  INSERT INTO public.ckw_parade_registration_control_audit_2569(slot,was_open,is_open,actor) VALUES(p_slot,old_open,p_open,auth.uid());
 END IF;
 RETURN jsonb_build_object('success',true,'slot',p_slot,'registration_open',p_open);
END;
$fn$;
REVOKE ALL ON FUNCTION public.ckw_parade_status_2569(),public.ckw_parade_register_2569(text,text,boolean),public.ckw_parade_set_registration_open_2569(text,boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ckw_parade_status_2569(),public.ckw_parade_register_2569(text,text,boolean),public.ckw_parade_set_registration_open_2569(text,boolean,boolean) TO authenticated;
DO $verify$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ckw_parade_slots_2569' AND column_name='registration_open' AND data_type='boolean' AND is_nullable='NO')
 OR strpos(pg_get_functiondef('public.ckw_parade_status_2569()'::regprocedure),'''registration_open'',s.registration_open')=0
 OR strpos(pg_get_functiondef('public.ckw_parade_register_2569(text,text,boolean)'::regprocedure),'IF q.registration_open IS DISTINCT FROM true THEN')=0
 OR has_function_privilege('anon','public.ckw_parade_set_registration_open_2569(text,boolean,boolean)','EXECUTE') THEN
  RAISE EXCEPTION 'STOP: verification of parade controls failed';
 END IF;
END;
$verify$;
NOTIFY pgrst,'reload schema';
SELECT s.slot,s.label,s.gender,s.quota,s.registration_open,
 (SELECT count(*) FROM public.ckw_parade_registrations_2569 r WHERE r.slot=s.slot AND r.active) AS registered,
 'CONTROL_READY' AS outcome
FROM public.ckw_parade_slots_2569 s ORDER BY s.display_order;
ROLLBACK;
