-- v33.59.4L.9.2: delegated personnel registration; no changes to existing certificates at install.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF to_regprocedure('public.sports_cert_personnel_save_594l7(jsonb)') IS NULL OR to_regprocedure('public.sports_cert_personnel_print_scoped_594l8c(boolean,bigint[])') IS NULL OR to_regprocedure('public.sports_unified_referee_v1(uuid)') IS NULL OR to_regprocedure('public.sports_esports_can_edit_event(uuid,uuid)') IS NULL OR to_regclass('public.sports_ath_duties') IS NULL OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.sports_cert_personnel_594l7'::regclass AND tgname='sports_cert_personnel_auto_594l8b' AND tgenabled IN ('O','A')) THEN RAISE EXCEPTION 'STOP: install SQL 51, 53 and existing referee system first'; END IF;
END $$;
CREATE TEMP TABLE personnel92_before ON COMMIT DROP AS SELECT (SELECT count(*) FROM public.sports_cert_official_numbers) sports, (SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b) personnel, (SELECT count(*) FROM public.sports_cert_number_claims_594l8b) claims;
-- Use canonical sport names from existing officials center, not caller-supplied aliases.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.field_scope_594l92()
RETURNS TABLE(comp uuid,admin boolean,sports text[]) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 SELECT c.id INTO STRICT comp FROM public.sports_competitions c WHERE c.slug='phayao-secondary-group-sports-2569';
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
 admin:=coalesce(public.sports_stage3_admin(comp),false);
 SELECT coalesce(array_agg(m.name ORDER BY m.ord),'{}'::text[]) INTO sports
 FROM (VALUES (1,'FB','ฟุตบอล'),(2,'FS','ฟุตซอล'),(3,'BB','บาสเกตบอล'),(4,'VB','วอลเลย์บอล'),(5,'ST','เซปักตะกร้อ'),(6,'PT','เปตอง'),(7,'TT','เทเบิลเทนนิส'),(8,'BX','มวยสากล'),(9,'AT','กรีฑา'),(10,'ES','E-Sport (RoV)')) m(ord,code,name)
 WHERE admin OR EXISTS(SELECT 1 FROM public.sports_events e WHERE e.competition_id=comp AND split_part(e.event_code,'-',2)=m.code AND (
 (m.code NOT IN ('AT','ES') AND public.sports_unified_referee_v1(e.id)) OR
 (m.code='ES' AND (public.sports_unified_referee_v1(e.id) OR public.sports_esports_can_edit_event(comp,e.id))) OR
 (m.code='AT' AND public.sports_unified_referee_v1(e.id) AND EXISTS(SELECT 1 FROM public.sports_ath_duties d JOIN auth.users u ON u.id=auth.uid() WHERE d.event_id=e.id AND d.email=lower(btrim(u.email)) AND d.duty IN ('field','both')))));
 IF NOT admin AND cardinality(sports)=0 THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินหรือกรรมการกีฬาที่ได้รับมอบหมาย' USING ERRCODE='42501'; END IF;
 RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.field_scope_594l92() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.sports_cert_personnel_field_list_594l92() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; c uuid;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.field_scope_594l92(); c:=s.comp;
 RETURN jsonb_build_object('admin',s.admin,'allowed_sports',s.sports,'rows',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'category',r.category,'full_name',r.full_name,'organization',r.organization,'sport',r.sport,'duty',r.duty,'student_code',r.student_code,'source',r.source,'active',r.active,'updated_at',r.updated_at) ORDER BY r.category,r.organization,r.full_name,r.id) FROM public.sports_cert_personnel_594l7 r WHERE r.competition_id=c AND (s.admin OR (r.source='manual' AND r.sport=ANY(s.sports)))),'[]'::jsonb),
 'sports_numbered', CASE WHEN s.admin THEN (SELECT count(*) FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c) ELSE 0 END,
 'sports_ready',CASE WHEN s.admin THEN (SELECT count(*) FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c AND i.is_active AND i.revoked_at IS NULL) ELSE 0 END,
 'sports_pending',CASE WHEN s.admin THEN (SELECT count(*) FROM public.sports_certificates_issued i WHERE i.competition_id=c AND i.is_active AND i.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n WHERE n.certificate_id=i.id)) ELSE 0 END,
 'next_no_estimate',CASE WHEN s.admin THEN (SELECT coalesce(max(number_no)+1,8261) FROM public.sports_cert_official_numbers WHERE year_be=2569 AND number_no>=8261) ELSE 0 END,
 'parade_source_count',CASE WHEN s.admin THEN (SELECT count(*) FROM public.ckw_parade_registrations_2569 WHERE active) ELSE 0 END);
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_field_save_594l92(p_rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; c uuid; r jsonb; cat text; nm text; org text; sp text; dt text; sc text; rid bigint; affected int; added int:=0; edited int:=0; skipped int:=0;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.field_scope_594l92(); c:=s.comp;
 IF s.admin THEN RETURN public.sports_cert_personnel_save_594l7(p_rows); END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ข้อมูลต้องเป็นรายการ'; END IF;
 IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'บันทึกได้ครั้งละ 1–1000 รายการ'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(594107,2569);
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  cat:=r->>'category'; nm:=btrim(regexp_replace(coalesce(r->>'full_name',''),'[[:space:]]+',' ','g')); org:=btrim(regexp_replace(coalesce(r->>'organization',''),'[[:space:]]+',' ','g')); sp:=btrim(regexp_replace(coalesce(r->>'sport',''),'[[:space:]]+',' ','g')); dt:=btrim(regexp_replace(coalesce(r->>'duty',''),'[[:space:]]+',' ','g')); sc:=btrim(coalesce(r->>'student_code',''));
  IF cat IS NULL OR cat NOT IN ('organizer','judge','helper') OR nm='' OR org='' OR dt='' THEN RAISE EXCEPTION 'กรุณาระบุประเภท ชื่อ หน่วยงาน และหน้าที่ให้ครบ: %',nm; END IF;
  IF cat='judge' AND sp='' THEN RAISE EXCEPTION 'ระบุชนิดกีฬาของกรรมการตัดสิน: %',nm; END IF;
  IF cat<>'helper' AND sc<>'' THEN RAISE EXCEPTION 'รหัสนักเรียนใช้เฉพาะนักเรียนช่วยงาน'; END IF;
  IF NOT (sp=ANY(s.sports)) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ลงทะเบียนกีฬานี้: %',sp USING ERRCODE='42501'; END IF;
  rid:=nullif(r->>'id','')::bigint;
  IF rid IS NULL THEN
   INSERT INTO public.sports_cert_personnel_594l7(competition_id,category,full_name,organization,sport,duty,student_code,created_by,updated_by) VALUES(c,cat,nm,org,sp,dt,sc,auth.uid(),auth.uid()) ON CONFLICT DO NOTHING;
   GET DIAGNOSTICS affected=ROW_COUNT; added:=added+affected; skipped:=skipped+1-affected;
  ELSE
   -- Issued records are immutable for field officials. Only admin may correct/reissue.
   PERFORM 1 FROM public.sports_cert_personnel_594l7 p WHERE p.id=rid AND p.competition_id=c AND p.source='manual' AND p.active AND p.sport=sp FOR UPDATE;
   IF NOT FOUND OR EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b i WHERE i.personnel_id=rid) THEN RAISE EXCEPTION 'แก้ไขได้เฉพาะรายชื่อที่ยังไม่เคยออกเลขในกีฬาของตน ให้แม่แอดมินแก้ใบที่ออกแล้ว' USING ERRCODE='42501'; END IF;
   UPDATE public.sports_cert_personnel_594l7 SET category=cat,full_name=nm,organization=org,sport=sp,duty=dt,student_code=sc,updated_by=auth.uid(),updated_at=clock_timestamp() WHERE id=rid AND competition_id=c AND source='manual' AND updated_at=(r->>'updated_at')::timestamptz;
   IF NOT FOUND THEN RAISE EXCEPTION 'รายการถูกแก้ไขหรือไม่สามารถแก้ได้ กรุณาโหลดใหม่'; END IF;
   edited:=edited+1;
  END IF;
 END LOOP;
 RETURN jsonb_build_object('added',added,'edited',edited,'skipped',skipped);
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_field_ledger_594l92() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; c uuid;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.field_scope_594l92(); c:=s.comp;
 RETURN jsonb_build_object('enabled',coalesce((SELECT enabled FROM sports_cert_auto_594l_private.config WHERE competition_id=c),false),
 'next_no', CASE WHEN s.admin THEN (SELECT coalesce(max(k.number_no)+1,8261) FROM public.sports_cert_number_claims_594l8b k JOIN public.sports_cert_number_ranges r ON r.id=k.range_id WHERE r.competition_id=c AND r.year_be=2569 AND r.first_no=8261) ELSE NULL END,
 'documents',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'personnel_id',i.personnel_id,'category',i.category,'full_name',i.full_name,'organization',i.organization,'sport',i.sport,'duty',i.duty,'official_number',i.number_no::text||'/'||i.year_be,'template_id',i.template_id,'allocated_at',i.allocated_at,'revoked_at',i.revoked_at,'revocation_reason',i.revocation_reason) ORDER BY i.number_no) FROM public.sports_cert_personnel_issued_594l8b i WHERE i.competition_id=c AND (s.admin OR (i.category IN ('organizer','judge','helper') AND i.sport=ANY(s.sports) AND EXISTS(SELECT 1 FROM public.sports_cert_personnel_594l7 p WHERE p.id=i.personnel_id AND p.competition_id=c AND p.source='manual' AND p.sport=ANY(s.sports))))),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_field_print_594l92(p_ids bigint[]) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; c uuid; docs jsonb; templates jsonb;
BEGIN
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.field_scope_594l92(); c:=s.comp;
 IF coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 200 OR array_position(p_ids,NULL) IS NOT NULL OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x)<>cardinality(p_ids) THEN RAISE EXCEPTION 'เลือก 1–200 ใบต่อชุดและไม่ซ้ำ'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'personnel_id',i.personnel_id,'category',i.category,'full_name',i.full_name,'organization',i.organization,'sport',i.sport,'duty',i.duty,'official_number',i.number_no::text||'/'||i.year_be,'template_id',i.template_id,'allocated_at',i.allocated_at,'revoked_at',i.revoked_at) ORDER BY array_position(p_ids,i.id)),'[]'::jsonb) INTO docs
 FROM public.sports_cert_personnel_issued_594l8b i JOIN public.sports_cert_personnel_594l7 p ON p.id=i.personnel_id AND p.competition_id=c
 WHERE i.id=ANY(p_ids) AND i.competition_id=c AND i.revoked_at IS NULL AND p.active AND (p.source='manual' OR p.attendance_status='present') AND (s.admin OR (p.source='manual' AND p.sport=ANY(s.sports) AND i.sport=p.sport));
 IF jsonb_array_length(docs)<>cardinality(p_ids) THEN RAISE EXCEPTION 'มีเอกสารถูกยกเลิกหรือไม่พร้อมพิมพ์ กรุณาโหลดล่าสุด'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'image_data',t.image_data,'fields',t.fields)),'[]'::jsonb) INTO templates FROM public.sports_cert_template_versions t WHERE t.competition_id=c AND t.id IN(SELECT (d->>'template_id')::bigint FROM jsonb_array_elements(docs) d);
 RETURN jsonb_build_object('documents',docs,'templates',templates);
END $$;
REVOKE ALL ON FUNCTION public.sports_cert_personnel_field_list_594l92(),public.sports_cert_personnel_field_save_594l92(jsonb),public.sports_cert_personnel_field_ledger_594l92(),public.sports_cert_personnel_field_print_594l92(bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_personnel_field_list_594l92(),public.sports_cert_personnel_field_save_594l92(jsonb),public.sports_cert_personnel_field_ledger_594l92(),public.sports_cert_personnel_field_print_594l92(bigint[]) TO authenticated;
DO $$ DECLARE f text; BEGIN
 FOREACH f IN ARRAY ARRAY['public.sports_cert_personnel_field_list_594l92()','public.sports_cert_personnel_field_save_594l92(jsonb)','public.sports_cert_personnel_field_ledger_594l92()','public.sports_cert_personnel_field_print_594l92(bigint[])'] LOOP
 IF has_function_privilege('anon',f,'EXECUTE') OR NOT has_function_privilege('authenticated',f,'EXECUTE') THEN RAISE EXCEPTION 'STOP: unexpected RPC grants'; END IF;
 END LOOP;
 IF has_function_privilege('authenticated','sports_cert_auto_594l_private.field_scope_594l92()','EXECUTE') OR has_table_privilege('authenticated','public.sports_cert_personnel_594l7','INSERT') OR has_table_privilege('authenticated','public.sports_cert_personnel_594l7','UPDATE') THEN RAISE EXCEPTION 'STOP: unexpected direct write/access grants'; END IF;
 -- Simulate an unauthenticated caller: reject even if SQL editor is owner.
 PERFORM set_config('request.jwt.claim.sub','',true); PERFORM set_config('request.jwt.claims','{}',true);
 BEGIN PERFORM public.sports_cert_personnel_field_list_594l92(); RAISE EXCEPTION 'STOP: no-session list accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.sports_cert_personnel_field_save_594l92('[]'::jsonb); RAISE EXCEPTION 'STOP: no-session write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.sports_cert_personnel_field_print_594l92(ARRAY[1::bigint]); RAISE EXCEPTION 'STOP: no-session print accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS(SELECT 1 FROM personnel92_before b WHERE b.sports<>(SELECT count(*) FROM public.sports_cert_official_numbers) OR b.personnel<>(SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b) OR b.claims<>(SELECT count(*) FROM public.sports_cert_number_claims_594l8b)) THEN RAISE EXCEPTION 'STOP: ledger counts changed during installation'; END IF;
END $$;
SELECT 'READY_FIELD_PERSONNEL_594L92' AS status,sports AS sports_numbered,personnel AS personnel_numbered,claims AS claims_before,0 AS issued_by_install FROM personnel92_before;
NOTIFY pgrst,'reload schema';
ROLLBACK;
