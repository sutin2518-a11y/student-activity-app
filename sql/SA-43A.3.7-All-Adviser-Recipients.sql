-- SA-43A.3.7 | Send to ALL available classroom adviser emails (1/2/3/any number).
-- Replaces both recipient lookup AND enqueue functions. No email is sent by this SQL.
-- Existing advisers, students, volunteer activities, approval histories and queued email are preserved.
-- Authoritative recipient: classroom_advisors.teacher_email; backup: linked auth.users.email;
-- final backup: unique normalized teacher name + unique teacher directory email.
-- A master teacher bigint ID is OPTIONAL for notification: adviser assignment is the authority.
-- Safety: only a valid nonempty email on an existing adviser row is eligible; de-duplicate by email.
-- Foreign advisers can receive alerts at a non-school email IF it is on their adviser record.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $guard$
BEGIN
  IF to_regclass('public.classroom_advisors') IS NULL
     OR to_regclass('public.teachers') IS NULL
     OR to_regclass('public.student_database') IS NULL
     OR to_regclass('public.sa_teacher_directory_22b') IS NULL
     OR to_regclass('public.sa43_advisor_email_outbox') IS NULL
     OR to_regclass('public.sa43_social_records') IS NULL
     OR to_regprocedure('public.sa43_enqueue_advisor_emails(bigint)') IS NULL
     OR to_regprocedure('public.sa43_verified_adviser_recipients(text,text,text)') IS NULL
  THEN
    RAISE EXCEPTION 'SA43A37_STOP: SA-43A.3 prerequisite tables or functions are missing.';
  END IF;

  -- Do not silently rewrite conflicting queued recipients.
  IF EXISTS (
    SELECT 1 FROM public.sa43_advisor_email_outbox
    GROUP BY record_id, lower(btrim(recipient_email)) HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'SA43A37_STOP: Existing outbox has duplicate emails for a record. No changes made.';
  END IF;
END;
$guard$;

-- The original design required a BIGINT master teacher and a school-domain email.
-- Notification must also work for valid foreign advisers whose master identity is not linked.
ALTER TABLE public.sa43_advisor_email_outbox
  ALTER COLUMN teacher_id DROP NOT NULL;

ALTER TABLE public.sa43_advisor_email_outbox
  DROP CONSTRAINT IF EXISTS sa43_advisor_email_outbox_recipient_email_check;
ALTER TABLE public.sa43_advisor_email_outbox
  ADD CONSTRAINT sa43_advisor_email_outbox_recipient_email_check
  CHECK (
    length(recipient_email) <= 254 AND
    recipient_email ~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$'
  );

-- The actual uniqueness rule is one email per student request, not one master teacher ID.
CREATE UNIQUE INDEX IF NOT EXISTS sa43_adviser_outbox_one_email_per_record
  ON public.sa43_advisor_email_outbox(record_id, lower(btrim(recipient_email)));
-- The old two-adviser design keyed idempotency by bigint teacher_id.
-- The new rule is one address per request; that index now preserves idempotency.
ALTER TABLE public.sa43_advisor_email_outbox
  DROP CONSTRAINT IF EXISTS sa43_advisor_email_outbox_record_id_teacher_id_key;

CREATE OR REPLACE FUNCTION public.sa43_verified_adviser_recipients(
  p_year text, p_grade text, p_room text
) RETURNS TABLE(teacher_id bigint, recipient_email text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog,public
AS $fn$
WITH adviser_rows AS (
  SELECT
    lower(btrim(coalesce(a.teacher_email::text,''))) AS direct_email,
    lower(btrim(coalesce(u.email::text,''))) AS login_email,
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
  LEFT JOIN auth.users u ON u.id = a.teacher_id -- UUID to UUID only
  WHERE a.academic_year::text = p_year
    AND btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*','')) = p_grade
    AND btrim(a.classroom::text) = p_room
),
master_names AS (
  SELECT t.id,regexp_replace(
    regexp_replace(lower(btrim(coalesce(t.full_name::text,''))),
      '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',''),
    '[[:space:]]+','','g') AS name_key
  FROM public.teachers t
),
unique_names AS (
  SELECT name_key,min(id) AS master_id,count(DISTINCT id) AS matches
  FROM master_names WHERE name_key<>'' GROUP BY name_key
),
master_email AS (
  SELECT d.teacher_id AS master_id,
    min(lower(btrim(d.directory_email::text))) AS email,
    count(DISTINCT lower(btrim(d.directory_email::text))) AS matches
  FROM public.sa_teacher_directory_22b d
  WHERE lower(btrim(d.directory_email::text))
    ~ '^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$'
  GROUP BY d.teacher_id
),
email_owners AS (
  SELECT lower(btrim(d.directory_email::text)) AS email,
    min(d.teacher_id) AS master_id,
    count(DISTINCT d.teacher_id) AS matches
  FROM public.sa_teacher_directory_22b d
  GROUP BY 1
),
choices AS (
  SELECT a.name_key,
    CASE
      WHEN a.direct_email ~ '^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$'
           AND length(a.direct_email)<=254 THEN a.direct_email
      WHEN a.login_email ~ '^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$'
           AND length(a.login_email)<=254 THEN a.login_email
      WHEN n.matches=1 AND me.matches=1 THEN me.email
      ELSE NULL::text
    END AS email
  FROM adviser_rows a
  LEFT JOIN unique_names n ON n.name_key=a.name_key
  LEFT JOIN master_email me ON me.master_id=n.master_id
),
resolved AS (
  SELECT c.email,
     CASE
       WHEN o.matches=1 AND n.matches=1 AND o.master_id=n.master_id THEN o.master_id
       WHEN o.matches=1 AND (n.matches IS NULL OR n.matches<>1) THEN o.master_id
       WHEN (o.matches IS NULL OR o.matches<>1) AND n.matches=1 THEN n.master_id
       ELSE NULL::bigint
     END AS matched_master
  FROM choices c
  LEFT JOIN email_owners o ON o.email=c.email
  LEFT JOIN unique_names n ON n.name_key=c.name_key
  WHERE c.email IS NOT NULL
),
deduplicated AS (
  SELECT email,
    CASE WHEN count(DISTINCT matched_master)=1 THEN min(matched_master)
         ELSE NULL::bigint END AS master_id
  FROM resolved GROUP BY email
)
SELECT d.master_id AS teacher_id, d.email AS recipient_email
FROM deduplicated d
ORDER BY d.email;
$fn$;
REVOKE ALL ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa43_verified_adviser_recipients(text,text,text)
  TO service_role;

-- IMPORTANT: update the actual trigger-called enqueue function too.
-- Older SA-43A.3 used JOIN teachers.id (bigint) = classroom_advisors.teacher_id (UUID)
-- which can break a real student submission even if lookup diagnostics look good.
CREATE OR REPLACE FUNCTION public.sa43_enqueue_advisor_emails(p_record_id bigint)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public AS $fn$
DECLARE
  v_record record;
  v_grade text;
  v_room text;
  v_count integer:=0;
BEGIN
  SELECT id,academic_year,student_card,status,source,event_scope
  INTO v_record FROM public.sa43_social_records WHERE id=p_record_id;
  IF NOT FOUND OR v_record.source<>'STUDENT'
     OR v_record.status<>'PENDING' OR v_record.event_scope<>'INDIVIDUAL' THEN
     RETURN 0;
  END IF;

  SELECT btrim(regexp_replace(grade_level::text,'^ม[.][[:space:]]*','')),
         btrim(classroom::text)
  INTO v_grade,v_room
  FROM public.student_database
  WHERE student_id_card=v_record.student_card AND is_active IS TRUE
  LIMIT 1;
  IF NOT FOUND OR v_grade IS NULL OR v_room IS NULL THEN RETURN 0; END IF;

  INSERT INTO public.sa43_advisor_email_outbox(record_id,teacher_id,recipient_email)
  SELECT p_record_id, r.teacher_id, r.recipient_email
  FROM public.sa43_verified_adviser_recipients(v_record.academic_year::text,v_grade,v_room) r
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS v_count=ROW_COUNT;
  RETURN v_count;
END;
$fn$;
REVOKE ALL ON FUNCTION public.sa43_enqueue_advisor_emails(bigint)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa43_enqueue_advisor_emails(bigint)
  TO service_role;

-- Read-only post-install summary. No outgoing email is generated by these SELECTs.
WITH y AS (
 SELECT max(academic_year::text) AS yr FROM public.system_settings
), rooms AS (
 SELECT DISTINCT a.academic_year::text AS yr,
  btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*','')) AS grade,
  btrim(a.classroom::text) AS room
 FROM public.classroom_advisors a
 JOIN y ON y.yr=a.academic_year::text
), counts AS (
 SELECT r.grade,r.room,
  (SELECT count(*) FROM public.classroom_advisors a
   WHERE a.academic_year::text=r.yr
     AND btrim(regexp_replace(a.grade_level::text,'^ม[.][[:space:]]*',''))=r.grade
     AND btrim(a.classroom::text)=r.room) AS assigned_advisers,
  (SELECT count(*) FROM public.sa43_verified_adviser_recipients(r.yr,r.grade,r.room)) AS available_emails
 FROM rooms r
)
SELECT 'SA43A37_ANY_NUMBER_OF_ADVISERS' AS result,
 count(*)::integer AS classrooms_checked,
 count(*) FILTER (WHERE assigned_advisers=available_emails)::integer AS rooms_all_advisers_have_email,
 count(*) FILTER (WHERE available_emails>0)::integer AS rooms_with_at_least_one_email,
 count(*) FILTER (WHERE available_emails=0)::integer AS rooms_without_email,
 sum(assigned_advisers)::integer AS total_adviser_rows,
 sum(available_emails)::integer AS total_distinct_recipient_emails,
 string_agg('ม.'||grade||'/'||room||' ('||available_emails||'/'||assigned_advisers||')',', '
   ORDER BY grade::integer,room::integer)
   FILTER (WHERE available_emails<assigned_advisers AND grade~'^[0-9]+$' AND room~'^[0-9]+$')
   AS rooms_with_missing_adviser_email
FROM counts;

COMMIT;
