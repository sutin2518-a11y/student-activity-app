-- v33.59.4L.9.8: school-account-only helper registration. No existing RPC replaced.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF to_regclass('public.sports_cert_personnel_594l7') IS NULL OR to_regclass('public.sports_cert_personnel_issued_594l8b') IS NULL OR to_regclass('public.sports_cert_number_claims_594l8b') IS NULL OR to_regclass('public.sports_school_accounts') IS NULL OR to_regclass('public.sports_competition_schools') IS NULL OR to_regclass('sports_cert_auto_594l_private.config') IS NULL THEN RAISE EXCEPTION 'STOP: missing school account or certificate prerequisite'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.sports_cert_personnel_594l7'::regclass AND tgname='sports_cert_personnel_auto_594l8b' AND tgenabled IN ('O','A')) THEN RAISE EXCEPTION 'STOP: existing automatic numbering trigger not enabled'; END IF;
END $$;
CREATE TEMP TABLE helpers98_before ON COMMIT DROP AS SELECT (SELECT count(*) FROM public.sports_cert_personnel_594l7) roster,(SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b) personnel,(SELECT count(*) FROM public.sports_cert_official_numbers) sports,(SELECT count(*) FROM public.sports_cert_number_claims_594l8b) claims;
-- Canonical school name, allowing only whitespace and the standard school prefix.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.school_name_key_594l98(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT lower(regexp_replace(regexp_replace(btrim(coalesce(p,'')),'[[:space:]]+','','g'),'^โรงเรียน','')) $$;
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.school_helper_scope_594l98() RETURNS TABLE(comp uuid,school_id uuid,school_name text,school_key text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน' USING ERRCODE='42501'; END IF;
 SELECT c.id,a.school_id,s.name INTO comp,school_id,school_name FROM public.sports_school_accounts a JOIN public.sports_competitions c ON c.id=a.competition_id JOIN public.sports_schools s ON s.id=a.school_id
 WHERE a.user_id=auth.uid() AND a.is_active AND c.slug='phayao-secondary-group-sports-2569'
 AND EXISTS(SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=a.user_id AND r.is_active AND r.role='school_manager' AND r.school_id=a.school_id AND r.competition_id=c.id)
 AND EXISTS(SELECT 1 FROM public.sports_competition_schools cs WHERE cs.competition_id=c.id AND cs.school_id=a.school_id);
 IF NOT FOUND THEN RAISE EXCEPTION 'เฉพาะบัญชีโรงเรียนที่เปิดใช้งาน' USING ERRCODE='42501'; END IF;
 school_key:=sports_cert_auto_594l_private.school_name_key_594l98(school_name);
 IF school_key='' OR (SELECT count(*) FROM public.sports_competition_schools cs JOIN public.sports_schools s ON s.id=cs.school_id WHERE cs.competition_id=comp AND sports_cert_auto_594l_private.school_name_key_594l98(s.name)=school_key)<>1 THEN RAISE EXCEPTION 'ชื่อโรงเรียนกำกวม กรุณาติดต่อแม่แอดมิน' USING ERRCODE='42501'; END IF;
 RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.school_name_key_594l98(text),sports_cert_auto_594l_private.school_helper_scope_594l98() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_school_helpers_list_594l98() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.school_helper_scope_594l98();
 RETURN jsonb_build_object('school_name',s.school_name,'enabled',coalesce((SELECT enabled FROM sports_cert_auto_594l_private.config WHERE competition_id=s.comp),false),'rows',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'full_name',p.full_name,'sport',p.sport,'duty',p.duty,'student_code',p.student_code,'updated_at',p.updated_at,'ever_issued',EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b j WHERE j.personnel_id=p.id),'certificate_id',i.id,'official_number',CASE WHEN i.id IS NOT NULL THEN i.number_no::text||'/'||i.year_be END) ORDER BY p.full_name,p.sport,p.duty,p.id) FROM public.sports_cert_personnel_594l7 p LEFT JOIN public.sports_cert_personnel_issued_594l8b i ON i.personnel_id=p.id AND i.competition_id=s.comp AND i.revoked_at IS NULL AND i.category='helper' AND sports_cert_auto_594l_private.school_name_key_594l98(i.organization)=s.school_key WHERE p.competition_id=s.comp AND p.category='helper' AND p.source='manual' AND p.active AND sports_cert_auto_594l_private.school_name_key_594l98(p.organization)=s.school_key),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.sports_school_helpers_save_594l98(p_rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; r jsonb; nm text; sp text; dt text; sc text; rid bigint; affected int; added int:=0; edited int:=0; skipped int:=0;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.school_helper_scope_594l98();
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ข้อมูลต้องเป็นรายการ'; END IF;
 IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'บันทึกได้ครั้งละ 1–50 รายการ'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(594107,2569);
 -- Recheck scope after waiting for the shared personnel lock.
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.school_helper_scope_594l98();
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  IF jsonb_typeof(r) IS DISTINCT FROM 'object' OR r ?| ARRAY['organization','school_id','competition_id','category','source','active','official_number','number_no'] THEN RAISE EXCEPTION 'ไม่อนุญาตให้ระบุโรงเรียน ประเภท หรือเลขเกียรติบัตรเอง' USING ERRCODE='42501'; END IF;
  nm:=btrim(regexp_replace(coalesce(r->>'full_name',''),'[[:space:]]+',' ','g')); sp:=btrim(coalesce(r->>'sport','')); dt:=btrim(regexp_replace(coalesce(r->>'duty',''),'[[:space:]]+',' ','g')); sc:=btrim(coalesce(r->>'student_code',''));
  IF length(nm) NOT BETWEEN 1 AND 250 OR length(dt) NOT BETWEEN 1 AND 250 OR length(sc)>30 OR sp NOT IN ('','ฟุตบอล','ฟุตซอล','บาสเกตบอล','วอลเลย์บอล','เซปักตะกร้อ','เปตอง','เทเบิลเทนนิส','มวยสากล','กรีฑา','E-Sport (RoV)') THEN RAISE EXCEPTION 'กรุณาตรวจชื่อ หน้าที่ ประเภทกีฬา และรหัสนักเรียน'; END IF;
  rid:=nullif(r->>'id','')::bigint;
  IF rid IS NOT NULL THEN
   PERFORM 1 FROM public.sports_cert_personnel_594l7 p WHERE p.id=rid AND p.competition_id=s.comp AND p.category='helper' AND p.source='manual' AND p.active AND sports_cert_auto_594l_private.school_name_key_594l98(p.organization)=s.school_key AND p.updated_at=(r->>'updated_at')::timestamptz FOR UPDATE;
   IF NOT FOUND OR EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b i WHERE i.personnel_id=rid) THEN RAISE EXCEPTION 'แก้ไขได้เฉพาะรายชื่อโรงเรียนตนที่ยังไม่เคยออกเลข กรุณาติดต่อแม่แอดมิน' USING ERRCODE='42501'; END IF;
  END IF;
  -- Conservative duplicate match, including paused records and missing/different student codes.
  IF EXISTS(SELECT 1 FROM public.sports_cert_personnel_594l7 p WHERE p.competition_id=s.comp AND p.category='helper' AND p.source='manual' AND sports_cert_auto_594l_private.school_name_key_594l98(p.organization)=s.school_key AND (rid IS NULL OR p.id<>rid) AND (lower(btrim(regexp_replace(p.full_name,'[[:space:]]+',' ','g')))=lower(nm) OR (sc<>'' AND btrim(p.student_code)=sc)) AND lower(btrim(p.sport))=lower(sp) AND lower(btrim(regexp_replace(p.duty,'[[:space:]]+',' ','g')))=lower(dt)) THEN skipped:=skipped+1; CONTINUE; END IF;
  IF rid IS NULL THEN
   INSERT INTO public.sports_cert_personnel_594l7(competition_id,category,full_name,organization,sport,duty,student_code,created_by,updated_by) VALUES(s.comp,'helper',nm,s.school_name,sp,dt,sc,auth.uid(),auth.uid()) ON CONFLICT DO NOTHING;
   GET DIAGNOSTICS affected=ROW_COUNT; added:=added+affected; skipped:=skipped+1-affected;
  ELSE
   UPDATE public.sports_cert_personnel_594l7 SET full_name=nm,sport=sp,duty=dt,student_code=sc,updated_by=auth.uid(),updated_at=clock_timestamp() WHERE id=rid;
   edited:=edited+1;
  END IF;
 END LOOP;
 RETURN jsonb_build_object('added',added,'edited',edited,'skipped',skipped);
END $$;
CREATE OR REPLACE FUNCTION public.sports_school_helpers_print_594l98(p_ids bigint[]) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; docs jsonb; templates jsonb;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.school_helper_scope_594l98();
 IF coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 20 OR array_position(p_ids,NULL) IS NOT NULL OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x)<>cardinality(p_ids) THEN RAISE EXCEPTION 'เลือก 1–20 ฉบับที่ไม่ซ้ำ'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'personnel_id',i.personnel_id,'category',i.category,'full_name',i.full_name,'organization',i.organization,'sport',i.sport,'duty',i.duty,'official_number',i.number_no::text||'/'||i.year_be,'template_id',i.template_id,'allocated_at',i.allocated_at,'revoked_at',i.revoked_at) ORDER BY array_position(p_ids,i.id)),'[]'::jsonb) INTO docs FROM public.sports_cert_personnel_issued_594l8b i JOIN public.sports_cert_personnel_594l7 p ON p.id=i.personnel_id AND p.competition_id=s.comp WHERE i.id=ANY(p_ids) AND i.competition_id=s.comp AND i.revoked_at IS NULL AND i.category='helper' AND p.category='helper' AND p.source='manual' AND p.active AND sports_cert_auto_594l_private.school_name_key_594l98(p.organization)=s.school_key AND sports_cert_auto_594l_private.school_name_key_594l98(i.organization)=s.school_key;
 IF jsonb_array_length(docs)<>cardinality(p_ids) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์หรือเอกสารไม่พร้อมพิมพ์' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'image_data',t.image_data,'fields',t.fields)),'[]'::jsonb) INTO templates FROM public.sports_cert_template_versions t WHERE t.competition_id=s.comp AND t.id IN(SELECT (d->>'template_id')::bigint FROM jsonb_array_elements(docs) d) AND t.fields->>'layout_version'='phulangka-2569-fixed-v4';
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(docs) d WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(templates) t WHERE t->>'id'=d->>'template_id')) THEN RAISE EXCEPTION 'แม่แบบไม่พร้อมพิมพ์'; END IF;
 RETURN jsonb_build_object('documents',docs,'templates',templates);
END $$;
REVOKE ALL ON FUNCTION public.sports_school_helpers_list_594l98(),public.sports_school_helpers_save_594l98(jsonb),public.sports_school_helpers_print_594l98(bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_school_helpers_list_594l98(),public.sports_school_helpers_save_594l98(jsonb),public.sports_school_helpers_print_594l98(bigint[]) TO authenticated;
DO $$ DECLARE f text; a record; other_id bigint; other_cert bigint; j jsonb; BEGIN
 FOREACH f IN ARRAY ARRAY['public.sports_school_helpers_list_594l98()','public.sports_school_helpers_save_594l98(jsonb)','public.sports_school_helpers_print_594l98(bigint[])'] LOOP
  IF has_function_privilege('anon',f,'EXECUTE') OR NOT has_function_privilege('authenticated',f,'EXECUTE') THEN RAISE EXCEPTION 'STOP: unexpected RPC grants'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated']) r(role_name) CROSS JOIN unnest(ARRAY['INSERT','UPDATE','DELETE','SELECT','TRUNCATE']) p(priv) WHERE has_table_privilege(r.role_name,'public.sports_cert_personnel_594l7',p.priv) OR has_table_privilege(r.role_name,'public.sports_cert_personnel_issued_594l8b',p.priv)) THEN RAISE EXCEPTION 'STOP: unexpected direct personnel access'; END IF;
 PERFORM set_config('request.jwt.claim.sub','',true); PERFORM set_config('request.jwt.claims','{}',true);
 BEGIN PERFORM public.sports_school_helpers_list_594l98(); RAISE EXCEPTION 'STOP: no-session list accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.sports_school_helpers_save_594l98('[]'::jsonb); RAISE EXCEPTION 'STOP: no-session save accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.sports_school_helpers_print_594l98(ARRAY[1::bigint]); RAISE EXCEPTION 'STOP: no-session print accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Read-only simulation with a real active school account. No attendance or certificate is created.
 SELECT sa.user_id,sa.competition_id,s.name INTO a FROM public.sports_school_accounts sa JOIN public.sports_competitions c ON c.id=sa.competition_id JOIN public.sports_schools s ON s.id=sa.school_id WHERE sa.is_active AND c.slug='phayao-secondary-group-sports-2569' AND EXISTS(SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=sa.user_id AND r.school_id=sa.school_id AND r.competition_id=c.id AND r.role='school_manager' AND r.is_active) AND EXISTS(SELECT 1 FROM public.sports_competition_schools cs WHERE cs.competition_id=c.id AND cs.school_id=sa.school_id) ORDER BY sa.user_id LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'STOP: no active school account for smoke test'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a.user_id::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a.user_id,'role','authenticated')::text,true);
 j:=public.sports_school_helpers_list_594l98(); IF j->>'school_name' IS DISTINCT FROM a.name THEN RAISE EXCEPTION 'STOP: school scope mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(j->'rows') x LEFT JOIN public.sports_cert_personnel_594l7 p ON p.id=(x->>'id')::bigint WHERE p.id IS NULL OR p.competition_id<>a.competition_id OR p.category<>'helper' OR p.source<>'manual' OR NOT p.active OR sports_cert_auto_594l_private.school_name_key_594l98(p.organization)<>sports_cert_auto_594l_private.school_name_key_594l98(a.name)) THEN RAISE EXCEPTION 'STOP: out-of-scope row returned'; END IF;
 BEGIN PERFORM public.sports_school_helpers_save_594l98('[{"organization":"อื่น","full_name":"test","duty":"test"}]'::jsonb); RAISE EXCEPTION 'STOP: forged school accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 SELECT p.id INTO other_id FROM public.sports_cert_personnel_594l7 p WHERE p.competition_id=a.competition_id AND (p.category<>'helper' OR sports_cert_auto_594l_private.school_name_key_594l98(p.organization)<>sports_cert_auto_594l_private.school_name_key_594l98(a.name)) LIMIT 1;
 IF other_id IS NOT NULL THEN BEGIN PERFORM public.sports_school_helpers_save_594l98(jsonb_build_array(jsonb_build_object('id',other_id,'full_name','test','duty','test','updated_at',(SELECT updated_at FROM public.sports_cert_personnel_594l7 WHERE id=other_id)))); RAISE EXCEPTION 'STOP: foreign row edit accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END IF;
 SELECT i.id INTO other_cert FROM public.sports_cert_personnel_issued_594l8b i WHERE i.competition_id=a.competition_id AND i.revoked_at IS NULL AND (i.category<>'helper' OR sports_cert_auto_594l_private.school_name_key_594l98(i.organization)<>sports_cert_auto_594l_private.school_name_key_594l98(a.name)) LIMIT 1;
 IF other_cert IS NOT NULL THEN BEGIN PERFORM public.sports_school_helpers_print_594l98(ARRAY[other_cert]); RAISE EXCEPTION 'STOP: foreign certificate accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END IF;
 PERFORM set_config('request.jwt.claim.sub','',true); PERFORM set_config('request.jwt.claims','{}',true);
 IF EXISTS(SELECT 1 FROM helpers98_before b WHERE b.roster<>(SELECT count(*) FROM public.sports_cert_personnel_594l7) OR b.personnel<>(SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b) OR b.sports<>(SELECT count(*) FROM public.sports_cert_official_numbers) OR b.claims<>(SELECT count(*) FROM public.sports_cert_number_claims_594l8b)) THEN RAISE EXCEPTION 'STOP: ledger changed during installation (retry during quiet period)'; END IF;
END $$;
SELECT 'READY_SCHOOL_HELPERS_594L98' AS status,roster,personnel,sports,claims,0 AS issued_by_install FROM helpers98_before;
NOTIFY pgrst,'reload schema';
COMMIT;
