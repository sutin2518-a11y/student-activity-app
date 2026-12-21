-- SA-49.4E2 / 21 Dec 2026
-- Additive ONLY. Does not UPDATE student_database, system_settings, activities, or central academic year.
-- IMPORTANT: Backup Supabase first. Run SQL Editor once; reruns are idempotent for schema.
BEGIN;

CREATE TABLE IF NOT EXISTS public.sa49_student_year_draft_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_year integer NOT NULL REFERENCES public.sa_central_academic_years(academic_year),
  target_year integer NOT NULL UNIQUE REFERENCES public.sa_central_academic_years(academic_year),
  source_count integer NOT NULL CHECK (source_count > 0),
  continuing_count integer NOT NULL CHECK (continuing_count >= 0),
  graduating_count integer NOT NULL CHECK (graduating_count >= 0),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'draft_only' CHECK (status = 'draft_only'),
  CONSTRAINT sa49e2_batch_one_year CHECK (target_year = source_year + 1),
  CONSTRAINT sa49e2_batch_counts CHECK (source_count = continuing_count + graduating_count)
);

CREATE TABLE IF NOT EXISTS public.sa49_student_year_roster_drafts (
  target_year integer NOT NULL REFERENCES public.sa_central_academic_years(academic_year),
  student_master_id text NOT NULL CHECK (length(student_master_id) > 0),
  student_code text NOT NULL CHECK (length(student_code) BETWEEN 4 AND 12),
  snapshot_name text NOT NULL CHECK (length(snapshot_name) >= 2),
  source_year integer NOT NULL,
  source_grade text NOT NULL CHECK (source_grade IN ('ม.1','ม.2','ม.3','ม.4','ม.5','ม.6')),
  source_room text NOT NULL,
  source_roll_no text,
  target_grade text NULL CHECK (target_grade IN ('ม.2','ม.3','ม.4','ม.5','ม.6')),
  target_room text NULL,
  target_roll_no integer NULL,
  draft_status text NOT NULL CHECK (draft_status IN ('pending_promotion','pending_graduation')),
  batch_id uuid NOT NULL REFERENCES public.sa49_student_year_draft_batches(id),
  snapshot_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (target_year, student_master_id),
  UNIQUE (target_year, student_code),
  CONSTRAINT sa49e2_target_year_check CHECK (target_year = source_year + 1),
  CONSTRAINT sa49e2_draft_status_check CHECK (
    (draft_status = 'pending_graduation' AND source_grade = 'ม.6' AND target_grade IS NULL)
    OR
    (draft_status = 'pending_promotion' AND source_grade <> 'ม.6' AND target_grade IS NOT NULL)
  ),
  CONSTRAINT sa49e2_no_unconfirmed_room CHECK (target_room IS NULL AND target_roll_no IS NULL)
);

CREATE INDEX IF NOT EXISTS sa49e2_roster_batch_idx ON public.sa49_student_year_roster_drafts(batch_id);

-- All access is server-only with the service role. No anon/authenticated policies.
ALTER TABLE public.sa49_student_year_draft_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa49_student_year_roster_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sa49_student_year_draft_batches FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.sa49_student_year_roster_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.sa49_student_year_draft_batches TO service_role;
GRANT SELECT, INSERT ON public.sa49_student_year_roster_drafts TO service_role;

-- Single atomic operation: validate source, lock target, snapshot only to NEW draft tables.
CREATE OR REPLACE FUNCTION public.sa49e2_prepare_student_year_draft(
  p_source_year integer, p_target_year integer, p_actor uuid, p_expected_source_count integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_current integer;
  v_source_count integer;
  v_continuing integer;
  v_graduating integer;
  v_inserted integer;
  v_batch uuid;
BEGIN
  -- EXECUTE is revoked from PUBLIC/anon/authenticated; only service_role has permission.
  IF p_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = p_actor AND lower(p.role::text) = 'admin'
  ) THEN
    RAISE EXCEPTION 'SA49E2_ADMIN_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_target_year <> p_source_year + 1 OR p_source_year NOT BETWEEN 2500 AND 2699 THEN
    RAISE EXCEPTION 'SA49E2_INVALID_YEAR' USING ERRCODE = '23514';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(49042, p_target_year);
  SELECT c.academic_year INTO v_current
    FROM public.sa_central_academic_year_config c WHERE c.id = 1 FOR SHARE;
  IF v_current IS DISTINCT FROM p_source_year THEN
    RAISE EXCEPTION 'SA49E2_ACTIVE_YEAR_CHANGED' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.sa_central_academic_years y WHERE y.academic_year = p_target_year) THEN
    RAISE EXCEPTION 'SA49E2_REGISTER_TARGET_YEAR_FIRST' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.system_settings) OR EXISTS (
    SELECT 1 FROM public.system_settings s
    WHERE s.academic_year IS NULL OR btrim(s.academic_year::text) <> p_source_year::text
  ) THEN
    RAISE EXCEPTION 'SA49E2_LEGACY_YEAR_MISMATCH' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.sa49_student_year_draft_batches b WHERE b.target_year = p_target_year)
     OR EXISTS (SELECT 1 FROM public.sa49_student_year_roster_drafts r WHERE r.target_year = p_target_year) THEN
    RAISE EXCEPTION 'SA49E2_TARGET_DRAFT_EXISTS' USING ERRCODE = '23505';
  END IF;

  -- Master data must be clean. Never silently drop students or auto-assign rooms.
  IF EXISTS (
    SELECT 1 FROM public.student_database s WHERE s.is_active IS TRUE AND (
      s.id IS NULL OR s.student_id_card IS NULL OR btrim(s.student_id_card::text) !~ '^[0-9]{4,12}$'
      OR s.full_name IS NULL OR length(btrim(s.full_name::text)) < 2
      OR s.grade_level IS NULL OR btrim(s.grade_level::text) NOT IN ('ม.1','ม.2','ม.3','ม.4','ม.5','ม.6')
      OR s.classroom IS NULL OR btrim(s.classroom::text) = ''
    )
  ) THEN
    RAISE EXCEPTION 'SA49E2_INVALID_STUDENT_MASTER_DATA' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.student_database s WHERE s.is_active IS TRUE
    GROUP BY btrim(s.student_id_card::text) HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'SA49E2_DUPLICATE_STUDENT_CODE' USING ERRCODE = '23505';
  END IF;

  SELECT count(*)::integer,
         count(*) FILTER (WHERE s.grade_level <> 'ม.6')::integer,
         count(*) FILTER (WHERE s.grade_level = 'ม.6')::integer
    INTO v_source_count, v_continuing, v_graduating
    FROM public.student_database s WHERE s.is_active IS TRUE;
  IF v_source_count < 1 OR v_source_count > 30000 OR v_source_count IS DISTINCT FROM p_expected_source_count THEN
    RAISE EXCEPTION 'SA49E2_STUDENT_COUNT_CHANGED' USING ERRCODE = '23514';
  END IF;

  v_batch := pg_catalog.gen_random_uuid();
  INSERT INTO public.sa49_student_year_draft_batches
    (id, source_year, target_year, source_count, continuing_count, graduating_count, created_by)
  VALUES
    (v_batch, p_source_year, p_target_year, v_source_count, v_continuing, v_graduating, p_actor);

  INSERT INTO public.sa49_student_year_roster_drafts
    (target_year, student_master_id, student_code, snapshot_name, source_year,
     source_grade, source_room, source_roll_no, target_grade, target_room, target_roll_no, draft_status, batch_id)
  SELECT p_target_year, s.id::text, btrim(s.student_id_card::text), btrim(s.full_name::text),
    p_source_year, btrim(s.grade_level::text), btrim(s.classroom::text), s.no::text,
    CASE WHEN btrim(s.grade_level::text) = 'ม.6' THEN NULL
         ELSE 'ม.' || (substring(btrim(s.grade_level::text) from 3)::integer + 1)::text END,
    NULL, NULL,
    CASE WHEN btrim(s.grade_level::text) = 'ม.6' THEN 'pending_graduation' ELSE 'pending_promotion' END,
    v_batch
  FROM public.student_database s WHERE s.is_active IS TRUE;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  IF v_inserted <> v_source_count THEN
    RAISE EXCEPTION 'SA49E2_SNAPSHOT_COUNT_MISMATCH' USING ERRCODE = '23514';
  END IF;
  RETURN jsonb_build_object(
    'batchId', v_batch, 'sourceYear', p_source_year, 'targetYear', p_target_year,
    'sourceCount', v_source_count, 'continuing', v_continuing,
    'graduating', v_graduating, 'status', 'draft_only', 'canActivate', false
  );
END;
$$;
REVOKE ALL ON FUNCTION public.sa49e2_prepare_student_year_draft(integer,integer,uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa49e2_prepare_student_year_draft(integer,integer,uuid,integer) TO service_role;

COMMIT;

-- Tell PostgREST to refresh its RPC schema cache when supported.
NOTIFY pgrst, 'reload schema';

-- Safe install verification: newly created tables only. No student data returned.
SELECT to_regclass('public.sa49_student_year_draft_batches') AS batch_table,
       to_regclass('public.sa49_student_year_roster_drafts') AS roster_table,
       to_regprocedure('public.sa49e2_prepare_student_year_draft(integer,integer,uuid,integer)') AS prepare_rpc;
