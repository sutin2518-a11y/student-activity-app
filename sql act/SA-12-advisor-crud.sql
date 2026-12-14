-- SA Phase 2.2C: install advisor CRUD and private change log. No existing rows changed.
-- student-activity-app only. Requires SA-10 and SA-11.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sa_advisor_changes_22c (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  changed_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid NOT NULL,
  operation text NOT NULL CHECK (operation IN ('create','update','remove')),
  advisor_id bigint NOT NULL,
  before_row jsonb,
  after_row jsonb
);
ALTER TABLE public.sa_advisor_changes_22c ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sa_advisor_changes_22c FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON TABLE public.sa_advisor_changes_22c TO service_role;

CREATE OR REPLACE FUNCTION public.sa_advisor_crud_22c(
  p_action text, p_id bigint, p_year text, p_grade text, p_room text,
  p_name text, p_email text, p_old jsonb, p_actor uuid
) RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER
SET search_path=pg_catalog,public AS $$
DECLARE
  previous public.classroom_advisors%ROWTYPE;
  current_row public.classroom_advisors%ROWTYPE;
  active_year text; year_count integer; linked_id uuid; result_id bigint;
  op text; identity_changed boolean;
BEGIN
  IF p_actor IS NULL OR p_action IS NULL OR p_action NOT IN ('save','remove')
    OR p_year IS NULL OR p_year !~ '^25[0-9]{2}$' THEN RAISE EXCEPTION 'SA22C_INVALID'; END IF;
  SELECT count(DISTINCT nullif(btrim(academic_year::text),'')),
         min(nullif(btrim(academic_year::text),'')) INTO year_count,active_year FROM public.system_settings;
  IF year_count>1 OR p_year IS DISTINCT FROM coalesce(active_year,'2569') THEN RAISE EXCEPTION 'SA22C_YEAR'; END IF;
  IF p_action='remove' AND p_id IS NULL THEN RAISE EXCEPTION 'SA22C_INVALID'; END IF;
  IF p_action='save' AND (p_grade IS NULL OR p_grade !~ '^[1-6]$' OR p_room IS NULL OR p_room !~ '^([1-9]|[12][0-9]|30)$'
    OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 200
    OR (p_email IS NOT NULL AND (length(p_email)>254 OR p_email !~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'))) THEN RAISE EXCEPTION 'SA22C_INVALID'; END IF;
  LOCK TABLE public.classroom_advisors IN SHARE ROW EXCLUSIVE MODE;
  IF p_id IS NOT NULL THEN
    SELECT * INTO previous FROM public.classroom_advisors WHERE id=p_id FOR UPDATE;
    IF NOT FOUND OR previous.academic_year IS DISTINCT FROM p_year OR p_old IS NULL
       OR previous.grade_level IS DISTINCT FROM (p_old->>'grade_level')
       OR previous.classroom IS DISTINCT FROM (p_old->>'classroom')
       OR previous.teacher_name IS DISTINCT FROM (p_old->>'teacher_name')
       OR previous.teacher_email IS DISTINCT FROM (p_old->>'teacher_email')
       OR previous.teacher_id::text IS DISTINCT FROM (p_old->>'teacher_id') THEN RAISE EXCEPTION 'SA22C_STALE'; END IF;
    -- Fail closed if any FK references the assignment table; never cascade historical data.
    IF (p_action='remove' OR previous.grade_level IS DISTINCT FROM p_grade OR previous.classroom IS DISTINCT FROM p_room
      OR nullif(lower(btrim(previous.teacher_email)),'') IS DISTINCT FROM p_email
      OR previous.teacher_name IS DISTINCT FROM btrim(p_name))
      AND EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid='public.classroom_advisors'::regclass)
    THEN RAISE EXCEPTION 'SA22C_REFERENCED'; END IF;
  END IF;
  IF p_action='remove' THEN
    DELETE FROM public.classroom_advisors WHERE id=p_id RETURNING id INTO result_id;
    INSERT INTO public.sa_advisor_changes_22c(actor_id,operation,advisor_id,before_row,after_row)
      VALUES(p_actor,'remove',result_id,to_jsonb(previous),NULL);
    RETURN result_id;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.student_database s WHERE s.is_active=true
    AND regexp_replace(btrim(s.grade_level::text),'^ม[.]?\s*','')=p_grade AND btrim(s.classroom::text)=p_room)
    THEN RAISE EXCEPTION 'SA22C_ROOM'; END IF;
  IF EXISTS(SELECT 1 FROM public.classroom_advisors a WHERE a.academic_year=p_year AND (p_id IS NULL OR a.id<>p_id)
    AND ((p_email IS NOT NULL AND lower(btrim(a.teacher_email))=p_email)
     OR regexp_replace(lower(btrim(a.teacher_name)),'\s+','','g')=regexp_replace(lower(btrim(p_name)),'\s+','','g')))
    THEN RAISE EXCEPTION 'SA22C_DUPLICATE'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.classroom_advisors(academic_year,grade_level,classroom,teacher_name,teacher_email)
      VALUES(p_year,p_grade,p_room,btrim(p_name),p_email) RETURNING * INTO current_row;
    op:='create';
  ELSE
    -- An email change must revoke the old profile link. For a name correction with the same verified email,
    -- preserve the profile link; do not infer or create a new auth/profile ID.
    identity_changed:=nullif(lower(btrim(previous.teacher_email)),'') IS DISTINCT FROM p_email
      OR (p_email IS NULL AND previous.teacher_name IS DISTINCT FROM btrim(p_name));
    linked_id:=CASE WHEN identity_changed THEN NULL ELSE previous.teacher_id END;
    UPDATE public.classroom_advisors SET grade_level=p_grade,classroom=p_room,teacher_name=btrim(p_name),teacher_email=p_email,teacher_id=linked_id
      WHERE id=p_id RETURNING * INTO current_row;
    op:='update';
  END IF;
  result_id:=current_row.id;
  INSERT INTO public.sa_advisor_changes_22c(actor_id,operation,advisor_id,before_row,after_row)
    VALUES(p_actor,op,result_id,CASE WHEN p_id IS NULL THEN NULL ELSE to_jsonb(previous) END,to_jsonb(current_row));
  RETURN result_id;
END; $$;
REVOKE ALL ON FUNCTION public.sa_advisor_crud_22c(text,bigint,text,text,text,text,text,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_advisor_crud_22c(text,bigint,text,text,text,text,text,jsonb,uuid) TO service_role;
COMMIT;
SELECT 'READY_SA_ADVISOR_CRUD_22C' AS status;
