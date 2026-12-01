-- v33.57.6: read-only athletics roster candidates + transactional relay team registration.
-- No modification to existing entries, athletics results, schedules, heats or awards.
-- Test on a staging copy first; install only after SQL 076/077.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $verify$
BEGIN
  IF to_regprocedure('public.sports_register_roster(uuid,uuid,uuid,text,text,text,jsonb,jsonb)') IS NULL
    OR to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL
    OR to_regclass('public.sports_entries') IS NULL
    OR to_regclass('public.sports_athletes') IS NULL
    OR to_regclass('public.sports_ath_rounds') IS NULL
    OR to_regclass('public.sports_user_roles') IS NULL
    OR to_regprocedure('public.sports_ath_school_register_many_v1(uuid,jsonb,uuid[],jsonb)') IS NULL
  THEN RAISE EXCEPTION 'STOP: prerequisite athletics registration functions/tables (SQL 076/077) are missing'; END IF;
END $verify$;

-- Stable identity is distinct from per-event sports_athletes.id. Existing rows
-- are never rewritten; a person is linked lazily on the FIRST relay selection.
CREATE TABLE IF NOT EXISTS public.sports_ath_person_registry_v1 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL REFERENCES public.sports_competitions(id),
  school_id uuid NOT NULL REFERENCES public.sports_schools(id),
  student_code text,
  full_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS sports_ath_person_registry_code_ux
  ON public.sports_ath_person_registry_v1(competition_id,school_id,student_code)
  WHERE student_code IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.sports_ath_person_roster_links_v1 (
  athlete_id uuid PRIMARY KEY REFERENCES public.sports_athletes(id) ON DELETE CASCADE,
  person_id uuid NOT NULL REFERENCES public.sports_ath_person_registry_v1(id),
  linked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sports_ath_person_roster_links_person_idx
  ON public.sports_ath_person_roster_links_v1(person_id);
-- No direct client access; the two SECURITY DEFINER RPCs enforce school scope.
ALTER TABLE public.sports_ath_person_registry_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sports_ath_person_roster_links_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sports_ath_person_registry_v1 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.sports_ath_person_roster_links_v1 FROM PUBLIC,anon,authenticated;

-- Only authenticated school managers of this school and competition admins
-- may see name/code data. No anonymous / cross-school access.
CREATE OR REPLACE FUNCTION public.sports_ath_relay_roster_candidates_v1(p_school uuid,p_event uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE v_comp uuid; v_event public.sports_events%rowtype; v_out jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_event FROM public.sports_events WHERE id=p_event;
  IF NOT FOUND OR v_event.event_type<>'athletics' OR coalesce(v_event.event_code,'') NOT LIKE 'GS3-AT-%'
    OR (v_event.sport_name !~* '4[[:space:]]*[x×][[:space:]]*(100|300)' AND v_event.sport_name NOT LIKE '%วิ่งผลัด%')
  THEN RAISE EXCEPTION 'เลือกรายการวิ่งผลัดกรีฑาให้ถูกต้อง'; END IF;
  v_comp := v_event.competition_id;
  IF NOT (public.sports_stage3_admin(v_comp) OR EXISTS (
    SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active
      AND r.role='school_manager' AND r.school_id=p_school
      AND (r.competition_id IS NULL OR r.competition_id=v_comp)
  )) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ดูรายชื่อนักกีฬาของโรงเรียนนี้' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('athlete_id',q.id,'full_name',q.full_name,
          'student_code',q.student_code,'event_name',q.sport_name,'person_id',q.person_id)
          ORDER BY q.full_name,q.id),'[]'::jsonb) INTO v_out
  FROM (
    SELECT DISTINCT ON (coalesce('code:'||nullif(btrim(a.student_code),''),'row:'||a.id::text))
      a.id,a.full_name,a.student_code,ev.sport_name,l.person_id
    FROM public.sports_athletes a
    JOIN public.sports_entries en ON en.id=a.entry_id
    JOIN public.sports_events ev ON ev.id=en.event_id
    LEFT JOIN public.sports_ath_person_roster_links_v1 l ON l.athlete_id=a.id
    WHERE en.school_id=p_school AND en.competition_id=v_comp AND en.status<>'withdrawn'
      AND ev.event_type='athletics' AND ev.id<>p_event
    ORDER BY coalesce('code:'||nullif(btrim(a.student_code),''),'row:'||a.id::text),a.id DESC
    LIMIT 500
  ) q;
  RETURN v_out;
END $fn$;
REVOKE ALL ON FUNCTION public.sports_ath_relay_roster_candidates_v1(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sports_ath_relay_roster_candidates_v1(uuid,uuid) TO authenticated;

-- New relay team ONLY. Caller sends four rows, with optional source_athlete_id.
-- Names/codes from selected existing athletes are resolved again on the server.
-- The existing sports_register_roster RPC remains the authority for registration.
CREATE OR REPLACE FUNCTION public.sports_ath_register_relay_shared_v1(
  p_event uuid,p_school uuid,p_players jsonb,p_coaches jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
  v_event public.sports_events%rowtype;
  v_school_name text;
  v_player jsonb;
  v_players jsonb:='[]'::jsonb;
  v_source public.sports_athletes%rowtype;
  v_source_ids uuid[]:=ARRAY[]::uuid[];
  v_person_ids uuid[]:=ARRAY[]::uuid[];
  v_source_id uuid;
  v_person_id uuid;
  v_new_athlete_id uuid;
  v_full_name text;
  v_code text;
  v_norm text;
  v_saved uuid;
  v_gender text;
  v_reg_name text;
  v_same_name_count integer;
  i integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบโรงเรียน' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_event FROM public.sports_events WHERE id=p_event FOR SHARE;
  IF NOT FOUND OR v_event.event_type<>'athletics' OR coalesce(v_event.event_code,'') NOT LIKE 'GS3-AT-%'
    OR (v_event.sport_name !~* '4[[:space:]]*[x×][[:space:]]*(100|300)' AND v_event.sport_name NOT LIKE '%วิ่งผลัด%')
  THEN RAISE EXCEPTION 'ต้องใช้ฟังก์ชันนี้สำหรับวิ่งผลัดเท่านั้น'; END IF;
  IF NOT (public.sports_stage3_admin(v_event.competition_id) OR EXISTS (
    SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active
      AND r.role='school_manager' AND r.school_id=p_school
      AND (r.competition_id IS NULL OR r.competition_id=v_event.competition_id)
  )) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ลงทะเบียนแทนโรงเรียนนี้' USING ERRCODE='42501'; END IF;
  SELECT s.name INTO v_school_name FROM public.sports_schools s WHERE s.id=p_school;
  IF v_school_name IS NULL THEN RAISE EXCEPTION 'ไม่พบโรงเรียน'; END IF;
  IF p_players IS NULL OR jsonb_typeof(p_players)<>'array' OR jsonb_array_length(p_players)<>4
  THEN RAISE EXCEPTION 'ทีมวิ่งผลัดต้องมีสมาชิก 4 คน'; END IF;
  IF p_coaches IS NULL OR jsonb_typeof(p_coaches)<>'array'
    OR jsonb_array_length(p_coaches) NOT BETWEEN 1 AND 3
  THEN RAISE EXCEPTION 'กรุณาระบุครูผู้ควบคุม 1–3 คน'; END IF;
  -- Serialize the same school even if submitting 4x100 and 4x300 concurrently.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_school::text),73576);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),pg_catalog.hashtext(p_school::text));
  IF EXISTS (SELECT 1 FROM public.sports_entries en WHERE en.school_id=p_school AND en.event_id=p_event AND en.status<>'withdrawn')
  THEN RAISE EXCEPTION 'โรงเรียนนี้มีใบสมัครวิ่งผลัดรายการนี้อยู่แล้ว กรุณาตรวจใบสมัครเดิม'; END IF;
  IF EXISTS (SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.roster_ready)
  THEN RAISE EXCEPTION 'รายการนี้จัดบัญชีเข้าสนามแล้ว กรุณาติดต่อผู้จัด'; END IF;
  FOR i IN 0..3 LOOP
    v_player := p_players->i;
    v_source_id := nullif(btrim(coalesce(v_player->>'source_athlete_id','')),'')::uuid;
    v_person_id := NULL;
    IF v_source_id IS NOT NULL THEN
      SELECT a.* INTO v_source FROM public.sports_athletes a
        JOIN public.sports_entries en ON en.id=a.entry_id
        JOIN public.sports_events ev ON ev.id=en.event_id
      WHERE a.id=v_source_id AND en.school_id=p_school
        AND en.competition_id=v_event.competition_id AND en.status<>'withdrawn'
        AND ev.event_type='athletics' AND ev.id<>p_event FOR SHARE OF a;
      IF NOT FOUND THEN RAISE EXCEPTION 'นักกีฬาที่เลือกไม่อยู่ในทะเบียนกรีฑาของโรงเรียนนี้'; END IF;
      v_full_name := btrim(v_source.full_name);
      v_code := nullif(btrim(coalesce(v_source.student_code,'')),'');
      SELECT l.person_id INTO v_person_id FROM public.sports_ath_person_roster_links_v1 l
        WHERE l.athlete_id=v_source_id;
    ELSE
      v_full_name := btrim(coalesce(v_player->>'full_name',''));
      v_code := nullif(btrim(coalesce(v_player->>'student_code','')),'');
      IF length(v_full_name)<5 OR length(v_full_name)>180 THEN
        RAISE EXCEPTION 'กรุณากรอกชื่อ–สกุลสมาชิกทีมคนที่ % ให้ครบ',i+1; END IF;
      IF EXISTS (
        SELECT 1 FROM public.sports_athletes a JOIN public.sports_entries en ON en.id=a.entry_id
        JOIN public.sports_events ev ON ev.id=en.event_id
        WHERE en.school_id=p_school AND en.competition_id=v_event.competition_id
          AND en.status<>'withdrawn' AND ev.event_type='athletics'
          AND ((v_code IS NOT NULL AND a.student_code=v_code)
            OR pg_catalog.regexp_replace(btrim(a.full_name),'[[:space:]]+','','g')
                 = pg_catalog.regexp_replace(v_full_name,'[[:space:]]+','','g'))
      ) THEN RAISE EXCEPTION 'สมาชิก % มีในทะเบียนกรีฑาแล้ว กรุณาเลือกจากรายชื่อแทนการเพิ่มใหม่',v_full_name; END IF;
    END IF;
    IF v_code IS NOT NULL AND length(v_code)>40 THEN RAISE EXCEPTION 'รหัสนักเรียนยาวเกิน 40 ตัวอักษร'; END IF;
    IF v_full_name !~ '^(เด็กชาย|เด็กหญิง|นาย|นางสาว)' THEN
      RAISE EXCEPTION 'คำนำหน้าสมาชิกคนที่ % ไม่ถูกต้อง',i+1; END IF;
    v_gender := CASE WHEN v_full_name ~ '^(เด็กหญิง|นางสาว)' THEN 'หญิง' ELSE 'ชาย' END;
    IF v_event.gender_rule IN ('ชาย','หญิง') AND v_gender<>v_event.gender_rule THEN
      RAISE EXCEPTION 'สมาชิก % ไม่ตรงกับประเภทเพศของรายการ',v_full_name; END IF;
    v_norm := pg_catalog.regexp_replace(v_full_name,'[[:space:]]+','','g');
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_players) prev
      WHERE pg_catalog.regexp_replace(btrim(prev->>'full_name'),'[[:space:]]+','','g')=v_norm
        OR (v_code IS NOT NULL AND prev->>'student_code'=v_code))
    THEN RAISE EXCEPTION 'สมาชิกทีมซ้ำ: %',v_full_name; END IF;
    -- Stable identity: use school+student code when reliable, otherwise source row.
    IF v_person_id IS NULL AND v_code IS NOT NULL THEN
      SELECT r.id,r.full_name INTO v_person_id,v_reg_name
      FROM public.sports_ath_person_registry_v1 r
      WHERE r.competition_id=v_event.competition_id AND r.school_id=p_school AND r.student_code=v_code FOR UPDATE;
      IF v_person_id IS NOT NULL
        AND pg_catalog.regexp_replace(v_reg_name,'[[:space:]]+','','g')<>v_norm
      THEN RAISE EXCEPTION 'รหัสนักเรียน % ใช้กับชื่อไม่ตรงกัน กรุณาติดต่อผู้ดูแล',v_code; END IF;
    END IF;
    -- For no-code athletes reuse an exact-name identity ONLY if unambiguous.
    -- Different names or multiple existing identities must never be guessed.
    IF v_person_id IS NULL AND v_code IS NULL THEN
      SELECT count(*),min(r.id) INTO v_same_name_count,v_person_id
      FROM public.sports_ath_person_registry_v1 r
      WHERE r.competition_id=v_event.competition_id AND r.school_id=p_school
        AND r.student_code IS NULL
        AND pg_catalog.regexp_replace(r.full_name,'[[:space:]]+','','g')=v_norm;
      IF v_same_name_count>1 THEN RAISE EXCEPTION 'ชื่อ % มีหลายบัญชีในทะเบียน กรุณาระบุรหัสนักเรียน',v_full_name; END IF;
    END IF;
    IF v_person_id IS NULL THEN
      INSERT INTO public.sports_ath_person_registry_v1(competition_id,school_id,student_code,full_name)
        VALUES(v_event.competition_id,p_school,v_code,v_full_name)
        RETURNING id INTO v_person_id;
    END IF;
    v_source_ids := pg_catalog.array_append(v_source_ids,v_source_id);
    v_person_ids := pg_catalog.array_append(v_person_ids,v_person_id);
    v_players := v_players || jsonb_build_array(jsonb_build_object(
      'full_name',v_full_name,'student_code',v_code,'grade_level',NULL,'gender',NULL));
  END LOOP;
  v_saved := public.sports_register_roster(
    NULL::uuid,p_event,p_school,v_school_name,btrim(p_coaches->0->>'name'),
    nullif(btrim(coalesce(p_coaches->1->>'name','')),''),v_players,p_coaches);
  IF v_saved IS NULL THEN RAISE EXCEPTION 'บันทึกทีมวิ่งผลัดไม่สำเร็จ'; END IF;
  FOR i IN 1..4 LOOP
    IF v_source_ids[i] IS NOT NULL THEN
      INSERT INTO public.sports_ath_person_roster_links_v1(athlete_id,person_id)
      VALUES(v_source_ids[i],v_person_ids[i]) ON CONFLICT (athlete_id) DO NOTHING;
    END IF;
    SELECT a.id INTO v_new_athlete_id FROM public.sports_athletes a
       WHERE a.entry_id=v_saved AND a.roster_position=i;
    IF v_new_athlete_id IS NULL THEN RAISE EXCEPTION 'ไม่พบรายชื่อวิ่งผลัดหลังบันทึก'; END IF;
    INSERT INTO public.sports_ath_person_roster_links_v1(athlete_id,person_id)
      VALUES(v_new_athlete_id,v_person_ids[i]);
  END LOOP;
  RETURN v_saved;
END $fn$;
REVOKE ALL ON FUNCTION public.sports_ath_register_relay_shared_v1(uuid,uuid,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sports_ath_register_relay_shared_v1(uuid,uuid,jsonb,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
