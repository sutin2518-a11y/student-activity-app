-- SA-34: Admin-only review and CRUD support for the 2569 club registry.
-- Does NOT change club_activities, student records, attendance, or teacher access grants.
-- Keep registry tables private: only the authenticated server API (service_role) may read;
-- all writes go through the SECURITY DEFINER function below after server-side admin allowlist validation.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '90s';

DO $preflight$
BEGIN
  IF to_regclass('public.sa_club_order_registry_24b') IS NULL
     OR to_regclass('public.sa_club_adviser_registry_24b') IS NULL
     OR to_regclass('public.sa_club_group_review_24b') IS NULL THEN
    RAISE EXCEPTION 'SA34_SA33_TABLES_MISSING: run SA-33 first';
  END IF;
  IF (SELECT count(*) FROM public.sa_club_order_registry_24b WHERE academic_year='2569') <> 117
     OR (SELECT count(*) FROM public.sa_club_adviser_registry_24b WHERE academic_year='2569') <> 139
     OR (SELECT count(*) FROM public.sa_club_group_review_24b WHERE academic_year='2569') <> 138
     OR EXISTS (SELECT 1 FROM public.sa_club_adviser_registry_24b WHERE academic_year='2569' AND approved)
     OR EXISTS (SELECT 1 FROM public.sa_club_group_review_24b WHERE academic_year='2569' AND approved) THEN
    RAISE EXCEPTION 'SA34_SA33_BASELINE_MISMATCH: expected 117 clubs and 139 adviser assignments';
  END IF;
END;
$preflight$;

ALTER TABLE public.sa_club_order_registry_24b
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.sa_club_adviser_registry_24b
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.sa_club_group_review_24b
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.sa_club_adviser_registry_24b
  DROP CONSTRAINT IF EXISTS sa_club_adviser_registry_24b_review_status_check;
ALTER TABLE public.sa_club_adviser_registry_24b
  ADD CONSTRAINT sa_club_adviser_registry_24b_review_status_check
  CHECK (review_status IN ('EXACT_CANDIDATE','CONFIRMED_UNIFORM_CANDIDATE','NO_MASTER','AMBIGUOUS_MASTER','ADMIN_CONFIRMED'));

CREATE TABLE IF NOT EXISTS public.sa_club_registry_audit_24b (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year text NOT NULL DEFAULT '2569',
  entity_type text NOT NULL CHECK (entity_type IN ('club','group','adviser')),
  entity_key text NOT NULL,
  action text NOT NULL CHECK (action IN ('CREATE','UPDATE','APPROVE','DEACTIVATE','RESTORE')),
  before_data jsonb,
  after_data jsonb,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sa_club_registry_audit_24b_created_idx
  ON public.sa_club_registry_audit_24b(created_at DESC);
CREATE INDEX IF NOT EXISTS sa_club_registry_audit_24b_entity_idx
  ON public.sa_club_registry_audit_24b(entity_type, entity_key, created_at DESC);

ALTER TABLE public.sa_club_order_registry_24b ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa_club_adviser_registry_24b ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa_club_group_review_24b ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa_club_registry_audit_24b ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.sa_club_order_registry_24b, public.sa_club_adviser_registry_24b,
  public.sa_club_group_review_24b, public.sa_club_registry_audit_24b FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.sa_club_order_registry_24b, public.sa_club_adviser_registry_24b,
  public.sa_club_group_review_24b, public.sa_club_registry_audit_24b TO service_role;

CREATE OR REPLACE FUNCTION public.sa_club_registry_admin_mutate_24b(
  p_action text,
  p_payload jsonb,
  p_expected jsonb,
  p_actor_user_id uuid,
  p_actor_email text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_year text := '2569';
  v_actor_email text;
  v_before jsonb;
  v_after jsonb;
  v_action text;
  v_entity text;
  v_key text;
  v_title text;
  v_order_no integer;
  v_adviser_no integer;
  v_source_title text;
  v_suggested_order integer;
  v_suggestion_type text;
  v_approved boolean;
  v_teacher_id bigint;
  v_source_name text;
  v_review_status text;
  v_candidate_count integer;
BEGIN
  IF p_action IS NULL OR p_payload IS NULL OR p_actor_user_id IS NULL OR p_actor_email IS NULL THEN
    RAISE EXCEPTION 'SA34_INVALID';
  END IF;
  SELECT lower(btrim(u.email)) INTO v_actor_email
  FROM auth.users u WHERE u.id = p_actor_user_id AND u.email_confirmed_at IS NOT NULL;
  IF v_actor_email IS NULL OR v_actor_email <> lower(btrim(p_actor_email)) THEN
    RAISE EXCEPTION 'SA34_ACTOR_INVALID';
  END IF;

  CASE p_action
    WHEN 'club_update' THEN
      v_order_no := NULLIF(p_payload->>'order_no','')::integer;
      v_title := regexp_replace(btrim(coalesce(p_payload->>'title','')), '[[:space:]]+', ' ', 'g');
      IF v_order_no IS NULL OR v_title = '' OR length(v_title) > 200 THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      SELECT to_jsonb(c) INTO v_before FROM public.sa_club_order_registry_24b c
        WHERE c.academic_year=v_year AND c.order_no=v_order_no FOR UPDATE;
      IF v_before IS NULL THEN RAISE EXCEPTION 'SA34_NOT_FOUND'; END IF;
      IF p_expected IS NULL OR p_expected->>'title' IS DISTINCT FROM v_before->>'title'
        OR p_expected->>'transcription_reviewed' IS DISTINCT FROM v_before->>'transcription_reviewed' THEN RAISE EXCEPTION 'SA34_STALE'; END IF;
      IF EXISTS (SELECT 1 FROM public.sa_club_order_registry_24b c WHERE c.academic_year=v_year AND c.order_no<>v_order_no AND lower(regexp_replace(btrim(c.title),'[[:space:]]+',' ','g'))=lower(v_title)) THEN
        RAISE EXCEPTION 'SA34_DUPLICATE';
      END IF;
      UPDATE public.sa_club_order_registry_24b c SET title=v_title,
        transcription_reviewed=coalesce((p_payload->>'transcription_reviewed')::boolean,false),
        updated_at=now(), updated_by=p_actor_user_id
        WHERE c.academic_year=v_year AND c.order_no=v_order_no RETURNING to_jsonb(c) INTO v_after;
      v_entity := 'club'; v_key := v_year||':'||v_order_no;
      v_action := CASE WHEN coalesce((p_payload->>'transcription_reviewed')::boolean,false) AND NOT coalesce((v_before->>'transcription_reviewed')::boolean,false) THEN 'APPROVE' ELSE 'UPDATE' END;

    WHEN 'club_create' THEN
      v_title := regexp_replace(btrim(coalesce(p_payload->>'title','')), '[[:space:]]+', ' ', 'g');
      IF v_title = '' OR length(v_title) > 200 THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      IF EXISTS (SELECT 1 FROM public.sa_club_order_registry_24b c WHERE c.academic_year=v_year AND lower(regexp_replace(btrim(c.title),'[[:space:]]+',' ','g'))=lower(v_title)) THEN RAISE EXCEPTION 'SA34_DUPLICATE'; END IF;
      PERFORM pg_advisory_xact_lock(3402569);
      SELECT coalesce(max(c.order_no),0)+1 INTO v_order_no FROM public.sa_club_order_registry_24b c WHERE c.academic_year=v_year;
      INSERT INTO public.sa_club_order_registry_24b AS c(academic_year,order_no,title,source_order,source_page,transcription_reviewed,is_active,updated_by)
      VALUES(v_year,v_order_no,v_title,'ADMIN_ADDED',0,true,true,p_actor_user_id)
      RETURNING to_jsonb(c) INTO v_after;
      v_entity := 'club'; v_key := v_year||':'||v_order_no; v_action := 'CREATE';

    WHEN 'club_deactivate' THEN
      v_order_no := NULLIF(p_payload->>'order_no','')::integer;
      SELECT to_jsonb(c) INTO v_before FROM public.sa_club_order_registry_24b c
        WHERE c.academic_year=v_year AND c.order_no=v_order_no FOR UPDATE;
      IF v_before IS NULL THEN RAISE EXCEPTION 'SA34_NOT_FOUND'; END IF;
      IF p_expected IS NULL OR p_expected->>'is_active' IS DISTINCT FROM v_before->>'is_active' THEN RAISE EXCEPTION 'SA34_STALE'; END IF;
      IF EXISTS(SELECT 1 FROM public.sa_club_group_review_24b g WHERE g.academic_year=v_year AND g.suggested_order_no=v_order_no AND g.approved)
        OR EXISTS(SELECT 1 FROM public.sa_club_adviser_registry_24b a WHERE a.academic_year=v_year AND a.order_no=v_order_no AND a.is_active) THEN RAISE EXCEPTION 'SA34_REFERENCED'; END IF;
      UPDATE public.sa_club_order_registry_24b c SET is_active=false,updated_at=now(),updated_by=p_actor_user_id
        WHERE c.academic_year=v_year AND c.order_no=v_order_no RETURNING to_jsonb(c) INTO v_after;
      v_entity := 'club'; v_key := v_year||':'||v_order_no; v_action := 'DEACTIVATE';

    WHEN 'club_restore' THEN
      v_order_no := NULLIF(p_payload->>'order_no','')::integer;
      SELECT to_jsonb(c) INTO v_before FROM public.sa_club_order_registry_24b c
        WHERE c.academic_year=v_year AND c.order_no=v_order_no FOR UPDATE;
      IF v_before IS NULL THEN RAISE EXCEPTION 'SA34_NOT_FOUND'; END IF;
      IF p_expected IS NULL OR p_expected->>'is_active' IS DISTINCT FROM v_before->>'is_active' THEN RAISE EXCEPTION 'SA34_STALE'; END IF;
      UPDATE public.sa_club_order_registry_24b c SET is_active=true,updated_at=now(),updated_by=p_actor_user_id
        WHERE c.academic_year=v_year AND c.order_no=v_order_no RETURNING to_jsonb(c) INTO v_after;
      v_entity := 'club'; v_key := v_year||':'||v_order_no; v_action := 'RESTORE';

    WHEN 'group_update' THEN
      v_source_title := btrim(coalesce(p_payload->>'source_title',''));
      IF v_source_title='' THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      SELECT to_jsonb(g) INTO v_before FROM public.sa_club_group_review_24b g
        WHERE g.academic_year=v_year AND g.source_title=v_source_title FOR UPDATE;
      IF v_before IS NULL THEN RAISE EXCEPTION 'SA34_NOT_FOUND'; END IF;
      IF p_expected IS NULL OR p_expected->>'suggested_order_no' IS DISTINCT FROM v_before->>'suggested_order_no'
        OR p_expected->>'suggestion_type' IS DISTINCT FROM v_before->>'suggestion_type'
        OR p_expected->>'approved' IS DISTINCT FROM v_before->>'approved' THEN RAISE EXCEPTION 'SA34_STALE'; END IF;
      v_suggested_order := NULLIF(p_payload->>'suggested_order_no','')::integer;
      v_suggestion_type := p_payload->>'suggestion_type';
      v_approved := coalesce((p_payload->>'approved')::boolean,false);
      IF v_suggestion_type IS NULL OR v_suggestion_type NOT IN ('EXACT_TITLE','REVIEW_ALIAS','UNRESOLVED','NO_CLUB') THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      IF v_suggested_order IS NULL THEN
        IF v_suggestion_type NOT IN ('UNRESOLVED','NO_CLUB') OR (v_approved AND v_suggestion_type<>'NO_CLUB') THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      ELSE
        IF v_suggestion_type NOT IN ('EXACT_TITLE','REVIEW_ALIAS') OR NOT EXISTS(SELECT 1 FROM public.sa_club_order_registry_24b c WHERE c.academic_year=v_year AND c.order_no=v_suggested_order AND c.is_active) THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
        IF v_suggestion_type='EXACT_TITLE' AND lower(regexp_replace(btrim(v_source_title),'[[:space:]]+',' ','g')) <> lower(regexp_replace(btrim((SELECT c.title FROM public.sa_club_order_registry_24b c WHERE c.academic_year=v_year AND c.order_no=v_suggested_order)),'[[:space:]]+',' ','g')) THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      END IF;
      UPDATE public.sa_club_group_review_24b g SET suggested_order_no=v_suggested_order,suggestion_type=v_suggestion_type,approved=v_approved,updated_at=now(),updated_by=p_actor_user_id
        WHERE g.academic_year=v_year AND g.source_title=v_source_title RETURNING to_jsonb(g) INTO v_after;
      v_entity := 'group'; v_key := v_year||':'||v_source_title;
      v_action := CASE WHEN v_approved AND NOT coalesce((v_before->>'approved')::boolean,false) THEN 'APPROVE' ELSE 'UPDATE' END;

    WHEN 'adviser_update' THEN
      v_order_no := NULLIF(p_payload->>'order_no','')::integer;
      v_adviser_no := NULLIF(p_payload->>'adviser_no','')::integer;
      v_source_name := regexp_replace(btrim(coalesce(p_payload->>'source_name','')), '[[:space:]]+', ' ', 'g');
      v_teacher_id := NULLIF(p_payload->>'candidate_master_teacher_id','')::bigint;
      v_approved := coalesce((p_payload->>'approved')::boolean,false);
      IF v_order_no IS NULL OR v_adviser_no IS NULL OR v_source_name='' OR length(v_source_name)>200 THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      SELECT to_jsonb(a) INTO v_before FROM public.sa_club_adviser_registry_24b a
        WHERE a.academic_year=v_year AND a.order_no=v_order_no AND a.adviser_no=v_adviser_no FOR UPDATE;
      IF v_before IS NULL THEN RAISE EXCEPTION 'SA34_NOT_FOUND'; END IF;
      IF p_expected IS NULL OR p_expected->>'source_name' IS DISTINCT FROM v_before->>'source_name'
        OR p_expected->>'candidate_master_teacher_id' IS DISTINCT FROM v_before->>'candidate_master_teacher_id'
        OR p_expected->>'approved' IS DISTINCT FROM v_before->>'approved'
        OR p_expected->>'is_active' IS DISTINCT FROM v_before->>'is_active' THEN RAISE EXCEPTION 'SA34_STALE'; END IF;
      IF NOT EXISTS(SELECT 1 FROM public.sa_club_order_registry_24b c WHERE c.academic_year=v_year AND c.order_no=v_order_no AND c.is_active) THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      IF v_teacher_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.teachers t WHERE t.id=v_teacher_id) THEN RAISE EXCEPTION 'SA34_TEACHER_NOT_FOUND'; END IF;
      IF v_approved AND v_teacher_id IS NULL THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      IF v_teacher_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.sa_club_adviser_registry_24b a WHERE a.academic_year=v_year AND a.order_no=v_order_no AND a.adviser_no<>v_adviser_no AND a.candidate_master_teacher_id=v_teacher_id AND a.is_active) THEN RAISE EXCEPTION 'SA34_DUPLICATE_ADVISER'; END IF;
      v_review_status := CASE WHEN v_teacher_id IS NULL THEN 'NO_MASTER' WHEN v_approved THEN 'ADMIN_CONFIRMED' ELSE 'EXACT_CANDIDATE' END;
      v_candidate_count := CASE WHEN v_teacher_id IS NULL THEN 0 ELSE 1 END;
      UPDATE public.sa_club_adviser_registry_24b a SET source_name=v_source_name,candidate_master_teacher_id=v_teacher_id,candidate_count=v_candidate_count,review_status=v_review_status,approved=v_approved,updated_at=now(),updated_by=p_actor_user_id
        WHERE a.academic_year=v_year AND a.order_no=v_order_no AND a.adviser_no=v_adviser_no RETURNING to_jsonb(a) INTO v_after;
      v_entity := 'adviser'; v_key := v_year||':'||v_order_no||':'||v_adviser_no;
      v_action := CASE WHEN v_approved AND NOT coalesce((v_before->>'approved')::boolean,false) THEN 'APPROVE' ELSE 'UPDATE' END;

    WHEN 'adviser_create' THEN
      v_order_no := NULLIF(p_payload->>'order_no','')::integer;
      v_source_name := regexp_replace(btrim(coalesce(p_payload->>'source_name','')), '[[:space:]]+', ' ', 'g');
      v_teacher_id := NULLIF(p_payload->>'candidate_master_teacher_id','')::bigint;
      v_approved := coalesce((p_payload->>'approved')::boolean,false);
      IF v_order_no IS NULL OR v_source_name='' OR length(v_source_name)>200 THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      PERFORM 1 FROM public.sa_club_order_registry_24b c WHERE c.academic_year=v_year AND c.order_no=v_order_no AND c.is_active FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'SA34_NOT_FOUND'; END IF;
      IF v_teacher_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.teachers t WHERE t.id=v_teacher_id) THEN RAISE EXCEPTION 'SA34_TEACHER_NOT_FOUND'; END IF;
      IF v_approved AND v_teacher_id IS NULL THEN RAISE EXCEPTION 'SA34_INVALID'; END IF;
      IF v_teacher_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.sa_club_adviser_registry_24b a WHERE a.academic_year=v_year AND a.order_no=v_order_no AND a.candidate_master_teacher_id=v_teacher_id AND a.is_active) THEN RAISE EXCEPTION 'SA34_DUPLICATE_ADVISER'; END IF;
      SELECT coalesce(max(a.adviser_no),0)+1 INTO v_adviser_no FROM public.sa_club_adviser_registry_24b a WHERE a.academic_year=v_year AND a.order_no=v_order_no;
      v_review_status := CASE WHEN v_teacher_id IS NULL THEN 'NO_MASTER' WHEN v_approved THEN 'ADMIN_CONFIRMED' ELSE 'EXACT_CANDIDATE' END;
      v_candidate_count := CASE WHEN v_teacher_id IS NULL THEN 0 ELSE 1 END;
      INSERT INTO public.sa_club_adviser_registry_24b AS a(academic_year,order_no,adviser_no,source_name,candidate_master_teacher_id,candidate_count,review_status,approved,is_active,updated_by)
      VALUES(v_year,v_order_no,v_adviser_no,v_source_name,v_teacher_id,v_candidate_count,v_review_status,v_approved,true,p_actor_user_id)
      RETURNING to_jsonb(a) INTO v_after;
      v_entity := 'adviser'; v_key := v_year||':'||v_order_no||':'||v_adviser_no; v_action := 'CREATE';

    WHEN 'adviser_deactivate' THEN
      v_order_no := NULLIF(p_payload->>'order_no','')::integer;
      v_adviser_no := NULLIF(p_payload->>'adviser_no','')::integer;
      SELECT to_jsonb(a) INTO v_before FROM public.sa_club_adviser_registry_24b a
        WHERE a.academic_year=v_year AND a.order_no=v_order_no AND a.adviser_no=v_adviser_no FOR UPDATE;
      IF v_before IS NULL THEN RAISE EXCEPTION 'SA34_NOT_FOUND'; END IF;
      IF p_expected IS NULL OR p_expected->>'is_active' IS DISTINCT FROM v_before->>'is_active' THEN RAISE EXCEPTION 'SA34_STALE'; END IF;
      UPDATE public.sa_club_adviser_registry_24b a SET is_active=false,approved=false,review_status=CASE WHEN a.candidate_master_teacher_id IS NULL THEN 'NO_MASTER' ELSE 'EXACT_CANDIDATE' END,updated_at=now(),updated_by=p_actor_user_id
        WHERE a.academic_year=v_year AND a.order_no=v_order_no AND a.adviser_no=v_adviser_no RETURNING to_jsonb(a) INTO v_after;
      v_entity := 'adviser'; v_key := v_year||':'||v_order_no||':'||v_adviser_no; v_action := 'DEACTIVATE';

    WHEN 'adviser_restore' THEN
      v_order_no := NULLIF(p_payload->>'order_no','')::integer;
      v_adviser_no := NULLIF(p_payload->>'adviser_no','')::integer;
      SELECT to_jsonb(a) INTO v_before FROM public.sa_club_adviser_registry_24b a
        WHERE a.academic_year=v_year AND a.order_no=v_order_no AND a.adviser_no=v_adviser_no FOR UPDATE;
      IF v_before IS NULL THEN RAISE EXCEPTION 'SA34_NOT_FOUND'; END IF;
      IF p_expected IS NULL OR p_expected->>'is_active' IS DISTINCT FROM v_before->>'is_active' THEN RAISE EXCEPTION 'SA34_STALE'; END IF;
      IF v_before->>'candidate_master_teacher_id' IS NOT NULL AND EXISTS(
        SELECT 1 FROM public.sa_club_adviser_registry_24b a WHERE a.academic_year=v_year AND a.order_no=v_order_no
          AND a.adviser_no<>v_adviser_no AND a.candidate_master_teacher_id=(v_before->>'candidate_master_teacher_id')::bigint AND a.is_active
      ) THEN RAISE EXCEPTION 'SA34_DUPLICATE_ADVISER'; END IF;
      UPDATE public.sa_club_adviser_registry_24b a SET is_active=true,approved=false,review_status=CASE WHEN a.candidate_master_teacher_id IS NULL THEN 'NO_MASTER' ELSE 'EXACT_CANDIDATE' END,updated_at=now(),updated_by=p_actor_user_id
        WHERE a.academic_year=v_year AND a.order_no=v_order_no AND a.adviser_no=v_adviser_no RETURNING to_jsonb(a) INTO v_after;
      v_entity := 'adviser'; v_key := v_year||':'||v_order_no||':'||v_adviser_no; v_action := 'RESTORE';

    ELSE
      RAISE EXCEPTION 'SA34_ACTION_INVALID';
  END CASE;

  INSERT INTO public.sa_club_registry_audit_24b(academic_year,entity_type,entity_key,action,before_data,after_data,actor_user_id,actor_email)
  VALUES(v_year,v_entity,v_key,v_action,v_before,v_after,p_actor_user_id,v_actor_email);
  RETURN jsonb_build_object('ok',true,'action',v_action,'entity_type',v_entity,'entity_key',v_key,'record',v_after);
END;
$function$;

REVOKE ALL ON FUNCTION public.sa_club_registry_admin_mutate_24b(text,jsonb,jsonb,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa_club_registry_admin_mutate_24b(text,jsonb,jsonb,uuid,text) TO service_role;

COMMENT ON TABLE public.sa_club_registry_audit_24b IS 'Admin audit for SA-34 club registry review. Approvals here do not independently grant teacher access.';
COMMENT ON FUNCTION public.sa_club_registry_admin_mutate_24b(text,jsonb,jsonb,uuid,text) IS 'Server-admin-only transactional CRUD for SA-33 draft registries. Does not modify live club rosters or grant teacher access.';

COMMIT;

-- Verification (read-only): expect 117 clubs, 139 adviser assignments, and all approvals unchanged.
SELECT 'SA34_READY' AS status,
  (SELECT count(*) FROM public.sa_club_order_registry_24b WHERE academic_year='2569') AS official_clubs,
  (SELECT count(*) FROM public.sa_club_adviser_registry_24b WHERE academic_year='2569') AS adviser_assignments,
  (SELECT count(*) FROM public.sa_club_group_review_24b WHERE academic_year='2569') AS registration_groups,
  (SELECT count(*) FROM public.sa_club_order_registry_24b WHERE academic_year='2569' AND transcription_reviewed) AS reviewed_club_titles,
  (SELECT count(*) FROM public.sa_club_adviser_registry_24b WHERE academic_year='2569' AND approved) AS approved_advisers,
  (SELECT count(*) FROM public.sa_club_group_review_24b WHERE academic_year='2569' AND approved) AS approved_groups;
