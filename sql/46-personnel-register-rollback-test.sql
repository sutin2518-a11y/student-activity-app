-- v33.59.4L.7 phase 1: personnel register only. Never writes sports certificate numbers.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF to_regprocedure('public.sports_cert_number_admin()') IS NULL OR to_regclass('public.sports_cert_official_numbers') IS NULL OR to_regclass('public.ckw_parade_registrations_2569') IS NULL OR to_regclass('public.ckw_parade_slots_2569') IS NULL THEN RAISE EXCEPTION 'STOP: certificate or parade prerequisites missing'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.sports_cert_personnel_594l7 (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 competition_id uuid NOT NULL REFERENCES public.sports_competitions(id) ON DELETE RESTRICT,
 category text NOT NULL CHECK(category IN ('organizer','judge','helper','parade')),
 full_name text NOT NULL CHECK(length(btrim(full_name)) BETWEEN 1 AND 250),
 organization text NOT NULL CHECK(length(btrim(organization)) BETWEEN 1 AND 250),
 sport text NOT NULL DEFAULT '' CHECK(length(sport)<=120),
 duty text NOT NULL CHECK(length(btrim(duty)) BETWEEN 1 AND 250),
 student_code text NOT NULL DEFAULT '' CHECK(length(student_code)<=30),
 source text NOT NULL DEFAULT 'manual' CHECK(source IN ('manual','parade')),
 source_key text,
 active boolean NOT NULL DEFAULT true,
 created_by uuid NOT NULL, updated_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((source='manual' AND source_key IS NULL AND category<>'parade') OR (source='parade' AND source_key IS NOT NULL AND category='parade'))
);
CREATE UNIQUE INDEX IF NOT EXISTS sports_cert_personnel_manual_594l7_uq ON public.sports_cert_personnel_594l7(competition_id,category,lower(full_name),lower(organization),lower(sport),lower(duty),student_code) WHERE source='manual';
CREATE UNIQUE INDEX IF NOT EXISTS sports_cert_personnel_parade_594l7_uq ON public.sports_cert_personnel_594l7(competition_id,source_key) WHERE source='parade';
ALTER TABLE public.sports_cert_personnel_594l7 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sports_cert_personnel_594l7 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_list_594l7() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin();
BEGIN
 RETURN jsonb_build_object('rows',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'category',r.category,'full_name',r.full_name,'organization',r.organization,'sport',r.sport,'duty',r.duty,'student_code',r.student_code,'source',r.source,'active',r.active,'updated_at',r.updated_at) ORDER BY r.category,r.organization,r.full_name,r.id) FROM public.sports_cert_personnel_594l7 r WHERE r.competition_id=c),'[]'::jsonb),
 'sports_numbered', (SELECT count(*) FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c),
 'sports_ready',(SELECT count(*) FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c AND i.is_active AND i.revoked_at IS NULL),
 'sports_pending',(SELECT count(*) FROM public.sports_certificates_issued i WHERE i.competition_id=c AND i.is_active AND i.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n WHERE n.certificate_id=i.id)),
 'next_no_estimate',(SELECT coalesce(max(number_no)+1,8261) FROM public.sports_cert_official_numbers WHERE year_be=2569 AND number_no>=8261),
 'parade_source_count',(SELECT count(*) FROM public.ckw_parade_registrations_2569 WHERE active));
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_save_594l7(p_rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); r jsonb; cat text; nm text; org text; sp text; dt text; sc text; rid bigint; affected int; added int:=0; edited int:=0; skipped int:=0;
BEGIN
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ข้อมูลต้องเป็นรายการ'; END IF;
 IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'บันทึกได้ครั้งละ 1–1000 รายการ'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(594107,2569);
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  cat:=r->>'category'; nm:=btrim(regexp_replace(coalesce(r->>'full_name',''),'[[:space:]]+',' ','g')); org:=btrim(regexp_replace(coalesce(r->>'organization',''),'[[:space:]]+',' ','g')); sp:=btrim(regexp_replace(coalesce(r->>'sport',''),'[[:space:]]+',' ','g')); dt:=btrim(regexp_replace(coalesce(r->>'duty',''),'[[:space:]]+',' ','g')); sc:=btrim(coalesce(r->>'student_code',''));
  IF cat IS NULL OR cat NOT IN ('organizer','judge','helper') OR nm='' OR org='' OR dt='' THEN RAISE EXCEPTION 'กรุณาระบุประเภท ชื่อ หน่วยงาน และหน้าที่ให้ครบ: %',nm; END IF;
  IF cat='judge' AND sp='' THEN RAISE EXCEPTION 'ระบุชนิดกีฬาของกรรมการตัดสิน: %',nm; END IF;
  IF cat<>'helper' AND sc<>'' THEN RAISE EXCEPTION 'รหัสนักเรียนใช้เฉพาะนักเรียนช่วยงาน'; END IF;
  rid:=nullif(r->>'id','')::bigint;
  IF rid IS NULL THEN
   INSERT INTO public.sports_cert_personnel_594l7(competition_id,category,full_name,organization,sport,duty,student_code,created_by,updated_by) VALUES(c,cat,nm,org,sp,dt,sc,auth.uid(),auth.uid()) ON CONFLICT DO NOTHING;
   GET DIAGNOSTICS affected=ROW_COUNT; added:=added+affected; skipped:=skipped+1-affected;
  ELSE
   UPDATE public.sports_cert_personnel_594l7 SET category=cat,full_name=nm,organization=org,sport=sp,duty=dt,student_code=sc,updated_by=auth.uid(),updated_at=clock_timestamp() WHERE id=rid AND competition_id=c AND source='manual' AND updated_at=(r->>'updated_at')::timestamptz;
   IF NOT FOUND THEN RAISE EXCEPTION 'รายการถูกแก้ไขหรือไม่สามารถแก้ได้ กรุณาโหลดใหม่'; END IF;
   edited:=edited+1;
  END IF;
 END LOOP;
 RETURN jsonb_build_object('added',added,'edited',edited,'skipped',skipped);
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_active_594l7(p_id bigint,p_active boolean,p_expected timestamptz) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin();
BEGIN
 IF p_active IS NULL THEN RAISE EXCEPTION 'สถานะไม่ถูกต้อง'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(594107,2569);
 UPDATE public.sports_cert_personnel_594l7 SET active=p_active,updated_by=auth.uid(),updated_at=clock_timestamp() WHERE id=p_id AND competition_id=c AND source='manual' AND updated_at=p_expected;
 IF NOT FOUND THEN RAISE EXCEPTION 'รายการถูกแก้ไขหรือไม่สามารถแก้ได้ กรุณาโหลดใหม่'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_parade_sync_594l7() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); n int; stopped int;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(594107,2569);
 PERFORM pg_catalog.pg_advisory_xact_lock(2569,174089);
 INSERT INTO public.sports_cert_personnel_594l7(competition_id,category,full_name,organization,duty,student_code,source,source_key,created_by,updated_by)
 SELECT c,'parade',btrim(r.full_name),'โรงเรียนเชียงคำวิทยาคม',s.label||CASE WHEN s.gender IS NOT NULL THEN ' ('||s.gender||')' ELSE '' END,r.student_code,'parade',r.student_code||':'||r.slot,auth.uid(),auth.uid()
 FROM public.ckw_parade_registrations_2569 r JOIN public.ckw_parade_slots_2569 s ON s.slot=r.slot WHERE r.active
 ON CONFLICT(competition_id,source_key) WHERE source='parade' DO UPDATE SET full_name=excluded.full_name,duty=excluded.duty,active=true,updated_by=auth.uid(),updated_at=clock_timestamp() WHERE NOT public.sports_cert_personnel_594l7.active OR public.sports_cert_personnel_594l7.full_name IS DISTINCT FROM excluded.full_name OR public.sports_cert_personnel_594l7.duty IS DISTINCT FROM excluded.duty;
 GET DIAGNOSTICS n=ROW_COUNT;
 UPDATE public.sports_cert_personnel_594l7 p SET active=false,updated_by=auth.uid(),updated_at=clock_timestamp() WHERE p.competition_id=c AND p.source='parade' AND p.active AND NOT EXISTS(SELECT 1 FROM public.ckw_parade_registrations_2569 r WHERE r.active AND r.student_code||':'||r.slot=p.source_key);
 GET DIAGNOSTICS stopped=ROW_COUNT;
 RETURN jsonb_build_object('added_or_updated',n,'deactivated',stopped,'active',(SELECT count(*) FROM public.sports_cert_personnel_594l7 WHERE competition_id=c AND source='parade' AND active));
END $$;
REVOKE ALL ON FUNCTION public.sports_cert_personnel_list_594l7(),public.sports_cert_personnel_save_594l7(jsonb),public.sports_cert_personnel_active_594l7(bigint,boolean,timestamptz),public.sports_cert_personnel_parade_sync_594l7() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_personnel_list_594l7(),public.sports_cert_personnel_save_594l7(jsonb),public.sports_cert_personnel_active_594l7(bigint,boolean,timestamptz),public.sports_cert_personnel_parade_sync_594l7() TO authenticated;
-- Receipt: no numbering or issuance; existing data is only read.
WITH c AS (SELECT id FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569')
SELECT 'READY_PERSONNEL_REGISTER_594L7' AS status,
 (SELECT count(*) FROM public.sports_certificates_issued i JOIN c ON c.id=i.competition_id JOIN public.sports_cert_official_numbers n ON n.certificate_id=i.id) AS sports_numbered,
 (SELECT count(*) FROM public.sports_certificates_issued i JOIN c ON c.id=i.competition_id WHERE i.is_active AND i.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n WHERE n.certificate_id=i.id)) AS sports_pending,
 (SELECT coalesce(max(number_no)+1,8261) FROM public.sports_cert_official_numbers WHERE year_be=2569 AND number_no>=8261) AS next_no_estimate,
 (SELECT count(*) FROM public.ckw_parade_registrations_2569 WHERE active) AS parade_source_count,
 (SELECT count(*) FROM public.sports_cert_personnel_594l7 r JOIN c ON c.id=r.competition_id WHERE r.active) AS personnel_registered;
NOTIFY pgrst,'reload schema';
ROLLBACK;
