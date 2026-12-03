-- v33.58.1: parade-only Workspace access; run AFTER 089.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$ BEGIN
 IF to_regprocedure('public.ckw_parade_actor_2569()') IS NULL OR to_regprocedure('public.ckw_parade_student_2569(text)') IS NULL OR to_regprocedure('public.ckw_parade_status_2569()') IS NULL OR to_regprocedure('public.ckw_parade_register_2569(text,text,boolean)') IS NULL THEN RAISE EXCEPTION 'STOP: install migration 089 first'; END IF;
END; $guard$;
CREATE OR REPLACE FUNCTION public.ckw_parade_actor_2569() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE em text; code text; role_name text; profile_code text; admin_ok boolean:=false;
BEGIN
 SELECT lower(btrim(u.email)) INTO em FROM auth.users u WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google' AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email)) AND coalesce(i.identity_data->>'email_verified','true')='true');
 IF em IS NULL OR em !~ '^[^@[:space:]]+@chiangkham\.ac\.th$' THEN RAISE EXCEPTION 'รับเฉพาะบัญชี Google Workspace @chiangkham.ac.th เท่านั้น' USING ERRCODE='42501'; END IF;
 code:=split_part(em,'@',1);
 -- Numeric accounts cannot inherit staff lookup or administrative permissions.
 IF code ~ '^[0-9]{4,12}$' THEN RETURN jsonb_build_object('role','student','code',code); END IF;
 SELECT lower(btrim(p.role::text)),btrim(to_jsonb(p)->>'student_id_card') INTO role_name,profile_code FROM public.profiles p WHERE p.id=auth.uid();
 IF role_name='student' THEN
   IF profile_code ~ '^[0-9]{4,12}$' THEN RETURN jsonb_build_object('role','student','code',profile_code); END IF;
   RETURN jsonb_build_object('role','member','code',NULL);
 END IF;
 SELECT EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.slug='phayao-secondary-group-sports-2569' AND public.sports_stage3_admin(c.id)) INTO admin_ok;
 IF admin_ok OR role_name='admin' THEN RETURN jsonb_build_object('role','admin','code',NULL); END IF;
 -- CKW's established staff convention: an ASCII letters-only local part.
 IF role_name='teacher' OR (role_name IS NULL AND code ~ '^[a-z]+$') THEN RETURN jsonb_build_object('role','teacher','code',NULL); END IF;
 -- Every verified CKW account can enter. Unclassified aliases cannot browse students.
 RETURN jsonb_build_object('role','member','code',NULL);
END;
$fn$;
CREATE OR REPLACE FUNCTION public.ckw_parade_student_2569(p_code text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a jsonb; s jsonb; n integer; current_slot text;
BEGIN
 a:=public.ckw_parade_actor_2569();
 IF a->>'role' NOT IN ('student','teacher','admin') THEN RAISE EXCEPTION 'บัญชีนี้ยังไม่สามารถระบุประเภทผู้ใช้งานได้ กรุณาติดต่อผู้ดูแล' USING ERRCODE='42501'; END IF;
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
REVOKE ALL ON FUNCTION public.ckw_parade_actor_2569(),public.ckw_parade_student_2569(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ckw_parade_student_2569(text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
