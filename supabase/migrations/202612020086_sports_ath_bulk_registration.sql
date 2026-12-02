-- v33.57.14. New, school-scoped catalog + transactional Excel import.
-- Does not replace existing RPCs, mutate quotas, or update existing applications.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $verify$
BEGIN
 IF to_regprocedure('public.sports_register_roster(uuid,uuid,uuid,text,text,text,jsonb,jsonb)') IS NULL
 OR to_regprocedure('public.sports_school_late_reg_allowed_v1(uuid,uuid)') IS NULL
 OR to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL
 OR to_regprocedure('public.sports_award_is_published(uuid)') IS NULL
 OR to_regclass('public.sports_ath_rounds') IS NULL
 OR to_regclass('public.sports_ath_people') IS NULL
 OR to_regclass('public.sports_ath_person_registry_v1') IS NULL
 OR to_regclass('public.sports_ath_person_roster_links_v1') IS NULL
 OR to_regclass('public.sports_roster_staff') IS NULL
 OR to_regclass('public.sports_ath_audit') IS NULL THEN
  RAISE EXCEPTION 'STOP: prerequisites SQL 074/079/080 and athletics tables missing';
 END IF;
END $verify$;
CREATE OR REPLACE FUNCTION public.sports_ath_bulk_catalog_v1() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE c uuid; adm boolean; schools jsonb; events jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 adm:=public.sports_stage3_admin(c) IS TRUE;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) ORDER BY s.name),'[]'::jsonb) INTO schools
 FROM public.sports_schools s WHERE adm OR EXISTS(SELECT 1 FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.is_active AND r.role='school_manager' AND r.school_id=s.id AND (r.competition_id IS NULL OR r.competition_id=c));
 IF jsonb_array_length(schools)=0 THEN RAISE EXCEPTION 'บัญชีนี้ไม่มีสิทธิ์ลงทะเบียนโรงเรียน' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'code',e.event_code,'name',e.sport_name,'kind',q.kind,'gender',e.gender_rule,'max',e.max_athletes_per_entry) ORDER BY e.event_code),'[]'::jsonb) INTO events
 FROM public.sports_events e JOIN LATERAL (SELECT min(r.kind) AS kind FROM public.sports_ath_rounds r JOIN public.sports_schedule_sessions s ON s.id=r.session_id AND s.event_id=r.event_id AND s.competition_id=c WHERE r.event_id=e.id HAVING count(DISTINCT r.kind)=1) q ON true
 WHERE e.competition_id=c AND e.event_type='athletics' AND e.event_code LIKE 'GS3-AT-%';
 RETURN jsonb_build_object('schools',schools,'events',events);
END $fn$;
REVOKE ALL ON FUNCTION public.sports_ath_bulk_catalog_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_bulk_catalog_v1() TO authenticated;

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
   IF (v_kind='relay' AND n<>4) OR (v_kind<>'relay' AND n NOT BETWEEN 1 AND 2) OR (ev.max_athletes_per_entry IS NOT NULL AND n>ev.max_athletes_per_entry) THEN RAISE EXCEPTION 'จำนวนสมาชิกไม่ตรงโควตา (บุคคล 1–2 / ผลัด 4)'; END IF;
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
REVOKE ALL ON FUNCTION public.sports_ath_bulk_register_v1(uuid,jsonb,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_bulk_register_v1(uuid,jsonb,boolean,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
