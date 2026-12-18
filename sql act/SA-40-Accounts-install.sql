BEGIN;
DO $$ BEGIN
 IF (SELECT count(*) FROM pg_class WHERE oid IN ('public.profiles'::regclass,'public.student_database'::regclass) AND relrowsecurity)<>2 OR NOT EXISTS(SELECT FROM pg_policy WHERE polrelid='public.profiles'::regclass AND polname='sa40e4b_self') THEN RAISE EXCEPTION 'SA40E4B_REQUIRED'; END IF;
END $$;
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

SET LOCAL lock_timeout='5s';
-- No bulk update. Called only through the server after Supabase token verification.
CREATE OR REPLACE FUNCTION public.sa40e4a_link(p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 mail text; code text; s public.student_database%ROWTYPE; old_profile public.profiles%ROWTYPE;
 outcome text:='EXISTING';
BEGIN
 SELECT lower(btrim(u.email)) INTO mail FROM auth.users u
 WHERE u.id=p_actor AND u.email_confirmed_at IS NOT NULL
 AND EXISTS (SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google'
   AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email))
   AND i.identity_data->>'email_verified'='true') FOR SHARE OF u;
 IF mail IS NULL OR mail !~ '^[0-9]{4,12}@chiangkham[.]ac[.]th$' THEN RAISE EXCEPTION 'SA4A_ACCOUNT'; END IF;
 IF (SELECT count(*) FROM auth.users WHERE lower(btrim(email))=mail)<>1 THEN RAISE EXCEPTION 'SA4A_CONFLICT'; END IF;
 code:=split_part(mail,'@',1);
 IF EXISTS(SELECT FROM public.sa_teacher_directory_22b d WHERE lower(btrim(d.directory_email))=mail) THEN RAISE EXCEPTION 'SA4A_ROLE'; END IF;
 -- Existing rows are read-only if already linked. Serialize concurrent automatic links for this student code.
 PERFORM pg_advisory_xact_lock(hashtextextended('SA4A:'||code,0));
 SELECT * INTO old_profile FROM public.profiles WHERE id=p_actor FOR UPDATE;
 IF FOUND THEN
  IF old_profile.role::text IS DISTINCT FROM 'student' THEN RAISE EXCEPTION 'SA4A_ROLE'; END IF;
  IF nullif(btrim(old_profile.student_id_card),'') IS NOT NULL AND btrim(old_profile.student_id_card)<>code THEN RAISE EXCEPTION 'SA4A_CONFLICT'; END IF;
 END IF;
 BEGIN
  SELECT * INTO STRICT s FROM public.student_database m
  WHERE m.is_active AND btrim(m.student_id_card)=code FOR SHARE;
 EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'SA4A_MASTER';
 END;
 IF nullif(btrim(s.full_name),'') IS NULL OR nullif(btrim(s.grade_level),'') IS NULL OR nullif(btrim(s.classroom),'') IS NULL THEN RAISE EXCEPTION 'SA4A_MASTER'; END IF;
 IF EXISTS(SELECT FROM public.profiles p WHERE p.id<>p_actor AND btrim(p.student_id_card)=code) THEN RAISE EXCEPTION 'SA4A_CONFLICT'; END IF;
 IF old_profile.id IS NULL THEN
  INSERT INTO public.profiles(id,role,student_id_card,full_name,grade_level,classroom,no,gender)
  VALUES(p_actor,'student',code,s.full_name,s.grade_level,s.classroom,s.no,s.gender);
  outcome:='CREATED';
 ELSIF nullif(btrim(old_profile.student_id_card),'') IS NULL THEN
  UPDATE public.profiles SET student_id_card=code,full_name=s.full_name,grade_level=s.grade_level,
   classroom=s.classroom,no=s.no,gender=s.gender WHERE id=p_actor AND role::text='student';
  outcome:='LINKED';
 END IF;
 RETURN jsonb_build_object('status',outcome,'code',code,'name',s.full_name,'grade',s.grade_level,'room',s.classroom,'number',s.no);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'SA4A_CONFLICT';
END $fn$;
REVOKE ALL ON FUNCTION public.sa40e4a_link(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa40e4a_link(uuid) TO service_role;
CREATE TABLE IF NOT EXISTS public.sa40c_link_events (
 event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor uuid NOT NULL, subject_id uuid NOT NULL, kind text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sa40c_link_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa40c_link_events FROM PUBLIC,anon,authenticated,service_role;

-- Aggregate as one JSON value so PostgREST cannot truncate a 2,683-student roster.
CREATE OR REPLACE FUNCTION public.sa40c_accounts(p_admin uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM public.profiles WHERE id=p_admin AND role::text='admin') THEN RAISE EXCEPTION 'ADMIN_REQUIRED'; END IF;
 RETURN (
 WITH master AS (
 SELECT btrim(student_id_card) AS code, full_name,grade_level,classroom,no,
 count(*) OVER(PARTITION BY btrim(student_id_card)) AS copies
 FROM public.student_database WHERE is_active
 ), accounts AS (
 SELECT u.id,lower(btrim(u.email)) AS mail,
 count(*) OVER(PARTITION BY lower(btrim(u.email))) AS copies,
 u.email_confirmed_at IS NOT NULL AND EXISTS(SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google'
 AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email)) AND i.identity_data->>'email_verified'='true') AS verified
 FROM auth.users u WHERE lower(btrim(u.email)) ~ '^[0-9]{4,12}@chiangkham[.]ac[.]th$'
 ), owners AS (
 SELECT btrim(student_id_card) AS code,count(*) AS n,min(id::text) AS uid FROM public.profiles GROUP BY 1
 ), rows AS (
 SELECT m.*, CASE
 WHEN coalesce(m.code,'') !~ '^[0-9]{4,12}$' OR m.copies<>1 OR nullif(btrim(m.full_name),'') IS NULL OR nullif(btrim(m.grade_level),'') IS NULL OR nullif(btrim(m.classroom),'') IS NULL THEN 'MASTER'
 WHEN o.n>1 OR a.copies>1 THEN 'DUPLICATE'
 WHEN EXISTS(SELECT FROM public.sa_teacher_directory_22b d WHERE lower(btrim(d.directory_email))=m.code||'@chiangkham.ac.th') THEN 'STAFF'
 WHEN a.id IS NULL THEN CASE WHEN o.n>0 THEN 'LEGACY' ELSE 'WAIT' END
 WHEN NOT a.verified THEN 'VERIFY'
 WHEN p.id IS NOT NULL AND p.role::text IS DISTINCT FROM 'student' THEN 'STAFF'
 WHEN o.uid IS NOT NULL AND o.uid<>a.id::text OR (nullif(btrim(p.student_id_card),'') IS NOT NULL AND btrim(p.student_id_card)<>m.code) THEN 'CONFLICT'
 WHEN p.id IS NULL OR nullif(btrim(p.student_id_card),'') IS NULL THEN 'READY'
 WHEN (p.full_name,p.grade_level,p.classroom,p.no,p.student_id_card) IS DISTINCT FROM (m.full_name,m.grade_level,m.classroom,m.no,m.code) THEN 'STALE'
 ELSE 'LINKED' END AS state
 FROM master m LEFT JOIN owners o USING(code)
 LEFT JOIN (SELECT DISTINCT ON(mail) * FROM accounts ORDER BY mail,id) a ON a.mail=m.code||'@chiangkham.ac.th'
 LEFT JOIN public.profiles p ON p.id=a.id
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('code',coalesce(code,''),'name',coalesce(full_name,''),'grade',coalesce(grade_level,''),'room',coalesce(classroom,''),'number',no,'state',state) ORDER BY grade_level,classroom,no,code),'[]'::jsonb) FROM rows);
END $$;

CREATE OR REPLACE FUNCTION public.sa40c_manage(p_admin uuid,p_code text,p_state text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target uuid; info jsonb;
BEGIN
 IF p_code IS NULL OR p_code !~ '^[0-9]{4,12}$' OR p_state IS NULL OR p_state NOT IN ('READY','STALE') THEN RAISE EXCEPTION 'BAD_REQUEST'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=p_admin AND role::text='admin' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ADMIN_REQUIRED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('SA4A:'||p_code,0));
 SELECT id INTO STRICT target FROM auth.users WHERE lower(btrim(email))=p_code||'@chiangkham.ac.th' FOR SHARE;
 IF NOT EXISTS (SELECT FROM jsonb_array_elements(public.sa40c_accounts(p_admin)) r WHERE r->>'code'=p_code AND r->>'state'=p_state) THEN RAISE EXCEPTION 'CHANGED'; END IF;
 info:=public.sa40e4a_link(target);
 IF info->>'code' IS DISTINCT FROM p_code THEN RAISE EXCEPTION 'CHANGED'; END IF;
 IF p_state='STALE' THEN
   UPDATE public.profiles SET full_name=info->>'name',grade_level=info->>'grade',classroom=info->>'room',no=(info->>'number')::integer,student_id_card=p_code
   WHERE id=target AND role::text='student' AND btrim(student_id_card)=p_code;
   IF NOT FOUND THEN RAISE EXCEPTION 'CHANGED'; END IF;
 END IF;
 INSERT INTO public.sa40c_link_events(actor,subject_id,kind) VALUES(p_admin,target,CASE WHEN p_state='READY' THEN 'ADMIN_LINK' ELSE 'ADMIN_SYNC' END);
 RETURN 'OK';
END $$;
REVOKE ALL ON FUNCTION public.sa40c_accounts(uuid),public.sa40c_manage(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa40c_accounts(uuid),public.sa40c_manage(uuid,text,text) TO service_role;
COMMIT;
SELECT 'READY_SA40_STUDENT_ACCOUNTS' AS result;
