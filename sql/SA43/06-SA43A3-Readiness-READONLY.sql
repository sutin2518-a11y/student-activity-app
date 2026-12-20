-- SA-43A.3 | READ ONLY: required DB objects and room adviser email readiness
-- Can run after installation; does not reveal student records.
SELECT
 to_regclass('public.sa43_advisor_email_outbox') IS NOT NULL AS email_outbox_ready,
 to_regprocedure('public.sa43_enqueue_advisor_emails(bigint)') IS NOT NULL AS enqueue_ready,
 to_regprocedure('public.sa43_claim_advisor_emails(bigint,integer)') IS NOT NULL AS claim_ready,
 to_regprocedure('public.sa43_finish_advisor_email(bigint,uuid,boolean,text,text)') IS NOT NULL AS finish_ready;

WITH current_year AS (
 SELECT max(academic_year::text) AS yr FROM public.system_settings
), room_teacher AS (
 SELECT
  btrim(regexp_replace(a.grade_level::text, '^ม[.][[:space:]]*', '')) AS grade,
  btrim(a.classroom::text) AS room,
  count(DISTINCT a.teacher_id) AS teacher_count,
  count(DISTINCT CASE WHEN lower(btrim(a.teacher_email::text))
   ~* '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'
    THEN lower(btrim(a.teacher_email::text)) END) AS valid_distinct_emails
 FROM public.classroom_advisors a JOIN current_year y ON a.academic_year::text=y.yr
 GROUP BY 1,2
)
SELECT 'ม.'||grade||'/'||room AS classroom,teacher_count,valid_distinct_emails,
 CASE WHEN teacher_count=2 AND valid_distinct_emails=2 THEN 'READY_TWO_ADVISERS'
 ELSE 'NEEDS_ADVISER_EMAIL_REVIEW' END AS notification_readiness
FROM room_teacher
ORDER BY CASE WHEN grade ~ '^[0-9]+$' THEN grade::integer ELSE 999 END,
 CASE WHEN room ~ '^[0-9]+$' THEN room::integer ELSE 999 END,grade,room;

-- After a real submission, use this to see summary counters (no personal data):
-- SELECT status,count(*) FROM public.sa43_advisor_email_outbox GROUP BY status;
