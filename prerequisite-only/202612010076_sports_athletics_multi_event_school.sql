-- v33.57: Allow one athlete to register for multiple athletics individual events
-- in ONE atomic call, reusing the existing checked roster registration RPC.
-- No match, heat, award, result, or previous entry is modified.
-- Requires v33.31 athletics SQL and the existing registration RPC.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $verify$
BEGIN
  IF to_regprocedure('public.sports_register_roster(uuid,uuid,uuid,text,text,text,jsonb,jsonb)') IS NULL
    OR to_regprocedure('public.sports_school_late_reg_allowed_v1(uuid,uuid)') IS NULL
    OR to_regclass('public.sports_ath_rounds') IS NULL
    OR to_regclass('public.sports_entries') IS NULL
    OR to_regclass('public.sports_athletes') IS NULL
    THEN RAISE EXCEPTION 'STOP: athletics or registration prerequisites missing';
  END IF;
END $verify$;

CREATE OR REPLACE FUNCTION public.sports_ath_school_register_many_v1(
  p_school uuid,
  p_player jsonb,
  p_event_ids uuid[],
  p_coaches jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
  v_comp uuid;
  v_name text;
  v_prefix text;
  v_name_base text;
  v_student_code text;
  v_count integer;
  v_event public.sports_events%rowtype;
  v_saved uuid;
  v_result jsonb := '[]'::jsonb;
  v_event_id uuid;
  v_gender text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบโรงเรียน' USING ERRCODE='42501'; END IF;
  SELECT id INTO v_comp FROM public.sports_competitions
    WHERE slug='phayao-secondary-group-sports-2569';
  IF v_comp IS NULL THEN RAISE EXCEPTION 'ไม่พบการแข่งขัน'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.sports_user_roles r
    WHERE r.user_id=auth.uid() AND r.is_active AND r.role='school_manager'
      AND r.school_id=p_school AND (r.competition_id IS NULL OR r.competition_id=v_comp)
  ) THEN RAISE EXCEPTION 'บัญชีนี้ไม่มีสิทธิ์ลงทะเบียนในนามโรงเรียนที่เลือก' USING ERRCODE='42501'; END IF;
  IF p_event_ids IS NULL OR coalesce(array_length(p_event_ids,1),0) NOT BETWEEN 1 AND 12
    OR (SELECT count(DISTINCT e) FROM unnest(p_event_ids) u(e)) <> array_length(p_event_ids,1)
    THEN RAISE EXCEPTION 'เลือกรายการแข่งขันไม่ซ้ำ 1–12 รายการ'; END IF;
  IF p_player IS NULL OR jsonb_typeof(p_player)<>'object' THEN
    RAISE EXCEPTION 'ข้อมูลนักกีฬาไม่ถูกต้อง'; END IF;
  v_prefix:=btrim(coalesce(p_player->>'prefix',''));
  IF v_prefix NOT IN ('เด็กชาย','เด็กหญิง','นาย','นางสาว') THEN RAISE EXCEPTION 'คำนำหน้าชื่อนักกีฬาไม่ถูกต้อง'; END IF;
  v_name_base:=btrim(regexp_replace(coalesce(p_player->>'full_name',''),
    '^(เด็กชาย|เด็กหญิง|นาย|นางสาว)[[:space:]]*','','g'));
  IF length(v_name_base)<3 OR length(v_name_base)>160 THEN
    RAISE EXCEPTION 'กรอกชื่อ–สกุลนักกีฬาให้ครบ'; END IF;
  v_name:=v_prefix||v_name_base;
  v_student_code:=nullif(btrim(coalesce(p_player->>'student_code','')),'');
  IF v_student_code IS NOT NULL AND length(v_student_code)>40 THEN
    RAISE EXCEPTION 'รหัสนักเรียนยาวเกินกำหนด'; END IF;
  v_gender:=CASE WHEN v_prefix IN ('เด็กหญิง','นางสาว') THEN 'หญิง' ELSE 'ชาย' END;
  IF p_coaches IS NULL OR jsonb_typeof(p_coaches)<>'array'
     OR jsonb_array_length(p_coaches) NOT BETWEEN 1 AND 3 THEN
     RAISE EXCEPTION 'กรุณากรอกครูผู้ควบคุมทีม 1–3 คน'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_coaches) c
    WHERE nullif(btrim(c->>'name'),'') IS NULL
      OR regexp_replace(coalesce(c->>'phone',''),'[ ()-]','','g') !~ '^[+]?[0-9]{9,15}$'
  ) THEN RAISE EXCEPTION 'ชื่อและเบอร์โทรศัพท์ครูผู้ควบคุมไม่ถูกต้อง'; END IF;

  -- Serialize concurrent submissions by the same school. Existing single-event
  -- registration and athletics frozen-roster triggers remain authoritative.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_school::text),73557);
  FOR v_event_id IN SELECT DISTINCT e FROM unnest(p_event_ids) u(e) ORDER BY e LOOP
    SELECT * INTO v_event FROM public.sports_events
      WHERE id=v_event_id AND competition_id=v_comp FOR SHARE;
    IF NOT FOUND OR v_event.event_type<>'athletics'
       OR coalesce(v_event.event_code,'') NOT LIKE 'GS3-AT-%' THEN
       RAISE EXCEPTION 'พบรายการที่ไม่ใช่กรีฑาของการแข่งขันนี้'; END IF;
    IF v_event.status <> 'registration'
       AND NOT public.sports_school_late_reg_allowed_v1(v_event_id,p_school) THEN
       RAISE EXCEPTION '% ยังไม่เปิดรับสมัคร',v_event.sport_name; END IF;
    IF coalesce(v_event.max_athletes_per_entry,1) <> 1
       OR EXISTS (SELECT 1 FROM public.sports_ath_rounds r
                  WHERE r.event_id=v_event_id AND r.kind='relay') THEN
       RAISE EXCEPTION '% ต้องลงทะเบียนแบบทีม/ผลัดจากฟอร์มเดิม',v_event.sport_name; END IF;
    IF v_event.gender_rule IN ('ชาย','หญิง') AND v_event.gender_rule<>v_gender THEN
       RAISE EXCEPTION '% ไม่ตรงกับประเภทเพศนักกีฬา',v_event.sport_name; END IF;
    IF EXISTS (SELECT 1 FROM public.sports_ath_rounds r
               WHERE r.event_id=v_event_id AND r.roster_ready) THEN
       RAISE EXCEPTION '% จัดบัญชีรายตัวเข้าสู่สนามแล้ว ไม่สามารถเพิ่มใบสมัครได้',v_event.sport_name;
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_event_id::text), pg_catalog.hashtext(p_school::text));
    -- Reject duplicates within each athletics event, whether name or school student code.
    IF EXISTS (
      SELECT 1 FROM public.sports_entries en
      JOIN public.sports_athletes a ON a.entry_id=en.id
      WHERE en.school_id=p_school AND en.event_id=v_event_id AND en.status<>'withdrawn'
        AND (
          (v_student_code IS NOT NULL AND a.student_code=v_student_code)
          OR regexp_replace(regexp_replace(btrim(a.full_name),
              '^(เด็กชาย|เด็กหญิง|นาย|นางสาว)[[:space:]]*','','g'),
              '[[:space:]]+','','g')
             =regexp_replace(v_name_base,'[[:space:]]+','','g')
        )
    ) THEN RAISE EXCEPTION 'นักกีฬา % สมัครรายการ % แล้ว',v_name,v_event.sport_name; END IF;

    -- Reuse the existing verified RPC. A failure in any event rolls back ALL
    -- registrations in this call. Do not write sports_entries or scores directly.
    v_saved:=public.sports_register_roster(
      NULL::uuid, v_event_id,p_school,v_name,
      btrim(p_coaches->0->>'name'),nullif(btrim(coalesce(p_coaches->1->>'name','')),''),
      jsonb_build_array(jsonb_build_object(
        'full_name',v_name,'student_code',v_student_code,'grade_level',NULL,'gender',NULL)),
      p_coaches
    );
    IF v_saved IS NULL THEN RAISE EXCEPTION 'บันทึกใบสมัครไม่สำเร็จ: %',v_event.sport_name; END IF;
    v_result:=v_result||jsonb_build_array(jsonb_build_object('event_id',v_event_id,'entry_id',v_saved));
  END LOOP;
  RETURN jsonb_build_object('count',jsonb_array_length(v_result),'created',v_result);
END $fn$;
REVOKE ALL ON FUNCTION public.sports_ath_school_register_many_v1(uuid,jsonb,uuid[],jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sports_ath_school_register_many_v1(uuid,jsonb,uuid[],jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
