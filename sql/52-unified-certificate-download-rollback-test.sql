-- v33.59.4L.8c: scoped personnel download; does not issue or change numbers.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF to_regprocedure('public.sports_cert_personnel_print_594l8b(bigint[])') IS NULL OR to_regclass('public.sports_cert_personnel_issued_594l8b') IS NULL OR to_regprocedure('sports_cert_auto_594l_private.easy_scope_594l2(boolean)') IS NULL THEN RAISE EXCEPTION 'STOP: install SQL 51 first'; END IF;
END $$;
-- Match only an exact, unique registered school name. No fuzzy match or caller-supplied school.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.personnel_school_594l8c(p_comp uuid,p_org text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN count(*)=1 THEN (array_agg(s.id))[1] ELSE NULL END
 FROM public.sports_schools s
 WHERE s.name=p_org AND EXISTS(SELECT 1 FROM public.sports_school_accounts a WHERE a.school_id=s.id AND a.competition_id=p_comp)
$$;
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.personnel_docs_594l8c(p_comp uuid,p_school uuid,p_all boolean,p_ids bigint[])
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'personnel_id',i.personnel_id,'category',i.category,'full_name',i.full_name,'organization',i.organization,'sport',i.sport,'duty',i.duty,'official_number',i.number_no::text||'/'||i.year_be,'template_id',i.template_id,'allocated_at',i.allocated_at,'revoked_at',i.revoked_at) ORDER BY i.number_no),'[]'::jsonb)
 FROM public.sports_cert_personnel_issued_594l8b i JOIN public.sports_cert_personnel_594l7 p ON p.id=i.personnel_id AND p.competition_id=i.competition_id
 WHERE i.competition_id=p_comp AND i.revoked_at IS NULL AND p.active AND (p.source='manual' OR p.attendance_status='present')
 AND i.organization=p.organization AND (p_ids IS NULL OR i.id=ANY(p_ids))
 AND (p_all IS TRUE OR (p_school IS NOT NULL AND sports_cert_auto_594l_private.personnel_school_594l8c(p_comp,i.organization)=p_school))
$$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.personnel_school_594l8c(uuid,text),sports_cert_auto_594l_private.personnel_docs_594l8c(uuid,uuid,boolean,bigint[]) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_list_scoped_594l8c(p_central boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record;
BEGIN
 IF p_central IS NULL THEN RAISE EXCEPTION 'invalid scope' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.easy_scope_594l2(p_central);
 RETURN sports_cert_auto_594l_private.personnel_docs_594l8c(s.comp,s.school,s.admin,NULL);
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_print_scoped_594l8c(p_central boolean,p_ids bigint[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; docs jsonb; templates jsonb;
BEGIN
 IF p_central IS NULL THEN RAISE EXCEPTION 'invalid scope' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT s FROM sports_cert_auto_594l_private.easy_scope_594l2(p_central);
 IF coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 200 OR array_position(p_ids,NULL) IS NOT NULL OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x)<>cardinality(p_ids) THEN RAISE EXCEPTION 'เลือก 1–200 ใบต่อชุดและไม่ซ้ำ'; END IF;
 docs:=sports_cert_auto_594l_private.personnel_docs_594l8c(s.comp,s.school,s.admin,p_ids);
 IF jsonb_array_length(docs)<>cardinality(p_ids) THEN RAISE EXCEPTION 'บางเอกสารไม่พร้อมหรือไม่มีสิทธิ์ กรุณาโหลดล่าสุด' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'image_data',t.image_data,'fields',t.fields)),'[]'::jsonb) INTO templates FROM public.sports_cert_template_versions t WHERE t.competition_id=s.comp AND t.id IN(SELECT (d->>'template_id')::bigint FROM jsonb_array_elements(docs) d);
 RETURN jsonb_build_object('documents',docs,'templates',templates);
END $$;
REVOKE ALL ON FUNCTION public.sports_cert_personnel_list_scoped_594l8c(boolean),public.sports_cert_personnel_print_scoped_594l8c(boolean,bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_personnel_list_scoped_594l8c(boolean),public.sports_cert_personnel_print_scoped_594l8c(boolean,bigint[]) TO authenticated;
-- Read-only assertions: no scope cannot see documents, no public direct access.
DO $$ DECLARE c uuid; sc record; BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF sports_cert_auto_594l_private.personnel_docs_594l8c(c,NULL,false,NULL)<>'[]'::jsonb THEN RAISE EXCEPTION 'STOP: unscoped document leak'; END IF;
 FOR sc IN SELECT DISTINCT school_id FROM public.sports_school_accounts WHERE competition_id=c LOOP
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(sports_cert_auto_594l_private.personnel_docs_594l8c(c,sc.school_id,false,NULL)) d WHERE sports_cert_auto_594l_private.personnel_school_594l8c(c,d->>'organization') IS DISTINCT FROM sc.school_id) THEN RAISE EXCEPTION 'STOP: school scope mismatch'; END IF;
 END LOOP;
 IF has_function_privilege('anon','public.sports_cert_personnel_list_scoped_594l8c(boolean)','EXECUTE') OR has_function_privilege('anon','public.sports_cert_personnel_print_scoped_594l8c(boolean,bigint[])','EXECUTE') OR has_function_privilege('authenticated','sports_cert_auto_594l_private.personnel_docs_594l8c(uuid,uuid,boolean,bigint[])','EXECUTE') THEN RAISE EXCEPTION 'STOP: unexpected grants'; END IF;
END $$;
WITH c AS (SELECT id FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569'), docs AS (SELECT d FROM c CROSS JOIN LATERAL jsonb_array_elements(sports_cert_auto_594l_private.personnel_docs_594l8c(c.id,NULL,true,NULL)) d)
SELECT 'READY_UNIFIED_CERT_594L8C' AS status,
 (SELECT count(*) FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id JOIN c ON c.id=i.competition_id) AS sports_numbered,
 (SELECT count(*) FROM docs) AS personnel_ready,
 (SELECT count(*) FROM docs CROSS JOIN c WHERE sports_cert_auto_594l_private.personnel_school_594l8c(c.id,d->>'organization') IS NOT NULL) AS personnel_school_visible,
 (SELECT count(*) FROM docs CROSS JOIN c WHERE sports_cert_auto_594l_private.personnel_school_594l8c(c.id,d->>'organization') IS NULL) AS personnel_admin_only;
NOTIFY pgrst,'reload schema';
ROLLBACK;
