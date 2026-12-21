-- SA-49.4E4: annual draft roster review, NO activation, promotion, student master writes.
-- BACK UP Supabase and apply AFTER SA-49.4E2 and SA-49.4E3 SQL.
BEGIN;

CREATE TABLE IF NOT EXISTS public.sa49_year_roster_reviews (
  target_year integer PRIMARY KEY REFERENCES public.sa_central_academic_years(academic_year),
  status text NOT NULL CHECK (status IN ('submitted','approved','reopened','stale')),
  placement_revision bigint NOT NULL CHECK (placement_revision >= 0),
  placement_fingerprint text NOT NULL CHECK (length(placement_fingerprint) = 32),
  submitted_by uuid,
  submitted_at timestamptz,
  approved_by uuid,
  approved_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  note text,
  CONSTRAINT sa49e4_approved_fields CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS public.sa49_year_roster_review_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target_year integer NOT NULL REFERENCES public.sa_central_academic_years(academic_year),
  action text NOT NULL CHECK (action IN ('submit','approve','reopen','stale')),
  placement_revision bigint NOT NULL,
  actor uuid,
  note text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sa49e4_events_by_year ON public.sa49_year_roster_review_events(target_year, occurred_at DESC);

ALTER TABLE public.sa49_year_roster_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa49_year_roster_review_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa49_year_roster_reviews FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.sa49_year_roster_review_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.sa49_year_roster_reviews TO service_role;
GRANT SELECT, INSERT ON public.sa49_year_roster_review_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.sa49_year_roster_review_events_id_seq TO service_role;

-- Detect changes even if SQL writes bypass the application Revision mechanism.
CREATE OR REPLACE FUNCTION public.sa49e4_placement_fingerprint(p_year integer)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT pg_catalog.md5(COALESCE(pg_catalog.string_agg(
    p.student_code || '|' || p.student_name || '|' || p.source_kind || '|' ||
    COALESCE(p.student_master_id,'') || '|' || COALESCE(p.target_grade,'') || '|' ||
    COALESCE(p.target_room,'') || '|' || COALESCE(p.target_roll_no::text,'') || '|' ||
    p.placement_status || '|' || COALESCE(p.note,''), E'\n' ORDER BY p.student_code),''))
  FROM public.sa49_year_placement_drafts p WHERE p.target_year=p_year;
$$;
REVOKE ALL ON FUNCTION public.sa49e4_placement_fingerprint(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa49e4_placement_fingerprint(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.sa49e4_review_readiness(p_target_year integer, p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_active integer; v_source integer; v_batch public.sa49_student_year_draft_batches%ROWTYPE;
  v_legacy_count integer; v_snapshot integer; v_missing integer; v_mismatches integer;
  v_master_count integer; v_master_drift integer;
  v_orphans integer; v_conflicts integer; v_placements integer; v_new integer;
  v_enrolled integer; v_exited integer; v_graduated integer; v_revision bigint;
  v_fingerprint text; v_review public.sa49_year_roster_reviews%ROWTYPE;
  v_ready boolean; v_issues text[] := ARRAY[]::text[];
BEGIN
  IF p_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND lower(p.role::text)='admin'
  ) THEN RAISE EXCEPTION 'SA49E4_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
  SELECT c.academic_year INTO v_active FROM public.sa_central_academic_year_config c WHERE c.id=1;
  SELECT * INTO v_batch FROM public.sa49_student_year_draft_batches b WHERE b.target_year=p_target_year;
  v_source := v_batch.source_year;
  SELECT count(*) INTO v_legacy_count FROM public.system_settings s
    WHERE pg_catalog.btrim(s.academic_year::text)=v_active::text;
  IF NOT EXISTS(SELECT 1 FROM public.system_settings)
     OR EXISTS (SELECT 1 FROM public.system_settings s
                  WHERE s.academic_year IS NULL OR pg_catalog.btrim(s.academic_year::text) <> v_active::text)
  THEN v_legacy_count := -1; END IF;

  SELECT count(*) INTO v_master_count FROM public.student_database s WHERE s.is_active IS TRUE;
  SELECT count(*) INTO v_master_drift FROM public.sa49_student_year_roster_drafts r
  LEFT JOIN public.student_database s ON s.id::text=r.student_master_id
  WHERE r.target_year=p_target_year AND (
    s.id IS NULL OR s.is_active IS DISTINCT FROM true
    OR pg_catalog.btrim(s.student_id_card::text) IS DISTINCT FROM r.student_code
    OR pg_catalog.btrim(s.full_name::text) IS DISTINCT FROM r.snapshot_name
    OR pg_catalog.btrim(s.grade_level::text) IS DISTINCT FROM r.source_grade
    OR pg_catalog.btrim(s.classroom::text) IS DISTINCT FROM r.source_room);

  SELECT count(*), count(*) FILTER (WHERE p.student_code IS NULL),
    count(*) FILTER (WHERE p.student_code IS NOT NULL AND (
      p.source_kind <> 'returning' OR p.student_master_id IS DISTINCT FROM r.student_master_id
      OR p.student_name IS DISTINCT FROM r.snapshot_name))
  INTO v_snapshot, v_missing, v_mismatches
  FROM public.sa49_student_year_roster_drafts r
  LEFT JOIN public.sa49_year_placement_drafts p ON p.target_year=r.target_year AND p.student_code=r.student_code
  WHERE r.target_year=p_target_year;

  SELECT count(*), count(*) FILTER (WHERE source_kind='new'),
    count(*) FILTER (WHERE placement_status='enrolled'),
    count(*) FILTER (WHERE placement_status IN ('not_continuing','transferred_out')),
    count(*) FILTER (WHERE placement_status='graduated')
  INTO v_placements, v_new, v_enrolled, v_exited, v_graduated
  FROM public.sa49_year_placement_drafts WHERE target_year=p_target_year;

  SELECT count(*) INTO v_orphans FROM public.sa49_year_placement_drafts p
  WHERE p.target_year=p_target_year AND p.source_kind='returning'
    AND NOT EXISTS (SELECT 1 FROM public.sa49_student_year_roster_drafts r
      WHERE r.target_year=p.target_year AND r.student_code=p.student_code);

  SELECT count(*) INTO v_conflicts FROM public.sa49_year_placement_drafts p
  WHERE p.target_year=p_target_year AND p.source_kind='new'
    AND EXISTS (SELECT 1 FROM public.student_database s WHERE pg_catalog.btrim(s.student_id_card::text)=p.student_code);

  SELECT COALESCE(r.revision,0) INTO v_revision
    FROM public.sa49_year_placement_revisions r WHERE r.target_year=p_target_year;
  v_revision := COALESCE(v_revision,0);
  v_fingerprint := public.sa49e4_placement_fingerprint(p_target_year);
  SELECT * INTO v_review FROM public.sa49_year_roster_reviews WHERE target_year=p_target_year;

  IF v_batch.id IS NULL OR v_batch.status <> 'draft_only' THEN v_issues := pg_catalog.array_append(v_issues, 'ยังไม่มีทะเบียนร่างปีเป้าหมาย'); END IF;
  IF v_active IS NULL OR p_target_year <> v_active + 1 OR v_source IS DISTINCT FROM v_active THEN
    v_issues := pg_catalog.array_append(v_issues, 'ปีเป้าหมายไม่ตรงกับปีปัจจุบัน'); END IF;
  IF v_legacy_count < 1 THEN v_issues := pg_catalog.array_append(v_issues, 'ปีในทะเบียนเดิมไม่ตรงกับปีส่วนกลาง'); END IF;
  IF v_snapshot < 1 OR v_snapshot IS DISTINCT FROM v_batch.source_count THEN
    v_issues := pg_catalog.array_append(v_issues, 'จำนวนทะเบียนร่างไม่ตรงกับข้อมูลตั้งต้น'); END IF;
  IF v_master_count IS DISTINCT FROM v_snapshot OR v_master_drift > 0 THEN
    v_issues := pg_catalog.array_append(v_issues, 'ทะเบียนนักเรียนกลางเปลี่ยนหลังสร้างร่าง ต้องตรวจสอบและกระทบยอดก่อนรับรอง'); END IF;
  IF v_missing > 0 THEN v_issues := pg_catalog.array_append(v_issues, 'ยังไม่ได้ตัดสินใจนักเรียน '||v_missing||' คน'); END IF;
  IF v_mismatches > 0 OR v_orphans > 0 THEN v_issues := pg_catalog.array_append(v_issues, 'พบรายการเดิมที่ไม่ตรงกับทะเบียนร่าง'); END IF;
  IF v_conflicts > 0 THEN v_issues := pg_catalog.array_append(v_issues, 'รหัสนักเรียนเข้าใหม่ชนทะเบียนกลาง'); END IF;
  v_ready := pg_catalog.array_length(v_issues,1) IS NULL;

  RETURN pg_catalog.jsonb_build_object(
    'activeYear',v_active,'targetYear',p_target_year,'sourceCount',COALESCE(v_batch.source_count,0),
    'snapshotCount',v_snapshot,'masterCount',v_master_count,'masterDriftCount',v_master_drift,
    'missingCount',v_missing,'mismatchCount',v_mismatches,
    'orphanCount',v_orphans,'newCodeConflictCount',v_conflicts,'decisionCount',v_placements,
    'newStudentCount',v_new,'enrolledCount',v_enrolled,'exitCount',v_exited,
    'graduatedCount',v_graduated,'revision',v_revision,'ready',v_ready,'issues',to_jsonb(v_issues),
    'reviewStatus',COALESCE(v_review.status,'not_submitted'),
    'reviewRevision',v_review.placement_revision,
    'submittedAt',v_review.submitted_at,'approvedAt',v_review.approved_at,
    'fingerprintMatches',CASE WHEN v_review.target_year IS NULL THEN NULL
      ELSE (v_review.placement_fingerprint = v_fingerprint AND v_review.placement_revision = v_revision) END,
    'canActivate',false
  );
END;
$$;
REVOKE ALL ON FUNCTION public.sa49e4_review_readiness(integer,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa49e4_review_readiness(integer,uuid) TO service_role;

-- Any E3 revision change invalidates a previously submitted or approved review.
CREATE OR REPLACE FUNCTION public.sa49e4_mark_review_stale()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_changed integer;
BEGIN
  IF NEW.revision IS DISTINCT FROM OLD.revision THEN
    UPDATE public.sa49_year_roster_reviews r SET status='stale',updated_at=now()
      WHERE r.target_year=NEW.target_year AND r.status IN ('submitted','approved');
    GET DIAGNOSTICS v_changed=ROW_COUNT;
    IF v_changed > 0 THEN
      INSERT INTO public.sa49_year_roster_review_events(target_year,action,placement_revision,actor,note)
      VALUES (NEW.target_year,'stale',NEW.revision,NEW.last_changed_by,'ข้อมูลจัดห้องฉบับร่างมีการแก้ไขหลังส่งตรวจรับ');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sa49e4_mark_review_stale() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sa49e4_revision_stale ON public.sa49_year_placement_revisions;
CREATE TRIGGER sa49e4_revision_stale AFTER UPDATE OF revision
 ON public.sa49_year_placement_revisions FOR EACH ROW EXECUTE FUNCTION public.sa49e4_mark_review_stale();

CREATE OR REPLACE FUNCTION public.sa49e4_review_action(
  p_target_year integer,p_actor uuid,p_expected_revision bigint,p_action text,p_note text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_state jsonb; v_status text; v_revision bigint; v_fingerprint text; v_previous public.sa49_year_roster_reviews%ROWTYPE;
BEGIN
  IF p_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND lower(p.role::text)='admin'
  ) THEN RAISE EXCEPTION 'SA49E4_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
  IF p_action IS NULL OR p_action NOT IN ('submit','approve','reopen') OR p_expected_revision IS NULL OR p_expected_revision < 0
     OR length(COALESCE(p_note,'')) > 500 OR COALESCE(p_note,'') ~ '[\r\n\t]'
  THEN RAISE EXCEPTION 'SA49E4_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
  IF p_action IN ('approve','reopen') AND length(pg_catalog.btrim(COALESCE(p_note,''))) < 10 THEN
    RAISE EXCEPTION 'SA49E4_NOTE_REQUIRED' USING ERRCODE='23514'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(49043,p_target_year);
  SELECT r.revision INTO v_revision FROM public.sa49_year_placement_revisions r
    WHERE r.target_year=p_target_year FOR UPDATE;
  IF COALESCE(v_revision,0) <> p_expected_revision THEN
    RAISE EXCEPTION 'SA49E4_REVISION_CHANGED' USING ERRCODE='40001'; END IF;
  v_state := public.sa49e4_review_readiness(p_target_year,p_actor);
  IF (v_state->>'activeYear')::integer+1 <> p_target_year THEN
    RAISE EXCEPTION 'SA49E4_YEAR_MISMATCH' USING ERRCODE='23514'; END IF;
  SELECT * INTO v_previous FROM public.sa49_year_roster_reviews WHERE target_year=p_target_year FOR UPDATE;
  v_status := COALESCE(v_previous.status,'not_submitted');
  v_fingerprint := public.sa49e4_placement_fingerprint(p_target_year);
  IF p_action='submit' THEN
    IF v_status NOT IN ('not_submitted','reopened','stale') OR (v_state->>'ready')::boolean IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'SA49E4_NOT_READY_FOR_SUBMISSION' USING ERRCODE='23514'; END IF;
    INSERT INTO public.sa49_year_roster_reviews
      (target_year,status,placement_revision,placement_fingerprint,submitted_by,submitted_at,approved_by,approved_at,note,updated_at)
    VALUES (p_target_year,'submitted',p_expected_revision,v_fingerprint,p_actor,now(),NULL,NULL,p_note,now())
    ON CONFLICT (target_year) DO UPDATE SET status='submitted',placement_revision=EXCLUDED.placement_revision,
      placement_fingerprint=EXCLUDED.placement_fingerprint,submitted_by=EXCLUDED.submitted_by,
      submitted_at=EXCLUDED.submitted_at,approved_by=NULL,approved_at=NULL,note=EXCLUDED.note,updated_at=now();
  ELSIF p_action='approve' THEN
    IF v_status <> 'submitted' OR v_previous.placement_revision <> p_expected_revision
       OR v_previous.placement_fingerprint <> v_fingerprint OR (v_state->>'ready')::boolean IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'SA49E4_SUBMISSION_NOT_CURRENT' USING ERRCODE='23514'; END IF;
    UPDATE public.sa49_year_roster_reviews SET status='approved',approved_by=p_actor,approved_at=now(),
      note=p_note,updated_at=now() WHERE target_year=p_target_year;
  ELSE
    IF v_status NOT IN ('submitted','approved','stale') THEN
      RAISE EXCEPTION 'SA49E4_NOTHING_TO_REOPEN' USING ERRCODE='23514'; END IF;
    UPDATE public.sa49_year_roster_reviews SET status='reopened',approved_by=NULL,approved_at=NULL,
      note=p_note,updated_at=now() WHERE target_year=p_target_year;
  END IF;
  INSERT INTO public.sa49_year_roster_review_events(target_year,action,placement_revision,actor,note)
    VALUES(p_target_year,p_action,p_expected_revision,p_actor,p_note);
  RETURN pg_catalog.jsonb_build_object('targetYear',p_target_year,'action',p_action,
    'status',CASE p_action WHEN 'submit' THEN 'submitted' WHEN 'approve' THEN 'approved' ELSE 'reopened' END,
    'revision',p_expected_revision,'canActivate',false);
END;
$$;
REVOKE ALL ON FUNCTION public.sa49e4_review_action(integer,uuid,bigint,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa49e4_review_action(integer,uuid,bigint,text,text) TO service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
SELECT to_regclass('public.sa49_year_roster_reviews') AS review_table,
       to_regclass('public.sa49_year_roster_review_events') AS event_table,
       to_regprocedure('public.sa49e4_review_readiness(integer,uuid)') AS readiness_rpc,
       to_regprocedure('public.sa49e4_review_action(integer,uuid,bigint,text,text)') AS action_rpc;
