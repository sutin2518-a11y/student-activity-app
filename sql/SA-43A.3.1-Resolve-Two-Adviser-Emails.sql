-- SA-43A.3.1 | Resolve real adviser recipients without changing adviser assignments.
-- Fixes SA-43A.3 readiness when classroom_advisors.teacher_id is NULL
-- but teacher_name + teacher_email uniquely agree with current teacher master+directory.
-- Does not write to classroom_advisors, teachers, directory, students or activity records.
-- Does not send emails, backfill old activity requests, or change approval permissions.
-- Run in the SAME Supabase project after SA-43A.3 SQL 05 and SA-43A.2 are installed.

BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $$ BEGIN
  IF to_regclass('public.sa43_advisor_email_outbox') IS NULL
     OR to_regprocedure('public.sa43_enqueue_advisor_emails(bigint)') IS NULL
     OR to_regclass('public.classroom_advisors') IS NULL
     OR to_regclass('public.sa_teacher_directory_22b') IS NULL
     OR to_regclass('public.teachers') IS NULL
  THEN
    RAISE EXCEPTION 'SA43A31_STOP: install SA43A3 SQL 05 and check existing school registries first';
  END IF;
END $$;

-- An empty teacher_id does not imply the adviser is missing.
-- Resolve the ID ONLY when the school email and normalized full name both
-- independently match the SAME UNIQUE teacher in the current master register.
-- Keep an existing teacher_id when it is valid and not contradicted by a
-- unique directory-email or full-name match.
-- If the classroom contains any ambiguity, this function returns no recipients.
CREATE OR REPLACE FUNCTION public.sa43_verified_adviser_recipients(
  p_year text, p_grade text, p_room text
) RETURNS TABLE(teacher_id bigint, recipient_email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $fn$
  WITH directory_owners AS (
    SELECT lower(btrim(d.directory_email::text)) AS email,
           min(t.id) AS master_id,
           count(DISTINCT t.id) AS master_count
    FROM public.sa_teacher_directory_22b d
    JOIN public.teachers t ON t.id=d.teacher_id
    WHERE lower(btrim(d.directory_email::text))
       ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
    GROUP BY 1
  ),
  teacher_names AS (
    SELECT t.id,
           regexp_replace(
             regexp_replace(lower(btrim(t.full_name::text)),
               '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*', ''),
             '[[:space:]]+', '', 'g') AS name_key
    FROM public.teachers t
  ),
  name_owners AS (
    SELECT name_key, min(id) AS master_id, count(DISTINCT id) AS master_count
    FROM teacher_names
    WHERE name_key <> ''
    GROUP BY name_key
  ),
  adviser_rows AS (
    SELECT a.id AS row_id,
           a.teacher_id AS registered_id,
           linked.id AS valid_registered_id,
           lower(btrim(coalesce(a.teacher_email::text,''))) AS email,
           d.master_id AS directory_id,
           d.master_count AS directory_count,
           n.master_id AS name_id,
           n.master_count AS name_count
    FROM public.classroom_advisors a
    LEFT JOIN public.teachers linked ON linked.id=a.teacher_id
    LEFT JOIN directory_owners d
      ON d.email=lower(btrim(coalesce(a.teacher_email::text,'')))
    LEFT JOIN name_owners n
      ON n.name_key=regexp_replace(
            regexp_replace(lower(btrim(coalesce(a.teacher_name::text,''))),
              '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*', ''),
            '[[:space:]]+', '', 'g')
    WHERE a.academic_year::text=p_year
      AND btrim(regexp_replace(a.grade_level::text, '^ม[.][[:space:]]*', ''))=p_grade
      AND btrim(a.classroom::text)=p_room
  ),
  resolved AS (
    SELECT email,
           CASE
             WHEN registered_id IS NOT NULL
               AND valid_registered_id IS NOT NULL
               AND (directory_count IS NULL
                    OR (directory_count=1 AND directory_id=registered_id))
               AND (name_count IS NULL
                    OR (name_count=1 AND name_id=registered_id))
             THEN registered_id
             WHEN registered_id IS NULL
               AND directory_count=1 AND name_count=1
               AND directory_id=name_id
             THEN directory_id
             ELSE NULL
           END AS resolved_id
    FROM adviser_rows
  ),
  counts AS (
    SELECT count(*) AS row_count,
           count(*) FILTER (WHERE resolved_id IS NOT NULL
             AND email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$') AS verified_count,
           count(DISTINCT resolved_id) AS unique_teachers,
           count(DISTINCT email) FILTER
             (WHERE email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$') AS unique_emails
    FROM resolved
  )
  SELECT r.resolved_id AS teacher_id, r.email AS recipient_email
  FROM resolved r CROSS JOIN counts c
  WHERE c.row_count=2 AND c.verified_count=2
    AND c.unique_teachers=2 AND c.unique_emails=2
  ORDER BY r.resolved_id;
$fn$;
REVOKE ALL ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
  TO service_role;

-- Replace only the queuing logic. Keep the existing outbox table, delivery
-- functions, triggers and their history untouched. Student email input is never used.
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

 INSERT INTO public.sa43_advisor_email_outbox(record_id,teacher_id,recipient_email)
 SELECT p_record_id,v.teacher_id,v.recipient_email
 FROM public.sa43_verified_adviser_recipients(v_record.academic_year::text,v_grade,v_room) v
 ON CONFLICT (record_id,teacher_id) DO NOTHING;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 RETURN v_count;
END $$;
REVOKE ALL ON FUNCTION public.sa43_enqueue_advisor_emails(bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa43_enqueue_advisor_emails(bigint) TO service_role;

-- One-screen postcheck: does not reveal names, individual emails or student data.
WITH year_setting AS (
 SELECT max(academic_year::text) AS yr FROM public.system_settings
), rooms AS (
 SELECT DISTINCT a.academic_year::text AS yr,
   btrim(regexp_replace(a.grade_level::text, '^ม[.][[:space:]]*', '')) AS grade,
   btrim(a.classroom::text) AS room
 FROM public.classroom_advisors a
 JOIN year_setting y ON a.academic_year::text=y.yr
), ready AS (
 SELECT r.yr,r.grade,r.room,count(v.teacher_id) AS resolved_teachers
 FROM rooms r
 LEFT JOIN LATERAL public.sa43_verified_adviser_recipients(r.yr,r.grade,r.room) v
  ON TRUE
 GROUP BY r.yr,r.grade,r.room
)
SELECT 'SA43A31_VERIFIED_EMAIL_RECIPIENTS' AS result,
       count(*)::integer AS classrooms_checked,
       count(*) FILTER (WHERE resolved_teachers=2)::integer AS rooms_ready_two_emails,
       count(*) FILTER (WHERE resolved_teachers<>2)::integer AS rooms_needing_review,
       string_agg('ม.'||grade||'/'||room, ', ' ORDER BY grade::integer,room::integer)
         FILTER (WHERE resolved_teachers<>2 AND grade ~ '^[0-9]+$' AND room ~ '^[0-9]+$')
          AS rooms_needing_review_list
FROM ready;

COMMIT;
