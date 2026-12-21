-- SA-49.3A | CKW central academic-year and semester calendar
-- SAFE: Does NOT change system_settings, existing enrollments, attendance, or evaluations.
-- School may later confirm its exact opening/closing dates through the admin web page.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS public.sa49_academic_calendar (
 academic_year text PRIMARY KEY CHECK (academic_year ~ '^25[0-9]{2}$'),
 term1_start date NOT NULL,
 term1_end date NOT NULL,
 term2_start date NOT NULL,
 term2_end date NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT sa49_calendar_order CHECK
   (term1_start <= term1_end AND term1_end < term2_start AND term2_start <= term2_end)
);
CREATE TABLE IF NOT EXISTS public.sa49_academic_calendar_audit (
 audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 academic_year text NOT NULL,
 previous_record jsonb,
 new_record jsonb NOT NULL,
 revision integer NOT NULL,
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sa49_academic_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa49_academic_calendar_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa49_academic_calendar,public.sa49_academic_calendar_audit FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.sa49_academic_calendar TO service_role;
GRANT SELECT,INSERT ON public.sa49_academic_calendar_audit TO service_role;
REVOKE ALL ON SEQUENCE public.sa49_academic_calendar_audit_audit_id_seq FROM PUBLIC,anon,authenticated;
GRANT USAGE,SELECT ON SEQUENCE public.sa49_academic_calendar_audit_audit_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.sa49_save_academic_calendar(
 p_year text,p_term1_start date,p_term1_end date,p_term2_start date,p_term2_end date,
 p_expected_revision integer,p_actor uuid
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
 SET search_path=pg_catalog,public AS $$
DECLARE
 v_old public.sa49_academic_calendar%ROWTYPE;
 v_revision integer;
 v_base integer;
BEGIN
 IF p_year IS NULL OR p_year !~ '^25[0-9]{2}$' OR p_actor IS NULL
 OR p_expected_revision IS NULL OR p_expected_revision < 0 OR p_expected_revision >= 2147483647
 OR p_term1_start IS NULL OR p_term1_end IS NULL OR p_term2_start IS NULL OR p_term2_end IS NULL
 OR NOT (p_term1_start <= p_term1_end AND p_term1_end < p_term2_start AND p_term2_start <= p_term2_end)
 THEN RAISE EXCEPTION 'SA49_CAL_INVALID_PAYLOAD'; END IF;
 v_base := p_year::integer - 543;
 IF p_term1_start < make_date(v_base,3,1) OR p_term1_start > make_date(v_base,8,31)
 OR p_term2_end < make_date(v_base+1,1,1) OR p_term2_end > make_date(v_base+1,8,31)
 THEN RAISE EXCEPTION 'SA49_CAL_DATE_OUTSIDE_SCHOOL_YEAR'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('SA49_ACADEMIC_CALENDAR',0));
 SELECT * INTO v_old FROM public.sa49_academic_calendar WHERE academic_year=p_year FOR UPDATE;
 IF FOUND THEN
   IF v_old.revision<>p_expected_revision THEN RAISE EXCEPTION 'SA49_CAL_REVISION_CONFLICT'; END IF;
 ELSE
   IF p_expected_revision<>0 THEN RAISE EXCEPTION 'SA49_CAL_REVISION_CONFLICT'; END IF;
 END IF;
 IF EXISTS (SELECT 1 FROM public.sa49_academic_calendar c
   WHERE c.academic_year <> p_year AND
     daterange(c.term1_start,c.term2_end,'[]') && daterange(p_term1_start,p_term2_end,'[]'))
 THEN RAISE EXCEPTION 'SA49_CAL_OVERLAPPING_YEARS'; END IF;
 v_revision:=p_expected_revision+1;
 INSERT INTO public.sa49_academic_calendar
   (academic_year,term1_start,term1_end,term2_start,term2_end,revision,updated_by,updated_at)
 VALUES (p_year,p_term1_start,p_term1_end,p_term2_start,p_term2_end,v_revision,p_actor,now())
 ON CONFLICT(academic_year) DO UPDATE SET
   term1_start=excluded.term1_start,term1_end=excluded.term1_end,
   term2_start=excluded.term2_start,term2_end=excluded.term2_end,
   revision=excluded.revision,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO public.sa49_academic_calendar_audit
   (academic_year,previous_record,new_record,revision,updated_by)
 VALUES (p_year,CASE WHEN v_old.academic_year IS NULL THEN NULL ELSE to_jsonb(v_old) END,
   jsonb_build_object('term1_start',p_term1_start,'term1_end',p_term1_end,
   'term2_start',p_term2_start,'term2_end',p_term2_end),v_revision,p_actor);
 RETURN v_revision;
END $$;
REVOKE ALL ON FUNCTION public.sa49_save_academic_calendar(text,date,date,date,date,integer,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa49_save_academic_calendar(text,date,date,date,date,integer,uuid)
 TO service_role;
COMMIT;

SELECT 'READY_SA49_3A_ACADEMIC_CALENDAR' AS result,
 (SELECT count(*) FROM public.sa49_academic_calendar) AS confirmed_academic_years,
 (SELECT count(*) FROM public.sa49_academic_calendar_audit) AS audit_records;
