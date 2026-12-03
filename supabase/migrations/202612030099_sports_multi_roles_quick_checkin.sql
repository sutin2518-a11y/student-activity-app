-- v33.59.3e: atomic batch wrappers only; no data changes on installation.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.sports_officials_center_assign_v2(uuid[],text,text,text,boolean)') IS NULL
 OR to_regprocedure('public.sports_ath_action(uuid,text,jsonb,timestamptz)') IS NULL
 OR to_regprocedure('public.sports_ath_session_roster_v1(uuid,uuid)') IS NULL
 OR to_regprocedure('public.sports_ath_relay_v1(uuid)') IS NULL THEN
  RAISE EXCEPTION 'STOP: missing SQL 088 / 094 prerequisites';
 END IF;
END $$;

-- One request, all selected duties, all-or-nothing. Existing assignment routines
-- retain validation, auditing, additive duty semantics and global-role guards.
CREATE OR REPLACE FUNCTION public.sports_officials_center_multi_v1(p_events uuid[],p_email text,p_roles text[],p_active boolean)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid; ath uuid[]; v uuid; n int:=0; duty text; has_events boolean;
BEGIN
 SELECT id INTO c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF c IS NULL OR auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมินเท่านั้น' USING ERRCODE='42501'; END IF;
 IF p_active IS NULL OR p_roles IS NULL OR cardinality(p_roles) NOT BETWEEN 1 AND 6 OR array_position(p_roles,NULL::text) IS NOT NULL OR NOT(p_roles <@ ARRAY['results','call','field','certificate','esports','print']::text[]) OR cardinality(p_roles)<>(SELECT count(DISTINCT x) FROM unnest(p_roles) x) THEN RAISE EXCEPTION 'เลือกหน้าที่ให้ถูกต้อง'; END IF;
 has_events:=p_roles && ARRAY['results','call','field','certificate']::text[];
 IF has_events AND (p_events IS NULL OR cardinality(p_events) NOT BETWEEN 1 AND 500 OR array_position(p_events,NULL::uuid) IS NOT NULL) THEN RAISE EXCEPTION 'เลือกรายการ 1–500 รายการ'; END IF;
 IF NOT has_events AND coalesce(cardinality(p_events),0)<>0 THEN RAISE EXCEPTION 'สิทธิ์ส่วนกลางไม่ต้องเลือกรายการ'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(p_events) x(id) WHERE NOT EXISTS(SELECT 1 FROM public.sports_events e WHERE e.id=x.id AND e.competition_id=c)) THEN RAISE EXCEPTION 'พบรายการนอกการแข่งขัน'; END IF;
 SELECT array_agg(DISTINCT e.id ORDER BY e.id) INTO ath FROM public.sports_events e WHERE e.id=ANY(p_events) AND e.competition_id=c AND (e.event_type='athletics' OR e.event_code LIKE 'GS3-AT-%');
 IF p_roles && ARRAY['call','field']::text[] AND coalesce(cardinality(ath),0)=0 THEN RAISE EXCEPTION 'เลือกอย่างน้อยหนึ่งรายการกรีฑา'; END IF;
 IF p_roles && ARRAY['call','field']::text[] AND NOT(p_roles && ARRAY['results','certificate']::text[]) AND coalesce(cardinality(ath),0)<>(SELECT count(DISTINCT x) FROM unnest(p_events) x) THEN RAISE EXCEPTION 'หน้าที่รายงานตัว/สนามใช้เฉพาะกรีฑา'; END IF;
 -- Acquire athletics locks in deterministic order before any assignment writes.
 IF coalesce(cardinality(ath),0)>0 THEN FOREACH v IN ARRAY ath LOOP PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v::text),94723); END LOOP; END IF;
 duty:=CASE WHEN ARRAY['call','field']::text[] <@ p_roles THEN 'both' WHEN 'call'=ANY(p_roles) THEN 'call' WHEN 'field'=ANY(p_roles) THEN 'field' ELSE NULL END;
 IF 'results'=ANY(p_roles) THEN n:=n+public.sports_officials_center_assign_v2(p_events,p_email,'results',NULL,p_active); END IF;
 IF duty IS NOT NULL THEN n:=n+public.sports_officials_center_assign_v2(ath,p_email,'athletics',duty,p_active); END IF;
 IF 'certificate'=ANY(p_roles) THEN n:=n+public.sports_officials_center_assign_v2(p_events,p_email,'certificate',NULL,p_active); END IF;
 IF 'esports'=ANY(p_roles) THEN n:=n+public.sports_officials_center_assign_v2(ARRAY[]::uuid[],p_email,'esports',NULL,p_active); END IF;
 IF 'print'=ANY(p_roles) THEN n:=n+public.sports_officials_center_assign_v2(ARRAY[]::uuid[],p_email,'print',NULL,p_active); END IF;
 RETURN n;
END $$;

-- Fast call room: delegate every single change and final close to the current
-- audited athletics action. No direct modification of roster, lane, result or award.
CREATE OR REPLACE FUNCTION public.sports_ath_checkin_batch_v1(p_session uuid,p_rows jsonb,p_close boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.sports_ath_rounds%rowtype; p public.sports_ath_people%rowtype; item jsonb; payload jsonb; ids jsonb; st text; reason text; n int:=0; differs boolean;
BEGIN
 IF auth.uid() IS NULL OR p_close IS NULL OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'คำขอไม่ถูกต้อง'; END IF;
 IF jsonb_array_length(p_rows)>500 OR (jsonb_array_length(p_rows)=0 AND NOT p_close) THEN RAISE EXCEPTION 'เลือกรายชื่อ 1–500 รายการ'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) j WHERE jsonb_typeof(j) IS DISTINCT FROM 'object' OR j->>'id' IS NULL OR j->>'expected' IS NULL OR coalesce(j->>'status','') NOT IN ('present','absent') OR jsonb_typeof(j->'verified') IS DISTINCT FROM 'array') OR (SELECT count(DISTINCT j->>'id') FROM jsonb_array_elements(p_rows) j)<>jsonb_array_length(p_rows) THEN RAISE EXCEPTION 'รายการซ้ำหรือข้อมูลไม่ครบ'; END IF;
 SELECT ar.* INTO STRICT r FROM public.sports_ath_rounds ar JOIN public.sports_schedule_sessions s ON s.id=ar.session_id AND s.event_id=ar.event_id JOIN public.sports_competitions c ON c.id=s.competition_id WHERE ar.session_id=p_session AND c.slug='phayao-secondary-group-sports-2569';
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(r.event_id::text),94723);
 SELECT * INTO STRICT r FROM public.sports_ath_rounds WHERE session_id=p_session FOR UPDATE;
 IF r.state<>'open' OR public.sports_ath_access(r.event_id,'call') IS DISTINCT FROM true OR public.sports_award_is_published(r.event_id) IS DISTINCT FROM false THEN RAISE EXCEPTION 'ไม่มีสิทธิ์หรือรอบไม่พร้อมรับรายงานตัว' USING ERRCODE='42501'; END IF;
 FOR item IN SELECT j FROM jsonb_array_elements(p_rows) j ORDER BY j->>'id' LOOP
  SELECT * INTO STRICT p FROM public.sports_ath_people WHERE session_id=p_session AND id=(item->>'id')::uuid FOR UPDATE;
  IF p.changed_at IS DISTINCT FROM (item->>'expected')::timestamptz OR p.attendance<>'pending' THEN RAISE EXCEPTION 'ข้อมูลรายงานตัวเปลี่ยนแล้ว กรุณาโหลดใหม่'; END IF;
  st:=item->>'status'; ids:=item->'verified'; reason:=btrim(coalesce(item->>'reason',''));
  IF st='absent' AND (NOT p_close OR jsonb_array_length(ids)<>0 OR p.heat IS NULL OR p.lane IS NULL OR p.heat<1 OR p.lane<1) THEN RAISE EXCEPTION 'ระบุไม่มาแบบกลุ่มได้เฉพาะเมื่อยืนยันปิดรอบและมีแผนแล้ว; กรณีไม่มีแผนให้ตรวจรายบุคคล'; END IF;
  payload:=jsonb_build_object('id',p.id,'status',st,'heat',p.heat,'lane',p.lane,'verified',ids);
  IF st='present' THEN
   IF jsonb_array_length(ids)<>(CASE WHEN r.kind='relay' THEN 4 ELSE 1 END) OR (SELECT count(DISTINCT x) FROM jsonb_array_elements_text(ids) x)<>jsonb_array_length(ids) THEN RAISE EXCEPTION 'จำนวนผู้ลงแข่งขันไม่ถูกต้อง'; END IF;
   differs:=EXISTS(SELECT 1 FROM jsonb_array_elements(p.roster) a WHERE NOT(ids ? (a->>'id'))) OR jsonb_array_length(p.roster)<>jsonb_array_length(ids);
   IF differs THEN
    IF length(reason) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'ระบุเหตุผลเปลี่ยนตัว'; END IF;
    payload:=payload||CASE WHEN r.kind='relay' THEN jsonb_build_object('relay_ids',ids,'replacement_reason',reason) ELSE jsonb_build_object('competitor_id',ids->>0,'replacement_reason',reason) END;
   END IF;
  END IF;
  PERFORM public.sports_ath_action(p_session,'attendance',payload,(item->>'expected')::timestamptz);
  n:=n+1;
 END LOOP;
 IF p_close THEN PERFORM public.sports_ath_action(p_session,'close','{}'::jsonb,NULL); END IF;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.sports_officials_center_multi_v1(uuid[],text,text[],boolean),public.sports_ath_checkin_batch_v1(uuid,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_officials_center_multi_v1(uuid[],text,text[],boolean),public.sports_ath_checkin_batch_v1(uuid,jsonb,boolean) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
