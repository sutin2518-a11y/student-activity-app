-- SA-43A.3.5 | EXACTLY TWO VERIFIED RECIPIENTS, EVEN WHEN CLASSROOM HAS 3 ADVISER ROWS
-- Derived from the existing SA-43A.3.4 recipient lookup; changes selection only.
-- The third unverified adviser is NOT deleted, ignored as an employee, or assigned an email.
-- A room is eligible only with exactly 2 school-email CANDIDATES, exactly 2 independently
-- verified master-teacher identities, and distinct addresses. All other cases remain blocked.
-- No activity records, adviser rows, teacher records, student records or outbox rows are modified.
-- This SQL sends no email. Safe to run once on the same Supabase project as SA-43A.3.4.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $guard$
DECLARE current_def text;
BEGIN
  IF to_regclass('public.classroom_advisors') IS NULL OR
     to_regclass('public.teachers') IS NULL OR
     to_regclass('public.sa_teacher_directory_22b') IS NULL OR
     to_regclass('public.system_settings') IS NULL OR
     to_regprocedure('public.sa43_verified_adviser_recipients(text,text,text)') IS NULL
  THEN RAISE EXCEPTION 'SA43A35_STOP: Required tables/functions do not exist'; END IF;

  SELECT regexp_replace(pg_get_functiondef(to_regprocedure(
    'public.sa43_verified_adviser_recipients(text,text,text)')),
    '[[:space:]]+','','g') INTO current_def;

  -- Avoid replacing the function if it is no longer the 3.4 lookup design.
  IF position('c.adviser_rows=2' IN current_def)=0 OR
     position('c.verified_rows=2' IN current_def)=0 OR
     position('c.distinct_emails=2' IN current_def)=0
  THEN RAISE EXCEPTION 'SA43A35_STOP: Recipient function differs from SA43A.3.4. No changes were made'; END IF;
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
  JOIN public.teachers t ON t.id=d.teacher_id
  WHERE lower(btrim(d.directory_email::text))
        ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
  GROUP BY 1
),
master_name_keys AS (
  SELECT t.id,
    regexp_replace(
      regexp_replace(lower(btrim(coalesce(t.full_name::text,''))),
        '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',''),
      '[[:space:]]+','','g') AS name_key
  FROM public.teachers t
),
name_owners AS (
  SELECT name_key,min(id) AS master_id,count(DISTINCT id) AS master_count
  FROM master_name_keys WHERE name_key<>'' GROUP BY name_key
),
directory_by_master AS (
  SELECT t.id AS master_id,
         min(lower(btrim(d.directory_email::text))) AS email,
         count(DISTINCT lower(btrim(d.directory_email::text))) AS email_count
  FROM public.teachers t
  JOIN public.sa_teacher_directory_22b d ON d.teacher_id=t.id
  WHERE lower(btrim(d.directory_email::text))
        ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
  GROUP BY t.id
),
adviser_rows AS (
  SELECT lower(btrim(coalesce(a.teacher_email::text,''))) AS source_email,
         lower(btrim(coalesce(u.email::text,''))) AS auth_email,
         regexp_replace(
           regexp_replace(lower(btrim(coalesce(
             nullif(to_jsonb(a)->>'teacher_name',''),
             nullif(to_jsonb(a)->>'advisor_name',''),
             nullif(to_jsonb(a)->>'adviser_name',''),
             nullif(to_jsonb(a)->>'full_name',''),
             nullif(to_jsonb(a)->>'teacher_full_name',''),''))),
             '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',''),
           '[[:space:]]+','','g') AS name_key
  FROM public.classroom_advisors a
  LEFT JOIN auth.users u ON u.id=a.teacher_id -- UUID = UUID; NEVER teachers.id (BIGINT)
  WHERE a.academic_year::text=p_year
    AND btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*',''))=p_grade
    AND btrim(a.classroom::text)=p_room
),
email_candidates AS (
  SELECT a.name_key,
    CASE
      -- Preserve the approved school-email mapping from classroom_advisors
      -- as the first authority, so rooms verified by SA-43A.3.3 cannot regress.
      -- UUID-auth or directory email is used ONLY if the adviser email is absent.
      WHEN a.source_email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
        THEN a.source_email
      WHEN a.auth_email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
        THEN a.auth_email
      WHEN n.master_count=1 AND dm.email_count=1 THEN dm.email
      ELSE NULL::text
    END AS recipient
  FROM adviser_rows a
  LEFT JOIN name_owners n ON n.name_key=a.name_key
  LEFT JOIN directory_by_master dm ON dm.master_id=n.master_id
),
verified AS (
  SELECT e.recipient,
    CASE
      WHEN e.recipient IS NULL THEN NULL::bigint
      -- Both matching mechanisms MUST agree if both are available.
      WHEN d.master_count=1 AND n.master_count=1 AND d.master_id=n.master_id
        THEN d.master_id
      WHEN d.master_count=1 AND n.master_count IS NULL
        THEN d.master_id
      WHEN d.master_count IS NULL AND n.master_count=1
        THEN n.master_id
      ELSE NULL::bigint
    END AS master_id
  FROM email_candidates e
  LEFT JOIN directory_owners d ON d.email=e.recipient
  LEFT JOIN name_owners n ON n.name_key=e.name_key
),
room_check AS (
  SELECT (SELECT count(*) FROM adviser_rows) AS adviser_rows,
         count(*) FILTER (WHERE recipient IS NOT NULL AND master_id IS NOT NULL)
            AS verified_rows,
         count(*) FILTER (WHERE recipient IS NOT NULL) AS email_candidate_rows,
         count(DISTINCT master_id) AS distinct_masters,
         count(DISTINCT recipient) AS distinct_emails
  FROM verified
)
SELECT v.master_id AS teacher_id,v.recipient AS recipient_email
FROM verified v CROSS JOIN room_check c
WHERE c.adviser_rows BETWEEN 2 AND 3
  -- Third adviser without a school email is retained, but not selected.
  -- If there are 3 candidate emails, fail closed rather than arbitrarily choosing two.
  AND c.email_candidate_rows=2
  AND c.verified_rows=2
  AND c.distinct_masters=2
  AND c.distinct_emails=2
ORDER BY v.master_id;
$fn$;

REVOKE ALL ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
  TO service_role;

-- Verify all 72 classrooms in the configured year, without queuing/sending emails.
WITH current_year AS (
 SELECT max(academic_year::text) AS yr FROM public.system_settings
), rooms AS (
 SELECT DISTINCT a.academic_year::text AS yr,
   btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*','')) AS grade,
   btrim(a.classroom::text) AS room
 FROM public.classroom_advisors a
 JOIN current_year y ON y.yr=a.academic_year::text
), checks AS (
 SELECT r.yr,r.grade,r.room,
   (SELECT count(*) FROM public.sa43_verified_adviser_recipients(r.yr,r.grade,r.room)) AS resolved,
   (SELECT count(*) FROM public.classroom_advisors a
      WHERE a.academic_year::text=r.yr
        AND btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*',''))=r.grade
        AND btrim(a.classroom::text)=r.room) AS adviser_rows
 FROM rooms r
)
SELECT 'SA43A35_TWO_VERIFIED_RECIPIENTS' AS result,
       count(*)::integer AS classrooms_checked,
       count(*) FILTER (WHERE resolved=2)::integer AS rooms_ready_two_emails,
       count(*) FILTER (WHERE resolved<>2)::integer AS rooms_needing_review,
       count(*) FILTER (WHERE resolved=2 AND adviser_rows=3)::integer AS three_adviser_rooms_ready,
       string_agg('ม.'||grade||'/'||room, ', '
          ORDER BY grade::integer,room::integer)
          FILTER (WHERE resolved<>2 AND grade ~ '^[0-9]+$' AND room ~ '^[0-9]+$')
          AS rooms_needing_review_list
FROM checks;

COMMIT;
