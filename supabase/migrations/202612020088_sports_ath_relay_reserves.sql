-- v33.57.16: relay roster 4–6; actual competition snapshot always 4.
-- Requires 083–087. No mutation of existing entry/athlete/result/certificate rows on install.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
DECLARE item record; actual text; proc regprocedure;
BEGIN
 IF to_regprocedure('public.sports_ath_coaches_update_v1(uuid,jsonb,jsonb,text)') IS NULL THEN RAISE EXCEPTION 'STOP: install 087 first'; END IF;
 FOR item IN SELECT * FROM (VALUES
 ('public.sports_ath_register_relay_shared_v1(uuid,uuid,jsonb,jsonb)',ARRAY['1b7beb32e4de1fac4c9e7741b1828f7d','178d3a688febdbfbeab9cf1561c70c9d','2958012f5ebdcbff6d31e8d892d61555']),
 ('public.sports_ath_relay_roster_candidates_v1(uuid,uuid)',ARRAY['c1a786c5f2469c114766b321478a05bb','4a0e1455be306dfb4890a77333c42266']),
 ('public.sports_ath_bulk_register_v1(uuid,jsonb,boolean,text)',ARRAY['d2522ab2fff6054c6857d2983a200fe0','d710569a756737af4f8f8bf29d0272f0']),
 ('public.sports_ath_session_roster_v1(uuid,uuid)',ARRAY['5ee6edda2a5617bfdceda9069f6bacc9','89a5f1a69fbf55cf5e8ad2fd6e3e9b9f']),
 ('public.sports_ath_private(uuid)',ARRAY['aca7903a212c2cb26632e468cdeb7e77','ac90ea17516812df5f7a81130a003e71']),
 ('public.sports_ath_action(uuid,text,jsonb,timestamptz)',ARRAY['2518810fca90d3cbbb5c88fa3ec10a5a','43558ed7f2615ed212a647263ded0fc1']),
 ('public.sports_ath_registration_gaps_v1(uuid)',ARRAY['3a3d0c93016531d91af09b3aab9e2f3f','1413f312dce867f101bfd877bf60d93f']),
 ('public.sports_ath_certificate_athlete_v1(uuid,uuid,uuid,text)',ARRAY['aa88d281969d0f65476c9ad7cebea48e','b53fd3e5049701cbcdbdaea01f7a5344']),
 ('public.sports_cert_issue_internal(uuid,text)',ARRAY['09102c50c53975eb4bfc0dad2acc6a5c','c80508f655a383ba7b7f415332541a57']),
 ('public.sports_cert_submit(uuid,jsonb)',ARRAY['dfade48e335f1fd6672227f3c33ee21c','470b4d0b9862250c2c7c14e8435fd5ec']),
 ('public.sports_cert_event_entries(uuid)',ARRAY['541ae6a3195edbdae6464a5d95e22629','ff7997208b149f8aa811dac9513ab34f'])
 ) v(signature,allowed) LOOP
  proc:=to_regprocedure(item.signature);
  IF proc IS NULL THEN RAISE EXCEPTION 'STOP: missing %',item.signature; END IF;
  SELECT md5(replace(prosrc,chr(13),'')) INTO actual FROM pg_catalog.pg_proc WHERE oid=proc;
  IF NOT actual=ANY(item.allowed) THEN RAISE EXCEPTION 'STOP: unexpected function % (hash %)',item.signature,actual; END IF;
 END LOOP;
END $guard$;
CREATE OR REPLACE FUNCTION public.sports_ath_relay_v1(p_event uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.kind='relay')
 AND NOT EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.kind<>'relay');
$$;
CREATE OR REPLACE FUNCTION public.sports_ath_relay_primary_v1(p_roster jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE n int; i int;
BEGIN
 IF jsonb_typeof(p_roster) IS DISTINCT FROM 'array' THEN RETURN '[]'::jsonb; END IF;
 n:=jsonb_array_length(p_roster);
 IF n NOT BETWEEN 4 AND 6 OR (SELECT count(DISTINCT a->>'id') FROM jsonb_array_elements(p_roster) a)<>n THEN RETURN '[]'::jsonb; END IF;
 FOR i IN 0..n-1 LOOP
  IF p_roster->i->>'position' IS DISTINCT FROM (i+1)::text THEN RETURN '[]'::jsonb; END IF;
 END LOOP;
 RETURN jsonb_build_array(p_roster->0,p_roster->1,p_roster->2,p_roster->3);
END $$;
REVOKE ALL ON FUNCTION public.sports_ath_relay_v1(uuid),public.sports_ath_relay_primary_v1(jsonb) FROM PUBLIC,anon,authenticated;
-- Same school lock order as 079/086; no additions after any official plan or open round.
CREATE OR REPLACE FUNCTION public.sports_ath_relay_registration_guard_v1(p_event uuid,p_school uuid,p_entry uuid,p_players jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.sports_events%ROWTYPE; n int;
BEGIN
 IF NOT public.sports_ath_relay_v1(p_event) THEN RETURN; END IF;
 SELECT * INTO STRICT ev FROM public.sports_events WHERE id=p_event;
 IF auth.uid() IS NULL OR NOT (public.sports_stage3_admin(ev.competition_id) IS TRUE OR EXISTS(SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active AND r.role='school_manager' AND r.school_id=p_school AND (r.competition_id IS NULL OR r.competition_id=ev.competition_id))) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ลงทะเบียนทีมนี้'; END IF;
 IF p_entry IS NOT NULL THEN RAISE EXCEPTION 'ใช้เมนูเพิ่มตัวสำรองหรือแก้ไขครูโดยเฉพาะ ไม่เขียนทับทะเบียนทีมเดิม'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_school::text),73576);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 IF jsonb_typeof(p_players) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ข้อมูลนักกีฬาไม่ถูกต้อง'; END IF;
 n:=jsonb_array_length(p_players);
 IF n NOT BETWEEN 4 AND 6 THEN RAISE EXCEPTION 'วิ่งผลัดตัวจริง 4 คน สำรองได้ 0–2 คน'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_players) a WHERE coalesce(a->>'full_name','') !~ '^(เด็กชาย|เด็กหญิง|นาย|นางสาว)' OR length(btrim(regexp_replace(a->>'full_name','^(เด็กชาย|เด็กหญิง|นาย|นางสาว)','','g'))) NOT BETWEEN 3 AND 160 OR (ev.gender_rule IN ('ชาย','หญิง') AND ev.gender_rule<>CASE WHEN a->>'full_name' ~ '^(เด็กหญิง|นางสาว)' THEN 'หญิง' ELSE 'ชาย' END)) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_players) a GROUP BY regexp_replace(btrim(a->>'full_name'),'[[:space:]]+','','g') HAVING count(*)>1) THEN RAISE EXCEPTION 'ตรวจชื่อ เพศ และสมาชิกทีมซ้ำ'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_entries e WHERE e.event_id=p_event AND e.school_id=p_school AND e.status<>'withdrawn') THEN RAISE EXCEPTION 'มีใบสมัครทีมนี้แล้ว'; END IF;
 IF public.sports_award_is_published(p_event) OR EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.state<>'waiting') OR EXISTS(SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id WHERE r.event_id=p_event AND (p.heat IS NOT NULL OR p.lane IS NOT NULL OR p.attendance<>'pending' OR p.checked_at IS NOT NULL OR p.result_status IS NOT NULL)) THEN RAISE EXCEPTION 'เริ่มจัดแผนหรือรายงานตัวแล้ว กรุณาติดต่อผู้จัด'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.sports_ath_relay_registration_guard_v1(uuid,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE src text; needle text:='n:=jsonb_array_length(p_players);';
BEGIN
 SELECT pg_get_functiondef('public.sports_register_roster(uuid,uuid,uuid,text,text,text,jsonb,jsonb)'::regprocedure) INTO src;
 IF strpos(src,'sports_ath_relay_registration_guard_v1')=0 THEN
  IF length(src)-length(replace(src,needle,''))<>length(needle) THEN RAISE EXCEPTION 'STOP: unexpected registration RPC'; END IF;
  EXECUTE replace(src,needle,'PERFORM public.sports_ath_relay_registration_guard_v1(p_event,p_school,p_entry,p_players); '||needle);
 END IF;
END $patch$;
DO $quota$
BEGIN
 IF EXISTS(SELECT 1 FROM public.sports_athletes a JOIN public.sports_entries e ON e.id=a.entry_id WHERE public.sports_ath_relay_v1(e.event_id) AND e.status<>'withdrawn' GROUP BY a.entry_id HAVING count(*)>6) THEN RAISE EXCEPTION 'STOP: legacy relay team >6 members; review before applying'; END IF;
END $quota$;
UPDATE public.sports_events e SET max_athletes_per_entry=6
 WHERE e.event_type='athletics' AND e.event_code LIKE 'GS3-AT-%' AND public.sports_ath_relay_v1(e.id)
 AND EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.id=e.competition_id AND c.slug='phayao-secondary-group-sports-2569') AND e.max_athletes_per_entry IS DISTINCT FROM 6;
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
    OR (v_event.sport_name !~* '4[[:space:]]*[x×][[:space:]]*(100|300|400)' AND v_event.sport_name NOT LIKE '%วิ่งผลัด%')
  THEN RAISE EXCEPTION 'ต้องใช้ฟังก์ชันนี้สำหรับวิ่งผลัดเท่านั้น'; END IF;
  IF NOT (public.sports_stage3_admin(v_event.competition_id) OR EXISTS (
    SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active
      AND r.role='school_manager' AND r.school_id=p_school
      AND (r.competition_id IS NULL OR r.competition_id=v_event.competition_id)
  )) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ลงทะเบียนแทนโรงเรียนนี้' USING ERRCODE='42501'; END IF;
  SELECT s.name INTO v_school_name FROM public.sports_schools s WHERE s.id=p_school;
  IF v_school_name IS NULL THEN RAISE EXCEPTION 'ไม่พบโรงเรียน'; END IF;
  IF p_players IS NULL OR jsonb_typeof(p_players)<>'array' OR jsonb_array_length(p_players) NOT BETWEEN 4 AND 6
  THEN RAISE EXCEPTION 'ทีมวิ่งผลัดต้องมีตัวจริง 4 คน สำรองได้ 0–2 คน'; END IF;
  IF p_coaches IS NULL OR jsonb_typeof(p_coaches)<>'array'
    OR jsonb_array_length(p_coaches) NOT BETWEEN 1 AND 3
  THEN RAISE EXCEPTION 'กรุณาระบุครูผู้ควบคุม 1–3 คน'; END IF;
  -- Serialize the same school even if submitting 4x100 and 4x300 concurrently.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_school::text),73576);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),pg_catalog.hashtext(p_school::text));
  IF EXISTS (SELECT 1 FROM public.sports_entries en WHERE en.school_id=p_school AND en.event_id=p_event AND en.status<>'withdrawn')
  THEN RAISE EXCEPTION 'โรงเรียนนี้มีใบสมัครวิ่งผลัดรายการนี้อยู่แล้ว กรุณาตรวจใบสมัครเดิม'; END IF;
  
  FOR i IN 0..(jsonb_array_length(p_players)-1) LOOP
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
      SELECT count(*),min(r.id::text)::uuid INTO v_same_name_count,v_person_id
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
  FOR i IN 1..jsonb_array_length(v_players) LOOP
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

CREATE OR REPLACE FUNCTION public.sports_ath_relay_roster_candidates_v1(p_school uuid,p_event uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE v_comp uuid; v_event public.sports_events%rowtype; v_out jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_event FROM public.sports_events WHERE id=p_event;
  IF NOT FOUND OR v_event.event_type<>'athletics' OR coalesce(v_event.event_code,'') NOT LIKE 'GS3-AT-%'
    OR (v_event.sport_name !~* '4[[:space:]]*[x×][[:space:]]*(100|300|400)' AND v_event.sport_name NOT LIKE '%วิ่งผลัด%')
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

CREATE OR REPLACE FUNCTION public.sports_ath_bulk_register_v1(p_school uuid,p_batch jsonb,p_commit boolean DEFAULT false,p_expected text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE c uuid; school_name text; adm boolean; item jsonb; ev public.sports_events%rowtype; v_kind text; n integer; v_gender text;
 players jsonb; coaches jsonb; player jsonb; p_name text; p_code text; p_norm text; count_old integer; old_id uuid; old_status text; old_players jsonb; old_coaches jsonb;
 plan jsonb:='[]'::jsonb; state text; reason text; fingerprint text; saved uuid; new_rows jsonb:='[]'::jsonb; person_id uuid; person_count integer; a record;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 adm:=public.sports_stage3_admin(c) IS TRUE;
 IF NOT (adm OR EXISTS(SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active AND r.role='school_manager' AND r.school_id=p_school AND (r.competition_id IS NULL OR r.competition_id=c))) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ลงทะเบียนให้โรงเรียนนี้' USING ERRCODE='42501'; END IF;
 SELECT name INTO STRICT school_name FROM public.sports_schools WHERE id=p_school;
 IF p_batch IS NULL OR jsonb_typeof(p_batch)<>'array' OR jsonb_array_length(p_batch) NOT BETWEEN 1 AND 100 OR octet_length(p_batch::text)>400000 THEN RAISE EXCEPTION 'ไฟล์ต้องมี 1–100 รายการ และข้อมูลไม่เกิน 400 KB'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_batch) j WHERE jsonb_typeof(j)<>'object' OR nullif(j->>'event_id','') IS NULL) OR (SELECT count(DISTINCT (j->>'event_id')::uuid) FROM jsonb_array_elements(p_batch) j)<>jsonb_array_length(p_batch) THEN RAISE EXCEPTION 'รหัสรายการไม่ถูกต้องหรือซ้ำ'; END IF;
 -- Shared school locks with legacy multi-event and relay registration. Event lock
 -- matches athletics actions and roster trigger; deterministic order for batches.
 IF p_commit IS TRUE THEN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_school::text),73557);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_school::text),73576);
 END IF;
 FOR item IN SELECT j FROM jsonb_array_elements(p_batch) j ORDER BY (j->>'event_id')::uuid LOOP
  SELECT * INTO ev FROM public.sports_events WHERE id=(item->>'event_id')::uuid AND competition_id=c AND event_type='athletics' AND event_code LIKE 'GS3-AT-%' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'พบรายการที่ไม่ใช่กรีฑาของการแข่งขันนี้'; END IF;
  IF p_commit IS TRUE THEN PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(ev.id::text),94723); END IF;
  SELECT min(r.kind) INTO v_kind FROM public.sports_ath_rounds r JOIN public.sports_schedule_sessions s ON s.id=r.session_id AND s.event_id=r.event_id AND s.competition_id=c WHERE r.event_id=ev.id HAVING count(DISTINCT r.kind)=1;
  IF v_kind IS NULL THEN RAISE EXCEPTION 'รายการ % ไม่มีรอบการแข่งขันที่รองรับ',ev.sport_name; END IF;
  players:=item->'players'; coaches:=item->'coaches';
  IF jsonb_typeof(players) IS DISTINCT FROM 'array' OR jsonb_typeof(coaches) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION '%: ข้อมูลนักกีฬาหรือครูไม่ถูกต้อง',ev.sport_name; END IF;
  n:=jsonb_array_length(players); state:='new'; reason:=''; old_id:=NULL;
  BEGIN
   IF (v_kind='relay' AND n NOT BETWEEN 4 AND 6) OR (v_kind<>'relay' AND n NOT BETWEEN 1 AND 2) OR (ev.max_athletes_per_entry IS NOT NULL AND n>ev.max_athletes_per_entry) THEN RAISE EXCEPTION 'จำนวนสมาชิกไม่ตรงโควตา (บุคคล 1–2 / ผลัด 4–6)'; END IF;
   IF jsonb_array_length(coaches) NOT BETWEEN 1 AND 3 OR EXISTS(SELECT 1 FROM jsonb_array_elements(coaches) j WHERE nullif(btrim(j->>'name'),'') IS NULL OR length(j->>'name')>180 OR coalesce(j->>'phone','') !~ '^[+0-9 ()-]+$' OR regexp_replace(coalesce(j->>'phone',''),'[ ()-]','','g') !~ '^[+]?[0-9]{9,15}$') THEN RAISE EXCEPTION 'ตรวจชื่อและเบอร์โทรครู 1–3 คน'; END IF;
   FOR player IN SELECT j FROM jsonb_array_elements(players) j LOOP
    p_name:=btrim(coalesce(player->>'full_name','')); p_code:=nullif(btrim(coalesce(player->>'student_code','')),'');
    p_norm:=regexp_replace(p_name,'[[:space:]]+','','g');
    IF p_name !~ '^(เด็กชาย|เด็กหญิง|นาย|นางสาว)' OR length(btrim(regexp_replace(p_name,'^(เด็กชาย|เด็กหญิง|นาย|นางสาว)','','g'))) NOT BETWEEN 3 AND 160 OR length(coalesce(p_code,''))>40 THEN RAISE EXCEPTION 'ชื่อหรือรหัสนักกีฬาไม่ถูกต้อง'; END IF;
    v_gender:=CASE WHEN p_name ~ '^(เด็กหญิง|นางสาว)' THEN 'หญิง' ELSE 'ชาย' END;
    IF (CASE WHEN ev.gender_rule IN ('ชาย','หญิง') THEN ev.gender_rule WHEN ev.sport_name ~ 'หญิง[[:space:]]*$' THEN 'หญิง' WHEN ev.sport_name ~ 'ชาย[[:space:]]*$' THEN 'ชาย' ELSE v_gender END)<>v_gender THEN RAISE EXCEPTION 'เพศนักกีฬาไม่ตรงรายการ'; END IF;
    -- Detect inconsistent identities both in uploaded file and the school's existing athletics rows.
    IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_batch) b CROSS JOIN LATERAL jsonb_array_elements(b->'players') j WHERE (p_code IS NOT NULL AND nullif(btrim(j->>'student_code'),'')=p_code AND regexp_replace(btrim(j->>'full_name'),'[[:space:]]+','','g')<>p_norm) OR (regexp_replace(btrim(j->>'full_name'),'[[:space:]]+','','g')=p_norm AND nullif(btrim(j->>'student_code'),'') IS DISTINCT FROM p_code)) THEN RAISE EXCEPTION 'ชื่อหรือรหัสนักเรียนในไฟล์ไม่สอดคล้องกัน'; END IF;
    IF EXISTS(SELECT 1 FROM public.sports_athletes sa JOIN public.sports_entries en ON en.id=sa.entry_id JOIN public.sports_events se ON se.id=en.event_id WHERE en.competition_id=c AND en.school_id=p_school AND en.status<>'withdrawn' AND se.event_type='athletics' AND ((p_code IS NOT NULL AND nullif(btrim(sa.student_code),'')=p_code AND regexp_replace(btrim(sa.full_name),'[[:space:]]+','','g')<>p_norm) OR (regexp_replace(btrim(sa.full_name),'[[:space:]]+','','g')=p_norm AND nullif(btrim(sa.student_code),'') IS DISTINCT FROM p_code))) THEN RAISE EXCEPTION 'ชื่อหรือรหัสนักเรียนไม่ตรงกับทะเบียนเดิม'; END IF;
    IF EXISTS(SELECT 1 FROM public.sports_ath_person_registry_v1 reg WHERE reg.competition_id=c AND reg.school_id=p_school AND ((p_code IS NOT NULL AND reg.student_code=p_code AND regexp_replace(reg.full_name,'[[:space:]]+','','g')<>p_norm) OR (regexp_replace(reg.full_name,'[[:space:]]+','','g')=p_norm AND reg.student_code IS DISTINCT FROM p_code))) OR (SELECT count(*) FROM public.sports_ath_person_registry_v1 reg WHERE reg.competition_id=c AND reg.school_id=p_school AND ((p_code IS NOT NULL AND reg.student_code=p_code) OR (p_code IS NULL AND reg.student_code IS NULL AND regexp_replace(reg.full_name,'[[:space:]]+','','g')=p_norm)))>1 THEN RAISE EXCEPTION 'ทะเบียนบุคคลเดิมไม่สอดคล้อง กรุณาติดต่อผู้ดูแล'; END IF;
   END LOOP;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(players) j GROUP BY regexp_replace(btrim(j->>'full_name'),'[[:space:]]+','','g') HAVING count(*)>1) OR EXISTS(SELECT 1 FROM jsonb_array_elements(players) j WHERE nullif(btrim(j->>'student_code'),'') IS NOT NULL GROUP BY btrim(j->>'student_code') HAVING count(*)>1) THEN RAISE EXCEPTION 'นักกีฬาซ้ำในใบสมัคร'; END IF;
   SELECT count(*),min(en.id::text)::uuid INTO count_old,old_id FROM public.sports_entries en WHERE en.competition_id=c AND en.event_id=ev.id AND en.school_id=p_school AND en.status<>'withdrawn';
   IF count_old>1 THEN RAISE EXCEPTION 'พบหลายใบสมัครเดิม กรุณาตรวจด้วยตนเอง'; END IF;
   IF count_old=1 THEN
    SELECT en.status INTO old_status FROM public.sports_entries en WHERE en.id=old_id;
    SELECT coalesce(jsonb_agg(jsonb_build_object('full_name',regexp_replace(btrim(sa.full_name),'[[:space:]]+','','g'),'student_code',nullif(btrim(sa.student_code),'')) ORDER BY sa.roster_position,sa.id),'[]'::jsonb) INTO old_players FROM public.sports_athletes sa WHERE sa.entry_id=old_id;
    SELECT rs.coaches INTO old_coaches FROM public.sports_roster_staff rs WHERE rs.entry_id=old_id;
    IF old_status IN ('submitted','approved') AND NOT EXISTS(SELECT 1 FROM public.sports_athletes sa WHERE sa.entry_id=old_id GROUP BY sa.entry_id HAVING count(DISTINCT sa.roster_position)<>count(*) OR min(sa.roster_position)<>1 OR max(sa.roster_position)<>count(*)) AND old_players=(SELECT jsonb_agg(jsonb_build_object('full_name',regexp_replace(btrim(j->>'full_name'),'[[:space:]]+','','g'),'student_code',nullif(btrim(j->>'student_code'),'')) ORDER BY pos) FROM jsonb_array_elements(players) WITH ORDINALITY x(j,pos)) AND old_coaches=(SELECT jsonb_agg(jsonb_build_object('name',btrim(j->>'name'),'phone',btrim(j->>'phone')) ORDER BY pos) FROM jsonb_array_elements(coaches) WITH ORDINALITY x(j,pos)) THEN state:='same';reason:='ตรงกับใบสมัครเดิม ข้ามโดยไม่เขียนทับ';
    ELSE RAISE EXCEPTION 'มีใบสมัครเดิมแต่รายชื่อ ลำดับ ครู หรือสถานะไม่ตรงกัน ไม่เขียนทับ'; END IF;
   ELSE
    IF ev.status NOT IN ('scheduled','registration','closed') OR (ev.status<>'registration' AND NOT public.sports_school_late_reg_allowed_v1(ev.id,p_school)) THEN RAISE EXCEPTION 'รายการไม่เปิดรับสมัครสำหรับบัญชีนี้'; END IF;
    -- Stricter bulk safety: pending sync alone is OK, but never add behind an official plan or opened call room.
    IF public.sports_award_is_published(ev.id) OR EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=ev.id AND r.state<>'waiting') OR EXISTS(SELECT 1 FROM public.sports_ath_people pe JOIN public.sports_ath_rounds r ON r.session_id=pe.session_id WHERE r.event_id=ev.id AND (pe.heat IS NOT NULL OR pe.lane IS NOT NULL OR pe.attendance<>'pending' OR pe.checked_at IS NOT NULL OR pe.received_at IS NOT NULL OR pe.result_status IS NOT NULL)) THEN RAISE EXCEPTION 'เริ่มรายงานตัวหรือมีแผนการแข่งขันแล้ว ให้ติดต่อผู้จัด'; END IF;
   END IF;
  EXCEPTION WHEN raise_exception THEN state:='conflict';reason:=SQLERRM;
  END;
  plan:=plan||jsonb_build_array(jsonb_build_object('event_id',ev.id,'name',ev.sport_name,'state',state,'reason',reason,'entry_id',old_id));
 END LOOP;
 fingerprint:=md5(p_school::text||p_batch::text||plan::text);
 IF p_commit IS DISTINCT FROM true THEN RETURN jsonb_build_object('plan',plan,'token',fingerprint); END IF;
 IF p_expected IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'ข้อมูลเปลี่ยนจากผลตรวจครั้งก่อน กรุณาตรวจสอบใหม่'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(plan) j WHERE j->>'state'='conflict') THEN RAISE EXCEPTION 'มีรายการผิดพลาด ต้องแก้ก่อนบันทึก'; END IF;
 FOR item IN SELECT j FROM jsonb_array_elements(p_batch) j ORDER BY (j->>'event_id')::uuid LOOP
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(plan) j WHERE j->>'event_id'=item->>'event_id' AND j->>'state'='new') THEN CONTINUE; END IF;
  SELECT * INTO STRICT ev FROM public.sports_events WHERE id=(item->>'event_id')::uuid;
  players:=item->'players'; coaches:=item->'coaches';
  -- Existing roster RPC remains authoritative; no UPDATE/DELETE of entries or athletes.
  saved:=public.sports_register_roster(NULL::uuid,ev.id,p_school,school_name,btrim(coaches->0->>'name'),nullif(btrim(coaches->1->>'name'),''),players,coaches);
  IF saved IS NULL THEN RAISE EXCEPTION 'บันทึกใบสมัครไม่สำเร็จ: %',ev.sport_name; END IF;
  -- Link all NEW roster rows to the existing shared athletics registry (SQL 079).
  -- UUID minimum via text; no ambiguous identity matching or rewriting existing links.
  FOR a IN SELECT sa.id,sa.full_name,sa.student_code FROM public.sports_athletes sa WHERE sa.entry_id=saved ORDER BY sa.roster_position LOOP
   p_name:=btrim(a.full_name);p_code:=nullif(btrim(a.student_code),'');p_norm:=regexp_replace(p_name,'[[:space:]]+','','g');
   SELECT count(*),min(reg.id::text)::uuid INTO person_count,person_id FROM public.sports_ath_person_registry_v1 reg WHERE reg.competition_id=c AND reg.school_id=p_school AND ((p_code IS NOT NULL AND reg.student_code=p_code) OR (p_code IS NULL AND reg.student_code IS NULL AND regexp_replace(reg.full_name,'[[:space:]]+','','g')=p_norm));
   IF person_count>1 OR EXISTS(SELECT 1 FROM public.sports_ath_person_registry_v1 reg WHERE reg.id=person_id AND regexp_replace(reg.full_name,'[[:space:]]+','','g')<>p_norm) THEN RAISE EXCEPTION 'ทะเบียนบุคคลเดิมไม่สอดคล้อง กรุณาติดต่อผู้ดูแล'; END IF;
   IF person_id IS NULL THEN INSERT INTO public.sports_ath_person_registry_v1(competition_id,school_id,student_code,full_name) VALUES(c,p_school,p_code,p_name) RETURNING id INTO person_id; END IF;
   INSERT INTO public.sports_ath_person_roster_links_v1(athlete_id,person_id) VALUES(a.id,person_id);
  END LOOP;
  new_rows:=new_rows||jsonb_build_array(jsonb_build_object('event_id',ev.id,'entry_id',saved));
 END LOOP;
 IF jsonb_array_length(new_rows)>0 THEN INSERT INTO public.sports_ath_audit(session_id,actor,action,detail) VALUES(NULL,auth.uid(),'school_bulk_excel_registration',jsonb_build_object('school_id',p_school,'competition_id',c,'created',new_rows)); END IF;
 RETURN jsonb_build_object('plan',plan,'token',fingerprint,'created',new_rows,'count',jsonb_array_length(new_rows));
END $fn$;

CREATE OR REPLACE FUNCTION public.sports_ath_session_roster_v1(p_session uuid,p_entry uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rr public.sports_ath_rounds%ROWTYPE; raw jsonb; main jsonb; active jsonb; chosen jsonb; n int;
BEGIN
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session;
 IF NOT EXISTS(SELECT 1 FROM public.sports_entries e WHERE e.id=p_entry AND e.event_id=rr.event_id) THEN RETURN '[]'::jsonb; END IF;
 raw:=public.sports_ath_roster(p_entry);
 IF rr.kind='relay' THEN
   main:=public.sports_ath_relay_primary_v1(raw);
   IF jsonb_array_length(main)<>4 THEN RETURN '[]'::jsonb; END IF;
   IF rr.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying') THEN
     SELECT count(*) INTO n FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
      WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=p_entry AND p.qualified AND p.result_status='OK' AND jsonb_array_length(p.roster)=4 AND raw @> p.roster;
     IF n<>1 THEN RETURN '[]'::jsonb; END IF;
     SELECT p.roster INTO active FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
      WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=p_entry AND p.qualified AND p.result_status='OK' AND jsonb_array_length(p.roster)=4 AND raw @> p.roster;
   ELSE
     SELECT p.roster INTO active FROM public.sports_ath_people p WHERE p.session_id=p_session AND p.entry_id=p_entry;
   END IF;
   IF jsonb_array_length(active)=4 THEN
     SELECT jsonb_agg(a ORDER BY (a->>'position')::int) INTO chosen FROM jsonb_array_elements(raw) a WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(active) b WHERE b->>'id'=a->>'id');
     IF jsonb_array_length(chosen)=4 THEN RETURN chosen; END IF;
   END IF;
   RETURN main;
 END IF;
 main:=public.sports_ath_primary_v1(raw);
 IF jsonb_array_length(main)<>1 THEN RETURN '[]'::jsonb; END IF;
 -- A qualified individual, not the school slot, carries forward to the final.
 IF rr.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying') THEN
   SELECT count(*) INTO n FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
    WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=p_entry
      AND p.qualified AND p.result_status='OK' AND jsonb_array_length(p.roster)=1 AND raw @> p.roster;
   IF n<>1 THEN RETURN '[]'::jsonb; END IF;
   SELECT p.roster INTO active FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
    WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=p_entry
      AND p.qualified AND p.result_status='OK' AND jsonb_array_length(p.roster)=1 AND raw @> p.roster;
   RETURN active;
 END IF;
 SELECT p.roster INTO active FROM public.sports_ath_people p WHERE p.session_id=p_session AND p.entry_id=p_entry;
 -- A prior authorized substitution retains the selected identity. Changes to the
 -- registration snapshot remain detectable by the existing optimistic checks.
 IF jsonb_array_length(active)=1 THEN
   SELECT jsonb_build_array(a) INTO chosen FROM jsonb_array_elements(raw) a WHERE a->>'id'=active->0->>'id';
   IF chosen IS NOT NULL THEN RETURN chosen; END IF;
 END IF;
 RETURN main;
END $$;

create or replace function public.sports_ath_private(p_session uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.sports_ath_rounds%rowtype; ev public.sports_events%rowtype; adm boolean; can_read boolean;
begin
 select * into strict r from public.sports_ath_rounds where session_id=p_session;select * into strict ev from public.sports_events where id=r.event_id;
 adm:=public.sports_stage3_admin(ev.competition_id); can_read:=public.sports_ath_access(ev.id,'read');
 if not can_read and not exists(select 1 from public.sports_entries en where en.event_id=ev.id and public.sports_ath_school(ev.id,en.school_id)) then raise exception 'ไม่มีสิทธิ์อ่านรายชื่อนักกีฬา' using errcode='42501';end if;
 return jsonb_build_object('admin',adm,'call',public.sports_ath_access(ev.id,'call'),'field',public.sports_ath_access(ev.id,'field'),'award',public.sports_cert_can_record(ev.id),'ready',r.roster_ready,'state',r.state,'published',public.sports_award_is_published(ev.id),
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'entry_id',en.id,'school',s.name,'coach',en.coach_name,'roster',p.roster,'registered_roster',public.sports_ath_roster(en.id),'can_replace',(r.state='open' AND NOT (r.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=r.event_id AND q.phase='qualifying'))),'attendance',p.attendance,'checked_at',p.checked_at,'heat',p.heat,'lane',p.lane,'received_at',p.received_at,'result_status',p.result_status,'mark',p.mark,'result_note',p.result_note,'qualified',p.qualified,'changed_at',p.changed_at,'current',p.roster=public.sports_ath_session_roster_v1(p.session_id,en.id)) order by s.name,en.id) from public.sports_ath_people p join public.sports_entries en on en.id=p.entry_id join public.sports_schools s on s.id=en.school_id where p.session_id=p_session and (can_read or public.sports_ath_school(ev.id,en.school_id))),'[]'::jsonb),
 'eligible',case when adm then coalesce((select jsonb_agg(jsonb_build_object('id',en.id,'school',s.name,'roster',public.sports_ath_session_roster_v1(p_session,en.id)) order by s.name,en.id) from public.sports_entries en join public.sports_schools s on s.id=en.school_id where en.event_id=ev.id and en.status='approved' and (r.phase='qualifying' or not exists(select 1 from public.sports_ath_rounds q where q.event_id=ev.id and q.phase='qualifying') or exists(select 1 from public.sports_ath_people p join public.sports_ath_rounds q on q.session_id=p.session_id where q.event_id=ev.id and q.phase='qualifying' and q.state='finished' and p.entry_id=en.id and p.qualified and p.roster=public.sports_ath_session_roster_v1(p.session_id,en.id)))),'[]'::jsonb) else '[]'::jsonb end,
 'duties',case when adm then coalesce((select jsonb_agg(jsonb_build_object('email',a.email,'duty',d.duty) order by a.email) from public.sports_event_referees a left join public.sports_ath_duties d on d.event_id=a.event_id and d.email=a.email where a.event_id=ev.id and a.competition_id=ev.competition_id and a.is_active),'[]'::jsonb) else '[]'::jsonb end);
end $$;

create or replace function public.sports_ath_action(p_session uuid,p_action text,p_payload jsonb default '{}',p_expected timestamptz default null) returns void language plpgsql security definer set search_path='' as $$
declare r public.sports_ath_rounds%rowtype; ss public.sports_schedule_sessions%rowtype; p public.sports_ath_people%rowtype; adm boolean; ent uuid; snap jsonb; st text; h int; l int; val numeric; mail text; d text; ids uuid[]; cnt int; raw jsonb; replacement jsonb; old_roster jsonb; replacement_reason text;
begin
 select * into strict r from public.sports_ath_rounds where session_id=p_session;
 -- Same lock order as registration: event row before advisory lock.
 if p_action='prepare' then perform 1 from public.sports_events where id=r.event_id for update;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(r.event_id::text),94723);
 select * into strict r from public.sports_ath_rounds where session_id=p_session for update;
 select * into strict ss from public.sports_schedule_sessions where id=p_session for share;
 if ss.event_id<>r.event_id or ss.round_name is distinct from (case when r.phase='qualifying' then 'คัดเลือก' else 'ชิงชนะเลิศ' end) then raise exception 'รายการกลางถูกเปลี่ยน กรุณาตรวจสอบ';end if;
 adm:=public.sports_stage3_admin(ss.competition_id);
 if not public.sports_ath_access(r.event_id,'read') then raise exception 'ไม่มีสิทธิ์ดำเนินการ' using errcode='42501';end if;
 if p_action<>'duty' and ss.status<>'published' then raise exception 'โปรแกรมต้องอยู่สถานะเผยแพร่';end if;
 if p_action='duty' then
  if not adm then raise exception 'เฉพาะผู้ดูแล';end if;
  mail:=lower(btrim(p_payload->>'email'));d:=p_payload->>'duty';
  if not exists(select 1 from public.sports_event_referees a where a.event_id=r.event_id and a.competition_id=ss.competition_id and a.email=mail and a.is_active) then raise exception 'ต้องมอบหมายกรรมการรายการนี้ในระบบกลางก่อน';end if;
  if d='none' then delete from public.sports_ath_duties where event_id=r.event_id and email=mail;elsif d in ('call','field','both') then insert into public.sports_ath_duties values(r.event_id,mail,d) on conflict(event_id,email) do update set duty=excluded.duty;else raise exception 'หน้าที่ไม่ถูกต้อง';end if;
 elsif p_action='prepare' then
  if public.sports_award_is_published(r.event_id) then raise exception 'รายการนี้เคยประกาศผลแล้ว กรุณาตรวจข้อมูลเดิมก่อน';end if;
  if not adm or r.state<>'waiting' or r.roster_ready then raise exception 'ต้องเป็นผู้ดูแลและยังไม่จัดรายชื่อ';end if;
  if ss.status<>'published' then raise exception 'เผยแพร่โปรแกรมในระบบกลางก่อน';end if;
  if r.phase='final' and exists(select 1 from public.sports_ath_rounds q where q.event_id=r.event_id and q.phase='qualifying' and q.state<>'finished') then raise exception 'รอผลคัดเลือกก่อน';end if;
  if r.phase='final' and exists(select 1 from public.sports_ath_people a join public.sports_ath_rounds q on q.session_id=a.session_id where q.event_id=r.event_id and q.phase='qualifying' and a.qualified and a.roster<>public.sports_ath_session_roster_v1(a.session_id,a.entry_id)) then raise exception 'รายชื่อผู้ผ่านรอบเปลี่ยน กรุณาตรวจสอบก่อน';end if;
  for ent in select en.id from public.sports_entries en where en.event_id=r.event_id and en.competition_id=ss.competition_id and en.status='approved' and (r.phase='qualifying' or not exists(select 1 from public.sports_ath_rounds q where q.event_id=r.event_id and q.phase='qualifying') or exists(select 1 from public.sports_ath_people a join public.sports_ath_rounds q on q.session_id=a.session_id where q.event_id=r.event_id and q.phase='qualifying' and q.state='finished' and a.entry_id=en.id and a.qualified and a.roster=public.sports_ath_session_roster_v1(a.session_id,en.id))) loop
   snap:=public.sports_ath_session_roster_v1(p_session,ent);
   if jsonb_array_length(snap)<>(case when r.kind='relay' then 4 else 1 end) then raise exception 'ใบสมัคร % ต้องมีนักกีฬาตามจำนวนจริง (เดี่ยว 1 ผลัด 4) กรุณาตรวจระบบทะเบียน',ent;end if;
   insert into public.sports_ath_people(session_id,entry_id,roster) values(p_session,ent,snap);
  end loop;
  if not exists(select 1 from public.sports_ath_people where session_id=p_session) then raise exception 'ไม่มีรายชื่อที่ผ่านการรับสมัครหรือคัดเลือก';end if;
  update public.sports_ath_rounds set roster_ready=true where session_id=p_session;
  update public.sports_events set status='closed',updated_at=now() where id=r.event_id and status='registration';
 elsif p_action='open' then
  if not public.sports_ath_access(r.event_id,'call') or not r.roster_ready or r.state<>'waiting' or ss.status<>'published' then raise exception 'ยังเปิดรายงานตัวไม่ได้';end if;
  update public.sports_ath_rounds set state='open' where session_id=p_session;
 elsif p_action='cancel_open' then
  -- Only the competition's main administrator may undo an unused call room.
  IF auth.uid() IS NULL OR adm IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินที่ยกเลิกการเปิดรายงานตัวได้' USING ERRCODE='42501'; END IF;
  IF r.state<>'open' OR public.sports_award_is_published(r.event_id) THEN RAISE EXCEPTION 'ยกเลิกได้เฉพาะรอบที่กำลังเรียกรายงานตัวและยังไม่มีประกาศผล'; END IF;
  IF EXISTS(SELECT 1 FROM public.sports_ath_people a WHERE a.session_id=p_session AND
    (a.attendance<>'pending' OR a.checked_at IS NOT NULL OR a.checked_by IS NOT NULL OR a.received_at IS NOT NULL OR a.received_by IS NOT NULL OR a.result_status IS NOT NULL OR a.mark IS NOT NULL OR a.qualified))
    OR EXISTS(SELECT 1 FROM public.sports_ath_field_attempts_v1 f JOIN public.sports_ath_people a ON a.id=f.person_id WHERE a.session_id=p_session)
  THEN RAISE EXCEPTION 'มีการตรวจรายงานตัวหรือบันทึกผลแล้ว ไม่สามารถย้อนสถานะด้วยปุ่มนี้'; END IF;
  UPDATE public.sports_ath_rounds SET state='waiting' WHERE session_id=p_session;
  p_payload:=jsonb_build_object('from','open','to','waiting','reason','ยกเลิกการเปิดรายงานตัวก่อนตรวจนักกีฬา');
 elsif p_action='close' then
  if not public.sports_ath_access(r.event_id,'call') or r.state<>'open' then raise exception 'ไม่มีสิทธิ์ปิด';end if;
  -- Do not silently omit a newly registered individual or a valid qualified entrant.
  IF EXISTS(
    SELECT 1 FROM public.sports_entries e WHERE e.event_id=r.event_id AND e.status IN ('approved','submitted')
      AND (r.phase='qualifying' OR NOT EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=r.event_id AND q.phase='qualifying')
           OR EXISTS(SELECT 1 FROM public.sports_ath_people qperson JOIN public.sports_ath_rounds q ON q.session_id=qperson.session_id
             WHERE q.event_id=r.event_id AND q.phase='qualifying' AND q.state='finished' AND qperson.entry_id=e.id AND qperson.qualified))
      AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people a WHERE a.session_id=p_session AND a.entry_id=e.id)
  ) THEN RAISE EXCEPTION 'ยังมีใบสมัครที่ต้องตรวจหรือซิงก์เพิ่ม กรุณาโหลดรายชื่อให้ครบก่อนปิดรายงานตัว'; END IF;
  if exists(select 1 from public.sports_ath_people a where a.session_id=p_session and (a.attendance='pending' or a.roster<>public.sports_ath_session_roster_v1(a.session_id,a.entry_id) or (a.attendance='present' and (a.heat is null or a.lane is null)))) then raise exception 'ตรวจรายชื่อ สถานะ และชุด/ช่องวิ่งหรือลำดับให้ครบ';end if;
  update public.sports_ath_rounds set state='closed' where session_id=p_session;
  update public.sports_ath_people set result_status='DNS',changed_at=clock_timestamp() where session_id=p_session and attendance='absent';
 elsif p_action='finish' then
  if not public.sports_ath_access(r.event_id,'field') or r.state<>'closed' then raise exception 'ยังปิดผลไม่ได้';end if;
  if exists(select 1 from public.sports_ath_people a where a.session_id=p_session and (a.result_status is null or a.roster<>public.sports_ath_session_roster_v1(a.session_id,a.entry_id) or (a.attendance='present' and a.received_at is null))) then raise exception 'บันทึกผลและยืนยันรายชื่อให้ครบ';end if;
  if r.phase='qualifying' and not exists(select 1 from public.sports_ath_people where session_id=p_session and qualified) then raise exception 'ต้องยืนยันผู้ผ่านรอบตามกติกาจริงก่อน';end if;
  update public.sports_ath_rounds set state='finished' where session_id=p_session;
 elsif p_action in ('attendance','receive','result','qualify') then
  select * into strict p from public.sports_ath_people where session_id=p_session and id=(p_payload->>'id')::uuid for update;
  if p_expected is null or p_expected<>p.changed_at then raise exception 'ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่';end if;
  if p.roster<>public.sports_ath_session_roster_v1(p_session,p.entry_id) then raise exception 'ใบสมัครเปลี่ยนหลังจัดรายชื่อ กรุณาติดต่อผู้ดูแล';end if;
  if p_action='attendance' then
   if r.state<>'open' or not public.sports_ath_access(r.event_id,'call') then raise exception 'ยังไม่เปิดรายงานตัวหรือไม่มีสิทธิ์';end if;
   st:=p_payload->>'status'; h:=(p_payload->>'heat')::int;l:=(p_payload->>'lane')::int;
   if st not in ('present','absent','pending') or st is null then raise exception 'สถานะไม่ถูกต้อง';end if;
   -- All athletics slots are the official teacher's plan, not editable at check-in.
   -- Refuse conflicting stale/old UI values; never clear a slot on absence/pending.
   IF r.kind IN ('track','relay','field') THEN
     IF (p_payload ? 'heat' AND h IS DISTINCT FROM p.heat) OR (p_payload ? 'lane' AND l IS DISTINCT FROM p.lane) THEN
       RAISE EXCEPTION 'ห้ามแก้ฮีต/ลู่วิ่ง หรือกลุ่ม/ลำดับที่จุดรายงานตัว กรุณาใช้แผนของครูกรีฑา';
     END IF;
     h:=p.heat; l:=p.lane;
     IF st='present' AND (h IS NULL OR l IS NULL) THEN RAISE EXCEPTION 'ยังไม่มีฮีต/ลู่วิ่ง หรือกลุ่ม/ลำดับจากครูกรีฑา กรุณานำเข้าแผนก่อนยืนยันรายงานตัว'; END IF;
   END IF;
   -- Relay: exactly four distinct registered members; no slot/entry change.
   IF p_payload ? 'relay_ids' THEN
     IF r.kind<>'relay' OR st<>'present' OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL OR p.qualified OR public.sports_award_is_published(r.event_id)
       OR (r.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=r.event_id AND q.phase='qualifying'))
     THEN RAISE EXCEPTION 'ไม่อนุญาตเปลี่ยนชุดวิ่งผลัดในรอบนี้'; END IF;
     raw:=public.sports_ath_roster(p.entry_id);
     IF jsonb_array_length(public.sports_ath_relay_primary_v1(raw))<>4 OR jsonb_typeof(p_payload->'relay_ids') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ทะเบียนทีมไม่ถูกต้อง'; END IF;
     IF jsonb_array_length(p_payload->'relay_ids')<>4 OR (SELECT count(DISTINCT v) FROM jsonb_array_elements_text(p_payload->'relay_ids') v)<>4 THEN RAISE EXCEPTION 'เลือกนักกีฬาที่ลงจริง 4 คนไม่ซ้ำกัน'; END IF;
     SELECT jsonb_agg(a ORDER BY (a->>'position')::int) INTO replacement FROM jsonb_array_elements(raw) a WHERE (p_payload->'relay_ids') ? (a->>'id');
     IF coalesce(jsonb_array_length(replacement),0)<>4 THEN RAISE EXCEPTION 'นักกีฬาต้องอยู่ในใบสมัครทีมเดียวกัน'; END IF;
     IF replacement IS DISTINCT FROM p.roster THEN
       replacement_reason:=btrim(coalesce(p_payload->>'replacement_reason',''));
       IF length(replacement_reason) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'ระบุเหตุผลเปลี่ยนตัววิ่งผลัด'; END IF;
       old_roster:=p.roster;
       UPDATE public.sports_ath_people SET roster=replacement WHERE id=p.id;
       p.roster:=replacement;
       p_payload:=p_payload||jsonb_build_object('previous_relay',old_roster,'new_relay',replacement,'replacement_reason',replacement_reason);
     END IF;
   END IF;
  -- Substitution is a single atomic attendance action; the assigned heat/lane and person ID stay with the entry.
   IF p_payload ? 'competitor_id' AND p_payload->>'competitor_id' IS DISTINCT FROM p.roster->0->>'id' THEN
     IF st<>'present' OR r.kind='relay' OR jsonb_array_length(p.roster)<>1 OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL OR p.qualified
       OR (r.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=r.event_id AND q.phase='qualifying'))
       OR public.sports_award_is_published(r.event_id) THEN RAISE EXCEPTION 'ไม่อนุญาตเปลี่ยนตัวในรอบนี้'; END IF;
     raw:=public.sports_ath_roster(p.entry_id);
     IF jsonb_array_length(raw)<>2 OR jsonb_array_length(public.sports_ath_primary_v1(raw))<>1 THEN RAISE EXCEPTION 'ใบสมัครไม่มีตัวสำรองที่ตรวจสอบได้'; END IF;
     SELECT jsonb_build_array(a) INTO replacement FROM jsonb_array_elements(raw) a WHERE a->>'id'=p_payload->>'competitor_id';
     replacement_reason:=btrim(coalesce(p_payload->>'replacement_reason',''));
     IF replacement IS NULL OR length(replacement_reason) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'เลือกนักกีฬาในใบสมัครเดียวกันและระบุเหตุผลเปลี่ยนตัว'; END IF;
     old_roster:=p.roster;
     -- No write to the registration roster. The normal verified-ID check below still applies.
     UPDATE public.sports_ath_people SET roster=replacement WHERE id=p.id;
     p.roster:=replacement;
     p_payload:=p_payload||jsonb_build_object('previous_competitor',old_roster->0->>'id','new_competitor',replacement->0->>'id','replacement_reason',replacement_reason);
   END IF;
   if st='present' and (jsonb_typeof(p_payload->'verified') is distinct from 'array' or (select count(distinct v) from jsonb_array_elements_text(p_payload->'verified') v)<>jsonb_array_length(p.roster) or exists(select 1 from jsonb_array_elements(p.roster) a where not ((p_payload->'verified') ? (a->>'id')))) then raise exception 'ต้องตรวจสอบตัวนักกีฬาทุกคนก่อนยืนยัน';end if;
   if st='present' and (h is null or l is null or h<1 or l<1) then raise exception 'กรุณานำเข้าแผนจัดการแข่งขันก่อน';end if;
   update public.sports_ath_people set attendance=st,checked_at=clock_timestamp(),checked_by=auth.uid(),changed_at=clock_timestamp() where id=p.id;
  elsif p_action='receive' then
   if r.state<>'closed' or not public.sports_ath_access(r.event_id,'field') or p.attendance<>'present' then raise exception 'ยังไม่ส่งนักกีฬาเข้าสนาม';end if;
   update public.sports_ath_people set received_at=clock_timestamp(),received_by=auth.uid(),changed_at=clock_timestamp() where id=p.id;
  elsif p_action='result' then
   if r.state<>'closed' or not public.sports_ath_access(r.event_id,'field') or p.attendance<>'present' or p.received_at is null then raise exception 'ต้องรับนักกีฬาเข้าสนามก่อน';end if;
   st:=p_payload->>'status';val:=(p_payload->>'mark')::numeric;
   if st is null or st not in ('OK','DNS','DNF','DQ','NM') or (st='NM' and r.kind<>'field') or (st='DNF' and r.kind='field') then raise exception 'สถานะผลไม่ถูกต้อง';end if;
   if st='OK' and (val is null or val::text in ('NaN','Infinity','-Infinity') or val<=0 or val>=1000000 or round(val,3)<>val) then raise exception 'กรอกเวลา (วินาที) หรือระยะ (เมตร) เป็นทศนิยมไม่เกิน 3 ตำแหน่ง';end if;
   if st<>'OK' and nullif(btrim(p_payload->>'note'),'') is null then raise exception 'ระบุเหตุผล';end if;
   update public.sports_ath_people set result_status=st,mark=case when st='OK' then val end,result_note=left(coalesce(p_payload->>'note',''),500),qualified=false,changed_at=clock_timestamp() where id=p.id;
  else
   if r.state<>'closed' or r.phase<>'qualifying' or not public.sports_ath_access(r.event_id,'field') or p.result_status is distinct from 'OK' then raise exception 'ต้องมีผลถูกต้องก่อนคัดเลือก';end if;
   update public.sports_ath_people set qualified=coalesce((p_payload->>'qualified')::boolean,false),changed_at=clock_timestamp() where id=p.id;
  end if;
 else raise exception 'ไม่รองรับคำสั่ง';end if;
 update public.sports_ath_rounds set changed_at=clock_timestamp(),changed_by=auth.uid() where session_id=p_session;
 insert into public.sports_ath_audit(session_id,actor,action,detail) values(p_session,auth.uid(),p_action,p_payload);
end $$;

CREATE OR REPLACE FUNCTION public.sports_ath_registration_gaps_v1(p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $gaps$
DECLARE rr public.sports_ath_rounds%ROWTYPE; ss public.sports_schedule_sessions%ROWTYPE; out_rows jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT rr FROM public.sports_ath_rounds WHERE session_id=p_session;
 SELECT * INTO STRICT ss FROM public.sports_schedule_sessions WHERE id=p_session;
 IF NOT(public.sports_ath_access(rr.event_id,'call') OR public.sports_ath_access(rr.event_id,'field')
     OR public.sports_stage3_admin(ss.competition_id))
 THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ดูรายชื่อที่ตกค้าง' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('entry_id',e.id,'school',sc.name,'roster_count',jsonb_array_length(public.sports_ath_roster(e.id)),
   'reason',CASE
    WHEN (CASE WHEN rr.kind='relay' THEN jsonb_array_length(public.sports_ath_relay_primary_v1(public.sports_ath_roster(e.id)))<>4 ELSE jsonb_array_length(public.sports_ath_primary_v1(public.sports_ath_roster(e.id)))<>1 END) THEN 'ตรวจจำนวนและลำดับนักกีฬา (เดี่ยว 1+0–1 / ผลัด 4+0–2)'
    WHEN rr.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state<>'finished') THEN 'รอบคัดเลือกยังไม่เสร็จ'
    WHEN rr.phase='final' AND EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=rr.event_id AND q.phase='qualifying')
     AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
       WHERE q.event_id=rr.event_id AND q.phase='qualifying' AND q.state='finished' AND p.entry_id=e.id AND p.qualified
        AND p.roster=public.sports_ath_session_roster_v1(q.session_id,e.id)) THEN 'ยังไม่ได้ยืนยันผ่านรอบคัดเลือก'
    WHEN ss.status<>'published' THEN 'ยังไม่ได้เผยแพร่โปรแกรม'
    WHEN rr.state NOT IN ('waiting','open') THEN 'รอบปิดแล้ว ไม่สามารถซิงก์อัตโนมัติ'
    ELSE 'พร้อมซิงก์เพิ่มเติม'
   END) ORDER BY sc.name,e.id),'[]'::jsonb) INTO out_rows
 FROM public.sports_entries e JOIN public.sports_schools sc ON sc.id=e.school_id
 WHERE e.event_id=rr.event_id AND e.competition_id=ss.competition_id
   AND e.status IN ('approved','submitted')
   AND NOT EXISTS(SELECT 1 FROM public.sports_ath_people p WHERE p.session_id=p_session AND p.entry_id=e.id);
 RETURN out_rows;
END $gaps$;

CREATE OR REPLACE FUNCTION public.sports_ath_certificate_athlete_v1(p_event uuid,p_entry uuid,p_athlete uuid,p_kind text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT (public.sports_ath_individual_v1(p_event) OR public.sports_ath_relay_v1(p_event)) OR EXISTS(
   SELECT 1 FROM public.sports_ath_rounds r JOIN public.sports_ath_people p ON p.session_id=r.session_id
   WHERE r.event_id=p_event AND p.entry_id=p_entry AND r.state='finished'
     AND p.attendance='present' AND p.received_at IS NOT NULL AND p.result_status IS NOT NULL
     AND p.result_status<>'DNS' AND jsonb_array_length(p.roster)=CASE WHEN r.kind='relay' THEN 4 ELSE 1 END
     AND EXISTS(SELECT 1 FROM jsonb_array_elements(p.roster) a WHERE a->>'id'=p_athlete::text)
     AND (p_kind='participation' OR (p_kind='award' AND r.phase='final' AND p.result_status='OK'))
 );
$$;

create or replace function public.sports_cert_issue_internal(p_event uuid,p_kind text)
returns integer language plpgsql security definer set search_path='' as $$
declare v_event public.sports_events%rowtype; v_count int:=0;
begin
 select * into strict v_event from public.sports_events where id=p_event;
 if p_kind='award' and not exists(select 1 from public.sports_certificate_results r where r.event_id=p_event and r.status='published') then
   raise exception 'ยังไม่เผยแพร่ผลอย่างเป็นทางการ'; end if;
 if p_kind='participation' and not exists(select 1 from public.sports_certificate_event_settings s
   where s.event_id=p_event and s.participation_released) then raise exception 'ยังไม่เปิดเกียรติบัตรเข้าร่วม'; end if;
 if p_kind not in ('award','participation') then raise exception 'ประเภทเกียรติบัตรไม่ถูกต้อง'; end if;
 -- Athletes: stable roster-position identity; snapshots cannot be overwritten.
 with eligible as (
  select en.id entry_id,en.school_id,s.name school_name,
   a.full_name recipient_name,
   'athlete:'||coalesce(a.roster_position::text,
     row_number() over(partition by en.id order by a.roster_position nulls last,a.full_name)::text) recipient_key,
   p.rank award_rank
  from public.sports_entries en
  join public.sports_schools s on s.id=en.school_id
  join public.sports_athletes a on a.entry_id=en.id
  left join public.sports_certificate_placements p on p.entry_id=en.id and p.event_id=p_event
  where en.event_id=p_event and en.competition_id=v_event.competition_id and (en.status='approved' OR ((public.sports_ath_individual_v1(p_event) OR public.sports_ath_relay_v1(p_event)) AND en.status='submitted'))
    and (p_kind='participation' or p.rank is not null)
    and public.sports_ath_certificate_athlete_v1(p_event,en.id,a.id,p_kind)
 )
 insert into public.sports_certificates_issued(competition_id,event_id,entry_id,school_id,
  recipient_type,recipient_key,recipient_name,school_name,event_name,competition_name,certificate_title,
  award_rank,certificate_kind,signer_name,signer_position)
 select v_event.competition_id,p_event,a.entry_id,a.school_id,'athlete',a.recipient_key,
  a.recipient_name,a.school_name,v_event.sport_name,c.name,coalesce(cfg.title,'เกียรติบัตร'),
  case when p_kind='award' then a.award_rank else null end,p_kind,
  coalesce(cfg.signer_name,''),coalesce(cfg.signer_position,'')
 from eligible a join public.sports_competitions c on c.id=v_event.competition_id
 left join public.sports_certificate_settings cfg on cfg.competition_id=v_event.competition_id
 on conflict(event_id,entry_id,recipient_type,recipient_key,certificate_kind) do nothing;
 get diagnostics v_count = row_count;
 -- Coaching staff of ALL registered/received teams also receive participation
 -- certificates; award-winning teams' staff additionally receive ranked ones.
 -- Deduplicate participation coaches across multiple individual entries from
 -- the same school and event (e.g. a track coach with ten athletes).
 with ranked as (
  select en.id entry_id,en.school_id,s.name school_name,p.rank award_rank,
    coalesce(nullif(st.coaches,'[]'::jsonb),
      case when nullif(btrim(coalesce(en.coach_name,'')),'') is not null
        then jsonb_build_array(jsonb_build_object('name',en.coach_name)) else '[]'::jsonb end) staff
  from public.sports_entries en
  join public.sports_schools s on s.id=en.school_id
  left join public.sports_certificate_placements p on p.entry_id=en.id and p.event_id=p_event
  left join public.sports_roster_staff st on st.entry_id=en.id
  where en.event_id=p_event and en.competition_id=v_event.competition_id and (en.status='approved' OR ((public.sports_ath_individual_v1(p_event) OR public.sports_ath_relay_v1(p_event)) AND en.status='submitted'))
    and (p_kind='participation' or p.rank is not null)
 ),expanded as (
  select en.*,staff.pos,btrim(coalesce(staff.person->>'name','')) coach_name,
    row_number() over(partition by en.school_id,lower(btrim(coalesce(staff.person->>'name','')))
                     order by en.entry_id,staff.pos) coach_repeat
  from ranked en cross join lateral jsonb_array_elements(en.staff) with ordinality staff(person,pos)
 )
 insert into public.sports_certificates_issued(competition_id,event_id,entry_id,school_id,
   recipient_type,recipient_key,recipient_name,school_name,event_name,competition_name,certificate_title,
   award_rank,certificate_kind,signer_name,signer_position)
 select v_event.competition_id,p_event,en.entry_id,en.school_id,'coach',
   'coach:'||en.pos::text,en.coach_name,en.school_name,v_event.sport_name,c.name,
   coalesce(cfg.title,'เกียรติบัตร'),case when p_kind='award' then en.award_rank else null end,p_kind,
   coalesce(cfg.signer_name,''),coalesce(cfg.signer_position,'')
 from expanded en join public.sports_competitions c on c.id=v_event.competition_id
 left join public.sports_certificate_settings cfg on cfg.competition_id=v_event.competition_id
 where en.coach_name<>'' and (p_kind='award' or en.coach_repeat=1)
 on conflict(event_id,entry_id,recipient_type,recipient_key,certificate_kind) do nothing;
 return v_count;
end; $$;

create or replace function public.sports_cert_submit(p_event uuid,p_awards jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_event public.sports_events%rowtype;
 v_expected int;
 v_num int;
 v_status text;
 v_box jsonb;
begin
 if not public.sports_cert_can_record(p_event) then
   raise exception 'ไม่มีสิทธิ์ประกาศผลรายการนี้' using errcode='42501';
 end if;
 select * into strict v_event from public.sports_events where id=p_event for share;
 if public.sports_ath_managed(p_event) then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
   v_box:=public.sports_ath_awards(p_event);
   if v_box->>'status'<>'ready' or p_awards is null or not (p_awards @> (v_box->'placements') and (v_box->'placements') @> p_awards) then raise exception 'อันดับกรีฑาต้องตรงกับผลรอบชิงที่ยืนยันแล้ว';end if;
 end if;
 if public.sports_is_boxing(p_event) then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
   v_box:=public.sports_boxing_awards(p_event);
   if v_box->>'status'<>'ready' then raise exception 'ยังไม่พร้อมประกาศผลมวยหรือกติการางวัลยังไม่ได้รับการยืนยัน';end if;
   v_expected:=jsonb_array_length(v_box->'placements');
   if p_awards is null or jsonb_typeof(p_awards)<>'array' or jsonb_array_length(p_awards)<>v_expected or not (p_awards @> (v_box->'placements') and (v_box->'placements') @> p_awards) then raise exception 'อันดับมวยต้องตรงกับผลที่ยืนยัน';end if;
 else
 v_expected:=case when (v_event.event_type='athletics' or (public.sports_is_basketball(v_event.id) and v_event.event_code<>'GS3-BB-UM')) then 3 else 4 end;
 if p_awards is null or jsonb_typeof(p_awards)<>'array' or jsonb_array_length(p_awards)<>v_expected then
   raise exception 'จำนวนอันดับไม่ครบตามประเภทการแข่งขัน';
 end if;
 if exists(
   select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid)
   where x.rank is null or x.slot is null or x.entry_id is null
      or x.rank not between 1 and 3 or x.slot not between 1 and 2
      or (x.rank<>3 and x.slot<>1)
      or ((v_event.event_type='athletics' or (public.sports_is_basketball(v_event.id) and v_event.event_code<>'GS3-BB-UM')) and x.slot<>1)
 ) then raise exception 'ข้อมูลอันดับไม่ถูกต้อง'; end if;
 if (select count(distinct (x.rank,x.slot)) from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid)) <> v_expected
   or (select count(distinct x.entry_id) from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid)) <> v_expected
   or not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=1 and slot=1)
   or not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=2 and slot=1)
   or not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=3 and slot=1)
   or (v_expected=4 and not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=3 and slot=2))
 then raise exception 'อันดับซ้ำหรือผู้ได้รับรางวัลซ้ำ กรุณาตรวจสอบ'; end if;

 end if;

 -- Registration is considered received when the school submits it. The existing
 -- auto-receive trigger normalizes new sports_entries to status='approved'.
 select count(*) into v_num from public.sports_entries en
 where en.event_id=p_event and en.competition_id=v_event.competition_id
   and (en.status='approved' OR ((public.sports_ath_individual_v1(p_event) OR public.sports_ath_relay_v1(p_event)) AND en.status='submitted'))
   and en.id in (select x.entry_id from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid));
 if v_num<>v_expected then
   raise exception 'ต้องเลือกใบสมัครที่โรงเรียนส่งข้อมูลแล้วจากรายการนี้เท่านั้น';
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 if public.sports_is_volleyball(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and volleyball_reviewed)<>public.sports_volleyball_expected(p_event) then raise exception 'วอลเลย์บอลยังแข่งขันไม่ครบหรือโปรแกรมยังไม่ได้ยืนยัน'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงวอลเลย์บอล'; end if;
 end if;
 if public.sports_is_petanque(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and not petanque_bye and status='completed' and petanque_reviewed)<>public.sports_petanque_expected(p_event) then raise exception 'เปตองยังแข่งขันไม่ครบ'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงเปตอง'; end if;
 end if;
 if public.sports_is_tabletennis(p_event) then
  if (select count(distinct en.school_id) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id)<>4 then raise exception 'อันดับเทเบิลเทนนิสต้องเป็นผู้เข้าแข่งขัน 4 รายที่แตกต่างกันตามสาย'; end if;
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and tt_reviewed)<>public.sports_tt_expected(p_event) then raise exception 'เทเบิลเทนนิสยังแข่งขันไม่ครบ'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงเทเบิลเทนนิส'; end if;
 end if;
 if public.sports_is_takraw(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and takraw_reviewed)<>public.sports_takraw_expected(p_event) then raise exception 'เซปักตะกร้อยังแข่งขันไม่ครบหรือโปรแกรมยังไม่ได้ยืนยัน'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงเซปักตะกร้อ'; end if;
 end if;
 if public.sports_is_basketball(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and basketball_reviewed)<>(case v_event.event_code when 'GS3-BB-15M' then 7 when 'GS3-BB-UM' then 25 else 11 end) then raise exception 'บาสเกตบอลยังแข่งขันไม่ครบหรือโปรแกรมยังไม่ได้ยืนยัน'; end if;
  if not exists(select 1 from public.sports_football_matches m join jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) on x.rank=1 join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where m.event_id=p_event and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or not exists(select 1 from public.sports_football_matches m join jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) on x.rank=2 join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where m.event_id=p_event and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) then raise exception 'อันดับ 1–2 ไม่ตรงกับผลรอบชิง'; end if;
  if v_event.event_code='GS3-BB-UM' and (select count(*) from public.sports_football_matches m join jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) on x.rank=3 join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where m.event_id=p_event and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end)<>2 then raise exception 'อันดับ 3 ร่วมต้องตรงกับผู้แพ้รอบรอง'; end if;
  if v_event.event_code<>'GS3-BB-UM' and exists(
    with points as (select t.school_name,2*(select count(*) from public.sports_football_matches m where m.event_id=p_event and m.stage='group' and m.status='completed' and t.school_name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) points from public.sports_football_group_teams t where t.event_id=p_event),
    picked as (select x.rank,sc.name from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id)
    select 1 from points other where other.school_name not in(select name from picked where rank in (1,2)) and other.points>coalesce((select points.points from points join picked on picked.name=points.school_name and picked.rank=3),-1)
  ) then raise exception 'อันดับ 3 ต้องมาจากทีมที่มีคะแนนสะสมสูงสุดในทีมที่ไม่ได้ชิงอันดับ 1–2'; end if;
 end if;
 select status into v_status from public.sports_certificate_results where event_id=p_event for update;
 if v_status='published' then
   raise exception 'รายการนี้ประกาศผลแล้ว หากต้องแก้ไขให้ใช้กระบวนการยกเลิก/ออกเกียรติบัตรฉบับใหม่';
 end if;
 if v_status is not null and v_status not in ('submitted','rejected','approved') then
   raise exception 'ไม่สามารถประกาศผลจากสถานะปัจจุบันได้';
 end if;

 -- Publish immediately in the same transaction as the placements.
 insert into public.sports_certificate_results(
   event_id,competition_id,status,rejection_reason,submitted_by,submitted_at,
   approved_by,approved_at,published_at,updated_at
 ) values(p_event,v_event.competition_id,'published','',auth.uid(),now(),null,null,now(),now())
 on conflict(event_id) do update set
   status='published',rejection_reason='',submitted_by=auth.uid(),submitted_at=now(),
   approved_by=null,approved_at=null,published_at=now(),updated_at=now();

 delete from public.sports_certificate_placements where event_id=p_event;
 insert into public.sports_certificate_placements(event_id,competition_id,entry_id,rank,slot)
 select p_event,v_event.competition_id,x.entry_id,x.rank,x.slot
 from jsonb_to_recordset(p_awards) x(rank smallint,slot smallint,entry_id uuid);

 -- Sync the central individual/athletics results shown on the public results page.
 -- Clear only the previous rank, retaining any previously recorded performance data.
 update public.sports_event_results set rank=null where event_id=p_event;
 insert into public.sports_event_results(event_id,entry_id,school_id,entry_name,rank,recorded_at)
 select p_event,en.id,en.school_id,en.entry_name,p.rank,now()
 from public.sports_certificate_placements p
 join public.sports_entries en on en.id=p.entry_id
 where p.event_id=p_event
 on conflict(event_id,entry_id) do update set
   school_id=excluded.school_id,
   entry_name=excluded.entry_name,
   rank=excluded.rank,
   recorded_at=now();

 if public.sports_ath_managed(p_event) then
  insert into public.sports_event_results(event_id,entry_id,school_id,entry_name,rank,performance_value,performance_unit,result_text,recorded_at)
  select p_event,en.id,en.school_id,case when r.kind<>'relay' then p.roster->0->>'name' else en.entry_name end,pl.rank,p.mark,case when r.kind='field' then 'เมตร' else 'วินาที' end,p.result_status,now()
  from public.sports_ath_rounds r join public.sports_ath_people p on p.session_id=r.session_id join public.sports_entries en on en.id=p.entry_id left join public.sports_certificate_placements pl on pl.event_id=p_event and pl.entry_id=p.entry_id where r.event_id=p_event and r.phase='final' and r.state='finished'
  on conflict(event_id,entry_id) do update set entry_name=excluded.entry_name,rank=excluded.rank,performance_value=excluded.performance_value,performance_unit=excluded.performance_unit,result_text=excluded.result_text,recorded_at=excluded.recorded_at;
 end if;
 -- Replace the medal rows for this event from the committee's submitted placements.
 delete from public.sports_medals where event_id=p_event;
 insert into public.sports_medals(competition_id,event_id,school_id,medal_type)
 select v_event.competition_id,p_event,en.school_id,
   case p.rank when 1 then 'gold' when 2 then 'silver' else 'bronze' end
 from public.sports_certificate_placements p
 join public.sports_entries en on en.id=p.entry_id
 where p.event_id=p_event
 on conflict do nothing;

 -- Awards become available to each school's certificate-print page immediately.
 perform public.sports_cert_issue_internal(p_event,'award');
 if not coalesce((public.sports_award_receipt(p_event)->>'consistent')::boolean,false) then
   raise exception 'ผลอันดับ เหรียญ หรือเกียรติบัตรไม่ครบ ระบบยกเลิกการบันทึกทั้งหมด กรุณาตรวจใบสมัครและติดต่อผู้ดูแล';
 end if;
 return jsonb_build_object('status','published','count',v_expected,'published_at',now());
end; $$;

create or replace function public.sports_cert_event_entries(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
 if not public.sports_award_can_inspect(p_event) then raise exception 'ไม่มีสิทธิ์ดูรายชื่อทีมเพื่อส่งผล' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',en.id,'school_name',s.name,
   'entry_name',coalesce((SELECT p.roster->0->>'name' FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id WHERE r.event_id=p_event AND r.phase='final' AND r.kind<>'relay' AND p.entry_id=en.id AND r.state='finished' LIMIT 1),en.entry_name),'athlete_count',(
     select count(*) from public.sports_athletes a where a.entry_id=en.id
   )) order by s.name,en.entry_name),'[]'::jsonb) into v_result
 from public.sports_entries en join public.sports_schools s on s.id=en.school_id
 where en.event_id=p_event and (en.status='approved' OR ((public.sports_ath_individual_v1(p_event) OR public.sports_ath_relay_v1(p_event)) AND en.status='submitted'));
 return v_result;
end; $$;

-- Legacy full-replacement endpoints must not delete and recreate relay members.
DO $legacy$
DECLARE src text; sig text; marker text; branch text;
BEGIN
 FOR sig,marker,branch IN SELECT * FROM (VALUES
  ('public.sports_school_edit_roster_v1(uuid,uuid,uuid,text,text,text,jsonb,jsonb)',
   'perform public.sports_school_entry_guard_v1(p_entry,p_event,p_school,''edit'');',
   ' IF public.sports_ath_relay_v1(p_event) THEN RAISE EXCEPTION ''ใช้เมนูเพิ่มตัวสำรองหรือแก้ไขครูวิ่งผลัดโดยเฉพาะ''; END IF;'),
  ('public.sports_admin_update_registration(uuid,text,jsonb,jsonb,text,timestamptz)',
   'if v_entry.status=''withdrawn'' then',
   ' IF public.sports_ath_relay_v1(v_entry.event_id) THEN RAISE EXCEPTION ''ใช้เมนูเพิ่มตัวสำรองหรือแก้ไขครูวิ่งผลัดโดยเฉพาะ''; END IF;')
 ) v(signature,needle,added) LOOP
  IF to_regprocedure(sig) IS NULL THEN RAISE EXCEPTION 'STOP: missing %',sig; END IF;
  SELECT pg_get_functiondef(to_regprocedure(sig)) INTO src;
  IF strpos(src,branch)=0 THEN
   IF length(src)-length(replace(src,marker,''))<>length(marker) THEN RAISE EXCEPTION 'STOP: unexpected edit RPC %',sig; END IF;
   EXECUTE replace(src,marker,branch||chr(10)||marker);
  END IF;
 END LOOP;
END $legacy$;
-- Retain existing move validation but allow a complete 4–6 person relay roster.
DO $move$
DECLARE src text; marker text:='player_count<>required_count'; replacement text:='(CASE WHEN dst_relay THEN player_count NOT BETWEEN 4 AND 6 ELSE player_count<>required_count END)';
BEGIN
 SELECT pg_get_functiondef('public.sports_admin_move_athletics_entry(uuid,uuid,uuid,timestamptz,text,boolean)'::regprocedure) INTO src;
 IF strpos(src,replacement)=0 THEN
  IF length(src)-length(replace(src,marker,''))<>length(marker) OR strpos(src,'dst_relay')=0 THEN RAISE EXCEPTION 'STOP: unexpected athletics move RPC'; END IF;
  src:=replace(src,marker,replacement);
 END IF;
 IF strpos(src,'relay_move_school_guard_v16')=0 THEN
  marker:='-- Preserve the entry ID and all linked athletes, coaches, and photo paths.';
  IF length(src)-length(replace(src,marker,''))<>length(marker) THEN RAISE EXCEPTION 'STOP: unexpected move write section'; END IF;
  src:=replace(src,marker,$guard$-- relay_move_school_guard_v16
  IF dst_relay AND EXISTS(SELECT 1 FROM public.sports_entries other WHERE other.event_id=dst.id AND other.school_id=en.school_id AND other.id<>en.id AND other.status<>'withdrawn') THEN RAISE EXCEPTION 'โรงเรียนมีทีมวิ่งผลัดรายการปลายทางแล้ว'; END IF;
  $guard$||marker);
 END IF;
 EXECUTE src;
END $move$;
-- Append only: retain the original 4–5 athlete rows and entry ID; no rewriting.
CREATE OR REPLACE FUNCTION public.sports_ath_relay_append_v1(p_entry uuid,p_expected_count integer,p_players jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE en public.sports_entries%ROWTYPE; ev public.sports_events%ROWTYPE; n int; a jsonb; nm text; cd text; norm text; aid uuid; pid uuid; matches int; regname text; pos int; raw jsonb;
BEGIN
 SELECT * INTO STRICT en FROM public.sports_entries WHERE id=p_entry;
 SELECT * INTO STRICT ev FROM public.sports_events WHERE id=en.event_id FOR SHARE;
 IF auth.uid() IS NULL OR NOT (public.sports_stage3_admin(en.competition_id) IS TRUE OR EXISTS(SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active AND r.role='school_manager' AND r.school_id=en.school_id AND (r.competition_id IS NULL OR r.competition_id=en.competition_id))) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์เพิ่มสมาชิกทีมนี้' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(en.school_id::text),73576);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(en.event_id::text),94723);
 SELECT * INTO STRICT en FROM public.sports_entries WHERE id=p_entry FOR UPDATE;
 IF NOT (public.sports_stage3_admin(en.competition_id) IS TRUE OR EXISTS(SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active AND r.role='school_manager' AND r.school_id=en.school_id AND (r.competition_id IS NULL OR r.competition_id=en.competition_id))) THEN RAISE EXCEPTION 'สิทธิ์หรือโรงเรียนเปลี่ยน กรุณาโหลดใหม่'; END IF;
 IF en.event_id<>ev.id OR en.competition_id<>ev.competition_id OR en.status NOT IN ('approved','submitted') OR NOT public.sports_ath_relay_v1(ev.id) OR ev.event_type<>'athletics' OR ev.event_code NOT LIKE 'GS3-AT-%' OR NOT EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.id=en.competition_id AND c.slug='phayao-secondary-group-sports-2569') THEN RAISE EXCEPTION 'ไม่ใช่ใบสมัครวิ่งผลัดที่เพิ่มสำรองได้'; END IF;
 IF ev.status NOT IN ('registration','scheduled','closed') OR (ev.status<>'registration' AND NOT (public.sports_stage3_admin(en.competition_id) IS TRUE OR public.sports_school_late_reg_allowed_v1(ev.id,en.school_id))) THEN RAISE EXCEPTION 'ปิดรับสมัคร'; END IF;
 IF public.sports_award_is_published(ev.id) OR EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.entry_id=p_entry AND i.revoked_at IS NULL) OR EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=ev.id AND r.state<>'waiting') OR EXISTS(SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id WHERE r.event_id=ev.id AND (p.heat IS NOT NULL OR p.lane IS NOT NULL OR p.attendance<>'pending' OR p.checked_at IS NOT NULL OR p.received_at IS NOT NULL OR p.result_status IS NOT NULL)) THEN RAISE EXCEPTION 'มีแผนการแข่งขันหรือเริ่มรายงานตัวแล้ว เพิ่มสำรองไม่ได้'; END IF;
 raw:=public.sports_ath_roster(p_entry); n:=jsonb_array_length(raw);
 IF n IS DISTINCT FROM p_expected_count OR jsonb_array_length(public.sports_ath_relay_primary_v1(raw))<>4 THEN RAISE EXCEPTION 'ทะเบียนเดิมเปลี่ยน กรุณาค้นหาใหม่'; END IF;
 IF jsonb_typeof(p_players) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ข้อมูลไม่ถูกต้อง'; END IF;
 IF jsonb_array_length(p_players) NOT BETWEEN 1 AND 2 OR n+jsonb_array_length(p_players)>6 THEN RAISE EXCEPTION 'เพิ่มสำรองได้รวมไม่เกิน 2 คน'; END IF;
 pos:=n;
 FOR a IN SELECT value FROM jsonb_array_elements(p_players) LOOP
  nm:=btrim(coalesce(a->>'full_name','')); cd:=nullif(btrim(a->>'student_code'),''); norm:=regexp_replace(nm,'[[:space:]]+','','g');
  IF nm !~ '^(เด็กชาย|เด็กหญิง|นาย|นางสาว)' OR length(btrim(regexp_replace(nm,'^(เด็กชาย|เด็กหญิง|นาย|นางสาว)','','g'))) NOT BETWEEN 3 AND 160 OR length(coalesce(cd,''))>40 OR (ev.gender_rule IN ('ชาย','หญิง') AND ev.gender_rule<>CASE WHEN nm ~ '^(เด็กหญิง|นางสาว)' THEN 'หญิง' ELSE 'ชาย' END) THEN RAISE EXCEPTION 'ตรวจชื่อ รหัส และเพศนักกีฬา'; END IF;
  IF EXISTS(SELECT 1 FROM public.sports_athletes sa WHERE sa.entry_id=p_entry AND (regexp_replace(btrim(sa.full_name),'[[:space:]]+','','g')=norm OR (cd IS NOT NULL AND sa.student_code=cd))) THEN RAISE EXCEPTION 'สมาชิกทีมซ้ำ'; END IF;
  IF EXISTS(SELECT 1 FROM public.sports_athletes sa JOIN public.sports_entries e ON e.id=sa.entry_id JOIN public.sports_events se ON se.id=e.event_id WHERE e.competition_id=en.competition_id AND e.school_id=en.school_id AND e.status<>'withdrawn' AND se.event_type='athletics' AND ((cd IS NOT NULL AND sa.student_code=cd AND regexp_replace(btrim(sa.full_name),'[[:space:]]+','','g')<>norm) OR (regexp_replace(btrim(sa.full_name),'[[:space:]]+','','g')=norm AND nullif(btrim(sa.student_code),'') IS DISTINCT FROM cd))) THEN RAISE EXCEPTION 'ชื่อ/รหัสไม่ตรงทะเบียนเดิม'; END IF;
  SELECT count(*),min(r.id::text)::uuid INTO matches,pid FROM public.sports_ath_person_registry_v1 r WHERE r.competition_id=en.competition_id AND r.school_id=en.school_id AND ((cd IS NOT NULL AND r.student_code=cd) OR (cd IS NULL AND r.student_code IS NULL AND regexp_replace(r.full_name,'[[:space:]]+','','g')=norm));
  IF matches>1 OR EXISTS(SELECT 1 FROM public.sports_ath_person_registry_v1 r WHERE r.id=pid AND regexp_replace(r.full_name,'[[:space:]]+','','g')<>norm) THEN RAISE EXCEPTION 'ทะเบียนบุคคลไม่สอดคล้อง'; END IF;
  IF pid IS NULL THEN INSERT INTO public.sports_ath_person_registry_v1(competition_id,school_id,student_code,full_name) VALUES(en.competition_id,en.school_id,cd,nm) RETURNING id INTO pid; END IF;
  pos:=pos+1;
  INSERT INTO public.sports_athletes(entry_id,full_name,student_code,roster_position) VALUES(p_entry,nm,cd,pos) RETURNING id INTO aid;
  INSERT INTO public.sports_ath_person_roster_links_v1(athlete_id,person_id) VALUES(aid,pid);
 END LOOP;
 UPDATE public.sports_entries SET updated_at=clock_timestamp() WHERE id=p_entry;
 INSERT INTO public.sports_ath_audit(session_id,actor,action,detail) VALUES(NULL,auth.uid(),'relay_append_reserves',jsonb_build_object('entry_id',p_entry,'before_count',n,'after_count',pos));
 RETURN pos;
END $$;
REVOKE ALL ON FUNCTION public.sports_ath_relay_append_v1(uuid,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_relay_append_v1(uuid,integer,jsonb) TO authenticated;
DO $smoke$
DECLARE sample jsonb; n int;
BEGIN
 FOR n IN 3..7 LOOP
  SELECT jsonb_agg(jsonb_build_object('id','synthetic-'||i,'position',i) ORDER BY i) INTO sample FROM generate_series(1,n) i;
  IF jsonb_array_length(public.sports_ath_relay_primary_v1(sample)) <> (CASE WHEN n BETWEEN 4 AND 6 THEN 4 ELSE 0 END) THEN RAISE EXCEPTION 'STOP: relay roster smoke test failed (%)',n; END IF;
 END LOOP;
END $smoke$;
NOTIFY pgrst,'reload schema';
COMMIT;
