-- SA-49.2  Manual semester results for social/public-benefit activities.
-- Service-role only. Does not alter SA43 original volunteer records or existing evaluations.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $$ BEGIN
 IF to_regclass('public.sa43_social_records') IS NULL OR to_regclass('public.student_database') IS NULL
 THEN RAISE EXCEPTION 'SA49V_PREREQUISITE_MISSING'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.sa49_volunteer_evaluations (
 academic_year text NOT NULL CHECK(academic_year ~ '^25[0-9]{2}$'),
 semester smallint NOT NULL CHECK(semester IN (1,2)),
 grade text NOT NULL CHECK(grade ~ '^[1-6]$'),
 classroom text NOT NULL CHECK(length(btrim(classroom)) BETWEEN 1 AND 20),
 results jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(results)='object'),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(academic_year,semester,grade,classroom)
);
CREATE TABLE IF NOT EXISTS public.sa49_volunteer_evaluation_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 academic_year text NOT NULL,
 semester smallint NOT NULL,
 grade text NOT NULL,
 classroom text NOT NULL,
 revision integer NOT NULL,
 previous_results jsonb NOT NULL,
 new_results jsonb NOT NULL,
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sa49_volunteer_audit_scope_idx ON public.sa49_volunteer_evaluation_audit
 (academic_year,semester,grade,classroom,revision);
ALTER TABLE public.sa49_volunteer_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa49_volunteer_evaluation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sa49_volunteer_evaluations, public.sa49_volunteer_evaluation_audit FROM public,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON TABLE public.sa49_volunteer_evaluations TO service_role;
GRANT SELECT,INSERT ON TABLE public.sa49_volunteer_evaluation_audit TO service_role;
REVOKE ALL ON SEQUENCE public.sa49_volunteer_evaluation_audit_id_seq FROM public,anon,authenticated;
GRANT USAGE,SELECT ON SEQUENCE public.sa49_volunteer_evaluation_audit_id_seq TO service_role;
CREATE OR REPLACE FUNCTION public.sa49_save_volunteer_evaluation(
 p_year text,p_semester smallint,p_grade text,p_room text,p_expected_revision integer,
 p_results jsonb,p_actor uuid
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
 prev public.sa49_volunteer_evaluations%ROWTYPE;
 has_old boolean;
 before_results jsonb:='{}'::jsonb;
 merged_results jsonb;
 next_revision integer;
BEGIN
 IF p_year IS NULL OR p_year !~ '^25[0-9]{2}$' OR p_semester NOT IN (1,2)
    OR p_grade IS NULL OR p_grade !~ '^[1-6]$' OR p_room IS NULL OR length(btrim(p_room)) NOT BETWEEN 1 AND 20
    OR p_expected_revision IS NULL OR p_expected_revision<0 OR p_expected_revision>=2147483647
    OR p_actor IS NULL OR p_results IS NULL OR jsonb_typeof(p_results)<>'object'
    OR p_results='{}'::jsonb THEN
  RAISE EXCEPTION 'SA49V_INVALID_PAYLOAD';
 END IF;
 IF EXISTS (SELECT 1 FROM jsonb_each_text(p_results) v WHERE
    v.key !~ '^[[:alnum:]_-]{1,40}$' OR v.value NOT IN ('PASS','FAIL','PENDING')) THEN
  RAISE EXCEPTION 'SA49V_INVALID_RESULT';
 END IF;
 -- Serialize concurrent writes, even if the record does not yet exist.
 PERFORM pg_advisory_xact_lock(hashtextextended('SA49V:'||p_year||':'||p_semester::text||':'||p_grade||':'||p_room,0));
 SELECT * INTO prev FROM public.sa49_volunteer_evaluations
 WHERE academic_year=p_year AND semester=p_semester AND grade=p_grade AND classroom=p_room FOR UPDATE;
 has_old:=FOUND;
 IF (has_old AND prev.revision<>p_expected_revision) OR (NOT has_old AND p_expected_revision<>0) THEN
  RAISE EXCEPTION 'SA49V_REVISION_CONFLICT';
 END IF;
 IF has_old THEN before_results:=prev.results; END IF;
 merged_results:=before_results||p_results; -- preserve history of students transferred out
 next_revision:=p_expected_revision+1;
 INSERT INTO public.sa49_volunteer_evaluations
 (academic_year,semester,grade,classroom,results,revision,updated_by,updated_at)
 VALUES(p_year,p_semester,p_grade,p_room,merged_results,next_revision,p_actor,now())
 ON CONFLICT(academic_year,semester,grade,classroom) DO UPDATE SET
 results=excluded.results,revision=excluded.revision,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO public.sa49_volunteer_evaluation_audit
 (academic_year,semester,grade,classroom,revision,previous_results,new_results,updated_by)
 VALUES(p_year,p_semester,p_grade,p_room,next_revision,before_results,merged_results,p_actor);
 RETURN next_revision;
END $$;
REVOKE ALL ON FUNCTION public.sa49_save_volunteer_evaluation(text,smallint,text,text,integer,jsonb,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa49_save_volunteer_evaluation(text,smallint,text,text,integer,jsonb,uuid) TO service_role;
COMMIT;
SELECT 'READY_SA49_2_VOLUNTEER_EVALUATION' AS result,
 (SELECT count(*) FROM public.sa49_volunteer_evaluations) AS existing_evaluations,
 (SELECT count(*) FROM public.sa49_volunteer_evaluation_audit) AS existing_audit_rows;
