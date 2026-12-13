-- v33.59.4L.8a: reversible parade staging and attendance review only.
-- No certificate issuance or numbering. No changes to original parade registration.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF to_regclass('public.sports_cert_personnel_594l7') IS NULL OR to_regprocedure('public.sports_cert_personnel_parade_sync_594l7()') IS NULL OR to_regprocedure('public.sports_cert_number_admin()') IS NULL THEN RAISE EXCEPTION 'STOP: install SQL 47 first'; END IF;
END $$;
ALTER TABLE public.sports_cert_personnel_594l7 ADD COLUMN IF NOT EXISTS attendance_status text NOT NULL DEFAULT 'pending';
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.sports_cert_personnel_594l7'::regclass AND conname='personnel_parade_attendance_594l8_check') THEN
 ALTER TABLE public.sports_cert_personnel_594l7 ADD CONSTRAINT personnel_parade_attendance_594l8_check CHECK(attendance_status IN ('pending','present','absent') AND (source='parade' OR attendance_status='pending'));
 END IF;
END $$;
-- Use separate admin RPC; do not change legacy list contract or sync behavior.
CREATE OR REPLACE FUNCTION public.sports_cert_parade_review_list_594l8() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin();
BEGIN
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'attendance_status',p.attendance_status) ORDER BY p.id) FROM public.sports_cert_personnel_594l7 p WHERE p.competition_id=c AND p.source='parade'),'[]'::jsonb);
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_parade_review_594l8(p_id bigint,p_status text,p_expected timestamptz) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin();
BEGIN
 IF p_status IS NULL OR p_status NOT IN ('pending','present','absent') THEN RAISE EXCEPTION 'สถานะไม่ถูกต้อง'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(594107,2569);
 UPDATE public.sports_cert_personnel_594l7 SET attendance_status=p_status,updated_by=auth.uid(),updated_at=clock_timestamp()
 WHERE id=p_id AND competition_id=c AND source='parade' AND active AND updated_at=p_expected;
 IF NOT FOUND THEN RAISE EXCEPTION 'ข้อมูลเปลี่ยนแปลง กรุณาโหลดล่าสุด'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_parade_pause_594l8() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); n integer;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(594107,2569);
 UPDATE public.sports_cert_personnel_594l7 SET active=false,updated_by=auth.uid(),updated_at=clock_timestamp() WHERE competition_id=c AND source='parade' AND active;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;
-- Changes to the identity/duty from the source require a fresh review.
CREATE OR REPLACE FUNCTION public.sports_cert_parade_review_guard_594l8() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF OLD.source='parade' AND (OLD.full_name IS DISTINCT FROM NEW.full_name OR OLD.duty IS DISTINCT FROM NEW.duty OR OLD.student_code IS DISTINCT FROM NEW.student_code OR OLD.organization IS DISTINCT FROM NEW.organization) THEN NEW.attendance_status:='pending'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sports_cert_parade_review_guard_594l8 ON public.sports_cert_personnel_594l7;
CREATE TRIGGER sports_cert_parade_review_guard_594l8 BEFORE UPDATE ON public.sports_cert_personnel_594l7 FOR EACH ROW EXECUTE FUNCTION public.sports_cert_parade_review_guard_594l8();
REVOKE ALL ON FUNCTION public.sports_cert_parade_review_list_594l8(),public.sports_cert_parade_review_594l8(bigint,text,timestamptz),public.sports_cert_parade_pause_594l8(),public.sports_cert_parade_review_guard_594l8() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_parade_review_list_594l8(),public.sports_cert_parade_review_594l8(bigint,text,timestamptz),public.sports_cert_parade_pause_594l8() TO authenticated;
WITH c AS (SELECT id FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569')
SELECT 'READY_PARADE_REVIEW_594L8A' AS status,
 (SELECT count(*) FROM public.ckw_parade_registrations_2569 WHERE active) AS source_active,
 (SELECT count(*) FROM public.sports_cert_personnel_594l7 p JOIN c ON p.competition_id=c.id WHERE p.source='parade' AND p.active) AS staged,
 (SELECT count(*) FROM public.sports_cert_personnel_594l7 p JOIN c ON p.competition_id=c.id WHERE p.source='parade' AND p.active AND p.attendance_status='present') AS confirmed_present,
 (SELECT count(*) FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id JOIN c ON i.competition_id=c.id) AS sports_numbered;
NOTIFY pgrst,'reload schema';
ROLLBACK;
