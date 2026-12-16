-- SA-36A: private teacher registry CRUD. No student roster or attendance changes.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $check$
BEGIN
 IF to_regclass('public.sa_uniform_teacher_registry_24b') IS NULL THEN RAISE EXCEPTION 'SA36_MISSING_SA30'; END IF;
 IF to_regclass('public.sa_uniform_registry_audit_24b') IS NOT NULL THEN RAISE EXCEPTION 'SA36_ALREADY_INSTALLED'; END IF;
 IF (SELECT count(*) FROM public.sa_uniform_teacher_registry_24b WHERE academic_year='2569')<>140 THEN RAISE EXCEPTION 'SA36_BASELINE_CHANGED'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.sa_uniform_teacher_registry_24b WHERE academic_year='2569' AND source_key='HEAD-65' AND assignment_role='ACTIVITY_HEAD' AND master_teacher_id=65) THEN RAISE EXCEPTION 'SA36_HEAD_MISSING'; END IF;
END;
$check$;
ALTER TABLE public.sa_uniform_teacher_registry_24b ADD COLUMN is_active boolean NOT NULL DEFAULT true, ADD COLUMN revision bigint NOT NULL DEFAULT 0;
CREATE TABLE public.sa_uniform_registry_audit_24b (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), academic_year text NOT NULL, source_key text NOT NULL,
 action text NOT NULL CHECK(action IN ('create','update','deactivate','restore')),
 before_data jsonb, after_data jsonb NOT NULL, actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 actor_email text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sa_uniform_teacher_registry_24b ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa_uniform_registry_audit_24b ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa_uniform_teacher_registry_24b,public.sa_uniform_registry_audit_24b FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.sa_uniform_teacher_registry_24b,public.sa_uniform_registry_audit_24b TO service_role;
CREATE FUNCTION public.sa36_uniform_mutate(p_action text,p_payload jsonb,p_revision bigint,p_actor uuid,p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 k text; n text; a text; g text; tid bigint; oldrow jsonb; newrow jsonb; email text; curr_year text;
BEGIN
 SELECT lower(btrim(u.email)) INTO email FROM auth.users u JOIN public.profiles p ON p.id=u.id WHERE u.id=p_actor AND u.email_confirmed_at IS NOT NULL AND p.role='admin';
 IF email IS NULL OR email IS DISTINCT FROM lower(btrim(p_email)) OR email !~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$' THEN RAISE EXCEPTION 'SA36_ACTOR'; END IF;
 IF (SELECT count(DISTINCT nullif(btrim(academic_year),'')) FROM public.system_settings)<>1 OR (SELECT min(nullif(btrim(academic_year),'')) FROM public.system_settings) IS DISTINCT FROM '2569' THEN RAISE EXCEPTION 'SA36_YEAR'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('create','update','deactivate','restore') OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'SA36_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(3602569);
 IF p_action='create' THEN k:='ADMIN-'||gen_random_uuid()::text;
 ELSE
  k:=p_payload->>'source_key';
  SELECT to_jsonb(r) INTO oldrow FROM public.sa_uniform_teacher_registry_24b r WHERE r.academic_year='2569' AND r.source_key=k FOR UPDATE;
  IF oldrow IS NULL THEN RAISE EXCEPTION 'SA36_NOT_FOUND'; END IF;
  IF (oldrow->>'revision')::bigint IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'SA36_STALE'; END IF;
  IF oldrow->>'assignment_role'<>'TEACHER' THEN RAISE EXCEPTION 'SA36_HEAD_PROTECTED'; END IF;
 END IF;
 IF p_action IN ('create','update') THEN
  n:=btrim(coalesce(p_payload->>'source_name','')); a:=p_payload->>'activity_name'; g:=nullif(p_payload->>'grade',''); tid:=nullif(p_payload->>'master_teacher_id','')::bigint;
  IF length(n)<2 OR length(n)>200 OR a IS NULL OR a NOT IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์') OR (g IS NOT NULL AND g NOT IN ('1','2','3')) THEN RAISE EXCEPTION 'SA36_INVALID'; END IF;
  IF tid IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.teachers WHERE id=tid) THEN RAISE EXCEPTION 'SA36_TEACHER_MISSING'; END IF;
  IF tid IS NOT NULL AND EXISTS(SELECT 1 FROM public.sa_uniform_teacher_registry_24b r WHERE r.academic_year='2569' AND r.master_teacher_id=tid AND r.assignment_role='ACTIVITY_HEAD') THEN RAISE EXCEPTION 'SA36_HEAD_PROTECTED'; END IF;
  IF tid IS NOT NULL AND EXISTS(SELECT 1 FROM public.sa_uniform_teacher_registry_24b r WHERE r.academic_year='2569' AND r.source_key<>k AND r.master_teacher_id=tid AND r.activity_name=a AND r.grade IS NOT DISTINCT FROM g) THEN RAISE EXCEPTION 'SA36_DUPLICATE'; END IF;
  IF p_action='create' THEN
   INSERT INTO public.sa_uniform_teacher_registry_24b AS r(academic_year,source_key,source_name,activity_name,grade,assignment_role,master_teacher_id,match_method) VALUES('2569',k,n,a,g,'TEACHER',tid,CASE WHEN tid IS NULL THEN 'PENDING' ELSE 'ADMIN_VERIFIED' END) RETURNING to_jsonb(r) INTO newrow;
  ELSE
   IF (oldrow->>'is_active')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'SA36_INACTIVE'; END IF;
   UPDATE public.sa_uniform_teacher_registry_24b r SET source_name=n,activity_name=a,grade=g,master_teacher_id=tid,match_method=CASE WHEN tid IS NULL THEN 'PENDING' WHEN r.master_teacher_id IS NOT DISTINCT FROM tid THEN r.match_method ELSE 'ADMIN_VERIFIED' END,revision=revision+1 WHERE r.academic_year='2569' AND r.source_key=k RETURNING to_jsonb(r) INTO newrow;
  END IF;
 ELSE
  IF (oldrow->>'is_active')::boolean IS NOT DISTINCT FROM (p_action='restore') THEN RAISE EXCEPTION 'SA36_STALE'; END IF;
  UPDATE public.sa_uniform_teacher_registry_24b r SET is_active=(p_action='restore'),revision=revision+1 WHERE r.academic_year='2569' AND r.source_key=k RETURNING to_jsonb(r) INTO newrow;
 END IF;
 INSERT INTO public.sa_uniform_registry_audit_24b(academic_year,source_key,action,before_data,after_data,actor_user_id,actor_email) VALUES('2569',k,p_action,oldrow,newrow,p_actor,email);
 RETURN jsonb_build_object('ok',true,'record',newrow);
END;
$fn$;
REVOKE ALL ON FUNCTION public.sa36_uniform_mutate(text,jsonb,bigint,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa36_uniform_mutate(text,jsonb,bigint,uuid,text) TO service_role;
DO $verify$
BEGIN
 IF (SELECT count(*) FROM public.sa_uniform_teacher_registry_24b WHERE academic_year='2569' AND is_active AND revision=0)<>140 OR EXISTS(SELECT 1 FROM public.sa_uniform_registry_audit_24b) THEN RAISE EXCEPTION 'SA36_VERIFY'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated']) r(role_name) CROSS JOIN unnest(ARRAY['public.sa_uniform_teacher_registry_24b','public.sa_uniform_registry_audit_24b']) t(table_name) CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p(privilege_name) WHERE has_table_privilege(r.role_name,t.table_name,p.privilege_name)) THEN RAISE EXCEPTION 'SA36_PUBLIC_ACCESS'; END IF;
 IF has_function_privilege('anon','public.sa36_uniform_mutate(text,jsonb,bigint,uuid,text)','EXECUTE') OR has_function_privilege('authenticated','public.sa36_uniform_mutate(text,jsonb,bigint,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'SA36_PUBLIC_RPC'; END IF;
END;
$verify$;
SELECT 'READY_SA36_UNIFORM_ADMIN' AS status,count(*) AS roster_total,count(*) FILTER(WHERE is_active) AS active_rows,count(*) FILTER(WHERE assignment_role='ACTIVITY_HEAD') AS activity_heads,(SELECT count(*) FROM public.sa_uniform_registry_audit_24b) AS audit_rows FROM public.sa_uniform_teacher_registry_24b WHERE academic_year='2569';
NOTIFY pgrst, 'reload schema';
COMMIT;
