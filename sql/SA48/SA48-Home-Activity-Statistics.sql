-- SA-48 / CKW: READ-ONLY summary for 4 home activity cards.
-- Uses the same active-student and membership semantics as AdminOverview.
-- No table data is created, updated, or deleted. Callable by server service_role only.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '40s';
DO $sa48_check$
BEGIN
  IF to_regclass('public.student_database') IS NULL
    OR to_regclass('public.system_settings') IS NULL
    OR to_regclass('public.club_activities') IS NULL
    OR to_regclass('public.uniform_activities') IS NULL
    OR to_regclass('public.sa43_social_records') IS NULL THEN
    RAISE EXCEPTION 'SA48_MISSING_REQUIRED_TABLE: install/check student, club, uniform and SA43 schema first';
  END IF;
END $sa48_check$;

CREATE OR REPLACE FUNCTION public.sa48_home_activity_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $sa48$
  WITH
  chosen_year AS (
    SELECT COALESCE((SELECT NULLIF(btrim(s.academic_year::text),'')
                     FROM public.system_settings s
                     WHERE NULLIF(btrim(s.academic_year::text),'') IS NOT NULL
                     ORDER BY s.academic_year DESC LIMIT 1), '2569') AS yr
  ),
  active_students AS MATERIALIZED (
    SELECT s.id::text AS master_id,
           btrim(COALESCE(s.student_id_card::text,'')) AS card,
           regexp_replace(COALESCE(s.grade_level::text,''), '[^0-9]', '', 'g') AS grade_digits
    FROM public.student_database s
    WHERE s.is_active IS TRUE
  ),
  student_counts AS (
    SELECT count(*)::integer AS total_students,
           count(*) FILTER (WHERE a.grade_digits IN ('1','2','3'))::integer AS eligible_uniform,
           count(*) FILTER (WHERE EXISTS (
             SELECT 1 FROM public.club_activities c CROSS JOIN chosen_year y
             WHERE c.academic_year::text = y.yr
               AND btrim(c.student_id::text) <> ''
               AND (btrim(c.student_id::text) = a.master_id
                   OR (a.card <> '' AND btrim(c.student_id::text) = a.card))
           ))::integer AS club_enrolled,
           count(*) FILTER (WHERE a.grade_digits IN ('1','2','3') AND EXISTS (
             SELECT 1 FROM public.uniform_activities u
             WHERE a.card <> '' AND btrim(u.student_id_card::text) = a.card
           ))::integer AS uniform_enrolled,
           count(*) FILTER (WHERE a.card <> '' AND EXISTS (
             SELECT 1 FROM public.sa43_social_records r CROSS JOIN chosen_year y
             WHERE r.academic_year::text = y.yr AND btrim(r.student_card::text) = a.card
               AND r.participated IS TRUE
           ))::integer AS volunteer_students
    FROM active_students a
  ),
  pending_events AS (
    SELECT count(DISTINCT r.event_key)::integer AS pending
    FROM public.sa43_social_records r CROSS JOIN chosen_year y
    WHERE r.academic_year::text = y.yr AND r.status = 'PENDING'
      AND r.participated IS TRUE
  )
  SELECT jsonb_build_object(
    'year', y.yr,
    'totalStudents', s.total_students,
    'clubEnrolled', s.club_enrolled,
    'clubMissing', greatest(0, s.total_students - s.club_enrolled),
    'uniformEligible', s.eligible_uniform,
    'uniformEnrolled', s.uniform_enrolled,
    'uniformMissing', greatest(0, s.eligible_uniform - s.uniform_enrolled),
    'volunteerStudents', s.volunteer_students,
    'volunteerPending', p.pending
  )
  FROM student_counts s CROSS JOIN pending_events p CROSS JOIN chosen_year y;
$sa48$;

REVOKE ALL ON FUNCTION public.sa48_home_activity_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa48_home_activity_stats() TO service_role;
COMMIT;

-- After running: a single summary row. This does not contain any student names.
SELECT public.sa48_home_activity_stats() AS sa48_activity_stats;
