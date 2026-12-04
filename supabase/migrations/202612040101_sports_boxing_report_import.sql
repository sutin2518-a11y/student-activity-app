-- v33.59.3f: additive admin-only BOXING_REPORT import. No data writes on install.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF to_regprocedure('public.sports_boxing_check(uuid,uuid,numeric,boolean)') IS NULL OR to_regprocedure('public.sports_boxing_plan(uuid,uuid,timestamptz,date,time,time)') IS NULL OR to_regprocedure('public.sports_boxing_score(uuid,uuid,timestamptz,uuid,text,integer)') IS NULL OR to_regprocedure('public.sports_boxing_publish(uuid)') IS NULL OR to_regprocedure('public.sports_register_roster(uuid,uuid,uuid,text,text,text,jsonb,jsonb)') IS NULL OR to_regclass('public.sports_boxing_audit') IS NULL OR to_regclass('storage.objects') IS NULL THEN RAISE EXCEPTION 'STOP: missing boxing 046 / registration prerequisites'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.sports_boxing_import_admin_v1() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid;
BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 IF auth.uid() IS NULL OR public.sports_stage3_admin(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'เฉพาะแม่แอดมิน' USING ERRCODE='42501'; END IF;
 RETURN c;
END $$;
REVOKE ALL ON FUNCTION public.sports_boxing_import_admin_v1() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_boxing_import_name_v1(t text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT regexp_replace(regexp_replace(btrim(coalesce(t,'')),'^(เด็กชาย|เด็กหญิง|นางสาว|นาย|ด[.]?[[:space:]]*[ชญ][.]|น[.]?[[:space:]]*ส[.])[[:space:]]*',''),'[[:space:]]+','','g')
$$;
REVOKE ALL ON FUNCTION public.sports_boxing_import_name_v1(text) FROM PUBLIC,anon,authenticated;
-- Return admin-only reconciliation data. Never expose this through public cache.
CREATE OR REPLACE FUNCTION public.sports_boxing_import_context_v1() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_boxing_import_admin_v1(); j jsonb;
BEGIN
 SELECT jsonb_build_object(
 'events',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'code',e.event_code,'status',e.status,'draw',d.event_id IS NOT NULL,'published',coalesce(d.published,false),'awarded',public.sports_award_is_published(e.id)) ORDER BY e.event_code),'[]'::jsonb) FROM public.sports_events e LEFT JOIN public.sports_boxing_draws d ON d.event_id=e.id WHERE e.competition_id=c AND public.sports_is_boxing(e.id)),
 'schools',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) ORDER BY s.id),'[]'::jsonb) FROM public.sports_schools s),
 'entries',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',en.id,'event_id',en.event_id,'school_id',en.school_id,'status',en.status,'updated_at',en.updated_at,'name',a.name,'athlete_count',a.n,'weight',ch.weight_kg,'eligible',public.sports_boxing_eligible(en.event_id,en.id)) ORDER BY en.id),'[]'::jsonb)
 FROM public.sports_entries en LEFT JOIN public.sports_boxing_checks ch ON ch.entry_id=en.id CROSS JOIN LATERAL (SELECT count(*) n,string_agg(x.full_name,' / ' ORDER BY x.id) name FROM public.sports_athletes x WHERE x.entry_id=en.id) a WHERE en.competition_id=c AND public.sports_is_boxing(en.event_id)),
 'bouts',(SELECT coalesce(jsonb_agg(to_jsonb(b)-'updated_by' ORDER BY b.event_id,b.match_no),'[]'::jsonb) FROM public.sports_boxing_bouts b JOIN public.sports_events e ON e.id=b.event_id WHERE e.competition_id=c AND public.sports_is_boxing(e.id))
 ) INTO j;
 RETURN j||jsonb_build_object('revision',md5(j::text));
END $$;
REVOKE ALL ON FUNCTION public.sports_boxing_import_context_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_boxing_import_context_v1() TO authenticated;
-- Only mutable boxing registrations with no dependent competition records.
CREATE OR REPLACE FUNCTION public.sports_boxing_import_editable_v1(p_event uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.sports_is_boxing(p_event) AND EXISTS(SELECT 1 FROM public.sports_events WHERE id=p_event AND status='registration')
 AND NOT public.sports_award_is_published(p_event)
 AND NOT EXISTS(SELECT 1 FROM public.sports_boxing_draws WHERE event_id=p_event)
 AND NOT EXISTS(SELECT 1 FROM public.sports_event_results WHERE event_id=p_event)
 AND NOT EXISTS(SELECT 1 FROM public.sports_medals WHERE event_id=p_event)
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificate_results WHERE event_id=p_event)
 AND NOT EXISTS(SELECT 1 FROM public.sports_matches WHERE event_id=p_event)
 AND NOT EXISTS(SELECT 1 FROM public.sports_football_matches WHERE event_id=p_event)
 AND NOT EXISTS(SELECT 1 FROM public.sports_schedule_sessions WHERE event_id=p_event AND status IN ('published','postponed'))
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificate_placements WHERE event_id=p_event)
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificates_issued WHERE event_id=p_event)
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificate_event_settings WHERE event_id=p_event AND participation_released)
$$;
REVOKE ALL ON FUNCTION public.sports_boxing_import_editable_v1(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_boxing_import_roster_v1(p_rows jsonb,p_revision text,p_confirm boolean,p_certify boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE c uuid:=public.sports_boxing_import_admin_v1(); r record; ev public.sports_events%rowtype; en public.sports_entries%rowtype; a public.sports_athletes%rowtype; old jsonb; saved uuid; data jsonb:='[]'::jsonb; ch public.sports_boxing_checks%rowtype; k uuid; changes boolean; lo int; hi int;
BEGIN
 IF p_confirm IS DISTINCT FROM true OR p_rows IS NULL OR jsonb_typeof(p_rows)<>'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'ต้องตรวจสอบและรับรองทะเบียนก่อนนำเข้า'; END IF;
 IF (SELECT count(DISTINCT x.row_no) FROM jsonb_to_recordset(p_rows) x(row_no int))<>jsonb_array_length(p_rows) OR EXISTS(SELECT 1 FROM jsonb_to_recordset(p_rows) x(existing_id uuid) WHERE x.existing_id IS NOT NULL GROUP BY x.existing_id HAVING count(*)>1) THEN RAISE EXCEPTION 'พบแถวหรือใบสมัครซ้ำ'; END IF;
 -- Lock boxing events only, against registration/draw/score workflows. Timeout rolls back safely.
 PERFORM 1 FROM public.sports_events e WHERE e.competition_id=c AND public.sports_is_boxing(e.id) ORDER BY e.id FOR UPDATE;
 FOR k IN SELECT e.id FROM public.sports_events e WHERE e.competition_id=c AND public.sports_is_boxing(e.id) ORDER BY e.id LOOP PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(k::text),94723); END LOOP;
 PERFORM 1 FROM public.sports_entries se WHERE se.competition_id=c AND public.sports_is_boxing(se.event_id) ORDER BY se.id FOR UPDATE;
 PERFORM 1 FROM public.sports_athletes sa JOIN public.sports_entries se ON se.id=sa.entry_id WHERE se.competition_id=c AND public.sports_is_boxing(se.event_id) ORDER BY sa.id FOR UPDATE OF sa;
 IF p_revision IS NULL OR p_revision IS DISTINCT FROM (public.sports_boxing_import_context_v1()->>'revision') THEN RAISE EXCEPTION 'ข้อมูลเปลี่ยน กรุณาโหลดข้อมูลและจับคู่ใหม่'; END IF;
 FOR r IN SELECT * FROM jsonb_to_recordset(p_rows) x(row_no int,event_id uuid,school_id uuid,full_name text,existing_id uuid,action text,weight numeric,passed boolean) ORDER BY row_no LOOP
  SELECT * INTO STRICT ev FROM public.sports_events e WHERE e.id=r.event_id AND e.competition_id=c AND public.sports_is_boxing(e.id);
  IF r.full_name IS NULL OR length(btrim(r.full_name)) NOT BETWEEN 2 AND 160 OR r.full_name~'[\r\n\t]' OR r.action IS NULL OR r.action NOT IN ('new','reuse','adjust') OR r.weight IS NULL OR r.weight::text='NaN' OR r.weight NOT BETWEEN 0.001 AND 300 OR round(r.weight,3)<>r.weight OR r.passed IS NULL OR NOT EXISTS(SELECT 1 FROM public.sports_schools WHERE id=r.school_id) THEN RAISE EXCEPTION 'แถว %: ข้อมูลไม่ถูกต้อง',r.row_no; END IF;
  lo:=substring(ev.event_code from 'BX-([0-9]+)')::int; hi:=CASE lo WHEN 60 THEN 64 WHEN 67 THEN 71 WHEN 71 THEN 75 WHEN 75 THEN NULL ELSE lo+3 END;
  IF r.passed AND (r.weight<=lo OR (hi IS NOT NULL AND r.weight>hi)) THEN RAISE EXCEPTION 'แถว %: น้ำหนักไม่ตรงรุ่น',r.row_no; END IF;
  IF EXISTS(SELECT 1 FROM public.sports_entries e2 JOIN public.sports_athletes a2 ON a2.entry_id=e2.id WHERE e2.competition_id=c AND public.sports_is_boxing(e2.event_id) AND e2.school_id=r.school_id AND e2.id IS DISTINCT FROM r.existing_id AND public.sports_boxing_import_name_v1(a2.full_name)=public.sports_boxing_import_name_v1(r.full_name)) THEN RAISE EXCEPTION 'แถว %: พบใบสมัครชื่อซ้ำ ต้องจับคู่เดิม',r.row_no; END IF;
  old:=NULL; changes:=false;
  IF r.action='new' THEN
   IF r.existing_id IS NOT NULL OR NOT public.sports_boxing_import_editable_v1(ev.id) THEN RAISE EXCEPTION 'แถว %: รายการปิดหรือมีข้อมูลแข่งขันแล้ว',r.row_no; END IF;
   -- Same existing registration RPC; no fabricated staff, student code or medical data.
   saved:=public.sports_register_roster(NULL,ev.id,r.school_id,btrim(r.full_name),NULL,NULL,jsonb_build_array(jsonb_build_object('full_name',btrim(r.full_name))),NULL);
   IF NOT EXISTS(SELECT 1 FROM public.sports_entries WHERE id=saved AND status='approved') THEN RAISE EXCEPTION 'ระบบรับใบสมัครอัตโนมัติยังไม่พร้อม'; END IF;
   changes:=true;
  ELSE
   SELECT * INTO STRICT en FROM public.sports_entries e2 WHERE e2.id=r.existing_id AND e2.competition_id=c AND public.sports_is_boxing(e2.event_id) AND e2.school_id=r.school_id AND e2.status='approved';
   SELECT * INTO STRICT a FROM public.sports_athletes WHERE entry_id=en.id;
   saved:=en.id; old:=jsonb_build_object('event_id',en.event_id,'name',a.full_name,'athlete_id',a.id);
   IF r.action='reuse' THEN
    IF en.event_id<>ev.id OR a.full_name IS DISTINCT FROM btrim(r.full_name) THEN RAISE EXCEPTION 'แถว %: ชื่อ/รุ่นไม่ตรง ต้องรับรองแก้ไขเดิม',r.row_no; END IF;
   ELSE
    IF NOT public.sports_boxing_import_editable_v1(en.event_id) OR NOT public.sports_boxing_import_editable_v1(ev.id) OR EXISTS(SELECT 1 FROM public.sports_boxing_checks WHERE entry_id=en.id) OR EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='sports-athlete-photos' AND split_part(o.name,'/',1)=en.id::text) THEN RAISE EXCEPTION 'แถว %: ใบสมัครมีผลตรวจ รูป หรือข้อมูลที่ป้องกันอยู่',r.row_no; END IF;
    IF strpos(coalesce(en.entry_name,''),a.full_name)>0 AND en.entry_name<>a.full_name THEN RAISE EXCEPTION 'แถว %: ชื่อใบสมัครมีข้อมูลเพิ่มเติม ให้แก้ด้วยเมนูเดิม',r.row_no; END IF;
    UPDATE public.sports_entries SET event_id=ev.id,entry_name=CASE WHEN entry_name=a.full_name THEN btrim(r.full_name) ELSE entry_name END,updated_at=clock_timestamp() WHERE id=en.id;
    UPDATE public.sports_athletes SET full_name=btrim(r.full_name),gender=CASE WHEN en.event_id<>ev.id AND right(ev.event_code,1)<>right((SELECT event_code FROM public.sports_events WHERE id=en.event_id),1) THEN NULL ELSE a.gender END WHERE id=a.id;
    changes:=true;
   END IF;
  END IF;
  IF changes THEN INSERT INTO public.sports_boxing_audit(event_id,action,actor,detail) VALUES(ev.id,'report_roster_import',auth.uid(),jsonb_build_object('row',r.row_no,'entry',saved,'old',old,'new_name',btrim(r.full_name),'action',r.action)); END IF;
  -- Weight-only report is NOT proof of medical fitness. Only a separate explicit attestation permits clearance.
  IF p_certify IS TRUE AND r.passed IS TRUE THEN
   SELECT * INTO ch FROM public.sports_boxing_checks WHERE entry_id=saved;
   IF FOUND THEN
    IF ch.weight_kg IS DISTINCT FROM r.weight OR NOT public.sports_boxing_eligible(ev.id,saved) THEN RAISE EXCEPTION 'แถว %: ผลตรวจเดิมไม่ตรง ห้ามเขียนทับ',r.row_no; END IF;
   ELSE PERFORM public.sports_boxing_check(ev.id,saved,r.weight,true); END IF;
  END IF;
  data:=data||jsonb_build_array(jsonb_build_object('row',r.row_no,'entry_id',saved));
 END LOOP;
 RETURN data;
END $$;
REVOKE ALL ON FUNCTION public.sports_boxing_import_roster_v1(jsonb,text,boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_boxing_import_roster_v1(jsonb,text,boolean,boolean) TO authenticated;
-- Import an official report bracket without inventing dates, verdicts or BYEs.
-- Same event lock and eligibility checks as 046. Existing published bouts are immutable;
-- a later report may only supply winners for previously pending bouts in the identical bracket.
CREATE OR REPLACE FUNCTION public.sports_boxing_import_bouts_v1(p_event uuid,p_entries uuid[],p_bouts jsonb,p_revision text,p_confirm boolean,p_rule boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE c uuid:=public.sports_boxing_import_admin_v1(); ev public.sports_events%rowtype; dr public.sports_boxing_draws%rowtype; b public.sports_boxing_bouts%rowtype; r record; red uuid; blue uuid; refs int[]:='{}'; leaves uuid[]:='{}'; n int; existing boolean; inserted int:=0; results int:=0; nm text; src record;
BEGIN
 IF p_confirm IS DISTINCT FROM true OR p_rule IS DISTINCT FROM true OR p_bouts IS NULL OR jsonb_typeof(p_bouts)<>'array' THEN RAISE EXCEPTION 'ต้องรับรองสาย ผลชก และกติการางวัลจากผู้จัดก่อน'; END IF;
 n:=coalesce(cardinality(p_entries),0);
 IF n NOT BETWEEN 2 AND 64 OR jsonb_array_length(p_bouts)<>n-1 OR (SELECT count(DISTINCT x) FROM unnest(p_entries) x)<>n OR (SELECT count(DISTINCT x.no) FROM jsonb_to_recordset(p_bouts) x(no int))<>n-1 THEN RAISE EXCEPTION 'จำนวนผู้แข่งขันหรือคู่ไม่ถูกต้อง'; END IF;
 SELECT * INTO STRICT ev FROM public.sports_events e WHERE e.id=p_event AND e.competition_id=c AND public.sports_is_boxing(e.id);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(c::text),300046);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 SELECT * INTO STRICT ev FROM public.sports_events WHERE id=p_event FOR UPDATE;
 PERFORM 1 FROM public.sports_entries WHERE event_id=p_event ORDER BY id FOR SHARE;
 PERFORM 1 FROM public.sports_boxing_bouts WHERE event_id=p_event ORDER BY match_no FOR UPDATE;
 IF p_revision IS NULL OR p_revision IS DISTINCT FROM (public.sports_boxing_import_context_v1()->>'revision') THEN RAISE EXCEPTION 'ข้อมูลเปลี่ยน กรุณาโหลดใหม่ก่อนนำเข้า'; END IF;
 IF public.sports_award_is_published(p_event) OR ev.status::text NOT IN ('registration','scheduled','in_progress','ongoing') OR EXISTS(SELECT 1 FROM public.sports_certificate_placements WHERE event_id=p_event) OR EXISTS(SELECT 1 FROM public.sports_event_results WHERE event_id=p_event) OR EXISTS(SELECT 1 FROM public.sports_medals WHERE event_id=p_event) OR EXISTS(SELECT 1 FROM public.sports_certificate_results WHERE event_id=p_event) OR EXISTS(SELECT 1 FROM public.sports_certificates_issued WHERE event_id=p_event) OR EXISTS(SELECT 1 FROM public.sports_certificate_event_settings WHERE event_id=p_event AND participation_released) THEN RAISE EXCEPTION 'มีผลประกาศหรือเอกสารแล้ว ห้ามนำเข้าทับ'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(p_entries) x WHERE NOT public.sports_boxing_eligible(p_event,x)) OR (SELECT count(*) FROM public.sports_entries en WHERE en.event_id=p_event AND public.sports_boxing_eligible(p_event,en.id))<>n THEN RAISE EXCEPTION 'ต้องมีใบสมัครและผลตรวจจริงครบทุกคนในสาย'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_matches WHERE event_id=p_event) OR EXISTS(SELECT 1 FROM public.sports_football_matches WHERE event_id=p_event) OR EXISTS(SELECT 1 FROM public.sports_schedule_sessions WHERE event_id=p_event AND status IN ('published','postponed')) THEN RAISE EXCEPTION 'พบโปรแกรมส่วนกลางเดิม ห้ามนำเข้าทับ'; END IF;
 SELECT * INTO dr FROM public.sports_boxing_draws WHERE event_id=p_event FOR UPDATE;existing:=FOUND;
 IF existing AND (NOT dr.published OR NOT dr.award_rule_confirmed OR cardinality(dr.seed_entries)<>n OR NOT (dr.seed_entries @> p_entries AND p_entries @> dr.seed_entries) OR (SELECT count(*) FROM public.sports_boxing_bouts WHERE event_id=p_event)<>n-1) THEN RAISE EXCEPTION 'สายเดิมไม่ตรงหรือยังเป็นฉบับร่าง ห้ามนำเข้าทับ'; END IF;
 IF (SELECT count(*) FROM jsonb_to_recordset(p_bouts) x(round_no int) WHERE x.round_no=3)<>1 THEN RAISE EXCEPTION 'ต้องมีรอบชิงหนึ่งคู่'; END IF;
 -- Validate entire directed bracket before changing anything: one occurrence per leaf,
 -- each non-final feeds one later bout, and imported winners agree with their corners.
 FOR r IN SELECT * FROM jsonb_to_recordset(p_bouts) x(no int,round_no int,red_direct uuid,blue_direct uuid,red_source int,blue_source int,red_report uuid,blue_report uuid,winner uuid,decision text,ended_round int,reported_at text) ORDER BY no LOOP
  IF r.no IS NULL OR r.no NOT BETWEEN 1 AND 10000 OR r.round_no IS NULL OR r.round_no NOT BETWEEN 1 AND 3 OR (r.red_direct IS NULL)=(r.red_source IS NULL) OR (r.blue_direct IS NULL)=(r.blue_source IS NULL) OR (r.decision IS NOT NULL AND length(btrim(r.decision)) NOT BETWEEN 1 AND 120) OR (r.ended_round IS NOT NULL AND r.ended_round NOT BETWEEN 1 AND 3) OR length(coalesce(r.reported_at,''))>100 OR (r.winner IS NULL AND (r.decision IS NOT NULL OR r.ended_round IS NOT NULL)) THEN RAISE EXCEPTION 'คู่ %: ข้อมูลไม่ถูกต้อง',r.no; END IF;
  red:=r.red_direct;blue:=r.blue_direct;
  IF r.red_source IS NOT NULL THEN
   SELECT * INTO src FROM jsonb_to_recordset(p_bouts) x(no int,round_no int,winner uuid) WHERE x.no=r.red_source;
   IF NOT FOUND OR src.round_no<>r.round_no-1 OR src.no>=r.no THEN RAISE EXCEPTION 'คู่ %: แหล่งมุมแดงไม่ถูกต้อง',r.no; END IF;
   red:=src.winner;refs:=array_append(refs,r.red_source);
  ELSE leaves:=array_append(leaves,red); END IF;
  IF r.blue_source IS NOT NULL THEN
   SELECT * INTO src FROM jsonb_to_recordset(p_bouts) x(no int,round_no int,winner uuid) WHERE x.no=r.blue_source;
   IF NOT FOUND OR src.round_no<>r.round_no-1 OR src.no>=r.no THEN RAISE EXCEPTION 'คู่ %: แหล่งมุมน้ำเงินไม่ถูกต้อง',r.no; END IF;
   blue:=src.winner;refs:=array_append(refs,r.blue_source);
  ELSE leaves:=array_append(leaves,blue); END IF;
  IF red IS DISTINCT FROM r.red_report OR blue IS DISTINCT FROM r.blue_report OR (red IS NOT NULL AND red=blue) OR (red IS NOT NULL AND NOT red=ANY(p_entries)) OR (blue IS NOT NULL AND NOT blue=ANY(p_entries)) OR (r.winner IS NOT NULL AND (red IS NULL OR blue IS NULL OR r.winner NOT IN (red,blue))) THEN RAISE EXCEPTION 'คู่ %: ผู้แข่งขันหรือผู้ชนะไม่ตรงรายงาน',r.no; END IF;
  IF existing THEN
   nm:=CASE r.round_no WHEN 1 THEN 'รอบ 8 คน' WHEN 2 THEN 'รอบรองชนะเลิศ' ELSE 'รอบชิงชนะเลิศ' END;
   SELECT * INTO b FROM public.sports_boxing_bouts WHERE event_id=p_event AND match_no=r.no;
   IF NOT FOUND OR b.round_name IS DISTINCT FROM nm OR b.source_red IS DISTINCT FROM r.red_source OR b.source_blue IS DISTINCT FROM r.blue_source OR (r.red_source IS NULL AND b.red_entry IS DISTINCT FROM r.red_direct) OR (r.blue_source IS NULL AND b.blue_entry IS DISTINCT FROM r.blue_direct) OR b.status NOT IN ('published','completed') OR (b.status='completed' AND (b.winner_entry IS DISTINCT FROM r.winner OR b.red_entry IS DISTINCT FROM red OR b.blue_entry IS DISTINCT FROM blue OR (r.decision IS NOT NULL AND b.decision IS DISTINCT FROM btrim(r.decision)) OR (r.ended_round IS NOT NULL AND b.ended_round IS DISTINCT FROM r.ended_round))) THEN RAISE EXCEPTION 'คู่ %: สายหรือผลเดิมแตกต่าง ห้ามเขียนทับ',r.no; END IF;
  END IF;
 END LOOP;
 IF cardinality(leaves)<>n OR (SELECT count(DISTINCT x) FROM unnest(leaves) x)<>n OR NOT (leaves @> p_entries AND p_entries @> leaves) OR cardinality(refs)<>n-2 OR (SELECT count(DISTINCT x) FROM unnest(refs) x)<>n-2 OR EXISTS(SELECT 1 FROM jsonb_to_recordset(p_bouts) x(no int,round_no int) WHERE x.round_no<>3 AND NOT x.no=ANY(refs)) THEN RAISE EXCEPTION 'ต้นสายซ้ำหรือผู้แข่งขันไม่ครบ'; END IF;
 IF NOT existing THEN
  -- Published official report is explicitly certified, with no schedule times fabricated.
  INSERT INTO public.sports_boxing_draws(event_id,seed_entries,published,award_rule_confirmed,created_by) VALUES(p_event,p_entries,true,true,auth.uid());
  UPDATE public.sports_events SET status='scheduled' WHERE id=p_event AND status='registration';
 END IF;
 FOR r IN SELECT * FROM jsonb_to_recordset(p_bouts) x(no int,round_no int,red_direct uuid,blue_direct uuid,red_source int,blue_source int,red_report uuid,blue_report uuid,winner uuid,decision text,ended_round int,reported_at text) ORDER BY no LOOP
  red:=r.red_direct;blue:=r.blue_direct;
  IF r.red_source IS NOT NULL THEN SELECT winner_entry INTO red FROM public.sports_boxing_bouts WHERE event_id=p_event AND match_no=r.red_source; END IF;
  IF r.blue_source IS NOT NULL THEN SELECT winner_entry INTO blue FROM public.sports_boxing_bouts WHERE event_id=p_event AND match_no=r.blue_source; END IF;
  IF red IS DISTINCT FROM r.red_report OR blue IS DISTINCT FROM r.blue_report THEN RAISE EXCEPTION 'คู่ %: ผู้ชนะรอบก่อนเปลี่ยนแปลง',r.no; END IF;
  nm:=CASE r.round_no WHEN 1 THEN 'รอบ 8 คน' WHEN 2 THEN 'รอบรองชนะเลิศ' ELSE 'รอบชิงชนะเลิศ' END;
  IF NOT existing THEN
   INSERT INTO public.sports_boxing_bouts(event_id,match_no,round_no,round_name,red_entry,blue_entry,source_red,source_blue,winner_entry,status,decision,ended_round,updated_by)
   VALUES(p_event,r.no,r.round_no,nm,red,blue,r.red_source,r.blue_source,r.winner,CASE WHEN r.winner IS NULL THEN 'published' ELSE 'completed' END,nullif(btrim(r.decision),''),r.ended_round,auth.uid());
   inserted:=inserted+1;
   IF r.winner IS NOT NULL THEN results:=results+1; END IF;
  ELSE
   SELECT * INTO STRICT b FROM public.sports_boxing_bouts WHERE event_id=p_event AND match_no=r.no FOR UPDATE;
   IF b.status='completed' THEN CONTINUE; END IF;
   IF b.red_entry IS NOT NULL AND b.red_entry IS DISTINCT FROM red OR b.blue_entry IS NOT NULL AND b.blue_entry IS DISTINCT FROM blue THEN RAISE EXCEPTION 'คู่ %: ไม่อนุญาตเปลี่ยนคู่เดิม',r.no; END IF;
   IF r.winner IS NULL THEN
    IF b.red_entry IS DISTINCT FROM red OR b.blue_entry IS DISTINCT FROM blue THEN UPDATE public.sports_boxing_bouts SET red_entry=red,blue_entry=blue,updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=b.id; END IF;
   ELSE
    UPDATE public.sports_boxing_bouts SET red_entry=red,blue_entry=blue,winner_entry=r.winner,status='completed',decision=nullif(btrim(r.decision),''),ended_round=r.ended_round,updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=b.id;
    results:=results+1;
   END IF;
  END IF;
  IF r.winner IS NOT NULL THEN INSERT INTO public.sports_boxing_audit(event_id,action,actor,detail) VALUES(p_event,'official_report_score',auth.uid(),jsonb_build_object('match_no',r.no,'winner',r.winner,'report_recorded_text',r.reported_at,'decision',r.decision,'ended_round',r.ended_round)); END IF;
 END LOOP;
 INSERT INTO public.sports_boxing_audit(event_id,action,actor,detail) VALUES(p_event,'official_report_import',auth.uid(),jsonb_build_object('new_bouts',inserted,'new_results',results,'entries',n,'times_not_in_source',true));
 RETURN jsonb_build_object('new_bouts',inserted,'new_results',results);
END $$;
REVOKE ALL ON FUNCTION public.sports_boxing_import_bouts_v1(uuid,uuid[],jsonb,text,boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_boxing_import_bouts_v1(uuid,uuid[],jsonb,text,boolean,boolean) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
SELECT 'READY: v33.59.3f.1' AS status;
