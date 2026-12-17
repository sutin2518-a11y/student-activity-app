-- v33.59.4L.9.9: scoped result-official personnel registration. No existing RPC replaced.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF to_regclass('public.sports_cert_personnel_594l7') IS NULL OR to_regclass('public.sports_cert_personnel_issued_594l8b') IS NULL OR to_regclass('public.sports_cert_number_claims_594l8b') IS NULL OR to_regprocedure('public.sports_unified_referee_v1(uuid)') IS NULL OR to_regprocedure('public.sports_esports_can_manage(uuid)') IS NULL OR to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL OR to_regclass('sports_cert_auto_594l_private.config') IS NULL THEN RAISE EXCEPTION 'STOP: missing result official or certificate prerequisite'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.sports_cert_personnel_594l7'::regclass AND tgname='sports_cert_personnel_auto_594l8b' AND tgenabled IN ('O','A')) THEN RAISE EXCEPTION 'STOP: existing automatic numbering trigger not enabled'; END IF;
END $$;
CREATE TEMP TABLE official99_before ON COMMIT DROP AS SELECT (SELECT count(*) FROM public.sports_cert_personnel_594l7) roster,(SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b) personnel,(SELECT count(*) FROM public.sports_cert_official_numbers) sports,(SELECT count(*) FROM public.sports_cert_number_claims_594l8b) claims;
-- Only current result assignments and existing RoV delegation grant sport scope.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.result_personnel_scope_594l99() RETURNS TABLE(comp uuid,allowed_sports text[]) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบด้วยบัญชีกรรมการ' USING ERRCODE='42501'; END IF;
 SELECT c.id INTO STRICT comp FROM public.sports_competitions c WHERE c.slug='phayao-secondary-group-sports-2569';
 SELECT coalesce(array_agg(DISTINCT m.label ORDER BY m.label),ARRAY[]::text[]) INTO allowed_sports
 FROM public.sports_events e JOIN (VALUES ('FB','ฟุตบอล'),('FS','ฟุตซอล'),('BB','บาสเกตบอล'),('VB','วอลเลย์บอล'),('ST','เซปักตะกร้อ'),('PT','เปตอง'),('TT','เทเบิลเทนนิส'),('BX','มวยสากล'),('AT','กรีฑา'),('ES','E-Sport (RoV)')) m(code,label) ON split_part(e.event_code,'-',2)=m.code
 WHERE e.competition_id=comp AND e.event_code LIKE 'GS3-%' AND e.status<>'draft'
 AND (public.sports_stage3_admin(comp) IS TRUE OR public.sports_unified_referee_v1(e.id) IS TRUE OR (m.code='ES' AND e.event_code IN ('GS3-ES-SM','GS3-ES-SF') AND public.sports_esports_can_manage(comp) IS TRUE));
 IF cardinality(allowed_sports)=0 THEN RAISE EXCEPTION 'บัญชีนี้ไม่ได้รับมอบหมายบันทึกผลกีฬา' USING ERRCODE='42501'; END IF;
 RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.result_personnel_scope_594l99() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_result_personnel_list_594l99() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.result_personnel_scope_594l99();
 RETURN jsonb_build_object('allowed_sports',s.allowed_sports,'enabled',coalesce((SELECT enabled FROM sports_cert_auto_594l_private.config WHERE competition_id=s.comp),false),'rows',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'category',p.category,'full_name',p.full_name,'organization',p.organization,'sport',p.sport,'duty',p.duty,'updated_at',p.updated_at,'ever_issued',EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b j WHERE j.personnel_id=p.id),'certificate_id',i.id,'official_number',CASE WHEN i.id IS NOT NULL THEN i.number_no::text||'/'||i.year_be END) ORDER BY p.sport,p.category,p.full_name,p.id) FROM public.sports_cert_personnel_594l7 p LEFT JOIN public.sports_cert_personnel_issued_594l8b i ON i.personnel_id=p.id AND i.competition_id=s.comp AND i.revoked_at IS NULL AND i.category=p.category AND i.sport=p.sport WHERE p.competition_id=s.comp AND p.category IN ('organizer','judge') AND p.source='manual' AND p.active AND p.sport=ANY(s.allowed_sports)),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.sports_result_personnel_save_594l99(p_rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; r jsonb; nm text; sp text; dt text; org text; cat text; cat_value public.sports_cert_personnel_594l7.category%TYPE; rid bigint; affected int; added int:=0; edited int:=0; skipped int:=0;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.result_personnel_scope_594l99();
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ข้อมูลต้องเป็นรายการ'; END IF;
 IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'บันทึกได้ครั้งละ 1–50 รายการ'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(594107,2569);
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.result_personnel_scope_594l99();
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  IF jsonb_typeof(r) IS DISTINCT FROM 'object' OR r ?| ARRAY['school_id','competition_id','source','active','official_number','number_no','student_code'] THEN RAISE EXCEPTION 'ไม่อนุญาตให้กำหนดข้อมูลระบบเอง' USING ERRCODE='42501'; END IF;
  cat:=coalesce(r->>'category',''); sp:=btrim(coalesce(r->>'sport','')); nm:=btrim(regexp_replace(coalesce(r->>'full_name',''),'[[:space:]]+',' ','g')); org:=btrim(regexp_replace(coalesce(r->>'organization',''),'[[:space:]]+',' ','g')); dt:=btrim(regexp_replace(coalesce(r->>'duty',''),'[[:space:]]+',' ','g'));
  IF cat NOT IN ('organizer','judge') OR NOT (sp=ANY(s.allowed_sports)) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ในประเภทบุคลากรหรือกีฬานี้' USING ERRCODE='42501'; END IF;
  cat_value:=cat;
  IF length(nm) NOT BETWEEN 1 AND 250 OR length(org) NOT BETWEEN 1 AND 250 OR length(dt) NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'กรุณาตรวจชื่อ หน่วยงาน และหน้าที่'; END IF;
  rid:=nullif(r->>'id','')::bigint;
  IF rid IS NOT NULL THEN
   PERFORM 1 FROM public.sports_cert_personnel_594l7 p WHERE p.id=rid AND p.competition_id=s.comp AND p.category=cat_value AND p.sport=sp AND p.source='manual' AND p.active AND p.updated_at=(r->>'updated_at')::timestamptz FOR UPDATE;
   IF NOT FOUND OR EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b i WHERE i.personnel_id=rid) THEN RAISE EXCEPTION 'แก้ไขได้เฉพาะรายชื่อในกีฬาที่รับผิดชอบและยังไม่เคยออกเลข กรุณาติดต่อแม่แอดมิน' USING ERRCODE='42501'; END IF;
  END IF;
  -- Match name/role/sport/duty even when organization text differs; review homonyms with admin.
  IF EXISTS(SELECT 1 FROM public.sports_cert_personnel_594l7 p WHERE p.competition_id=s.comp AND p.category=cat_value AND p.source='manual' AND (rid IS NULL OR p.id<>rid) AND lower(btrim(regexp_replace(p.full_name,'[[:space:]]+',' ','g')))=lower(nm) AND lower(btrim(p.sport))=lower(sp) AND lower(btrim(regexp_replace(p.duty,'[[:space:]]+',' ','g')))=lower(dt)) THEN skipped:=skipped+1; CONTINUE; END IF;
  IF rid IS NULL THEN
   INSERT INTO public.sports_cert_personnel_594l7(competition_id,category,full_name,organization,sport,duty,student_code,created_by,updated_by) VALUES(s.comp,cat_value,nm,org,sp,dt,'',auth.uid(),auth.uid()) ON CONFLICT DO NOTHING;
   GET DIAGNOSTICS affected=ROW_COUNT; added:=added+affected; skipped:=skipped+1-affected;
  ELSE
   UPDATE public.sports_cert_personnel_594l7 SET full_name=nm,organization=org,duty=dt,updated_by=auth.uid(),updated_at=clock_timestamp() WHERE id=rid;
   edited:=edited+1;
  END IF;
 END LOOP;
 RETURN jsonb_build_object('added',added,'edited',edited,'skipped',skipped);
END $$;
CREATE OR REPLACE FUNCTION public.sports_result_personnel_print_594l99(p_ids bigint[]) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; docs jsonb; templates jsonb;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.result_personnel_scope_594l99();
 IF coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 20 OR array_position(p_ids,NULL) IS NOT NULL OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x)<>cardinality(p_ids) THEN RAISE EXCEPTION 'เลือก 1–20 ฉบับที่ไม่ซ้ำ'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'personnel_id',i.personnel_id,'category',i.category,'full_name',i.full_name,'organization',i.organization,'sport',i.sport,'duty',i.duty,'official_number',i.number_no::text||'/'||i.year_be,'template_id',i.template_id,'allocated_at',i.allocated_at,'revoked_at',i.revoked_at) ORDER BY array_position(p_ids,i.id)),'[]'::jsonb) INTO docs FROM public.sports_cert_personnel_issued_594l8b i JOIN public.sports_cert_personnel_594l7 p ON p.id=i.personnel_id AND p.competition_id=s.comp WHERE i.id=ANY(p_ids) AND i.competition_id=s.comp AND i.revoked_at IS NULL AND i.category=p.category AND p.category IN ('organizer','judge') AND p.source='manual' AND p.active AND p.sport=ANY(s.allowed_sports) AND i.sport=p.sport;
 IF jsonb_array_length(docs)<>cardinality(p_ids) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์หรือเอกสารไม่พร้อมพิมพ์' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'image_data',t.image_data,'fields',t.fields)),'[]'::jsonb) INTO templates FROM public.sports_cert_template_versions t WHERE t.competition_id=s.comp AND t.id IN(SELECT (d->>'template_id')::bigint FROM jsonb_array_elements(docs) d) AND t.fields->>'layout_version'='phulangka-2569-fixed-v4';
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(docs) d WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(templates) t WHERE t->>'id'=d->>'template_id')) THEN RAISE EXCEPTION 'แม่แบบไม่พร้อมพิมพ์'; END IF;
 RETURN jsonb_build_object('documents',docs,'templates',templates);
END $$;
REVOKE ALL ON FUNCTION public.sports_result_personnel_list_594l99(),public.sports_result_personnel_save_594l99(jsonb),public.sports_result_personnel_print_594l99(bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_result_personnel_list_594l99(),public.sports_result_personnel_save_594l99(jsonb),public.sports_result_personnel_print_594l99(bigint[]) TO authenticated;
DO $$ DECLARE f text; a record; j jsonb; other_id bigint; other_cert bigint; sp text; BEGIN
 FOREACH f IN ARRAY ARRAY['public.sports_result_personnel_list_594l99()','public.sports_result_personnel_save_594l99(jsonb)','public.sports_result_personnel_print_594l99(bigint[])'] LOOP
  IF has_function_privilege('anon',f,'EXECUTE') OR NOT has_function_privilege('authenticated',f,'EXECUTE') THEN RAISE EXCEPTION 'STOP: unexpected RPC grants'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated']) r(role_name) CROSS JOIN unnest(ARRAY['INSERT','UPDATE','DELETE','SELECT','TRUNCATE']) p(priv) WHERE has_table_privilege(r.role_name,'public.sports_cert_personnel_594l7',p.priv) OR has_table_privilege(r.role_name,'public.sports_cert_personnel_issued_594l8b',p.priv)) THEN RAISE EXCEPTION 'STOP: unexpected direct personnel access'; END IF;
 PERFORM set_config('request.jwt.claim.sub','',true); PERFORM set_config('request.jwt.claims','{}',true);
 BEGIN PERFORM public.sports_result_personnel_list_594l99(); RAISE EXCEPTION 'STOP: no-session list accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.sports_result_personnel_save_594l99('[]'::jsonb); RAISE EXCEPTION 'STOP: no-session save accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.sports_result_personnel_print_594l99(ARRAY[1::bigint]); RAISE EXCEPTION 'STOP: no-session print accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Exercise an existing verified Google result official without creating any certificate.
 SELECT u.id,c.id AS comp INTO a FROM auth.users u JOIN public.sports_event_referees r ON r.email=lower(btrim(u.email)) AND r.is_active JOIN public.sports_events e ON e.id=r.event_id AND e.competition_id=r.competition_id JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND e.status<>'draft' AND e.event_code~'^GS3-(FB|FS|BB|VB|ST|PT|TT|BX|AT|ES)-' AND u.email_confirmed_at IS NOT NULL AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google') ORDER BY u.id LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'STOP: no verified result official for live smoke test'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a.id::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a.id,'role','authenticated')::text,true);
 j:=public.sports_result_personnel_list_594l99(); sp:=j->'allowed_sports'->>0;
 IF sp IS NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(j->'rows') x WHERE x->>'category' NOT IN ('organizer','judge') OR NOT (j->'allowed_sports' ? (x->>'sport'))) THEN RAISE EXCEPTION 'STOP: out-of-scope listing'; END IF;
 BEGIN PERFORM public.sports_result_personnel_save_594l99(jsonb_build_array(jsonb_build_object('category','helper','sport',sp,'full_name','test','organization','test','duty','test'))); RAISE EXCEPTION 'STOP: forged category accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.sports_result_personnel_save_594l99('[{"category":"judge","sport":"__outside__","full_name":"test","organization":"test","duty":"test"}]'::jsonb); RAISE EXCEPTION 'STOP: forged sport accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 SELECT p.id INTO other_id FROM public.sports_cert_personnel_594l7 p WHERE p.competition_id=a.comp AND (p.category NOT IN ('organizer','judge') OR NOT (j->'allowed_sports' ? p.sport)) LIMIT 1;
 IF other_id IS NOT NULL THEN BEGIN PERFORM public.sports_result_personnel_save_594l99(jsonb_build_array(jsonb_build_object('id',other_id,'category','judge','sport',sp,'full_name','test','organization','test','duty','test','updated_at',(SELECT updated_at FROM public.sports_cert_personnel_594l7 WHERE id=other_id)))); RAISE EXCEPTION 'STOP: foreign row edit accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END IF;
 SELECT i.id INTO other_cert FROM public.sports_cert_personnel_issued_594l8b i WHERE i.competition_id=a.comp AND i.revoked_at IS NULL AND (i.category NOT IN ('organizer','judge') OR NOT (j->'allowed_sports' ? i.sport)) LIMIT 1;
 IF other_cert IS NOT NULL THEN BEGIN PERFORM public.sports_result_personnel_print_594l99(ARRAY[other_cert]); RAISE EXCEPTION 'STOP: foreign certificate accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END IF;
 -- School-only account, when available, must not gain either category.
 SELECT sa.user_id AS id INTO a FROM public.sports_school_accounts sa JOIN public.sports_competitions c ON c.id=sa.competition_id WHERE sa.is_active AND c.slug='phayao-secondary-group-sports-2569' AND NOT EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=sa.user_id AND i.provider='google') ORDER BY sa.user_id LIMIT 1;
 IF FOUND THEN
  PERFORM set_config('request.jwt.claim.sub',a.id::text,true); PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a.id,'role','authenticated')::text,true);
  IF NOT EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.slug='phayao-secondary-group-sports-2569' AND public.sports_stage3_admin(c.id)) THEN
   BEGIN PERFORM public.sports_result_personnel_list_594l99(); RAISE EXCEPTION 'STOP: school-only account accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END IF;
 END IF;
 PERFORM set_config('request.jwt.claim.sub','',true); PERFORM set_config('request.jwt.claims','{}',true);
 IF EXISTS(SELECT 1 FROM official99_before b WHERE b.roster<>(SELECT count(*) FROM public.sports_cert_personnel_594l7) OR b.personnel<>(SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b) OR b.sports<>(SELECT count(*) FROM public.sports_cert_official_numbers) OR b.claims<>(SELECT count(*) FROM public.sports_cert_number_claims_594l8b)) THEN RAISE EXCEPTION 'STOP: ledger changed during installation (retry during quiet period)'; END IF;
END $$;
SELECT 'READY_RESULT_PERSONNEL_594L99' AS status,roster,personnel,sports,claims,0 AS issued_by_install FROM official99_before;
NOTIFY pgrst,'reload schema';
COMMIT;
