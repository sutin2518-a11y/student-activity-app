-- SA-49.4E3. Additive draft-only room/roll assignments for 2570.
-- NO changes to student_database, sa49_student_year_roster_drafts, system_settings or activity results.
-- Back up the database; run after SA-49.4E2 SQL and after creating the annual roster draft.
BEGIN;

CREATE TABLE IF NOT EXISTS public.sa49_year_placement_revisions (
  target_year integer PRIMARY KEY REFERENCES public.sa_central_academic_years(academic_year),
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  last_changed_at timestamptz,
  last_changed_by uuid
);

CREATE TABLE IF NOT EXISTS public.sa49_year_placement_drafts (
  target_year integer NOT NULL REFERENCES public.sa_central_academic_years(academic_year),
  student_code text NOT NULL CHECK (student_code ~ '^[0-9]{4,12}$'),
  student_name text NOT NULL CHECK (length(student_name) BETWEEN 2 AND 200),
  source_kind text NOT NULL CHECK (source_kind IN ('returning', 'new')),
  student_master_id text,
  target_grade text CHECK (target_grade IN ('ม.1','ม.2','ม.3','ม.4','ม.5','ม.6')),
  target_room text CHECK (length(target_room) BETWEEN 1 AND 24),
  target_roll_no integer CHECK (target_roll_no BETWEEN 1 AND 150),
  placement_status text NOT NULL CHECK (placement_status IN ('enrolled','not_continuing','transferred_out','graduated')),
  note text CHECK (length(note) <= 250),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL,
  PRIMARY KEY (target_year, student_code),
  CONSTRAINT sa49e3_placement_fields CHECK (
    (placement_status = 'enrolled' AND target_grade IS NOT NULL AND target_room IS NOT NULL AND target_roll_no IS NOT NULL)
    OR (placement_status <> 'enrolled' AND target_grade IS NULL AND target_room IS NULL AND target_roll_no IS NULL)
  ),
  CONSTRAINT sa49e3_source_fields CHECK (
    (source_kind = 'returning' AND student_master_id IS NOT NULL)
    OR (source_kind = 'new' AND student_master_id IS NULL AND placement_status = 'enrolled')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS sa49e3_unique_class_roll
  ON public.sa49_year_placement_drafts (target_year, target_grade, target_room, target_roll_no)
  WHERE placement_status = 'enrolled';
CREATE INDEX IF NOT EXISTS sa49e3_status_year ON public.sa49_year_placement_drafts (target_year, placement_status);

ALTER TABLE public.sa49_year_placement_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa49_year_placement_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa49_year_placement_revisions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.sa49_year_placement_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.sa49_year_placement_revisions TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.sa49_year_placement_drafts TO service_role;

CREATE OR REPLACE FUNCTION public.sa49e3_save_placement_drafts(
  p_target_year integer, p_actor uuid, p_expected_revision bigint, p_rows jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_source_year integer;
  v_active_year integer;
  v_revision bigint;
  v_count integer;
  v_row jsonb;
  v_code text;
  v_name text;
  v_grade text;
  v_room text;
  v_note text;
  v_status text;
  v_roll integer;
  v_student public.sa49_student_year_roster_drafts%ROWTYPE;
  v_source_kind text;
  v_student_name text;
  v_student_master_id text;
  v_seen text[] := ARRAY[]::text[];
BEGIN
  IF p_actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND lower(p.role::text)='admin')
  THEN RAISE EXCEPTION 'SA49E3_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
  IF p_target_year NOT BETWEEN 2501 AND 2700 OR p_expected_revision IS NULL OR p_expected_revision < 0 OR
     p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array'
  THEN RAISE EXCEPTION 'SA49E3_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
  v_count := jsonb_array_length(p_rows);
  IF v_count < 1 OR v_count > 200 THEN
    RAISE EXCEPTION 'SA49E3_BATCH_LIMIT_200' USING ERRCODE='23514';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(49043, p_target_year);
  SELECT c.academic_year INTO v_active_year FROM public.sa_central_academic_year_config c WHERE c.id=1 FOR SHARE;
  SELECT b.source_year INTO v_source_year FROM public.sa49_student_year_draft_batches b
  WHERE b.target_year=p_target_year AND b.status='draft_only';
  IF v_source_year IS NULL OR v_active_year IS DISTINCT FROM v_source_year OR p_target_year <> v_source_year + 1 THEN
    RAISE EXCEPTION 'SA49E3_NOT_DRAFT_TARGET_YEAR' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.system_settings s) OR EXISTS (
    SELECT 1 FROM public.system_settings s WHERE s.academic_year IS NULL
      OR pg_catalog.btrim(s.academic_year::text) <> v_source_year::text
  ) THEN RAISE EXCEPTION 'SA49E3_LEGACY_YEAR_MISMATCH' USING ERRCODE='23514'; END IF;
  INSERT INTO public.sa49_year_placement_revisions (target_year) VALUES (p_target_year) ON CONFLICT DO NOTHING;
  SELECT r.revision INTO v_revision FROM public.sa49_year_placement_revisions r WHERE r.target_year=p_target_year FOR UPDATE;
  IF v_revision IS DISTINCT FROM p_expected_revision THEN
    RAISE EXCEPTION 'SA49E3_REVISION_CONFLICT' USING ERRCODE='40001';
  END IF;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows)
  LOOP
    IF jsonb_typeof(v_row) <> 'object' OR (SELECT count(*) FROM jsonb_object_keys(v_row)) <> 7 OR
      NOT (v_row ?& ARRAY['studentCode','studentName','targetGrade','targetRoom','targetRollNo','placementStatus','note']) THEN
      RAISE EXCEPTION 'SA49E3_ROW_SHAPE_INVALID' USING ERRCODE='23514';
    END IF;
    v_code := pg_catalog.btrim(v_row->>'studentCode');
    v_name := pg_catalog.btrim(v_row->>'studentName');
    v_status := v_row->>'placementStatus';
    v_grade := NULLIF(pg_catalog.btrim(v_row->>'targetGrade'),'');
    v_room := NULLIF(pg_catalog.btrim(v_row->>'targetRoom'),'');
    v_note := NULLIF(pg_catalog.btrim(v_row->>'note'),'');
    v_roll := NULL;
    IF v_row->'targetRollNo' IS NOT NULL AND jsonb_typeof(v_row->'targetRollNo') <> 'null' THEN
      IF jsonb_typeof(v_row->'targetRollNo') <> 'number' OR
        (v_row->>'targetRollNo') !~ '^[0-9]{1,3}$' THEN
        RAISE EXCEPTION 'SA49E3_ROLL_INVALID' USING ERRCODE='23514';
      END IF;
      v_roll := (v_row->>'targetRollNo')::integer;
    END IF;
    IF v_code IS NULL OR v_code !~ '^[0-9]{4,12}$' OR v_code = ANY(v_seen) OR
       v_name IS NULL OR length(v_name) NOT BETWEEN 2 AND 200 OR v_name ~ '[\r\n\t]' OR
       (v_status IS NULL OR v_status NOT IN ('enrolled','not_continuing','transferred_out','graduated')) OR
       length(COALESCE(v_note,'')) > 250 OR COALESCE(v_note,'') ~ '[\r\n\t]' THEN
      RAISE EXCEPTION 'SA49E3_ROW_VALUES_INVALID_OR_DUPLICATE' USING ERRCODE='23514';
    END IF;
    v_seen := pg_catalog.array_append(v_seen,v_code);
    IF v_status='enrolled' THEN
      IF v_grade IS NULL OR v_grade NOT IN ('ม.1','ม.2','ม.3','ม.4','ม.5','ม.6') OR
        v_room IS NULL OR length(v_room) > 24 OR v_room !~ '^[0-9A-Za-zก-๙/._-]+$' OR
        v_roll IS NULL OR v_roll NOT BETWEEN 1 AND 150 THEN
        RAISE EXCEPTION 'SA49E3_ENROLLED_NEEDS_CLASS_AND_ROLL' USING ERRCODE='23514';
      END IF;
    ELSIF v_grade IS NOT NULL OR v_room IS NOT NULL OR v_roll IS NOT NULL THEN
      RAISE EXCEPTION 'SA49E3_NON_ENROLLED_FIELDS_MUST_BE_EMPTY' USING ERRCODE='23514';
    END IF;

    SELECT * INTO v_student FROM public.sa49_student_year_roster_drafts r
    WHERE r.target_year=p_target_year AND r.student_code=v_code;
    IF FOUND THEN
      v_source_kind := 'returning';
      v_student_name := v_student.snapshot_name;
      v_student_master_id := v_student.student_master_id;
      IF pg_catalog.regexp_replace(v_name,'[[:space:]]+',' ','g') <> pg_catalog.regexp_replace(v_student_name,'[[:space:]]+',' ','g') THEN
        RAISE EXCEPTION 'SA49E3_STUDENT_NAME_MISMATCH' USING ERRCODE='23514';
      END IF;
      IF v_status='graduated' AND v_student.source_grade <> 'ม.6' THEN
        RAISE EXCEPTION 'SA49E3_ONLY_M6_GRADUATES' USING ERRCODE='23514';
      END IF;
      IF v_status='enrolled' AND (v_student.target_grade IS NULL OR v_grade <> v_student.target_grade) AND
        length(COALESCE(v_note,'')) < 10 THEN
        RAISE EXCEPTION 'SA49E3_GRADE_OVERRIDE_NEEDS_NOTE' USING ERRCODE='23514';
      END IF;
    ELSE
      v_source_kind := 'new'; v_student_name:=v_name; v_student_master_id:=NULL;
      IF v_status <> 'enrolled' THEN RAISE EXCEPTION 'SA49E3_NEW_ENTRANT_MUST_ENROLL' USING ERRCODE='23514'; END IF;
      IF EXISTS (SELECT 1 FROM public.student_database s WHERE pg_catalog.btrim(s.student_id_card::text)=v_code) THEN
        RAISE EXCEPTION 'SA49E3_CODE_IN_MASTER_REVIEW_REQUIRED' USING ERRCODE='23505';
      END IF;
    END IF;
    INSERT INTO public.sa49_year_placement_drafts
      (target_year, student_code, student_name, source_kind, student_master_id,
       target_grade, target_room, target_roll_no, placement_status, note, updated_by)
    VALUES (p_target_year,v_code,v_student_name,v_source_kind,v_student_master_id,
            v_grade,v_room,v_roll,v_status,v_note,p_actor)
    ON CONFLICT (target_year, student_code) DO UPDATE SET
      student_name=EXCLUDED.student_name, source_kind=EXCLUDED.source_kind,
      student_master_id=EXCLUDED.student_master_id, target_grade=EXCLUDED.target_grade,
      target_room=EXCLUDED.target_room, target_roll_no=EXCLUDED.target_roll_no,
      placement_status=EXCLUDED.placement_status, note=EXCLUDED.note,
      updated_at=now(), updated_by=EXCLUDED.updated_by;
  END LOOP;
  UPDATE public.sa49_year_placement_revisions SET revision=revision+1,
    last_changed_at=now(), last_changed_by=p_actor WHERE target_year=p_target_year
  RETURNING revision INTO v_revision;
  RETURN jsonb_build_object('targetYear',p_target_year,'saved',v_count,'revision',v_revision,
    'status','draft_only','canActivate',false);
END;
$$;
REVOKE ALL ON FUNCTION public.sa49e3_save_placement_drafts(integer,uuid,bigint,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa49e3_save_placement_drafts(integer,uuid,bigint,jsonb) TO service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
SELECT to_regclass('public.sa49_year_placement_revisions') AS revision_table,
  to_regclass('public.sa49_year_placement_drafts') AS placement_table,
  to_regprocedure('public.sa49e3_save_placement_drafts(integer,uuid,bigint,jsonb)') AS save_rpc;
