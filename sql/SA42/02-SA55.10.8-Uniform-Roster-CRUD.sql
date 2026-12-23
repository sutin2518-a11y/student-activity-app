-- SA55.10.8 · บันทึกเฉพาะรายชื่อที่ถูกต้อง + จัดการทะเบียนเครื่องแบบแบบตรวจสอบย้อนกลับได้
-- รันใน Supabase SQL Editor หลังสำรองฐานข้อมูล และหลัง SQL SA42/01-SA42-Attendance-Apply.sql
-- ใช้เฉพาะ service_role ผ่าน Next.js API ซึ่งยืนยัน Google Workspace และสิทธิ์กิจกรรมของครูทุกครั้ง
BEGIN;

CREATE TABLE IF NOT EXISTS public.sa55108_uniform_roster_audit (
  audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  academic_year text NOT NULL,
  activity_name text NOT NULL,
  grade text NOT NULL,
  student_code text NOT NULL,
  action text NOT NULL CHECK (action IN ('create','update','delete')),
  before_data jsonb,
  after_data jsonb,
  reason text NOT NULL,
  actor_id uuid NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sa55108_roster_audit_lookup
  ON public.sa55108_uniform_roster_audit (academic_year, activity_name, grade, changed_at DESC);
ALTER TABLE public.sa55108_uniform_roster_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sa55108_uniform_roster_audit FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.sa55108_uniform_roster_audit TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.sa55108_uniform_roster_audit_audit_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.sa55108_uniform_roster_mutate(
  p_operation text, p_year text, p_activity text, p_grade text,
  p_row_id text, p_student_code text, p_unit jsonb, p_expected jsonb,
  p_reason text, p_actor uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_old public.uniform_activities%ROWTYPE;
  v_after public.uniform_activities%ROWTYPE;
  v_master public.student_database%ROWTYPE;
  v_before jsonb := NULL;
  v_after_json jsonb := NULL;
  v_snapshot jsonb;
  v_count int;
  v_l1 text;
  v_l2 text;
  v_l3 text;
  v_unit_exists boolean;
  v_legacy jsonb;
  v_has_evaluation boolean := false;
BEGIN
  IF p_operation NOT IN ('create','update','delete') OR p_year !~ '^25[0-9]{2}$'
     OR p_activity NOT IN ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์')
     OR p_grade NOT IN ('1','2','3') OR p_student_code !~ '^[0-9]{4,13}$'
     OR p_actor IS NULL OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 300 THEN
    RAISE EXCEPTION 'SA55108_INVALID_REQUEST';
  END IF;
  IF p_operation <> 'create' AND (p_row_id IS NULL OR p_expected IS NULL OR jsonb_typeof(p_expected) <> 'object') THEN
    RAISE EXCEPTION 'SA55108_EXPECTED_REQUIRED';
  END IF;
  -- Serialize changes to an individual student/year. Never trust student identity from a form alone.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_year || ':' || p_student_code, 0));

  IF p_operation <> 'create' THEN
    SELECT * INTO v_old FROM public.uniform_activities
     WHERE id::text = p_row_id AND academic_year::text = p_year
       AND activity_name = p_activity AND student_id_card::text = p_student_code
       AND regexp_replace(btrim(grade_level::text), '^ม[.]?[[:space:]]*', '') = p_grade
     FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'SA55108_ROW_NOT_FOUND_OR_SCOPE_CHANGED'; END IF;
    v_snapshot := jsonb_build_object(
      'student_id_card', to_jsonb(v_old)->'student_id_card',
      'grade_level', to_jsonb(v_old)->'grade_level',
      'classroom', to_jsonb(v_old)->'classroom',
      'level_1', to_jsonb(v_old)->'level_1',
      'level_2', to_jsonb(v_old)->'level_2',
      'level_3', to_jsonb(v_old)->'level_3'
    );
    IF v_snapshot IS DISTINCT FROM p_expected THEN
      RAISE EXCEPTION 'SA55108_STALE_ROSTER';
    END IF;
    v_before := to_jsonb(v_old);
  END IF;

  IF p_operation IN ('create','update') THEN
    IF p_unit IS NULL OR jsonb_typeof(p_unit) <> 'object'
       OR p_unit - ARRAY['level_1','level_2','level_3'] <> '{}'::jsonb THEN
      RAISE EXCEPTION 'SA55108_INVALID_UNIT';
    END IF;
    v_l1 := nullif(btrim(p_unit->>'level_1'),'');
    v_l2 := nullif(btrim(p_unit->>'level_2'),'');
    v_l3 := nullif(btrim(p_unit->>'level_3'),'');
    IF length(coalesce(v_l1,'')) > 80 OR length(coalesce(v_l2,'')) > 80 OR length(coalesce(v_l3,'')) > 80 THEN
      RAISE EXCEPTION 'SA55108_INVALID_UNIT';
    END IF;

    -- Never accept arbitrary/new groups from the browser. Existing unit must be in the assigned activity+grade.
    SELECT EXISTS (
      SELECT 1 FROM public.uniform_activities u
      WHERE u.academic_year::text=p_year AND u.activity_name=p_activity
        AND regexp_replace(btrim(u.grade_level::text),'^ม[.]?[[:space:]]*','') = p_grade
        AND nullif(btrim(u.level_1::text),'') IS NOT DISTINCT FROM v_l1
        AND nullif(btrim(u.level_2::text),'') IS NOT DISTINCT FROM v_l2
        AND nullif(btrim(u.level_3::text),'') IS NOT DISTINCT FROM v_l3
    ) INTO v_unit_exists;
    IF NOT v_unit_exists THEN RAISE EXCEPTION 'SA55108_UNIT_NOT_FOUND'; END IF;

    SELECT count(*) INTO v_count FROM public.student_database m
      WHERE m.student_id_card::text=p_student_code AND m.is_active IS TRUE;
    IF v_count <> 1 THEN RAISE EXCEPTION 'SA55108_MASTER_NOT_UNIQUE'; END IF;
    SELECT * INTO v_master FROM public.student_database m
      WHERE m.student_id_card::text=p_student_code AND m.is_active IS TRUE;
    IF regexp_replace(btrim(v_master.grade_level::text),'^ม[.]?[[:space:]]*','') <> p_grade
       OR nullif(btrim(v_master.classroom::text),'') IS NULL THEN
      RAISE EXCEPTION 'SA55108_MASTER_GRADE_OR_ROOM';
    END IF;

    IF p_operation = 'create' THEN
      IF EXISTS (SELECT 1 FROM public.uniform_activities u
                  WHERE u.academic_year::text=p_year AND u.student_id_card::text=p_student_code) THEN
        RAISE EXCEPTION 'SA55108_ALREADY_ASSIGNED';
      END IF;
      INSERT INTO public.uniform_activities (
        academic_year, student_id_card, full_name, grade_level, classroom, no,
        activity_name, level_1, level_2, level_3
      ) VALUES (
        p_year, p_student_code, v_master.full_name, v_master.grade_level,
        v_master.classroom, v_master.no, p_activity, v_l1, v_l2, v_l3
      ) RETURNING * INTO v_after;
    ELSE
      -- A teacher may fix only the selected row's class/room/name/unit, never the student code/activity/year.
      UPDATE public.uniform_activities
        SET full_name=v_master.full_name, grade_level=v_master.grade_level,
            classroom=v_master.classroom, no=v_master.no,
            level_1=v_l1, level_2=v_l2, level_3=v_l3
        WHERE id=v_old.id RETURNING * INTO v_after;
    END IF;
    v_after_json := to_jsonb(v_after);
  ELSE
    -- Audit and prevent deleting historical records; never erase old SA42 attendance or legacy evaluations.
    IF EXISTS (SELECT 1 FROM public.sa42_uniform_attendance_sessions s
      WHERE s.academic_year=p_year AND s.marks ? p_student_code) THEN
      RAISE EXCEPTION 'SA55108_HAS_ATTENDANCE_HISTORY';
    END IF;
    -- SA49 stores results in JSONB keyed by student_code. Deletion is forbidden if any semester evaluation exists.
    IF to_regclass('public.sa49_uniform_evaluations') IS NOT NULL THEN
      EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.sa49_uniform_evaluations e WHERE e.academic_year=$1 AND e.results ? $2)'
        INTO v_has_evaluation USING p_year, p_student_code;
      IF v_has_evaluation THEN RAISE EXCEPTION 'SA55108_HAS_SEMESTER_EVALUATION'; END IF;
    END IF;
    v_legacy := to_jsonb(v_old)->'attendance';
    IF (v_legacy IS NOT NULL AND v_legacy NOT IN ('null'::jsonb, '{}'::jsonb, '[]'::jsonb, '""'::jsonb))
       OR coalesce((to_jsonb(v_old)->>'total_present')::numeric,0) <> 0
       OR nullif(btrim(to_jsonb(v_old)->>'evaluation_result'),'') IS NOT NULL THEN
      RAISE EXCEPTION 'SA55108_HAS_LEGACY_HISTORY';
    END IF;
    DELETE FROM public.uniform_activities WHERE id=v_old.id;
  END IF;

  INSERT INTO public.sa55108_uniform_roster_audit (
    academic_year, activity_name, grade, student_code, action,
    before_data, after_data, reason, actor_id
  ) VALUES (
    p_year, p_activity, p_grade, p_student_code, p_operation,
    v_before, v_after_json, btrim(p_reason), p_actor
  );
  RETURN jsonb_build_object('operation',p_operation,'student_code',p_student_code,'status','SAVED');
END;
$$;
REVOKE ALL ON FUNCTION public.sa55108_uniform_roster_mutate(text,text,text,text,text,text,jsonb,jsonb,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa55108_uniform_roster_mutate(text,text,text,text,text,text,jsonb,jsonb,text,uuid) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
