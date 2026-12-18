BEGIN;
SET LOCAL lock_timeout='5s';
-- Only complete, recognized expressions grant automatic academic eligibility.
CREATE OR REPLACE FUNCTION public.sa40e4_match(rule text, grade text, room text, special boolean DEFAULT NULL)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE
 t text:=regexp_replace(translate(coalesce(rule,''),'๐๑๒๓๔๕๖๗๘๙','0123456789'),'[[:space:]​]+','','g');
 g text:=substring(trim(grade) from '^(?:ม[.]?[ ]*|มัธยมศึกษาปีที่[ ]*)?([1-6])$');
 h text:=substring(trim(room) from '^(?:ห้อง[ ]*)?0*([1-9][0-9]?)$');
 part text;
BEGIN
 IF g IS NULL THEN RETURN 'GRADE_UNKNOWN'; END IF;
 t:=regexp_replace(t,'^(รับ)?เฉพาะ','');
 IF t IN ('ทุกระดับ','ทุกระดับชั้น','ม.ต้น,ม.ปลาย','ทุกระดับชั้นทั้งนักเรียนหญิงและนักเรียนชาย') THEN RETURN 'OK'; END IF;
 IF t IN ('ห้องเรียนพิเศษ','ห้องพิเศษ') THEN
  RETURN CASE WHEN special IS NULL THEN 'REVIEW' WHEN special THEN 'OK' ELSE 'DENY' END;
 END IF;
 IF t LIKE 'ม.ปลาย%' AND t NOT LIKE '%ม.ต้น%' AND t NOT LIKE '%หรือ%' AND g::int<4 THEN RETURN 'DENY'; END IF;
 IF t LIKE 'ม.ต้น%' AND t NOT LIKE '%ม.ปลาย%' AND t NOT LIKE '%หรือ%' AND g::int>3 THEN RETURN 'DENY'; END IF;
 IF t IN ('ม.ต้น','ม.ปลาย') THEN RETURN 'OK'; END IF;
 t:=replace(replace(replace(t,'นักเรียนมัธยมศึกษาปีที่','ม.'),'ห้องม.','ม.'),'เฉพาะม.','ม.');
 IF t ~ '^ม[.][1-6][-–](ม[.])?[1-6]$' THEN
  RETURN CASE WHEN g::int BETWEEN substr(t,3,1)::int AND right(t,1)::int THEN 'OK' ELSE 'DENY' END;
 END IF;
 t:=trim(trailing ',' from replace(replace(replace(t,'และ',','),'ม.',',ม.'),',,',','));
 t:=ltrim(t,',');
 IF t ~ '^ม[.][1-6](/[1-9][0-9]?)?(,(ม[.])?[1-6](/[1-9][0-9]?)?)*$' THEN
  FOREACH part IN ARRAY string_to_array(replace(t,'ม.',''),',') LOOP
   IF part=g OR part=g||'/'||h THEN RETURN 'OK'; END IF;
  END LOOP;
  IF h IS NULL AND position('/' in t)>0 THEN RETURN 'ROOM_UNKNOWN'; END IF;
  RETURN 'DENY';
 END IF;
 RETURN 'REVIEW';
END $$;

CREATE OR REPLACE FUNCTION public.sa40e4_catalog(actor_id uuid, demo_grade text DEFAULT NULL, demo_room text DEFAULT NULL, demo_special boolean DEFAULT NULL)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE g text; h text; is_admin boolean; enrolled boolean:=false;
BEGIN
 SELECT role::text='admin' INTO is_admin FROM public.profiles WHERE id=actor_id;
 IF is_admin THEN
  g:=demo_grade; h:=demo_room;
 ELSE
  demo_special:=NULL;
  SELECT s.grade_level,s.classroom,EXISTS(SELECT FROM public.club_activities a WHERE btrim(a.academic_year)='2569' AND btrim(a.student_id)=btrim(s.student_id_card::text))
  INTO g,h,enrolled FROM public.profiles p JOIN public.student_database s ON btrim(s.student_id_card::text)=btrim(p.student_id_card)
  WHERE p.id=actor_id AND p.role::text='student' AND s.is_active;
 END IF;
 RETURN QUERY SELECT to_jsonb(c)||jsonb_build_object('eligibility',CASE
 WHEN NOT c.confirmed OR c.condition_text IS NULL THEN 'UNCONFIRMED'
 WHEN is_admin AND demo_grade IS NULL THEN 'REVIEW'
 WHEN enrolled THEN 'ENROLLED'
 WHEN g IS NULL THEN 'UNLINKED'
 ELSE public.sa40e4_match(c.condition_text,g,h,demo_special) END)
 FROM public.sa40e3_catalog() c;
END $$;

DO $$ BEGIN
 IF to_regprocedure('public.sa40e4_previous(text,uuid,text,jsonb)') IS NULL THEN
  ALTER FUNCTION public.sa39g_club_action(text,uuid,text,jsonb) RENAME TO sa40e4_previous;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.sa40e4_previous(text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.sa39g_club_action(p_action text,p_actor uuid,p_email text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 code text:=btrim(p_payload->>'student_code'); ord integer:=(p_payload->>'order_no')::integer;
 student public.student_database%ROWTYPE; c record; verdict text; owner_id uuid;
BEGIN
 IF p_action='REJECT' THEN RETURN public.sa40e4_previous(p_action,p_actor,p_email,p_payload); END IF;
 -- Serialize short admissions transactions, including competing legacy roster writes.
 LOCK TABLE public.sa39g_club_requests IN SHARE ROW EXCLUSIVE MODE;
 IF p_action='APPROVE' THEN
  SELECT r.student_code,r.order_no,r.requester INTO code,ord,owner_id FROM public.sa39g_club_requests r
   WHERE r.id=(p_payload->>'request_id')::uuid AND r.status='PENDING' AND r.academic_year='2569' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SA39G_REQUEST_CHANGED'; END IF;
 ELSIF p_action='SUBMIT' THEN owner_id:=p_actor;
 END IF;
 IF p_action IN ('APPROVE','SUBMIT') THEN
  PERFORM 1 FROM public.profiles WHERE id=owner_id AND role::text='student' AND btrim(student_id_card)=code FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SA40E4_LINK'; END IF;
 END IF;
 LOCK TABLE public.sa_club_order_registry_24b,public.sa_club_group_review_24b,public.sa_club_adviser_registry_24b,public.sa40e2_club_rules IN SHARE MODE;
 LOCK TABLE public.student_database,public.club_activities IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS(SELECT FROM public.club_activities WHERE btrim(academic_year)='2569' AND btrim(student_id)=code) THEN RAISE EXCEPTION 'SA39G_ALREADY_ENROLLED'; END IF;
 IF p_action<>'APPROVE' AND EXISTS(SELECT FROM public.sa39g_club_requests WHERE academic_year='2569' AND student_code=code AND status IN ('PENDING','APPROVED')) THEN RAISE EXCEPTION 'SA39G_REQUEST_EXISTS'; END IF;
 SELECT * INTO c FROM public.sa40e3_catalog() WHERE order_no=ord;
 IF NOT FOUND OR c.confirmed IS NOT TRUE OR c.condition_text IS NULL OR c.vacancy IS NULL OR c.mapping_pending THEN RAISE EXCEPTION 'SA40E4_WAIT'; END IF;
 IF c.vacancy<=0 THEN RAISE EXCEPTION 'SA40E4_FULL'; END IF;
 IF p_action='CREATE' THEN
  student:=jsonb_populate_record(NULL::public.student_database,p_payload->'student');
 ELSE
  IF (SELECT count(*) FROM public.student_database s WHERE s.is_active AND btrim(s.student_id_card::text)=code)<>1 THEN RAISE EXCEPTION 'SA39G_MASTER_MISSING'; END IF;
  SELECT * INTO student FROM public.student_database s WHERE s.is_active AND btrim(s.student_id_card::text)=code;
 END IF;
 IF p_action='SUBMIT' AND regexp_replace(student.full_name,'[[:space:]]','','g') IS DISTINCT FROM regexp_replace(p_payload->>'claimed_name','[[:space:]]','','g') THEN RAISE EXCEPTION 'SA39G_NAME_MISMATCH'; END IF;
 verdict:=public.sa40e4_match(c.condition_text,student.grade_level::text,student.classroom::text);
 IF verdict NOT IN ('OK','REVIEW') THEN RAISE EXCEPTION 'SA40E4_DENY'; END IF;
 IF verdict='REVIEW' AND p_action<>'SUBMIT' AND (p_payload->>'verified_rule') IS DISTINCT FROM c.condition_text THEN RAISE EXCEPTION 'SA40E4_REVIEW'; END IF;
 RETURN public.sa40e4_previous(p_action,p_actor,p_email,p_payload);
END $$;
REVOKE ALL ON FUNCTION public.sa40e4_match(text,text,text,boolean),public.sa40e4_catalog(uuid,text,text,boolean),public.sa39g_club_action(text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa40e4_catalog(uuid,text,text,boolean),public.sa39g_club_action(text,uuid,text,jsonb) TO service_role;
COMMIT;
SELECT 'READY_SA40E4' AS status;
