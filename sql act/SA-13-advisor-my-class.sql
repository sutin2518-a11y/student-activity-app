-- SA Phase 2.3A | student-activity-app only.
-- Installs a read-only, identity-bound RPC. No existing policies or data changed.
BEGIN;
CREATE OR REPLACE FUNCTION public.sa_advisor_my_class_23a()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  actor uuid := auth.uid();
  actor_email text;
  active_year text;
  year_count integer;
  result jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'SA23A_LOGIN' USING ERRCODE='42501'; END IF;
  SELECT lower(btrim(u.email)) INTO actor_email
  FROM auth.users u
  WHERE u.id=actor AND u.email_confirmed_at IS NOT NULL
    AND EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google');
  IF actor_email IS NULL OR actor_email !~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$' THEN
    RAISE EXCEPTION 'SA23A_LOGIN' USING ERRCODE='42501';
  END IF;
  SELECT count(DISTINCT nullif(btrim(s.academic_year::text),'')),min(nullif(btrim(s.academic_year::text),''))
  INTO year_count, active_year FROM public.system_settings s;
  IF year_count<>1 OR active_year IS NULL OR active_year !~ '^25[0-9]{2}$' THEN
    RAISE EXCEPTION 'SA23A_YEAR';
  END IF;
  -- The approved assignment email is authoritative. Blank/pending emails grant nothing.
  -- If an existing teacher_id conflicts with the verified identity, fail closed on that row.
  WITH assigned AS (
    SELECT DISTINCT regexp_replace(btrim(a.grade_level::text),'^ม[.]?\s*','') AS grade,
                    btrim(a.classroom::text) AS room
    FROM public.classroom_advisors a
    WHERE btrim(a.academic_year::text)=active_year
      AND lower(btrim(a.teacher_email))=actor_email
      AND (a.teacher_id IS NULL OR a.teacher_id=actor)
  ), valid_rooms AS (
    SELECT grade,room FROM assigned WHERE grade ~ '^[1-6]$' AND room ~ '^([1-9]|[12][0-9]|30)$'
  ), rosters AS (
    SELECT r.grade,r.room,
      coalesce((SELECT jsonb_agg(jsonb_build_object('student_card',s.student_id_card::text,'name',s.full_name,'no',s.no) ORDER BY s.no,s.student_id_card)
        FROM public.student_database s
        WHERE s.is_active IS TRUE
          AND regexp_replace(btrim(s.grade_level::text),'^ม[.]?\s*','')=r.grade
          AND btrim(s.classroom::text)=r.room),'[]'::jsonb) AS students
    FROM valid_rooms r
  )
  SELECT jsonb_build_object('academicYear',active_year,'rooms',coalesce(jsonb_agg(
    jsonb_build_object('grade',grade,'room',room,'students',students) ORDER BY grade::integer,room::integer),'[]'::jsonb))
  INTO result FROM rosters;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.sa_advisor_my_class_23a() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_advisor_my_class_23a() TO authenticated;
COMMIT;
NOTIFY pgrst, 'reload schema';
SELECT 'READY_SA_ADVISOR_MY_CLASS_23A' AS status;
