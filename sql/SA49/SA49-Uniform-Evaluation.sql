-- SA-49.1 | Independent manual semester evaluations for uniformed activities.
-- Only service_role can access; UI/API must validate teacher scope & current roster.
-- Does NOT alter SA-42 attendance, existing legacy evaluation fields, or student records.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sa49_uniform_evaluations (
 academic_year text NOT NULL CHECK (academic_year ~ '^25[0-9]{2}$'),
 activity_name text NOT NULL CHECK (activity_name IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์')),
 grade text NOT NULL CHECK (grade IN ('1','2','3')),
 semester smallint NOT NULL CHECK (semester IN (1,2)),
 results jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(results) = 'object'),
 revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
 evidence_from date NOT NULL,
 evidence_to date NOT NULL CHECK (evidence_to >= evidence_from),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(academic_year,activity_name,grade,semester)
);
CREATE TABLE IF NOT EXISTS public.sa49_uniform_evaluation_audit (
 audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 academic_year text NOT NULL,
 activity_name text NOT NULL,
 grade text NOT NULL,
 semester smallint NOT NULL,
 revision integer NOT NULL,
 previous_results jsonb NOT NULL,
 new_results jsonb NOT NULL,
 evidence_from date NOT NULL,
 evidence_to date NOT NULL,
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sa49_uniform_eval_audit_scope
 ON public.sa49_uniform_evaluation_audit(academic_year,activity_name,grade,semester,revision);
ALTER TABLE public.sa49_uniform_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa49_uniform_evaluation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa49_uniform_evaluations FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.sa49_uniform_evaluation_audit FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.sa49_uniform_evaluations TO service_role;
GRANT ALL ON public.sa49_uniform_evaluation_audit TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.sa49_uniform_evaluation_audit_audit_id_seq TO service_role;
CREATE OR REPLACE FUNCTION public.sa49_save_uniform_evaluation(
 p_year text,p_activity text,p_grade text,p_semester smallint,p_revision integer,
 p_results jsonb,p_from date,p_to date,p_actor uuid
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE
 v_prev public.sa49_uniform_evaluations%ROWTYPE;
 v_exists boolean;
 v_before jsonb := '{}'::jsonb;
 v_after jsonb;
 v_revision integer;
BEGIN
 IF p_year IS NULL OR p_year !~ '^25[0-9]{2}$'
 OR p_activity NOT IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์')
 OR p_grade NOT IN ('1','2','3') OR p_semester NOT IN (1,2)
 OR p_revision IS NULL OR p_revision < 0 OR p_revision = 2147483647
 OR p_actor IS NULL OR p_results IS NULL OR jsonb_typeof(p_results) <> 'object'
 OR p_results = '{}'::jsonb OR p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN
  RAISE EXCEPTION 'SA49_INVALID_PAYLOAD';
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each_text(p_results) AS v(k,val)
           WHERE v.k !~ '^[[:alnum:]]+$' OR v.val NOT IN ('PASS','FAIL','PENDING')) THEN
  RAISE EXCEPTION 'SA49_INVALID_RESULT';
 END IF;
 -- Serialize the same year/activity/grade/semester across all teachers.
 PERFORM pg_advisory_xact_lock(hashtextextended('SA49:'||p_year||':'||p_activity||':'||p_grade||':'||p_semester::text,0));
 SELECT * INTO v_prev FROM public.sa49_uniform_evaluations
 WHERE academic_year=p_year AND activity_name=p_activity AND grade=p_grade AND semester=p_semester
 FOR UPDATE;
 v_exists := FOUND;
 IF (v_exists AND v_prev.revision <> p_revision) OR (NOT v_exists AND p_revision <> 0) THEN
   RAISE EXCEPTION 'SA49_REVISION_CONFLICT';
 END IF;
 IF v_exists THEN v_before:=v_prev.results; END IF;
 v_after:=v_before||p_results; -- retain students who have since moved out of the roster
 v_revision:=p_revision+1;
 INSERT INTO public.sa49_uniform_evaluations
 (academic_year,activity_name,grade,semester,results,revision,evidence_from,evidence_to,updated_by,updated_at)
 VALUES(p_year,p_activity,p_grade,p_semester,v_after,v_revision,p_from,p_to,p_actor,now())
 ON CONFLICT(academic_year,activity_name,grade,semester) DO UPDATE SET
 results=excluded.results,revision=excluded.revision,
 evidence_from=excluded.evidence_from,evidence_to=excluded.evidence_to,
 updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO public.sa49_uniform_evaluation_audit
 (academic_year,activity_name,grade,semester,revision,previous_results,new_results,evidence_from,evidence_to,updated_by)
 VALUES(p_year,p_activity,p_grade,p_semester,v_revision,v_before,v_after,p_from,p_to,p_actor);
 RETURN v_revision;
END;
$$;
REVOKE ALL ON FUNCTION public.sa49_save_uniform_evaluation(text,text,text,smallint,integer,jsonb,date,date,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa49_save_uniform_evaluation(text,text,text,smallint,integer,jsonb,date,date,uuid) TO service_role;
SELECT 'READY_SA49_UNIFORM_EVALUATION' AS result,
 (SELECT count(*) FROM public.sa49_uniform_evaluations) AS existing_evaluations,
 (SELECT count(*) FROM public.sa49_uniform_evaluation_audit) AS existing_audit_rows;
COMMIT;
