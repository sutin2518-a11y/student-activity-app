-- v33.58.3: additional volunteer role; unlimited, outside the 174 fixed parade positions.
-- Apply after 089 and 090. No registration or student-master rows are edited.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
BEGIN
 IF to_regclass('public.ckw_parade_slots_2569') IS NULL OR to_regprocedure('public.ckw_parade_register_2569(text,text,boolean)') IS NULL OR to_regprocedure('public.ckw_parade_status_2569()') IS NULL OR to_regprocedure('public.ckw_parade_actor_2569()') IS NULL OR to_regprocedure('public.ckw_parade_student_2569(text)') IS NULL THEN
  RAISE EXCEPTION 'STOP: install 089 and 090 first';
 END IF;
 IF position('role_name IS NULL AND code' in pg_get_functiondef(to_regprocedure('public.ckw_parade_actor_2569()')))=0 THEN RAISE EXCEPTION 'STOP: migration 090 prerequisite not verified'; END IF;
END;
$guard$;
SELECT pg_catalog.pg_advisory_xact_lock(2569,174089);
DO $guard$
BEGIN
 IF (SELECT count(*) FROM public.ckw_parade_slots_2569 WHERE slot<>'other_help')<>9 OR (SELECT sum(quota) FROM public.ckw_parade_slots_2569 WHERE slot<>'other_help') IS DISTINCT FROM 174::bigint OR EXISTS(SELECT 1 FROM public.ckw_parade_slots_2569 WHERE slot<>'other_help' AND (quota IS NULL OR display_order=10)) THEN
  RAISE EXCEPTION 'STOP: unexpected existing parade slots or quotas';
 END IF;
 IF EXISTS(SELECT 1 FROM public.ckw_parade_slots_2569 WHERE slot='other_help' AND (label IS DISTINCT FROM 'ช่วยงานขบวนอื่น ๆ' OR quota IS NOT NULL OR rd_required OR gender IS NOT NULL OR display_order<>10)) THEN
  RAISE EXCEPTION 'STOP: existing helper slot differs; review manually';
 END IF;
END;
$guard$;
ALTER TABLE public.ckw_parade_slots_2569 ALTER COLUMN quota DROP NOT NULL;
-- Existing quota>0 CHECK remains. Only the new helper slot may have NULL quota.
ALTER TABLE public.ckw_parade_slots_2569 DROP CONSTRAINT IF EXISTS ckw_parade_helper_quota_2569;
ALTER TABLE public.ckw_parade_slots_2569 ADD CONSTRAINT ckw_parade_helper_quota_2569 CHECK ((slot='other_help' AND quota IS NULL) OR (slot<>'other_help' AND quota IS NOT NULL));
INSERT INTO public.ckw_parade_slots_2569(slot,label,quota,rd_required,gender,display_order)
VALUES ('other_help','ช่วยงานขบวนอื่น ๆ',NULL,false,NULL,10) ON CONFLICT(slot) DO NOTHING;
CREATE OR REPLACE FUNCTION public.ckw_parade_status_2569() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a jsonb; result jsonb;
BEGIN
 a:=public.ckw_parade_actor_2569();
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.slot,'label',s.label,'quota',s.quota,'rd',s.rd_required,'gender',s.gender,'registered',n.total,'remaining',CASE WHEN s.quota IS NULL THEN NULL ELSE greatest(s.quota-n.total,0) END) ORDER BY s.display_order),'[]'::jsonb) INTO result FROM public.ckw_parade_slots_2569 s CROSS JOIN LATERAL (SELECT count(*)::int total FROM public.ckw_parade_registrations_2569 r WHERE r.slot=s.slot AND r.active) n;
 RETURN jsonb_build_object('actor',a,'slots',result);
END;
$fn$;
CREATE OR REPLACE FUNCTION public.ckw_parade_register_2569(p_code text,p_slot text,p_rd boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE s jsonb; q public.ckw_parade_slots_2569%ROWTYPE; n integer;
BEGIN
 -- All writers share one transaction lock; a stale client cannot oversubscribe any quota.
 PERFORM pg_catalog.pg_advisory_xact_lock(2569,174089);
 s:=public.ckw_parade_student_2569(p_code);
 IF s->>'registered_slot' IS NOT NULL THEN RAISE EXCEPTION 'นักเรียนลงทะเบียนแล้ว กรุณาติดต่อผู้ดูแลหากต้องการเปลี่ยนตำแหน่ง'; END IF;
 SELECT * INTO q FROM public.ckw_parade_slots_2569 WHERE slot=p_slot;
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบตำแหน่ง'; END IF;
 IF q.rd_required AND p_rd IS DISTINCT FROM true THEN RAISE EXCEPTION 'ต้องยืนยันว่าเป็นนักศึกษาวิชาทหาร (รด.)'; END IF;
 IF q.gender IS NOT NULL AND s->>'gender' IS DISTINCT FROM q.gender THEN RAISE EXCEPTION 'เพศในทะเบียนไม่ตรงกับโควตาตำแหน่งนี้ กรุณาติดต่อผู้ดูแล'; END IF;
 SELECT count(*) INTO n FROM public.ckw_parade_registrations_2569 WHERE slot=q.slot AND active;
 IF q.quota IS NOT NULL AND n>=q.quota THEN RAISE EXCEPTION 'ตำแหน่งนี้เต็มแล้ว กรุณาเลือกตำแหน่งอื่น'; END IF;
 INSERT INTO public.ckw_parade_registrations_2569(student_code,slot,full_name,grade_level,classroom,student_no,gender,rd_declared,registered_by)
 VALUES(p_code,q.slot,s->>'name',s->>'grade',s->>'room',s->>'no',s->>'gender',q.rd_required AND coalesce(p_rd,false),auth.uid())
 ON CONFLICT(student_code) DO UPDATE SET slot=excluded.slot,full_name=excluded.full_name,grade_level=excluded.grade_level,classroom=excluded.classroom,student_no=excluded.student_no,gender=excluded.gender,rd_declared=excluded.rd_declared,registered_by=excluded.registered_by,registered_at=now(),active=true WHERE NOT public.ckw_parade_registrations_2569.active;
 IF NOT FOUND THEN RAISE EXCEPTION 'นักเรียนลงทะเบียนแล้ว'; END IF;
 INSERT INTO public.ckw_parade_audit_2569(student_code,slot,action,actor) VALUES(p_code,q.slot,'register',auth.uid());
 RETURN jsonb_build_object('success',true,'slot',q.slot);
END;
$fn$;
-- CREATE OR REPLACE retains existing grants; explicitly preserve authenticated-only execution.
REVOKE ALL ON FUNCTION public.ckw_parade_status_2569(),public.ckw_parade_register_2569(text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ckw_parade_status_2569(),public.ckw_parade_register_2569(text,text,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
