BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF to_regprocedure('public.manage_student_master(text,uuid,text,bigint,jsonb)') IS NULL OR to_regclass('public.sa39d_club_evaluations') IS NULL THEN RAISE EXCEPTION 'SA39G_PREREQUISITE'; END IF;
 IF (SELECT count(DISTINCT btrim(academic_year)) FROM public.system_settings)<>1 OR NOT EXISTS(SELECT 1 FROM public.system_settings WHERE btrim(academic_year)='2569') THEN RAISE EXCEPTION 'SA39G_YEAR'; END IF;
 IF to_regclass('public.sa39g_club_requests') IS NOT NULL THEN RAISE EXCEPTION 'SA39G_ALREADY_INSTALLED'; END IF;
END $$;
-- Verify expected source columns without reading student records.
SELECT academic_year,student_id,full_name,grade_level,classroom,no,club_name FROM public.club_activities LIMIT 0;
SELECT student_id_card,full_name,grade_level,classroom,no,is_active FROM public.student_database LIMIT 0;
CREATE TABLE public.sa39g_club_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), academic_year text NOT NULL CHECK(academic_year='2569'),
 requester uuid NOT NULL, requester_email text NOT NULL,
 student_code text NOT NULL CHECK(student_code ~ '^[0-9]{4,12}$'), claimed_name text NOT NULL CHECK(length(claimed_name) BETWEEN 2 AND 160),
 order_no bigint NOT NULL, source_title text NOT NULL, reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
 created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz, decided_by uuid, decision_note text,
 CHECK ((status='PENDING' AND decided_at IS NULL AND decided_by IS NULL) OR (status<>'PENDING' AND decided_at IS NOT NULL AND decided_by IS NOT NULL))
);
CREATE UNIQUE INDEX sa39g_one_pending_account ON public.sa39g_club_requests(academic_year,requester) WHERE status='PENDING';
CREATE INDEX sa39g_queue ON public.sa39g_club_requests(academic_year,status,created_at DESC,id);
CREATE TABLE public.sa39g_club_assignment_audit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), academic_year text NOT NULL, student_code text NOT NULL,
 order_no bigint NOT NULL, source_title text NOT NULL, actor uuid NOT NULL, request_id uuid,
 method text NOT NULL CHECK(method IN ('CREATE','ASSIGN','APPROVE')), created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sa39g_club_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa39g_club_assignment_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa39g_club_requests,public.sa39g_club_assignment_audit FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.sa39g_club_requests,public.sa39g_club_assignment_audit TO service_role;
-- Catalog uses exactly the same confirmed alias/exact rules as SA39 attendance.
CREATE FUNCTION public.sa39g_club_catalog() RETURNS TABLE(order_no bigint,source_title text,club_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT c.order_no::bigint,g.source_title::text,c.title::text
 FROM public.sa_club_order_registry_24b c JOIN public.sa_club_group_review_24b g ON g.academic_year=c.academic_year AND g.suggested_order_no=c.order_no
 WHERE c.academic_year='2569' AND c.is_active AND c.transcription_reviewed AND g.approved AND btrim(g.source_title)<>''
 AND (g.suggestion_type='REVIEW_ALIAS' OR (g.suggestion_type='EXACT_TITLE' AND lower(regexp_replace(btrim(g.source_title),'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim(c.title),'[[:space:]]+',' ','g'))))
 AND EXISTS(SELECT 1 FROM public.sa_club_adviser_registry_24b a WHERE a.academic_year=c.academic_year AND a.order_no=c.order_no AND a.is_active AND a.approved AND a.review_status='ADMIN_CONFIRMED' AND a.candidate_master_teacher_id IS NOT NULL)
 ORDER BY c.title,g.source_title;
$$;
REVOKE ALL ON FUNCTION public.sa39g_club_catalog() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa39g_club_catalog() TO service_role;
CREATE FUNCTION public.sa39g_club_action(p_action text,p_actor uuid,p_email text,p_payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE yr constant text:='2569'; code text; ord bigint; src text; nm text; why text; req public.sa39g_club_requests%ROWTYPE; m public.student_database%ROWTYPE; cr public.club_activities%ROWTYPE; out_id uuid; result jsonb;
BEGIN
 IF p_actor IS NULL OR p_email IS NULL OR p_email !~* '^[^@[:space:]]+@chiangkham[.]ac[.]th$' OR NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_actor AND lower(u.email)=lower(p_email) AND u.email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'SA39G_IDENTITY'; END IF;
 IF (SELECT count(DISTINCT btrim(academic_year)) FROM public.system_settings)<>1 OR NOT EXISTS(SELECT 1 FROM public.system_settings WHERE btrim(academic_year)=yr) THEN RAISE EXCEPTION 'SA39G_YEAR'; END IF;
 IF p_action NOT IN ('SUBMIT','CREATE','ASSIGN','APPROVE','REJECT') THEN RAISE EXCEPTION 'SA39G_ACTION'; END IF;
 IF p_action<>'SUBMIT' AND NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND p.role::text='admin') THEN RAISE EXCEPTION 'SA39G_ADMIN'; END IF;
 IF p_action='SUBMIT' AND (EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND p.role::text<>'student') OR EXISTS(SELECT 1 FROM public.sa_teacher_directory_22b d WHERE lower(btrim(d.directory_email))=lower(p_email))) THEN RAISE EXCEPTION 'SA39G_STUDENT_ONLY'; END IF;
 IF p_action IN ('APPROVE','REJECT') THEN
   SELECT * INTO req FROM public.sa39g_club_requests WHERE id=(p_payload->>'request_id')::uuid AND academic_year=yr FOR UPDATE;
   IF NOT FOUND OR req.status<>'PENDING' THEN RAISE EXCEPTION 'SA39G_REQUEST_CHANGED'; END IF;
   IF p_payload->>'confirmed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'SA39G_CONFIRM'; END IF;
   IF p_action='REJECT' THEN
     why:=btrim(coalesce(p_payload->>'note','')); IF length(why) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'SA39G_REASON'; END IF;
     UPDATE public.sa39g_club_requests SET status='REJECTED',decided_at=now(),decided_by=p_actor,decision_note=why WHERE id=req.id;
     RETURN jsonb_build_object('status','REJECTED');
   END IF;
   code:=req.student_code; ord:=req.order_no; src:=req.source_title;
 ELSE
   code:=btrim(coalesce(p_payload->>'student_code','')); ord:=(p_payload->>'order_no')::bigint; src:=p_payload->>'source_title';
 END IF;
 IF code !~ '^[0-9]{4,12}$' OR ord IS NULL OR src IS NULL THEN RAISE EXCEPTION 'SA39G_INVALID'; END IF;
 IF p_action='SUBMIT' AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND p.role::text='student' AND nullif(btrim(p.student_id_card),'') IS NOT NULL AND btrim(p.student_id_card)<>code) THEN RAISE EXCEPTION 'SA39G_IDENTITY_MISMATCH'; END IF;
 IF p_action='APPROVE' AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=req.requester AND (p.role::text IS DISTINCT FROM 'student' OR (nullif(btrim(p.student_id_card),'') IS NOT NULL AND btrim(p.student_id_card)<>code))) THEN RAISE EXCEPTION 'SA39G_IDENTITY_MISMATCH'; END IF;
 -- Revalidate catalog at write time; serialized against registry changes for assignments.
 LOCK TABLE public.sa_club_order_registry_24b,public.sa_club_group_review_24b,public.sa_club_adviser_registry_24b IN SHARE MODE;
 IF (SELECT count(*) FROM public.sa39g_club_catalog() c WHERE c.order_no=ord AND c.source_title=src)<>1 THEN RAISE EXCEPTION 'SA39G_CLUB_CHANGED'; END IF;
 IF p_action='SUBMIT' THEN
   nm:=btrim(coalesce(p_payload->>'claimed_name','')); why:=btrim(coalesce(p_payload->>'reason',''));
   IF length(nm) NOT BETWEEN 2 AND 160 OR length(why) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'SA39G_INVALID'; END IF;
   -- No master roster read/disclosure to a self-asserted student identity. Admin must verify.
   PERFORM pg_advisory_xact_lock(hashtextextended('SA39G_REQUEST:'||p_actor::text,0));
   IF EXISTS(SELECT 1 FROM public.sa39g_club_requests WHERE academic_year=yr AND requester=p_actor AND status IN ('PENDING','APPROVED')) THEN RAISE EXCEPTION 'SA39G_REQUEST_EXISTS'; END IF;
   INSERT INTO public.sa39g_club_requests(academic_year,requester,requester_email,student_code,claimed_name,order_no,source_title,reason) VALUES(yr,p_actor,lower(p_email),code,nm,ord,src,why) RETURNING id INTO out_id;
   RETURN jsonb_build_object('status','PENDING','id',out_id);
 END IF;
 -- Lock against legacy writes while validating and inserting; keep existing memberships unchanged.
 LOCK TABLE public.student_database,public.club_activities IN SHARE ROW EXCLUSIVE MODE;
 IF p_action='CREATE' THEN
   IF p_payload->'student'->>'student_id_card' IS DISTINCT FROM code THEN RAISE EXCEPTION 'SA39G_INVALID'; END IF;
   SELECT to_jsonb(public.manage_student_master('CREATE',p_actor,p_email,NULL::bigint,p_payload->'student')) INTO result;
 END IF;
 IF (SELECT count(*) FROM public.student_database s WHERE btrim(s.student_id_card::text)=code AND s.is_active)<>1 THEN RAISE EXCEPTION 'SA39G_MASTER_MISSING'; END IF;
 SELECT * INTO m FROM public.student_database s WHERE btrim(s.student_id_card::text)=code AND s.is_active;
 IF EXISTS(SELECT 1 FROM public.club_activities c WHERE btrim(c.academic_year)=yr AND btrim(c.student_id)=code) THEN RAISE EXCEPTION 'SA39G_ALREADY_ENROLLED'; END IF;
 IF nullif(btrim(m.full_name),'') IS NULL OR nullif(btrim(m.grade_level),'') IS NULL OR nullif(btrim(m.classroom),'') IS NULL THEN RAISE EXCEPTION 'SA39G_MASTER_MISSING'; END IF;
 IF p_action='APPROVE' AND regexp_replace(btrim(m.full_name),'[[:space:]]+','','g') IS DISTINCT FROM regexp_replace(btrim(req.claimed_name),'[[:space:]]+','','g') THEN RAISE EXCEPTION 'SA39G_NAME_MISMATCH'; END IF;
 -- Cast through actual composite types to honor legacy column types.
 cr:=jsonb_populate_record(NULL::public.club_activities,jsonb_build_object('academic_year',yr,'student_id',code,'full_name',m.full_name,'grade_level',m.grade_level,'classroom',m.classroom,'no',m.no,'club_name',src));
 INSERT INTO public.club_activities(academic_year,student_id,full_name,grade_level,classroom,no,club_name) VALUES(cr.academic_year,cr.student_id,cr.full_name,cr.grade_level,cr.classroom,cr.no,cr.club_name);
 INSERT INTO public.sa39g_club_assignment_audit(academic_year,student_code,order_no,source_title,actor,request_id,method) VALUES(yr,code,ord,src,p_actor,CASE WHEN p_action='APPROVE' THEN req.id ELSE NULL END,p_action);
 IF p_action='APPROVE' THEN UPDATE public.sa39g_club_requests SET status='APPROVED',decided_by=p_actor,decided_at=now(),decision_note='ตรวจสอบตัวตนและอนุมัติแล้ว' WHERE id=req.id; END IF;
 RETURN jsonb_build_object('status','APPROVED','record',coalesce(result->'record',result),'student_code',code);
END $$;
REVOKE ALL ON FUNCTION public.sa39g_club_action(text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa39g_club_action(text,uuid,text,jsonb) TO service_role;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated']) r CROSS JOIN unnest(ARRAY['public.sa39g_club_requests','public.sa39g_club_assignment_audit']) t CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p WHERE has_table_privilege(r,t,p)) THEN RAISE EXCEPTION 'SA39G_PUBLIC_ACCESS'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated']) r CROSS JOIN unnest(ARRAY['public.sa39g_club_action(text,uuid,text,jsonb)','public.sa39g_club_catalog()']) f WHERE has_function_privilege(r,f,'EXECUTE')) THEN RAISE EXCEPTION 'SA39G_PUBLIC_RPC'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sa39g_club_catalog()) THEN RAISE EXCEPTION 'SA39G_EMPTY_CATALOG'; END IF;
 IF NOT has_function_privilege('service_role','public.sa39g_club_action(text,uuid,text,jsonb)','EXECUTE') OR NOT has_function_privilege('service_role','public.sa39g_club_catalog()','EXECUTE') OR NOT has_table_privilege('service_role','public.sa39g_club_requests','SELECT') THEN RAISE EXCEPTION 'SA39G_SERVICE_ACCESS'; END IF;
 BEGIN
   PERFORM public.sa39g_club_action('SUBMIT',NULL,NULL,'{}'::jsonb);
   RAISE EXCEPTION 'SA39G_MISSING_IDENTITY_ACCEPTED';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'SA39G_IDENTITY' THEN RAISE; END IF;
 END;
END $$;
SELECT 'READY_SA39G_CLUB_ADMISSION' AS status,(SELECT count(*) FROM public.sa39g_club_catalog()) AS eligible_groups,(SELECT count(*) FROM public.sa39g_club_requests) AS requests,(SELECT count(*) FROM public.sa39g_club_assignment_audit) AS assignments;
NOTIFY pgrst,'reload schema';
COMMIT;
