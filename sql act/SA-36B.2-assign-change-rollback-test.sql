-- SA-36B.2: assign missing roster / change activity without historical results. Existing move RPC unchanged.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $check$
BEGIN
 IF to_regclass('public.sa_uniform_student_move_audit_24b') IS NULL OR to_regprocedure('public.sa36b_move_students(jsonb,jsonb,text,uuid,text)') IS NULL THEN RAISE EXCEPTION 'SA36B2_B1_REQUIRED'; END IF;
 IF (SELECT count(*) FROM public.system_settings)<>1 OR (SELECT min(academic_year) FROM public.system_settings) IS DISTINCT FROM '2569' THEN RAISE EXCEPTION 'SA36B2_YEAR'; END IF;
END;$check$;
CREATE OR REPLACE FUNCTION public.sa36b2_assign_or_change(p_students jsonb,p_target jsonb,p_reason text,p_actor uuid,p_email text,p_operation text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $fn$
DECLARE
 email text; a text; g text; l1 text; l2 text; l3 text; item jsonb; expected jsonb;
 mid bigint; m public.student_database%ROWTYPE; r public.uniform_activities%ROWTYPE;
 oldrow jsonb; newrow jsonb; oldscope jsonb; newscope jsonb; batch uuid:=gen_random_uuid(); moved integer:=0;
 seen bigint[]:=ARRAY[]::bigint[];
BEGIN
 IF p_operation IS NULL OR p_operation NOT IN ('assign','change') THEN RAISE EXCEPTION 'SA36B2_INVALID'; END IF;
 SELECT lower(btrim(u.email)) INTO email FROM auth.users u JOIN public.profiles p ON p.id=u.id
 WHERE u.id=p_actor AND u.email_confirmed_at IS NOT NULL AND p.role='admin'
 AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google');
 IF email IS NULL OR email IS DISTINCT FROM lower(btrim(p_email)) OR email !~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$' THEN RAISE EXCEPTION 'SA36B2_ACTOR'; END IF;
 IF jsonb_typeof(p_students) IS DISTINCT FROM 'array' OR jsonb_typeof(p_target) IS DISTINCT FROM 'object' OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'SA36B2_INVALID'; END IF;
 IF jsonb_array_length(p_students) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'SA36B2_BATCH'; END IF;
 a:=p_target->>'activity'; g:=p_target->>'grade'; l1:=p_target->>'l1'; l2:=p_target->>'l2'; l3:=p_target->>'l3';
 IF a IS NULL OR a NOT IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์') OR g IS NULL OR g NOT IN ('1','2','3') OR NOT (p_target ?& ARRAY['l1','l2','l3']) THEN RAISE EXCEPTION 'SA36B2_TARGET'; END IF;
 -- Prevent a concurrent import or roster edit changing membership during validation.
 LOCK TABLE public.system_settings,public.student_database IN SHARE MODE;
 LOCK TABLE public.uniform_activities IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE public.attendance_records IN SHARE MODE;
 IF (SELECT count(*) FROM public.system_settings)<>1 OR (SELECT min(academic_year) FROM public.system_settings) IS DISTINCT FROM '2569' THEN RAISE EXCEPTION 'SA36B2_YEAR'; END IF;
 -- Destination must already exist with a single, valid current-year roster member.
 IF NOT EXISTS(SELECT 1 FROM public.uniform_activities u JOIN public.student_database s ON s.student_id_card=u.student_id_card AND s.is_active
  WHERE u.academic_year='2569' AND u.activity_name=a AND regexp_replace(btrim(u.grade_level),'^ม[.]?\s*','')=g
  AND regexp_replace(btrim(s.grade_level),'^ม[.]?\s*','')=g AND btrim(s.classroom)=btrim(u.classroom) AND btrim(s.classroom)<>'' AND btrim(s.student_id_card)<>''
  AND u.level_1 IS NOT DISTINCT FROM l1 AND u.level_2 IS NOT DISTINCT FROM l2 AND u.level_3 IS NOT DISTINCT FROM l3
  AND (SELECT count(*) FROM public.uniform_activities z WHERE z.academic_year='2569' AND btrim(z.student_id_card)=btrim(u.student_id_card))=1
  AND (SELECT count(*) FROM public.student_database z WHERE z.is_active AND btrim(z.student_id_card)=btrim(s.student_id_card))=1) THEN RAISE EXCEPTION 'SA36B2_TARGET_MISSING'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_students) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR coalesce(item->>'master_id','') !~ '^[1-9][0-9]{0,17}$' OR NOT (item ? 'expected') THEN RAISE EXCEPTION 'SA36B2_INVALID'; END IF;
  mid:=(item->>'master_id')::bigint; expected:=item->'expected';
  IF mid=ANY(seen) THEN RAISE EXCEPTION 'SA36B2_DUPLICATE'; END IF; seen:=array_append(seen,mid);
  SELECT * INTO m FROM public.student_database WHERE id=mid AND is_active;
  IF NOT FOUND OR coalesce(btrim(m.student_id_card),'')='' OR coalesce(btrim(m.classroom),'')='' OR regexp_replace(btrim(m.grade_level),'^ม[.]?\s*','') IS DISTINCT FROM g THEN RAISE EXCEPTION 'SA36B2_MASTER'; END IF;
  IF coalesce(btrim(m.full_name),'')='' THEN RAISE EXCEPTION 'SA36B2_MASTER'; END IF;
  IF (SELECT count(*) FROM public.student_database s WHERE s.is_active AND btrim(s.student_id_card)=btrim(m.student_id_card))<>1 THEN RAISE EXCEPTION 'SA36B2_AMBIGUOUS'; END IF;
  -- History is not reliably year-scoped. Fail closed on any legacy uniform history.
  IF EXISTS(SELECT 1 FROM public.attendance_records h WHERE (h.activity_type='UNIFORM' OR upper(coalesce(h.activity_id,'')) LIKE 'UNIFORM%') AND (btrim(h.student_key)=btrim(m.student_id_card) OR btrim(h.student_id_card)=btrim(m.student_id_card)))
   OR EXISTS(SELECT 1 FROM public.uniform_activities h WHERE btrim(h.student_id_card)=btrim(m.student_id_card) AND ((h.attendance IS NOT NULL AND h.attendance NOT IN ('{}'::jsonb,'[]'::jsonb,'null'::jsonb)) OR coalesce(h.total_present,0)<>0 OR coalesce(btrim(h.evaluation_result),'')<>'')) THEN RAISE EXCEPTION 'SA36B2_HISTORY'; END IF;
  IF p_operation='assign' THEN
   IF expected IS DISTINCT FROM 'null'::jsonb OR EXISTS(SELECT 1 FROM public.uniform_activities u WHERE u.academic_year='2569' AND btrim(u.student_id_card)=btrim(m.student_id_card)) THEN RAISE EXCEPTION 'SA36B2_STALE'; END IF;
   oldscope:=jsonb_build_object('operation','assign');
   INSERT INTO public.uniform_activities( id,academic_year,student_id_card,full_name,grade_level,classroom,no,gender,activity_name,level_1,level_2,level_3,attendance,total_present,evaluation_result)
   VALUES(gen_random_uuid(),'2569',m.student_id_card,m.full_name,m.grade_level,m.classroom,m.no::text,m.gender,a,l1,l2,l3,NULL,NULL,NULL) RETURNING * INTO r;
   IF r.academic_year IS DISTINCT FROM '2569' OR r.student_id_card IS DISTINCT FROM m.student_id_card OR r.activity_name IS DISTINCT FROM a OR r.full_name IS DISTINCT FROM m.full_name OR r.grade_level IS DISTINCT FROM m.grade_level OR r.classroom IS DISTINCT FROM m.classroom OR r.no IS DISTINCT FROM m.no::text OR r.gender IS DISTINCT FROM m.gender OR r.level_1 IS DISTINCT FROM l1 OR r.level_2 IS DISTINCT FROM l2 OR r.level_3 IS DISTINCT FROM l3 OR r.attendance IS NOT NULL OR r.total_present IS NOT NULL OR r.evaluation_result IS NOT NULL THEN RAISE EXCEPTION 'SA36B2_UNEXPECTED_CHANGE'; END IF;
   newscope:=jsonb_build_object('id',r.id::text,'activity',r.activity_name,'grade',r.grade_level,'room',r.classroom,'l1',r.level_1,'l2',r.level_2,'l3',r.level_3,'operation','assign');
  ELSE
   IF jsonb_typeof(expected) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM public.uniform_activities u WHERE u.academic_year='2569' AND btrim(u.student_id_card)=btrim(m.student_id_card))<>1 THEN RAISE EXCEPTION 'SA36B2_AMBIGUOUS'; END IF;
   SELECT * INTO r FROM public.uniform_activities u WHERE u.academic_year='2569' AND u.student_id_card=m.student_id_card FOR UPDATE;
   IF NOT FOUND OR r.activity_name IS NULL OR r.activity_name NOT IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์') OR r.activity_name=a OR regexp_replace(btrim(r.grade_level),'^ม[.]?\s*','') IS DISTINCT FROM g OR btrim(r.classroom) IS DISTINCT FROM btrim(m.classroom) THEN RAISE EXCEPTION 'SA36B2_SCOPE'; END IF;
   oldscope:=jsonb_build_object('id',r.id::text,'activity',r.activity_name,'grade',r.grade_level,'room',r.classroom,'l1',r.level_1,'l2',r.level_2,'l3',r.level_3);
   IF oldscope IS DISTINCT FROM expected THEN RAISE EXCEPTION 'SA36B2_STALE'; END IF;
   oldrow:=to_jsonb(r);
   UPDATE public.uniform_activities u SET activity_name=a,level_1=l1,level_2=l2,level_3=l3 WHERE u.id=r.id RETURNING to_jsonb(u) INTO newrow;
   IF (newrow-ARRAY['activity_name','level_1','level_2','level_3']) IS DISTINCT FROM (oldrow-ARRAY['activity_name','level_1','level_2','level_3']) THEN RAISE EXCEPTION 'SA36B2_UNEXPECTED_CHANGE'; END IF;
   newscope:=oldscope||jsonb_build_object('activity',a,'l1',l1,'l2',l2,'l3',l3,'operation','change');
  END IF;
  INSERT INTO public.sa_uniform_student_move_audit_24b(batch_id,academic_year,student_master_id,roster_id,before_scope,after_scope,reason,actor_user_id,actor_email)
  VALUES(batch,'2569',mid,r.id,oldscope,newscope,btrim(p_reason),p_actor,email);
  moved:=moved+1;
 END LOOP;
 RETURN jsonb_build_object('moved',moved,'batch_id',batch);
END;$fn$;
REVOKE ALL ON FUNCTION public.sa36b2_assign_or_change(jsonb,jsonb,text,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa36b2_assign_or_change(jsonb,jsonb,text,uuid,text,text) TO service_role;
DO $verify$
BEGIN
 IF has_function_privilege('anon','public.sa36b2_assign_or_change(jsonb,jsonb,text,uuid,text,text)','EXECUTE') OR has_function_privilege('authenticated','public.sa36b2_assign_or_change(jsonb,jsonb,text,uuid,text,text)','EXECUTE') OR NOT has_function_privilege('service_role','public.sa36b2_assign_or_change(jsonb,jsonb,text,uuid,text,text)','EXECUTE') THEN RAISE EXCEPTION 'SA36B2_ACCESS'; END IF;
 BEGIN
  PERFORM public.sa36b2_assign_or_change('[]'::jsonb,'{}'::jsonb,'test',NULL,NULL,'assign');
  RAISE EXCEPTION 'SA36B2_UNEXPECTED_SUCCESS';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'SA36B2_ACTOR' THEN RAISE; END IF; END;
 -- Validate column compatibility at install without touching student records.
 PERFORM id,academic_year,student_id_card,full_name,grade_level,classroom,no,gender,activity_name,level_1,level_2,level_3,attendance,total_present,evaluation_result FROM public.uniform_activities LIMIT 0;
 PERFORM id,student_id_card,full_name,grade_level,classroom,no,gender,is_active FROM public.student_database LIMIT 0;
 PERFORM student_key,student_id_card,activity_type,activity_id FROM public.attendance_records LIMIT 0;
END;$verify$;
-- Exercise INSERT and cross-activity UPDATE on one eligible missing student inside
-- an exception subtransaction. The sentinel rolls back BOTH writes and both audit rows.
CREATE TEMP TABLE sa36b2_test_result(result text) ON COMMIT DROP;
DO $test$
DECLARE actor_id uuid; actor_email text; mid bigint; card text; grade text; t1 jsonb; t2 jsonb; snap jsonb; ans jsonb; n_before bigint; a_before bigint;
BEGIN
 SELECT u.id,lower(btrim(u.email)) INTO actor_id,actor_email FROM auth.users u JOIN public.profiles p ON p.id=u.id WHERE p.role='admin' AND u.email_confirmed_at IS NOT NULL AND lower(btrim(u.email)) ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$' AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google') ORDER BY u.id LIMIT 1;
 IF actor_id IS NULL THEN INSERT INTO pg_temp.sa36b2_test_result VALUES('SKIP_NO_ADMIN'); RETURN; END IF;
 LOCK TABLE public.system_settings,public.student_database IN SHARE MODE;
 LOCK TABLE public.uniform_activities IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE public.attendance_records IN SHARE MODE;
 WITH units AS (
 SELECT DISTINCT u.activity_name AS activity,regexp_replace(btrim(u.grade_level),'^ม[.]?\s*','') AS grade,u.level_1 AS l1,u.level_2 AS l2,u.level_3 AS l3
 FROM public.uniform_activities u JOIN public.student_database s ON s.student_id_card=u.student_id_card AND s.is_active
 WHERE u.academic_year='2569' AND u.activity_name IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์') AND regexp_replace(btrim(s.grade_level),'^ม[.]?\s*','')=regexp_replace(btrim(u.grade_level),'^ม[.]?\s*','') AND btrim(s.classroom)=btrim(u.classroom) AND btrim(s.classroom)<>'' AND btrim(s.student_id_card)<>''
 AND (SELECT count(*) FROM public.uniform_activities z WHERE z.academic_year='2569' AND btrim(z.student_id_card)=btrim(u.student_id_card))=1 AND (SELECT count(*) FROM public.student_database z WHERE z.is_active AND btrim(z.student_id_card)=btrim(s.student_id_card))=1
 ), pairs AS (SELECT DISTINCT ON (x.grade) x.grade,to_jsonb(x) AS t1,to_jsonb(y) AS t2 FROM units x JOIN units y ON x.grade=y.grade AND x.activity<y.activity ORDER BY x.grade,to_jsonb(x)::text,to_jsonb(y)::text)
 SELECT m.id,m.student_id_card,p.grade,p.t1,p.t2 INTO mid,card,grade,t1,t2 FROM public.student_database m JOIN pairs p ON p.grade=regexp_replace(btrim(m.grade_level),'^ม[.]?\s*','')
 WHERE m.is_active AND p.grade IN ('1','2','3') AND coalesce(btrim(m.student_id_card),'')<>'' AND coalesce(btrim(m.full_name),'')<>'' AND coalesce(btrim(m.classroom),'')<>''
 AND (SELECT count(*) FROM public.student_database z WHERE z.is_active AND btrim(z.student_id_card)=btrim(m.student_id_card))=1
 AND NOT EXISTS(SELECT 1 FROM public.uniform_activities u WHERE u.academic_year='2569' AND btrim(u.student_id_card)=btrim(m.student_id_card))
 AND NOT EXISTS(SELECT 1 FROM public.attendance_records h WHERE (h.activity_type='UNIFORM' OR upper(coalesce(h.activity_id,'')) LIKE 'UNIFORM%') AND (btrim(h.student_key)=btrim(m.student_id_card) OR btrim(h.student_id_card)=btrim(m.student_id_card)))
 AND NOT EXISTS(SELECT 1 FROM public.uniform_activities h WHERE btrim(h.student_id_card)=btrim(m.student_id_card) AND ((h.attendance IS NOT NULL AND h.attendance NOT IN ('{}'::jsonb,'[]'::jsonb,'null'::jsonb)) OR coalesce(h.total_present,0)<>0 OR coalesce(btrim(h.evaluation_result),'')<>''))
 ORDER BY m.id,p.t1::text,p.t2::text LIMIT 1;
 IF mid IS NULL THEN INSERT INTO pg_temp.sa36b2_test_result VALUES('SKIP_NO_ELIGIBLE_MISSING'); RETURN; END IF;
 SELECT count(*) INTO n_before FROM public.uniform_activities WHERE academic_year='2569';
 SELECT count(*) INTO a_before FROM public.sa_uniform_student_move_audit_24b;
 BEGIN
  ans:=public.sa36b2_assign_or_change(jsonb_build_array(jsonb_build_object('master_id',mid,'expected',NULL)),t1,'SA36B2 rollback test',actor_id,actor_email,'assign');
  IF (ans->>'moved')::int IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'SA36B2_TEST_ASSIGN'; END IF;
  SELECT jsonb_build_object('id',r.id::text,'activity',r.activity_name,'grade',r.grade_level,'room',r.classroom,'l1',r.level_1,'l2',r.level_2,'l3',r.level_3) INTO snap FROM public.uniform_activities r WHERE r.academic_year='2569' AND r.student_id_card=card;
  IF snap->>'activity' IS DISTINCT FROM t1->>'activity' THEN RAISE EXCEPTION 'SA36B2_TEST_ASSIGN_SCOPE'; END IF;
  ans:=public.sa36b2_assign_or_change(jsonb_build_array(jsonb_build_object('master_id',mid,'expected',snap)),t2,'SA36B2 rollback test',actor_id,actor_email,'change');
  IF (ans->>'moved')::int IS DISTINCT FROM 1 OR NOT EXISTS(SELECT 1 FROM public.uniform_activities r WHERE r.id=(snap->>'id')::uuid AND r.activity_name=t2->>'activity' AND r.academic_year='2569') THEN RAISE EXCEPTION 'SA36B2_TEST_CHANGE'; END IF;
  IF (SELECT count(*) FROM public.uniform_activities WHERE academic_year='2569')<>n_before+1 OR (SELECT count(*) FROM public.sa_uniform_student_move_audit_24b)<>a_before+2 THEN RAISE EXCEPTION 'SA36B2_TEST_COUNTS'; END IF;
  RAISE EXCEPTION 'SA36B2_TEST_SENTINEL';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'SA36B2_TEST_SENTINEL' THEN RAISE; END IF;
 END;
 IF (SELECT count(*) FROM public.uniform_activities WHERE academic_year='2569')<>n_before OR (SELECT count(*) FROM public.sa_uniform_student_move_audit_24b)<>a_before OR EXISTS(SELECT 1 FROM public.uniform_activities r WHERE r.academic_year='2569' AND btrim(r.student_id_card)=btrim(card)) THEN RAISE EXCEPTION 'SA36B2_TEST_ROLLBACK'; END IF;
 INSERT INTO pg_temp.sa36b2_test_result VALUES('PASS_ASSIGN_CHANGE_ROLLED_BACK');
END;$test$;

SELECT 'PASS_SA36B2_SCHEMA_ROLLBACK' AS status,(SELECT result FROM pg_temp.sa36b2_test_result) AS functional_test,(SELECT count(*) FROM public.uniform_activities WHERE academic_year='2569') AS roster_rows,(SELECT count(*) FROM public.sa_uniform_student_move_audit_24b) AS audit_rows;
ROLLBACK;
