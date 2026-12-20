-- SA-43A.3.3 | Recover missing adviser email recipients using the existing CKW teacher master.
-- For use AFTER SA-43A.3.2. Based on administrator confirmation: teacher full names
-- in the current school teacher master are unique. Do not create teachers or override names.
--
-- Rules:
--   (1) A valid @chiangkham.ac.th email is mandatory.
--   (2) Prefer a UNIQUE directory-email -> current master teacher match.
--   (3) If directory email mapping is ABSENT, permit a UNIQUE full-name match
--       from classroom_advisors to current teachers, using the classroom adviser's
--       existing school email as the recipient.
--   (4) If name and directory point to different teachers, do NOT send.
--   (5) The room is ready only with EXACTLY 2 adviser rows and 2 different
--       verified teacher master IDs + 2 different school emails.
--   (6) No retroactive email is queued, and NO emails are sent by this SQL.
-- This file changes ONLY the recipient-resolution function and SELECTs results.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $guard$
BEGIN
 IF to_regclass('public.classroom_advisors') IS NULL
  OR to_regclass('public.teachers') IS NULL
  OR to_regclass('public.sa_teacher_directory_22b') IS NULL
  OR to_regclass('public.system_settings') IS NULL
  OR to_regclass('public.sa43_advisor_email_outbox') IS NULL
  OR to_regprocedure('public.sa43_enqueue_advisor_emails(bigint)') IS NULL
 THEN
  RAISE EXCEPTION 'SA43A33_STOP: missing required CKW registry or SA43A3 objects';
 END IF;
END;
$guard$;

CREATE OR REPLACE FUNCTION public.sa43_verified_adviser_recipients(
  p_year text, p_grade text, p_room text
) RETURNS TABLE(teacher_id bigint, recipient_email text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog,public
AS $fn$
 WITH directory_owners AS (
   SELECT lower(btrim(d.directory_email::text)) AS email,
          min(t.id) AS master_id,
          count(DISTINCT t.id) AS master_count
   FROM public.sa_teacher_directory_22b d
   JOIN public.teachers t ON t.id = d.teacher_id
   WHERE lower(btrim(d.directory_email::text))
        ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
   GROUP BY 1
 ),
 names AS (
   SELECT t.id,
     regexp_replace(
       regexp_replace(lower(btrim(coalesce(t.full_name::text,''))),
         '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',''),
       '[[:space:]]+','','g') AS name_key
   FROM public.teachers t
 ),
 name_owners AS (
   SELECT name_key, min(id) AS master_id, count(DISTINCT id) AS master_count
   FROM names WHERE name_key <> '' GROUP BY name_key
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
     AND btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*','')) = p_grade
     AND btrim(a.classroom::text) = p_room
 ),
 candidates AS (
   SELECT a.email,
     CASE
       WHEN a.email !~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
         THEN NULL::bigint
       WHEN d.master_count = 1
        AND (n.master_count IS NULL
          OR (n.master_count = 1 AND n.master_id = d.master_id))
         THEN d.master_id
       WHEN d.master_count IS NULL AND n.master_count = 1
         THEN n.master_id
       ELSE NULL::bigint
     END AS master_id
   FROM adviser_rows a
   LEFT JOIN directory_owners d ON d.email = a.email
   LEFT JOIN name_owners n ON n.name_key = a.name_key
 ),
 counts AS (
   SELECT (SELECT count(*) FROM adviser_rows) AS assigned_rows,
          count(*) FILTER (WHERE master_id IS NOT NULL) AS verified_rows,
          count(DISTINCT master_id) AS unique_teachers,
          count(DISTINCT email) AS unique_emails
   FROM candidates
 )
 SELECT c.master_id AS teacher_id, c.email AS recipient_email
 FROM candidates c CROSS JOIN counts r
 WHERE r.assigned_rows = 2
   AND r.verified_rows = 2
   AND r.unique_teachers = 2
   AND r.unique_emails = 2
 ORDER BY c.master_id;
$fn$;
REVOKE ALL ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
 TO service_role;

-- Display summary + remaining rooms, without exposing students or email addresses.
WITH current_year AS (
 SELECT max(academic_year::text) AS yr FROM public.system_settings
), rooms AS (
 SELECT DISTINCT a.academic_year::text AS yr,
     btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*','')) AS grade,
     btrim(a.classroom::text) AS room
 FROM public.classroom_advisors a
 JOIN current_year y ON y.yr = a.academic_year::text
), checks AS (
 SELECT r.yr,r.grade,r.room,
   (SELECT count(*) FROM public.classroom_advisors a
     WHERE a.academic_year::text=r.yr
       AND btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*',''))=r.grade
       AND btrim(a.classroom::text)=r.room) AS advisers,
   (SELECT count(DISTINCT lower(btrim(a.teacher_email::text)))
      FROM public.classroom_advisors a
     WHERE a.academic_year::text=r.yr
       AND btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*',''))=r.grade
       AND btrim(a.classroom::text)=r.room
       AND lower(btrim(a.teacher_email::text))
           ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$') AS valid_emails,
   (SELECT count(*) FROM public.sa43_verified_adviser_recipients(r.yr,r.grade,r.room)) AS recipients
 FROM rooms r
)
SELECT 'SA43A33_NAME_FALLBACK_READY' AS result,
  count(*)::integer AS classrooms_checked,
  count(*) FILTER (WHERE recipients=2)::integer AS rooms_ready_two_emails,
  count(*) FILTER (WHERE recipients<>2)::integer AS rooms_needing_review,
  count(*) FILTER (WHERE recipients<>2 AND valid_emails<2)::integer
    AS rooms_missing_second_school_email,
  count(*) FILTER (WHERE recipients<>2 AND valid_emails>=2)::integer
    AS rooms_still_unresolved_with_two_emails,
  string_agg('ม.'||grade||'/'||room, ', '
    ORDER BY CASE WHEN grade ~ '^[0-9]+$' THEN grade::integer ELSE 999 END,
             CASE WHEN room ~ '^[0-9]+$' THEN room::integer ELSE 999 END)
    FILTER (WHERE recipients<>2 AND grade ~ '^[0-9]+$' AND room ~ '^[0-9]+$')
    AS rooms_needing_review_list
FROM checks;

COMMIT;
