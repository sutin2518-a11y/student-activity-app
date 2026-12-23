-- SA55.10.14: READ ONLY. Check status of registrations by announcement.
-- Look for the announcement in the screenshot; use the id to distinguish duplicate titles.
-- If the old 2 registrations have pre_status='REJECTED', they should NOT block
-- changing the announcement's target after installing SQL 23.
SELECT a.academic_year,
       a.id AS announcement_id,
       a.title,
       a.status AS announcement_status,
       COUNT(v.id) AS total_registration_records,
       COUNT(v.id) FILTER (WHERE v.pre_status='REJECTED') AS rejected_registrations,
       COUNT(v.id) FILTER (WHERE v.pre_status='PENDING') AS pending_registrations,
       COUNT(v.id) FILTER (WHERE v.pre_status='APPROVED') AS approved_registrations
FROM public.sa_rotc_activities a
LEFT JOIN public.sa_rotc_volunteers v ON v.activity_id=a.id
WHERE a.title ILIKE '%ทำบุญตักบาตร%'
GROUP BY a.academic_year,a.id,a.title,a.status
ORDER BY a.academic_year DESC,a.title;

-- Verify that the SQL function exists (returns true):
SELECT to_regprocedure('public.sa_rotc_update_published_activity(text,uuid,jsonb)') IS NOT NULL
  AS announcement_edit_rpc_exists;

-- Verify which registrations remain in the event's history (read only).
-- Use an announcement ID from the first query in place of the UUID placeholder
-- by removing the -- on the SELECT below and replacing the placeholder.
-- SELECT v.student_code, v.pre_status, v.post_status, v.minutes_awarded
-- FROM public.sa_rotc_volunteers v
-- WHERE v.activity_id = 'REPLACE_WITH_ANNOUNCEMENT_UUID'::uuid
-- ORDER BY v.student_code;
