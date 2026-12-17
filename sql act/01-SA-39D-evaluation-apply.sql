BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
-- New isolated tables. Existing attendance/registry/sports tables are not modified.
DO $$ BEGIN
 IF to_regclass('public.sa39_club_attendance_sessions') IS NULL THEN RAISE EXCEPTION 'SA39D_ATTENDANCE_NOT_INSTALLED'; END IF;
 IF to_regclass('public.sa39d_club_evaluations') IS NOT NULL OR to_regclass('public.sa39d_club_evaluation_audit') IS NOT NULL THEN RAISE EXCEPTION 'SA39D_ALREADY_INSTALLED'; END IF;
END $$;
CREATE TABLE public.sa39d_club_evaluations (
 academic_year text NOT NULL CHECK(academic_year='2569'),
 order_no bigint NOT NULL CHECK(order_no>0), source_title text NOT NULL CHECK(length(btrim(source_title))>0),
 semester smallint NOT NULL CHECK(semester IN (1,2)),
 results jsonb NOT NULL CHECK(jsonb_typeof(results)='object' AND results<>'{}'::jsonb),
 evidence_from date NOT NULL CHECK(evidence_from BETWEEN DATE '2026-05-01' AND DATE '2027-04-30'),
 evidence_to date NOT NULL CHECK(evidence_to BETWEEN evidence_from AND DATE '2027-04-30'),
 revision integer NOT NULL CHECK(revision>0), updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(academic_year,order_no,source_title,semester)
);
CREATE TABLE public.sa39d_club_evaluation_audit (
 academic_year text NOT NULL, order_no bigint NOT NULL, source_title text NOT NULL, semester smallint NOT NULL,
 results jsonb NOT NULL, evidence_from date NOT NULL, evidence_to date NOT NULL,
 revision integer NOT NULL, updated_by uuid NOT NULL, updated_at timestamptz NOT NULL,
 PRIMARY KEY(academic_year,order_no,source_title,semester,revision)
);
ALTER TABLE public.sa39d_club_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa39d_club_evaluation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa39d_club_evaluations,public.sa39d_club_evaluation_audit FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.sa39d_club_evaluations TO service_role;
GRANT SELECT ON public.sa39d_club_evaluation_audit TO service_role;
CREATE FUNCTION public.sa39d_club_evaluation_audit_write() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.revision<>1 THEN RAISE EXCEPTION 'SA39D_REVISION'; END IF;
 ELSE
  IF NEW.revision<>OLD.revision+1 OR ROW(NEW.academic_year,NEW.order_no,NEW.source_title,NEW.semester) IS DISTINCT FROM ROW(OLD.academic_year,OLD.order_no,OLD.source_title,OLD.semester) THEN RAISE EXCEPTION 'SA39D_REVISION_OR_KEY'; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.jsonb_each(NEW.results) AS m(k,v) WHERE btrim(m.k)='' OR jsonb_typeof(m.v)<>'string' OR m.v NOT IN ('"PASS"'::jsonb,'"FAIL"'::jsonb,'"PENDING"'::jsonb)) THEN RAISE EXCEPTION 'SA39D_INVALID_RESULT'; END IF;
 INSERT INTO public.sa39d_club_evaluation_audit VALUES (NEW.academic_year,NEW.order_no,NEW.source_title,NEW.semester,NEW.results,NEW.evidence_from,NEW.evidence_to,NEW.revision,NEW.updated_by,NEW.updated_at);
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.sa39d_club_evaluation_audit_write() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER sa39d_audit AFTER INSERT OR UPDATE ON public.sa39d_club_evaluations FOR EACH ROW EXECUTE FUNCTION public.sa39d_club_evaluation_audit_write();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated']) r CROSS JOIN unnest(ARRAY['public.sa39d_club_evaluations','public.sa39d_club_evaluation_audit']) t CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p WHERE has_table_privilege(r,t,p)) THEN RAISE EXCEPTION 'SA39D_PUBLIC_ACCESS'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated']) r WHERE has_function_privilege(r,'public.sa39d_club_evaluation_audit_write()','EXECUTE')) THEN RAISE EXCEPTION 'SA39D_PUBLIC_RPC'; END IF;
 IF NOT (has_table_privilege('service_role','public.sa39d_club_evaluations','SELECT') AND has_table_privilege('service_role','public.sa39d_club_evaluations','INSERT') AND has_table_privilege('service_role','public.sa39d_club_evaluations','UPDATE') AND has_table_privilege('service_role','public.sa39d_club_evaluation_audit','SELECT')) THEN RAISE EXCEPTION 'SA39D_SERVICE_ACCESS'; END IF;
END $$;
-- Synthetic smoke test in newly created tables only. Removed before commit.
INSERT INTO public.sa39d_club_evaluations(academic_year,order_no,source_title,semester,results,evidence_from,evidence_to,revision,updated_by)
VALUES('2569',1,'__SA39D_INSTALL_SMOKE__',1,'{"__TEST__":"PASS"}'::jsonb,DATE '2026-05-01',DATE '2026-05-01',1,'00000000-0000-0000-0000-000000000000'::uuid);
UPDATE public.sa39d_club_evaluations SET results='{"__TEST__":"FAIL"}'::jsonb,revision=2 WHERE source_title='__SA39D_INSTALL_SMOKE__';
DO $$ BEGIN
 IF (SELECT count(*) FROM public.sa39d_club_evaluation_audit WHERE source_title='__SA39D_INSTALL_SMOKE__')<>2 THEN RAISE EXCEPTION 'SA39D_AUDIT_SMOKE'; END IF;
 BEGIN
  UPDATE public.sa39d_club_evaluations SET results='{"__TEST__":"BAD"}'::jsonb,revision=3 WHERE source_title='__SA39D_INSTALL_SMOKE__';
  RAISE EXCEPTION 'SA39D_BAD_RESULT_ACCEPTED';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'SA39D_INVALID_RESULT' THEN RAISE; END IF;
 END;
END $$;
DELETE FROM public.sa39d_club_evaluation_audit WHERE source_title='__SA39D_INSTALL_SMOKE__';
DELETE FROM public.sa39d_club_evaluations WHERE source_title='__SA39D_INSTALL_SMOKE__';
SELECT 'READY_SA39D_EVALUATION' AS status,(SELECT count(*) FROM public.sa39d_club_evaluations) AS evaluation_groups,(SELECT count(*) FROM public.sa39d_club_evaluation_audit) AS audit_rows,false AS rollback_only;
NOTIFY pgrst,'reload schema';
COMMIT;
