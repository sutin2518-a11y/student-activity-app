-- SA-43A.3.2 | FIX 42883 (bigint = uuid) in adviser email recipient resolution.
-- Applies after SA-43A.3 (05-SA43A3-Advisor-Email-Outbox.sql).
-- Run ONLY this file in the Supabase SQL Editor. No rerun of 05 or 04 is needed.
--
-- Data model: public.classroom_advisors.teacher_id is UUID (auth/person identity),
-- whereas public.teachers.id and SA-43 email outbox.teacher_id are BIGINT (master ID).
-- These identifiers must NEVER be joined or cast to each other.
-- Resolve recipients from a unique school directory email -> teachers.id, and
-- reject any explicit, conflicting unique name match. No source UUID is cast.
--
-- Additive/surgical: updates ONLY the two recipient-resolution functions.
-- Does not send email, modify advisers, students, existing activity records,
-- outbox rows, histories, teacher profiles or user accounts.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $check$
BEGIN
 IF to_regclass('public.sa43_social_records') IS NULL
    OR to_regclass('public.sa43_advisor_email_outbox') IS NULL
    OR to_regclass('public.student_database') IS NULL
    OR to_regclass('public.classroom_advisors') IS NULL
    OR to_regclass('public.teachers') IS NULL
    OR to_regclass('public.sa_teacher_directory_22b') IS NULL
    OR to_regclass('public.system_settings') IS NULL
    OR to_regprocedure('public.sa43_enqueue_advisor_emails(bigint)') IS NULL
 THEN
    RAISE EXCEPTION 'SA43A32_STOP: SA43A.3 base tables/function or CKW registries missing. Do not rerun blindly.';
 END IF;
END;
$check$;

-- Exactly two DISTINCT, verified school-email recipients are required.
-- Optionally check classroom teacher/adviser name (if present in the row),
-- but email must ALWAYS uniquely resolve through teacher directory to a master ID.
-- A name that uniquely belongs to a DIFFERENT teacher blocks the match.
-- Unmatched spelling variants do not create new teacher identities.
CREATE OR REPLACE FUNCTION public.sa43_verified_adviser_recipients(
  p_year text, p_grade text, p_room text
) RETURNS TABLE(teacher_id bigint, recipient_email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
 WITH directory_owners AS (
    SELECT lower(btrim(d.directory_email::text)) AS email,
           min(t.id) AS master_id,
           count(DISTINCT t.id) AS master_count
    FROM public.sa_teacher_directory_22b d
    JOIN public.teachers t ON t.id = d.teacher_id  -- BIGINT = BIGINT, NOT classroom UUID
    WHERE lower(btrim(d.directory_email::text))
      ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
    GROUP BY 1
 ),
 teacher_names AS (
    SELECT t.id,
      regexp_replace(
        regexp_replace(lower(btrim(coalesce(t.full_name::text,''))),
         '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',''),
        '[[:space:]]+','','g') AS name_key
    FROM public.teachers t
 ),
 name_owners AS (
    SELECT name_key, min(id) AS master_id, count(DISTINCT id) AS master_count
    FROM teacher_names WHERE name_key <> '' GROUP BY name_key
 ),
 adviser_rows AS (
    SELECT lower(btrim(coalesce(a.teacher_email::text,''))) AS email,
      regexp_replace(
        regexp_replace(lower(btrim(coalesce(
          nullif(to_jsonb(a)->>'teacher_name',''),
          nullif(to_jsonb(a)->>'advisor_name',''),
          nullif(to_jsonb(a)->>'full_name',''),''))),
          '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',''),
        '[[:space:]]+','','g') AS name_key
    FROM public.classroom_advisors a
    WHERE a.academic_year::text = p_year
      AND btrim(regexp_replace(a.grade_level::text, '^ม[.][[:space:]]*','')) = p_grade
      AND btrim(a.classroom::text) = p_room
 ),
 verified AS (
    SELECT a.email, d.master_id AS master_teacher_id
    FROM adviser_rows a
    JOIN directory_owners d ON d.email = a.email AND d.master_count = 1
    LEFT JOIN name_owners n ON n.name_key = a.name_key
    WHERE (n.master_count IS NULL OR
           (n.master_count = 1 AND n.master_id = d.master_id))
 ),
 room_check AS (
    SELECT (SELECT count(*) FROM adviser_rows) AS assigned_rows,
           count(*) AS verified_rows,
           count(DISTINCT v.master_teacher_id) AS unique_teachers,
           count(DISTINCT v.email) AS unique_emails
    FROM verified v
 )
 SELECT v.master_teacher_id AS teacher_id, v.email AS recipient_email
 FROM verified v CROSS JOIN room_check c
 WHERE c.assigned_rows = 2
   AND c.verified_rows = 2
   AND c.unique_teachers = 2
   AND c.unique_emails = 2
 ORDER BY v.master_teacher_id;
$fn$;
REVOKE ALL ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
  TO service_role;

-- Replace the earlier SQL-05 enqueue body which incorrectly joined BIGINT master IDs
-- to UUID classroom adviser IDs. Other outbox/claim/send/review functions untouched.
CREATE OR REPLACE FUNCTION public.sa43_enqueue_advisor_emails(p_record_id bigint)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE
 v_record record;
 v_grade text;
 v_room text;
 v_count integer := 0;
BEGIN
 SELECT id, academic_year, student_card, status, source, event_scope
 INTO v_record
 FROM public.sa43_social_records
 WHERE id = p_record_id;

 IF NOT FOUND OR v_record.source <> 'STUDENT' OR v_record.status <> 'PENDING'
    OR v_record.event_scope <> 'INDIVIDUAL' THEN
   RETURN 0;
 END IF;

 SELECT btrim(regexp_replace(grade_level::text,'^ม[.][[:space:]]*','')),
        btrim(classroom::text)
 INTO v_grade, v_room
 FROM public.student_database
 WHERE student_id_card = v_record.student_card
   AND is_active IS TRUE
 LIMIT 1;

 IF NOT FOUND OR v_grade IS NULL OR v_room IS NULL THEN
    RETURN 0;
 END IF;

 INSERT INTO public.sa43_advisor_email_outbox
   (record_id, teacher_id, recipient_email)
 SELECT p_record_id, v.teacher_id, v.recipient_email
 FROM public.sa43_verified_adviser_recipients(
   v_record.academic_year::text,v_grade,v_room) AS v
 ON CONFLICT (record_id,teacher_id) DO NOTHING;
 GET DIAGNOSTICS v_count = ROW_COUNT;
 RETURN v_count;
END;
$fn$;
REVOKE ALL ON FUNCTION public.sa43_enqueue_advisor_emails(bigint)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa43_enqueue_advisor_emails(bigint)
  TO service_role;

-- Read-only summary; names, emails and student data are never displayed.
WITH current_year AS (
 SELECT max(academic_year::text) AS yr FROM public.system_settings
), rooms AS (
 SELECT DISTINCT a.academic_year::text AS yr,
   btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*','')) AS grade,
   btrim(a.classroom::text) AS room
 FROM public.classroom_advisors a
 JOIN current_year y ON a.academic_year::text = y.yr
), ready AS (
 SELECT r.yr,r.grade,r.room,count(v.teacher_id) AS resolved_teachers
 FROM rooms r
 LEFT JOIN LATERAL public.sa43_verified_adviser_recipients(r.yr,r.grade,r.room) v
 ON TRUE
 GROUP BY r.yr,r.grade,r.room
)
SELECT 'SA43A32_UUID_BIGINT_FIXED' AS result,
       count(*)::integer AS classrooms_checked,
       count(*) FILTER (WHERE resolved_teachers=2)::integer AS rooms_ready_two_emails,
       count(*) FILTER (WHERE resolved_teachers<>2)::integer AS rooms_needing_review,
       string_agg('ม.'||grade||'/'||room, ', '
         ORDER BY grade::integer,room::integer)
         FILTER (WHERE resolved_teachers<>2 AND grade ~ '^[0-9]+$' AND room ~ '^[0-9]+$')
         AS rooms_needing_review_list
FROM ready;

COMMIT;
