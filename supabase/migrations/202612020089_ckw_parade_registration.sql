-- v33.58 CKW parade registration; separate tables, no changes to student master or sports registration.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
BEGIN
 IF to_regclass('public.student_database') IS NULL OR to_regclass('public.profiles') IS NULL OR to_regclass('public.sports_competitions') IS NULL OR to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL THEN RAISE EXCEPTION 'STOP: missing student master or existing sports role prerequisites'; END IF;
 IF (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='student_database' AND column_name IN ('student_id_card','full_name','grade_level','classroom','no','gender')) <> 6 THEN RAISE EXCEPTION 'STOP: unexpected student_database schema'; END IF;
END;
$guard$;
CREATE TABLE IF NOT EXISTS public.ckw_parade_slots_2569 (
 slot text PRIMARY KEY, label text NOT NULL, quota integer NOT NULL CHECK(quota>0), rd_required boolean NOT NULL DEFAULT false, gender text CHECK(gender IN ('ชาย','หญิง')), display_order integer NOT NULL UNIQUE
);
INSERT INTO public.ckw_parade_slots_2569(slot,label,quota,rd_required,gender,display_order) VALUES
 ('national','ธงชาติ',6,true,NULL,1),('games','ธงกีฬากลุ่ม',6,true,NULL,2),('national_ribbon','ริ้วขบวนธงชาติ',20,true,NULL,3),('royal_ribbon','ริ้วขบวนธง ร.10',20,true,NULL,4),('school','ขบวนโรงเรียน',21,false,NULL,5),('motto','ป้ายคำขวัญโรงเรียน',20,false,NULL,6),('athlete_m','ขบวนนักกีฬา',30,false,'ชาย',7),('athlete_f','ขบวนนักกีฬา',30,false,'หญิง',8),('school_flag','เชิญธงโรงเรียนขึ้นเสา',21,false,NULL,9)
ON CONFLICT(slot) DO NOTHING;
CREATE TABLE IF NOT EXISTS public.ckw_parade_registrations_2569 (
 student_code text PRIMARY KEY, slot text NOT NULL REFERENCES public.ckw_parade_slots_2569(slot),
 full_name text NOT NULL, grade_level text, classroom text, student_no text, gender text,
 rd_declared boolean NOT NULL DEFAULT false, active boolean NOT NULL DEFAULT true,
 registered_by uuid NOT NULL, registered_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.ckw_parade_audit_2569 (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, student_code text NOT NULL, slot text NOT NULL,
 action text NOT NULL CHECK(action IN ('register','cancel')), actor uuid NOT NULL, reason text, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ckw_parade_slots_2569 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ckw_parade_registrations_2569 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ckw_parade_audit_2569 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ckw_parade_slots_2569,public.ckw_parade_registrations_2569,public.ckw_parade_audit_2569 FROM PUBLIC,anon,authenticated;
-- Verified CKW Google identity; numeric school emails can act ONLY on their own code.
CREATE OR REPLACE FUNCTION public.ckw_parade_actor_2569() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE em text; code text; role_name text; admin_ok boolean:=false;
BEGIN
 SELECT lower(btrim(u.email)) INTO em FROM auth.users u WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google');
 IF em IS NULL OR em !~ '^[^@]+@chiangkham\.ac\.th$' THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบด้วย Google Workspace โรงเรียนเชียงคำวิทยาคม' USING ERRCODE='42501'; END IF;
 code:=split_part(em,'@',1);
 IF code ~ '^[0-9]{4,12}$' THEN RETURN jsonb_build_object('role','student','code',code); END IF;
 SELECT lower(btrim(p.role::text)) INTO role_name FROM public.profiles p WHERE p.id=auth.uid();
 SELECT EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.slug='phayao-secondary-group-sports-2569' AND public.sports_stage3_admin(c.id)) INTO admin_ok;
 IF admin_ok OR role_name='admin' THEN RETURN jsonb_build_object('role','admin','code',NULL); END IF;
 IF role_name='teacher' THEN RETURN jsonb_build_object('role','teacher','code',NULL); END IF;
 RAISE EXCEPTION 'บัญชีนี้ยังไม่มีสิทธิ์ครูหรือผู้ดูแล' USING ERRCODE='42501';
END;
$fn$;
CREATE OR REPLACE FUNCTION public.ckw_parade_student_2569(p_code text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a jsonb; s jsonb; n integer; current_slot text;
BEGIN
 a:=public.ckw_parade_actor_2569();
 IF p_code IS NULL OR p_code !~ '^[0-9]{4,12}$' THEN RAISE EXCEPTION 'กรุณากรอกรหัสนักเรียนเป็นตัวเลข 4–12 หลัก'; END IF;
 IF a->>'role'='student' AND p_code IS DISTINCT FROM a->>'code' THEN RAISE EXCEPTION 'นักเรียนสามารถใช้รหัสของตนเองเท่านั้น' USING ERRCODE='42501'; END IF;
 SELECT count(*) INTO n FROM public.student_database d WHERE d.student_id_card::text=p_code AND coalesce(to_jsonb(d)->>'is_active','true')='true';
 IF n<>1 THEN RAISE EXCEPTION 'ไม่พบรหัสนักเรียนที่ใช้งานได้ หรือพบข้อมูลซ้ำ กรุณาติดต่อทะเบียน'; END IF;
 SELECT jsonb_build_object('code',p_code,'name',d.full_name,'grade',d.grade_level,'room',d.classroom,'no',d.no,'gender',CASE lower(btrim(coalesce(d.gender::text,''))) WHEN 'ชาย' THEN 'ชาย' WHEN 'หญิง' THEN 'หญิง' WHEN 'male' THEN 'ชาย' WHEN 'female' THEN 'หญิง' WHEN 'm' THEN 'ชาย' WHEN 'f' THEN 'หญิง' ELSE NULL END) INTO s FROM public.student_database d WHERE d.student_id_card::text=p_code AND coalesce(to_jsonb(d)->>'is_active','true')='true';
 IF nullif(btrim(s->>'name'),'') IS NULL THEN RAISE EXCEPTION 'ทะเบียนนักเรียนไม่มีชื่อ กรุณาติดต่อทะเบียน'; END IF;
 SELECT r.slot INTO current_slot FROM public.ckw_parade_registrations_2569 r WHERE r.student_code=p_code AND r.active;
 RETURN s||jsonb_build_object('registered_slot',current_slot);
END;
$fn$;
CREATE OR REPLACE FUNCTION public.ckw_parade_status_2569() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a jsonb; result jsonb;
BEGIN
 a:=public.ckw_parade_actor_2569();
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.slot,'label',s.label,'quota',s.quota,'rd',s.rd_required,'gender',s.gender,'registered',n.total,'remaining',greatest(s.quota-n.total,0)) ORDER BY s.display_order),'[]'::jsonb) INTO result FROM public.ckw_parade_slots_2569 s CROSS JOIN LATERAL (SELECT count(*)::int total FROM public.ckw_parade_registrations_2569 r WHERE r.slot=s.slot AND r.active) n;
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
 IF n>=q.quota THEN RAISE EXCEPTION 'ตำแหน่งนี้เต็มแล้ว กรุณาเลือกตำแหน่งอื่น'; END IF;
 INSERT INTO public.ckw_parade_registrations_2569(student_code,slot,full_name,grade_level,classroom,student_no,gender,rd_declared,registered_by)
 VALUES(p_code,q.slot,s->>'name',s->>'grade',s->>'room',s->>'no',s->>'gender',q.rd_required AND coalesce(p_rd,false),auth.uid())
 ON CONFLICT(student_code) DO UPDATE SET slot=excluded.slot,full_name=excluded.full_name,grade_level=excluded.grade_level,classroom=excluded.classroom,student_no=excluded.student_no,gender=excluded.gender,rd_declared=excluded.rd_declared,registered_by=excluded.registered_by,registered_at=now(),active=true WHERE NOT public.ckw_parade_registrations_2569.active;
 IF NOT FOUND THEN RAISE EXCEPTION 'นักเรียนลงทะเบียนแล้ว'; END IF;
 INSERT INTO public.ckw_parade_audit_2569(student_code,slot,action,actor) VALUES(p_code,q.slot,'register',auth.uid());
 RETURN jsonb_build_object('success',true,'slot',q.slot);
END;
$fn$;
CREATE OR REPLACE FUNCTION public.ckw_parade_list_2569(p_slot text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a jsonb; result jsonb;
BEGIN
 a:=public.ckw_parade_actor_2569();
 IF a->>'role' IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'เฉพาะผู้ดูแล' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r)-'registered_by'-'active' ORDER BY s.display_order,r.grade_level,r.classroom,r.student_no,r.student_code),'[]'::jsonb) INTO result FROM public.ckw_parade_registrations_2569 r JOIN public.ckw_parade_slots_2569 s ON s.slot=r.slot WHERE r.active AND (p_slot IS NULL OR r.slot=p_slot);
 RETURN result;
END;
$fn$;
CREATE OR REPLACE FUNCTION public.ckw_parade_cancel_2569(p_code text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a jsonb; old_slot text;
BEGIN
 a:=public.ckw_parade_actor_2569();
 IF a->>'role' IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'เฉพาะผู้ดูแล' USING ERRCODE='42501'; END IF;
 IF length(btrim(coalesce(p_reason,''))) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'ระบุเหตุผล 5–500 ตัวอักษร'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(2569,174089);
 UPDATE public.ckw_parade_registrations_2569 SET active=false WHERE student_code=p_code AND active RETURNING slot INTO old_slot;
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบรายการที่ยังใช้งาน'; END IF;
 INSERT INTO public.ckw_parade_audit_2569(student_code,slot,action,actor,reason) VALUES(p_code,old_slot,'cancel',auth.uid(),btrim(p_reason));
 RETURN jsonb_build_object('success',true);
END;
$fn$;
REVOKE ALL ON FUNCTION public.ckw_parade_actor_2569(),public.ckw_parade_student_2569(text),public.ckw_parade_status_2569(),public.ckw_parade_register_2569(text,text,boolean),public.ckw_parade_list_2569(text),public.ckw_parade_cancel_2569(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ckw_parade_student_2569(text),public.ckw_parade_status_2569(),public.ckw_parade_register_2569(text,text,boolean),public.ckw_parade_list_2569(text),public.ckw_parade_cancel_2569(text,text) TO authenticated;
DO $check$ BEGIN IF (SELECT count(*) FROM public.ckw_parade_slots_2569)<>9 OR (SELECT sum(quota) FROM public.ckw_parade_slots_2569)<>174 THEN RAISE EXCEPTION 'STOP: unexpected parade quotas'; END IF; END; $check$;
NOTIFY pgrst,'reload schema';
COMMIT;
