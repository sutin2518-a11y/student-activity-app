-- SA-36B.1: only same-activity, same-grade unit moves; no attendance changes.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $check$
BEGIN
 IF to_regclass('public.sa_uniform_registry_audit_24b') IS NULL THEN RAISE EXCEPTION 'SA36B_SA36A_REQUIRED'; END IF;
 IF to_regclass('public.sa_uniform_student_move_audit_24b') IS NOT NULL THEN RAISE EXCEPTION 'SA36B_ALREADY_INSTALLED'; END IF;
 IF (SELECT count(*) FROM public.system_settings)<>1 OR (SELECT min(academic_year) FROM public.system_settings) IS DISTINCT FROM '2569' THEN RAISE EXCEPTION 'SA36B_YEAR'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.uniform_activities WHERE academic_year='2569') THEN RAISE EXCEPTION 'SA36B_NO_ROSTER'; END IF;
END;$check$;
CREATE TABLE public.sa_uniform_student_move_audit_24b(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), batch_id uuid NOT NULL,
 academic_year text NOT NULL CHECK(academic_year='2569'), student_master_id bigint NOT NULL,
 roster_id uuid NOT NULL, before_scope jsonb NOT NULL, after_scope jsonb NOT NULL,
 reason text NOT NULL, actor_user_id uuid NOT NULL, actor_email text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sa36b_audit_year_created_idx ON public.sa_uniform_student_move_audit_24b(academic_year,created_at DESC);
ALTER TABLE public.sa_uniform_student_move_audit_24b ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa_uniform_student_move_audit_24b FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.sa_uniform_student_move_audit_24b TO service_role;
CREATE FUNCTION public.sa36b_move_students(p_students jsonb,p_target jsonb,p_reason text,p_actor uuid,p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $fn$
DECLARE
 email text; a text; g text; l1 text; l2 text; l3 text; item jsonb; expected jsonb;
 mid bigint; m public.student_database%ROWTYPE; r public.uniform_activities%ROWTYPE;
 oldrow jsonb; newrow jsonb; oldscope jsonb; newscope jsonb; batch uuid:=gen_random_uuid(); moved integer:=0;
 seen bigint[]:=ARRAY[]::bigint[];
BEGIN
 SELECT lower(btrim(u.email)) INTO email FROM auth.users u JOIN public.profiles p ON p.id=u.id
 WHERE u.id=p_actor AND u.email_confirmed_at IS NOT NULL AND p.role='admin'
 AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google');
 IF email IS NULL OR email IS DISTINCT FROM lower(btrim(p_email)) OR email !~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$' THEN RAISE EXCEPTION 'SA36B_ACTOR'; END IF;
 IF jsonb_typeof(p_students) IS DISTINCT FROM 'array' OR jsonb_typeof(p_target) IS DISTINCT FROM 'object' OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'SA36B_INVALID'; END IF;
 IF jsonb_array_length(p_students) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'SA36B_BATCH'; END IF;
 a:=p_target->>'activity'; g:=p_target->>'grade'; l1:=p_target->>'l1'; l2:=p_target->>'l2'; l3:=p_target->>'l3';
 IF a IS NULL OR a NOT IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์') OR g IS NULL OR g NOT IN ('1','2','3') OR NOT (p_target ?& ARRAY['l1','l2','l3']) THEN RAISE EXCEPTION 'SA36B_TARGET'; END IF;
 -- Prevent a concurrent import or roster edit changing membership during validation.
 LOCK TABLE public.system_settings,public.student_database IN SHARE MODE;
 LOCK TABLE public.uniform_activities IN SHARE ROW EXCLUSIVE MODE;
 IF (SELECT count(*) FROM public.system_settings)<>1 OR (SELECT min(academic_year) FROM public.system_settings) IS DISTINCT FROM '2569' THEN RAISE EXCEPTION 'SA36B_YEAR'; END IF;
 -- Destination must already exist with a single, valid current-year roster member.
 IF NOT EXISTS(SELECT 1 FROM public.uniform_activities u JOIN public.student_database s ON s.student_id_card=u.student_id_card AND s.is_active
  WHERE u.academic_year='2569' AND u.activity_name=a AND regexp_replace(btrim(u.grade_level),'^ม[.]?\s*','')=g
  AND regexp_replace(btrim(s.grade_level),'^ม[.]?\s*','')=g AND btrim(s.classroom)=btrim(u.classroom) AND btrim(s.classroom)<>'' AND btrim(s.student_id_card)<>''
  AND u.level_1 IS NOT DISTINCT FROM l1 AND u.level_2 IS NOT DISTINCT FROM l2 AND u.level_3 IS NOT DISTINCT FROM l3
  AND (SELECT count(*) FROM public.uniform_activities z WHERE z.academic_year='2569' AND btrim(z.student_id_card)=btrim(u.student_id_card))=1
  AND (SELECT count(*) FROM public.student_database z WHERE z.is_active AND btrim(z.student_id_card)=btrim(s.student_id_card))=1) THEN RAISE EXCEPTION 'SA36B_TARGET_MISSING'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_students) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR coalesce(item->>'master_id','') !~ '^[1-9][0-9]{0,17}$' OR jsonb_typeof(item->'expected') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'SA36B_INVALID'; END IF;
  mid:=(item->>'master_id')::bigint; expected:=item->'expected';
  IF mid=ANY(seen) THEN RAISE EXCEPTION 'SA36B_DUPLICATE'; END IF; seen:=array_append(seen,mid);
  SELECT * INTO m FROM public.student_database WHERE id=mid AND is_active;
  IF NOT FOUND OR coalesce(btrim(m.student_id_card),'')='' OR coalesce(btrim(m.classroom),'')='' OR regexp_replace(btrim(m.grade_level),'^ม[.]?\s*','') IS DISTINCT FROM g THEN RAISE EXCEPTION 'SA36B_MASTER'; END IF;
  IF (SELECT count(*) FROM public.student_database s WHERE s.is_active AND btrim(s.student_id_card)=btrim(m.student_id_card))<>1 OR (SELECT count(*) FROM public.uniform_activities u WHERE u.academic_year='2569' AND btrim(u.student_id_card)=btrim(m.student_id_card))<>1 THEN RAISE EXCEPTION 'SA36B_AMBIGUOUS'; END IF;
  SELECT * INTO r FROM public.uniform_activities u WHERE u.academic_year='2569' AND u.student_id_card=m.student_id_card FOR UPDATE;
  IF NOT FOUND OR r.activity_name IS DISTINCT FROM a OR regexp_replace(btrim(r.grade_level),'^ม[.]?\s*','') IS DISTINCT FROM g OR btrim(r.classroom) IS DISTINCT FROM btrim(m.classroom) THEN RAISE EXCEPTION 'SA36B_SCOPE'; END IF;
  oldscope:=jsonb_build_object('id',r.id::text,'activity',r.activity_name,'grade',r.grade_level,'room',r.classroom,'l1',r.level_1,'l2',r.level_2,'l3',r.level_3);
  IF oldscope IS DISTINCT FROM expected THEN RAISE EXCEPTION 'SA36B_STALE'; END IF;
  IF r.level_1 IS NOT DISTINCT FROM l1 AND r.level_2 IS NOT DISTINCT FROM l2 AND r.level_3 IS NOT DISTINCT FROM l3 THEN RAISE EXCEPTION 'SA36B_NO_CHANGE'; END IF;
  oldrow:=to_jsonb(r);
  UPDATE public.uniform_activities u SET level_1=l1,level_2=l2,level_3=l3 WHERE u.id=r.id RETURNING to_jsonb(u) INTO newrow;
  IF (newrow-ARRAY['level_1','level_2','level_3']) IS DISTINCT FROM (oldrow-ARRAY['level_1','level_2','level_3']) THEN RAISE EXCEPTION 'SA36B_UNEXPECTED_CHANGE'; END IF;
  newscope:=oldscope||jsonb_build_object('l1',l1,'l2',l2,'l3',l3);
  INSERT INTO public.sa_uniform_student_move_audit_24b(batch_id,academic_year,student_master_id,roster_id,before_scope,after_scope,reason,actor_user_id,actor_email)
  VALUES(batch,'2569',mid,r.id,oldscope,newscope,btrim(p_reason),p_actor,email);
  moved:=moved+1;
 END LOOP;
 RETURN jsonb_build_object('moved',moved,'batch_id',batch);
END;$fn$;
REVOKE ALL ON FUNCTION public.sa36b_move_students(jsonb,jsonb,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa36b_move_students(jsonb,jsonb,text,uuid,text) TO service_role;
DO $verify$
BEGIN
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated']) r(role_name) CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p(priv) WHERE has_table_privilege(r.role_name,'public.sa_uniform_student_move_audit_24b',p.priv)) OR has_function_privilege('anon','public.sa36b_move_students(jsonb,jsonb,text,uuid,text)','EXECUTE') OR has_function_privilege('authenticated','public.sa36b_move_students(jsonb,jsonb,text,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'SA36B_PUBLIC_ACCESS'; END IF;
 IF NOT has_function_privilege('service_role','public.sa36b_move_students(jsonb,jsonb,text,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'SA36B_SERVER_ACCESS'; END IF;
 -- Invalid actor cannot mutate anything. No real student move during setup.
 BEGIN
  PERFORM public.sa36b_move_students('[]'::jsonb,'{}'::jsonb,'test',NULL,NULL);
  RAISE EXCEPTION 'SA36B_UNEXPECTED_SUCCESS';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'SA36B_ACTOR' THEN RAISE; END IF; END;
END;$verify$;
SELECT 'READY_SA36B_STUDENT_MOVE' AS status,(SELECT count(*) FROM public.uniform_activities WHERE academic_year='2569') AS roster_rows,(SELECT count(*) FROM public.sa_uniform_student_move_audit_24b) AS audit_rows;
NOTIFY pgrst,'reload schema';
COMMIT;
