-- SA-43A.3.1 Rollback: restore ONLY original enqueue function from SA-43A.3 SQL 05.
-- Does not delete the outbox or any mail records.
BEGIN;
CREATE OR REPLACE FUNCTION public.sa43_enqueue_advisor_emails(p_record_id bigint)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_record record; v_grade text; v_room text; v_count integer := 0;
BEGIN
 SELECT id, academic_year, student_card, status, source, event_scope
 INTO v_record
 FROM public.sa43_social_records WHERE id=p_record_id;
 IF NOT FOUND OR v_record.source <> 'STUDENT' OR v_record.status <> 'PENDING'
    OR v_record.event_scope <> 'INDIVIDUAL' THEN RETURN 0; END IF;

 SELECT btrim(regexp_replace(grade_level::text, '^ม[.][[:space:]]*', '')),
        btrim(classroom::text)
 INTO v_grade,v_room
 FROM public.student_database
 WHERE student_id_card=v_record.student_card AND is_active IS TRUE
 LIMIT 1;
 IF NOT FOUND OR v_grade IS NULL OR v_room IS NULL THEN RETURN 0; END IF;

 WITH candidate AS (
   SELECT DISTINCT a.teacher_id,
          lower(btrim(coalesce(a.teacher_email::text,''))) AS recipient
   FROM public.classroom_advisors a
   JOIN public.teachers t ON t.id=a.teacher_id
   WHERE a.academic_year::text=v_record.academic_year
     AND btrim(regexp_replace(a.grade_level::text, '^ม[.][[:space:]]*', ''))=v_grade
     AND btrim(a.classroom::text)=v_room
 ),
 valid AS (
   SELECT teacher_id, recipient FROM candidate
   WHERE recipient ~* '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
 ),
 counts AS (
   SELECT (SELECT count(*) FROM candidate) AS assigned,
          count(*) AS valid_count, count(DISTINCT recipient) AS distinct_recipients
   FROM valid
 )
 INSERT INTO public.sa43_advisor_email_outbox(record_id,teacher_id,recipient_email)
 SELECT p_record_id,v.teacher_id,v.recipient FROM valid v CROSS JOIN counts c
 WHERE c.assigned=2 AND c.valid_count=2 AND c.distinct_recipients=2
 ON CONFLICT (record_id,teacher_id) DO NOTHING;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 RETURN v_count;
END $$;
COMMIT;
