-- SA Phase 2.2A: install write RPC, no roster mutation at install.
-- Run in student-activity-app only, after SA-08 and SA-09.
BEGIN;
CREATE OR REPLACE FUNCTION public.sa_advisor_save_22(
  p_id bigint, p_year text, p_grade text, p_room text, p_name text,
  p_email text, p_old jsonb
) RETURNS bigint
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public
AS $$
DECLARE old_row public.classroom_advisors%ROWTYPE; result_id bigint;
BEGIN
  IF p_year IS NULL OR p_year !~ '^25[0-9]{2}$' OR p_grade IS NULL OR p_grade !~ '^[1-6]$'
    OR p_room IS NULL OR p_room !~ '^([1-9]|[12][0-9]|30)$' OR p_name IS NULL
    OR length(btrim(p_name)) NOT BETWEEN 1 AND 200 OR
    (p_email IS NOT NULL AND p_email !~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$') THEN
    RAISE EXCEPTION 'SA22_INVALID';
  END IF;
  LOCK TABLE public.classroom_advisors IN SHARE ROW EXCLUSIVE MODE;
  IF NOT EXISTS (SELECT 1 FROM public.student_database s WHERE s.is_active = true
       AND regexp_replace(btrim(s.grade_level::text),'^ม[.]?\s*','')=p_grade
       AND btrim(s.classroom::text)=p_room) THEN RAISE EXCEPTION 'SA22_ROOM'; END IF;
  IF p_id IS NOT NULL THEN
    SELECT * INTO old_row FROM public.classroom_advisors WHERE id=p_id FOR UPDATE;
    IF NOT FOUND OR old_row.academic_year IS DISTINCT FROM p_year OR p_old IS NULL
       OR old_row.grade_level IS DISTINCT FROM (p_old->>'grade_level')
       OR old_row.classroom IS DISTINCT FROM (p_old->>'classroom')
       OR old_row.teacher_name IS DISTINCT FROM (p_old->>'teacher_name')
       OR old_row.teacher_email IS DISTINCT FROM (p_old->>'teacher_email')
       OR old_row.teacher_id::text IS DISTINCT FROM (p_old->>'teacher_id')
       THEN RAISE EXCEPTION 'SA22_STALE'; END IF;
    IF old_row.teacher_id IS NOT NULL THEN RAISE EXCEPTION 'SA22_LINKED'; END IF;
    -- A row may only be edited within its existing room/year. No move or delete.
    IF old_row.grade_level IS DISTINCT FROM p_grade OR old_row.classroom IS DISTINCT FROM p_room THEN
       RAISE EXCEPTION 'SA22_STALE'; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM public.classroom_advisors a
    WHERE a.academic_year=p_year AND (p_id IS NULL OR a.id<>p_id)
      AND ((p_email IS NOT NULL AND lower(btrim(a.teacher_email))=p_email)
       OR regexp_replace(lower(btrim(a.teacher_name)), '\s+', '', 'g')=regexp_replace(lower(btrim(p_name)), '\s+', '', 'g')))
  THEN RAISE EXCEPTION 'SA22_DUPLICATE'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.classroom_advisors(academic_year,grade_level,classroom,teacher_name,teacher_email)
    VALUES(p_year,p_grade,p_room,btrim(p_name),p_email) RETURNING id INTO result_id;
  ELSE
    UPDATE public.classroom_advisors SET teacher_name=btrim(p_name), teacher_email=p_email WHERE id=p_id RETURNING id INTO result_id;
  END IF;
  RETURN result_id;
END;
$$;
REVOKE ALL ON FUNCTION public.sa_advisor_save_22(bigint,text,text,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa_advisor_save_22(bigint,text,text,text,text,text,jsonb) TO service_role;
COMMIT;
SELECT 'READY_SA_ADVISOR_SAVE_22' AS status;
