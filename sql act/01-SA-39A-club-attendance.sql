BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
CREATE TABLE public.sa39_club_attendance_sessions (
 academic_year text NOT NULL CHECK(academic_year='2569'),
 order_no bigint NOT NULL CHECK(order_no>0), source_title text NOT NULL CHECK(length(btrim(source_title))>0),
 attendance_date date NOT NULL CHECK(attendance_date BETWEEN DATE '2026-05-01' AND DATE '2027-04-30'),
 marks jsonb NOT NULL CHECK(jsonb_typeof(marks)='object' AND marks<>'{}'::jsonb),
 revision integer NOT NULL CHECK(revision>0), updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(academic_year,order_no,source_title,attendance_date)
);
CREATE TABLE public.sa39_club_attendance_audit (
 academic_year text NOT NULL, order_no bigint NOT NULL, source_title text NOT NULL, attendance_date date NOT NULL,
 revision integer NOT NULL, marks jsonb NOT NULL, updated_by uuid NOT NULL, updated_at timestamptz NOT NULL,
 PRIMARY KEY(academic_year,order_no,source_title,attendance_date,revision)
);
ALTER TABLE public.sa39_club_attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa39_club_attendance_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa39_club_attendance_sessions,public.sa39_club_attendance_audit FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.sa39_club_attendance_sessions TO service_role;
GRANT SELECT ON public.sa39_club_attendance_audit TO service_role;
CREATE FUNCTION public.sa39_club_attendance_audit_write() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (TG_OP='INSERT' AND NEW.revision<>1) OR (TG_OP='UPDATE' AND NEW.revision<>OLD.revision+1) THEN RAISE EXCEPTION 'SA39_REVISION'; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.jsonb_each_text(NEW.marks) AS m(k,v) WHERE btrim(m.k)='' OR m.v IS NULL OR m.v NOT IN ('PRESENT','ABSENT','LEAVE','LATE')) THEN RAISE EXCEPTION 'SA39_INVALID_MARK'; END IF;
 INSERT INTO public.sa39_club_attendance_audit VALUES (NEW.academic_year,NEW.order_no,NEW.source_title,NEW.attendance_date,NEW.revision,NEW.marks,NEW.updated_by,NEW.updated_at);
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.sa39_club_attendance_audit_write() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER sa39_audit AFTER INSERT OR UPDATE ON public.sa39_club_attendance_sessions FOR EACH ROW EXECUTE FUNCTION public.sa39_club_attendance_audit_write();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated']) r CROSS JOIN unnest(ARRAY['public.sa39_club_attendance_sessions','public.sa39_club_attendance_audit']) t CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p WHERE has_table_privilege(r,t,p)) THEN RAISE EXCEPTION 'SA39_PUBLIC_ACCESS'; END IF;
 IF NOT (has_table_privilege('service_role','public.sa39_club_attendance_sessions','SELECT') AND has_table_privilege('service_role','public.sa39_club_attendance_sessions','INSERT') AND has_table_privilege('service_role','public.sa39_club_attendance_sessions','UPDATE')) THEN RAISE EXCEPTION 'SA39_SERVICE_ACCESS'; END IF;
END $$;
-- Synthetic row, only in the newly created tables. Prove both audit writes, then remove.
INSERT INTO public.sa39_club_attendance_sessions(academic_year,order_no,source_title,attendance_date,marks,revision,updated_by)
VALUES('2569',1,'__SA39_INSTALL_SMOKE__',DATE '2026-05-01','{"__TEST__":"PRESENT"}'::jsonb,1,'00000000-0000-0000-0000-000000000000'::uuid);
UPDATE public.sa39_club_attendance_sessions SET marks='{"__TEST__":"LEAVE"}'::jsonb,revision=2 WHERE source_title='__SA39_INSTALL_SMOKE__';
DO $$ BEGIN IF (SELECT count(*) FROM public.sa39_club_attendance_audit WHERE source_title='__SA39_INSTALL_SMOKE__')<>2 THEN RAISE EXCEPTION 'SA39_AUDIT_SMOKE'; END IF; END $$;
DELETE FROM public.sa39_club_attendance_audit WHERE source_title='__SA39_INSTALL_SMOKE__';
DELETE FROM public.sa39_club_attendance_sessions WHERE source_title='__SA39_INSTALL_SMOKE__';
NOTIFY pgrst,'reload schema';
SELECT 'READY_SA39A_CLUB_ATTENDANCE' AS status, (SELECT count(*) FROM public.sa39_club_attendance_sessions) AS sessions, (SELECT count(*) FROM public.sa39_club_attendance_audit) AS audit_rows;
COMMIT;
