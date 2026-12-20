-- SA-43A.3.4 | SAFE RECIPIENT RECOVERY FROM EXISTING CKW IDENTITIES
-- Run once AFTER SA-43A.3.3. This is a replacement of ONE recipient lookup function.
-- It does not update adviser rows, student records, teachers, directory, email outbox,
-- or any activity records. It sends NO email and queues NO old activity notices.
-- New lookup order: adviser school email -> linked UUID-auth school email -> unique
-- master-teacher directory email. All routes require the final recipient to belong
-- uniquely to an existing master teacher. If name and directory give conflicting
-- identities, the adviser is rejected. Existing valid registered school emails
-- retain priority over linked auth-account emails to avoid regressions.
-- A room is ready only when precisely two adviser rows resolve to two distinct
-- master teachers and two distinct @chiangkham.ac.th mailboxes.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $guard$
BEGIN
 IF to_regclass('public.classroom_advisors') IS NULL
  OR to_regclass('public.teachers') IS NULL
  OR to_regclass('public.sa_teacher_directory_22b') IS NULL
  OR to_regclass('auth.users') IS NULL
  OR to_regclass('public.system_settings') IS NULL
  OR to_regclass('public.sa43_advisor_email_outbox') IS NULL
  OR to_regprocedure('public.sa43_enqueue_advisor_emails(bigint)') IS NULL
 THEN
  RAISE EXCEPTION 'SA43A34_STOP: a required adviser, teacher, auth, directory, settings, or SA43 table/function is missing';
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
         count(DISTINCT master_id) AS distinct_masters,
         count(DISTINCT recipient) AS distinct_emails
  FROM verified
)
SELECT v.master_id AS teacher_id,v.recipient AS recipient_email
FROM verified v CROSS JOIN room_check c
WHERE c.adviser_rows=2
  AND c.verified_rows=2
  AND c.distinct_masters=2
  AND c.distinct_emails=2
ORDER BY v.master_id;
$fn$;

REVOKE ALL ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
 TO service_role;

-- One summary, current academic year only. No emails are sent by this operation.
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
   (SELECT count(*) FROM public.sa43_verified_adviser_recipients(r.yr,r.grade,r.room))
     AS resolved,
   (SELECT count(DISTINCT lower(btrim(a.teacher_email::text)))
     FROM public.classroom_advisors a
     WHERE a.academic_year::text=r.yr
       AND btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*',''))=r.grade
       AND btrim(a.classroom::text)=r.room
       AND lower(btrim(a.teacher_email::text))
           ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$') AS registered_emails
 FROM rooms r
)
SELECT 'SA43A34_SAFE_UUID_EMAIL_FALLBACK' AS result,
       count(*)::integer AS classrooms_checked,
       count(*) FILTER (WHERE resolved=2)::integer AS rooms_ready_two_emails,
       count(*) FILTER (WHERE resolved<>2)::integer AS rooms_needing_review,
       count(*) FILTER (WHERE resolved<>2 AND registered_emails<2)::integer
          AS rooms_missing_second_registered_email,
       count(*) FILTER (WHERE resolved<>2 AND registered_emails>=2)::integer
          AS rooms_unresolved_with_two_registered_emails,
       string_agg('ม.'||grade||'/'||room, ', '
         ORDER BY CASE WHEN grade ~ '^[0-9]+$' THEN grade::integer ELSE 999 END,
                  CASE WHEN room ~ '^[0-9]+$' THEN room::integer ELSE 999 END)
         FILTER (WHERE resolved<>2) AS rooms_needing_review_list
FROM checks;


-- Detailed rows for ONLY the rooms still unresolved. This is a diagnostic result,
-- not a request to add users or edit the master teacher register.
WITH current_year AS (
 SELECT max(academic_year::text) AS yr FROM public.system_settings
), room_keys AS (
 SELECT DISTINCT a.academic_year::text AS yr,
   btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*','')) AS grade,
   btrim(a.classroom::text) AS room
 FROM public.classroom_advisors a
 JOIN current_year y ON y.yr=a.academic_year::text
), unresolved AS (
 SELECT r.* FROM room_keys r
 WHERE (SELECT count(*) FROM public.sa43_verified_adviser_recipients(r.yr,r.grade,r.room))<>2
), adviser_check AS (
 SELECT r.grade,r.room,
   coalesce(nullif(to_jsonb(a)->>'teacher_name',''),
            nullif(to_jsonb(a)->>'advisor_name',''),
            nullif(to_jsonb(a)->>'adviser_name',''),
            nullif(to_jsonb(a)->>'full_name',''),
            nullif(to_jsonb(a)->>'teacher_full_name',''), '(ไม่ระบุชื่อ)') AS adviser_name,
   lower(btrim(coalesce(a.teacher_email::text,''))) AS recorded_email,
   lower(btrim(coalesce(u.email::text,''))) AS linked_uuid_email,
   regexp_replace(
    regexp_replace(lower(btrim(coalesce(
      nullif(to_jsonb(a)->>'teacher_name',''),
      nullif(to_jsonb(a)->>'advisor_name',''),
      nullif(to_jsonb(a)->>'adviser_name',''),
      nullif(to_jsonb(a)->>'full_name',''),
      nullif(to_jsonb(a)->>'teacher_full_name',''),''))),
      '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',''),
    '[[:space:]]+','','g') AS adviser_name_key
 FROM unresolved r
 JOIN public.classroom_advisors a
   ON a.academic_year::text=r.yr
  AND btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*',''))=r.grade
  AND btrim(a.classroom::text)=r.room
 LEFT JOIN auth.users u ON u.id=a.teacher_id
), master_names AS (
 SELECT t.id,
   regexp_replace(
    regexp_replace(lower(btrim(coalesce(t.full_name::text,''))),
      '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',''),
    '[[:space:]]+','','g') AS master_name_key
 FROM public.teachers t
), name_lookup AS (
 SELECT master_name_key,count(DISTINCT id) AS matches,min(id) AS master_id
 FROM master_names WHERE master_name_key<>'' GROUP BY master_name_key
)
SELECT 'SA43A34_UNRESOLVED_ADVISER' AS detail_type,
       'ม.'||a.grade||'/'||a.room AS classroom,
       a.adviser_name,
       nullif(a.recorded_email,'') AS registered_email,
       CASE WHEN a.recorded_email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
            THEN TRUE ELSE FALSE END AS registered_school_email,
       CASE WHEN a.linked_uuid_email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
            THEN TRUE ELSE FALSE END AS uuid_linked_school_email,
       (n.matches=1) IS TRUE AS unique_teacher_name_match,
       (SELECT count(DISTINCT lower(btrim(d.directory_email::text)))
        FROM public.sa_teacher_directory_22b d
        WHERE d.teacher_id=n.master_id
          AND lower(btrim(d.directory_email::text))
              ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$') AS directory_email_count
FROM adviser_check a
LEFT JOIN name_lookup n ON n.master_name_key=a.adviser_name_key
ORDER BY CASE WHEN a.grade ~ '^[0-9]+$' THEN a.grade::integer ELSE 999 END,
         CASE WHEN a.room ~ '^[0-9]+$' THEN a.room::integer ELSE 999 END,
         a.adviser_name;

COMMIT;
