-- v33.59.4L.9.7: two registered schools; preserve v9.4 and published documents.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $preflight$
BEGIN
 IF to_regprocedure('public.sports_team_award_submit_594l94(uuid,jsonb,integer,boolean,boolean)') IS NULL OR to_regprocedure('public.sports_team_late_bronze_submit_594l94(uuid,uuid,timestamptz,boolean)') IS NULL OR to_regclass('sports_bronze_594l94_private.pending') IS NULL THEN RAISE EXCEPTION 'STOP: apply SQL 67 (v9.4) first'; END IF;
 IF strpos(pg_get_functiondef('public.sports_direct_award_context_v1(uuid)'::regprocedure),'594L94_FLEXIBLE_BRONZE')=0 OR strpos(pg_get_functiondef('public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean)'::regprocedure),'sports_bronze_594l94_private.allow_missing')=0 OR strpos(pg_get_functiondef('public.sports_admin_correct_published_result(uuid,jsonb,text,timestamptz)'::regprocedure),'594L94_FLEXIBLE_CORRECTION')=0 THEN RAISE EXCEPTION 'STOP: unexpected live function versions'; END IF;
END $preflight$;
ALTER TABLE sports_bronze_594l94_private.pending ADD COLUMN IF NOT EXISTS target_count integer NOT NULL DEFAULT 2 CHECK(target_count IN (1,2));
ALTER TABLE sports_bronze_594l94_private.pending ADD COLUMN IF NOT EXISTS expected_school_ids uuid[];
CREATE OR REPLACE FUNCTION sports_bronze_594l94_private.counts(n integer)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT CASE WHEN n>=4 THEN '[1,2]'::jsonb WHEN n=3 THEN '[1]'::jsonb WHEN n=2 THEN '[0]'::jsonb ELSE '[]'::jsonb END $$;
REVOKE ALL ON FUNCTION sports_bronze_594l94_private.counts(integer) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE src text; anchor constant text:=$a$)>=3 THEN '' ELSE 'ต้องมีใบสมัครพร้อมรายชื่อนักกีฬาอย่างน้อย 3 โรงเรียน'$a$;
BEGIN
 SELECT replace(pg_get_functiondef('public.sports_direct_award_context_v1(uuid)'::regprocedure),chr(13),'') INTO src;
 IF strpos(src,'ต้องมีใบสมัครพร้อมรายชื่อนักกีฬาอย่างน้อย 2 โรงเรียน')=0 THEN
  IF length(src)-length(replace(src,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'STOP: context minimum anchor changed'; END IF;
  EXECUTE replace(src,anchor,$a$)>=2 THEN '' ELSE 'ต้องมีใบสมัครพร้อมรายชื่อนักกีฬาอย่างน้อย 2 โรงเรียน'$a$);
 END IF;
END $patch$;
CREATE OR REPLACE FUNCTION sports_bronze_594l94_private.allow_missing(p_event uuid,p_awards jsonb,p_preview jsonb,p_context jsonb)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE missing_id uuid; missing_school uuid; missing_n integer; target_n integer; missing_ids uuid[];
BEGIN
 IF NOT sports_bronze_594l94_private.supported(p_event) OR auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM sports_bronze_594l94_private.pending q WHERE q.event_id=p_event AND q.actor=auth.uid() AND q.result_updated_at='-infinity'::timestamptz) THEN RETURN false; END IF;
 IF p_preview->>'status' IS DISTINCT FROM 'ready' OR jsonb_typeof(p_preview->'placements') IS DISTINCT FROM 'array' OR jsonb_typeof(p_awards) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 IF jsonb_array_length(p_awards)=2 THEN
  SELECT target_count INTO target_n FROM sports_bronze_594l94_private.pending WHERE event_id=p_event AND actor=auth.uid() AND result_updated_at='-infinity'::timestamptz;
  IF NOT FOUND OR jsonb_array_length(p_preview->'placements')<>2+target_n THEN RETURN false; END IF;
  IF EXISTS(SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) EXCEPT ALL SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_preview->'placements') x(rank int,entry_id uuid)) THEN RETURN false; END IF;
  SELECT count(*)::int,array_agg(DISTINCT en.school_id) INTO missing_n,missing_ids
  FROM (SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_preview->'placements') x(rank int,entry_id uuid)
   EXCEPT ALL SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid)) d
  JOIN public.sports_entries en ON en.id=d.entry_id AND en.event_id=p_event AND en.status='approved'
  WHERE d.rank=3 AND en.school_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.entry_id=en.id)
   AND NOT (p_context->'entries' @> jsonb_build_array(jsonb_build_object('id',en.id)))
   AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(entry_id uuid) JOIN public.sports_entries old ON old.id=x.entry_id WHERE old.school_id=en.school_id);
  IF missing_n<>target_n OR cardinality(missing_ids) IS DISTINCT FROM target_n THEN RETURN false; END IF;
  UPDATE sports_bronze_594l94_private.pending SET expected_school_ids=missing_ids WHERE event_id=p_event AND actor=auth.uid() AND result_updated_at='-infinity'::timestamptz;
  RETURN FOUND;
 END IF;
 IF jsonb_array_length(p_preview->'placements')<>4 OR jsonb_array_length(p_awards)<>3 THEN RETURN false; END IF;
 IF EXISTS(SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) EXCEPT ALL SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_preview->'placements') x(rank int,entry_id uuid)) THEN RETURN false; END IF;
 SELECT count(*)::int,min(d.entry_id::text)::uuid INTO missing_n,missing_id FROM (
  SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_preview->'placements') x(rank int,entry_id uuid)
  EXCEPT ALL SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid)
 ) d WHERE d.rank=3;
 IF missing_n<>1 OR missing_id IS NULL OR p_context->'entries' @> jsonb_build_array(jsonb_build_object('id',missing_id)) THEN RETURN false; END IF;
 SELECT en.school_id INTO missing_school FROM public.sports_entries en WHERE en.id=missing_id AND en.event_id=p_event AND en.status='approved' AND NOT EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.entry_id=en.id);
 IF NOT FOUND OR missing_school IS NULL THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(entry_id uuid) JOIN public.sports_entries en ON en.id=x.entry_id WHERE en.school_id=missing_school) THEN RETURN false; END IF;
 UPDATE sports_bronze_594l94_private.pending SET expected_school_id=missing_school WHERE event_id=p_event AND actor=auth.uid() AND result_updated_at='-infinity'::timestamptz;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION sports_bronze_594l94_private.allow_missing(uuid,jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_two_team_award_submit_594l97(p_event uuid,p_awards jsonb,p_target integer,p_confirm boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec jsonb; ts timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.sports_cert_can_record(p_event),false) OR NOT sports_bronze_594l94_private.supported(p_event) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์บันทึกอันดับรายการนี้' USING ERRCODE='42501'; END IF;
 IF p_target IS NULL OR p_target NOT IN (0,1,2) THEN RAISE EXCEPTION 'ข้อมูลอันดับ 3 ไม่ถูกต้อง'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 IF p_target>0 THEN
  INSERT INTO sports_bronze_594l94_private.pending(event_id,result_updated_at,actor,target_count) VALUES(p_event,'-infinity'::timestamptz,auth.uid(),p_target);
 END IF;
 rec:=public.sports_direct_award_submit_v1(p_event,p_awards,0,p_confirm);
 IF NOT coalesce((rec->>'consistent')::boolean,false) THEN RAISE EXCEPTION 'ผลไม่สอดคล้อง ระบบคืนข้อมูลเดิม'; END IF;
 IF p_target>0 THEN
  SELECT updated_at INTO STRICT ts FROM public.sports_certificate_results WHERE event_id=p_event AND status='published';
  UPDATE sports_bronze_594l94_private.pending SET result_updated_at=ts WHERE event_id=p_event AND actor=auth.uid() AND result_updated_at='-infinity'::timestamptz;
  IF NOT FOUND THEN RAISE EXCEPTION 'STOP: missing pending marker'; END IF;
 END IF;
 RETURN rec;
END $$;
REVOKE ALL ON FUNCTION public.sports_two_team_award_submit_594l97(uuid,jsonb,integer,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_two_team_award_submit_594l97(uuid,jsonb,integer,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.sports_team_late_bronze_context_594l94(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $ctx$
DECLARE ev public.sports_events%rowtype; res public.sports_certificate_results%rowtype; opts jsonb; rec jsonb; target_n int; placed_n int;
BEGIN
 SELECT e.* INTO ev FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE e.id=p_event AND sports_bronze_594l94_private.supported(e.id);
 IF NOT FOUND OR auth.uid() IS NULL OR NOT coalesce(public.sports_cert_can_record(p_event),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์บันทึกอันดับรายการนี้' USING ERRCODE='42501'; END IF;
 SELECT * INTO res FROM public.sports_certificate_results WHERE event_id=p_event AND competition_id=ev.competition_id;
 IF NOT FOUND OR res.status<>'published' OR NOT EXISTS(SELECT 1 FROM sports_bronze_594l94_private.pending p WHERE p.event_id=p_event AND p.result_updated_at=res.updated_at) THEN RETURN jsonb_build_object('event_id',p_event,'pending',false,'entries','[]'::jsonb); END IF;
 SELECT target_count INTO STRICT target_n FROM sports_bronze_594l94_private.pending WHERE event_id=p_event;
 SELECT count(*)::int INTO placed_n FROM public.sports_certificate_placements WHERE event_id=p_event;
 IF placed_n NOT IN (2,3) OR placed_n>=2+target_n OR (SELECT count(*) FROM public.sports_certificate_placements WHERE event_id=p_event AND competition_id=ev.competition_id AND rank IN (1,2,3) AND slot=1)<>placed_n OR (SELECT count(*) FROM public.sports_certificate_placements WHERE event_id=p_event AND rank IN (1,2) AND slot=1)<>2 THEN RETURN jsonb_build_object('event_id',p_event,'pending',false,'entries','[]'::jsonb); END IF;
 rec:=public.sports_award_receipt(p_event);
 IF NOT coalesce((rec->>'consistent')::boolean,false) THEN RAISE EXCEPTION 'ผลเดิมไม่สอดคล้อง กรุณาติดต่อแม่แอดมินก่อนเพิ่มอันดับ'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',en.id,'school_name',s.name,'entry_name',en.entry_name,'athletes', (SELECT coalesce(jsonb_agg(a.full_name ORDER BY a.roster_position NULLS LAST,a.full_name),'[]'::jsonb) FROM public.sports_athletes a WHERE a.entry_id=en.id)) ORDER BY s.name,en.id),'[]'::jsonb) INTO opts
 FROM public.sports_entries en JOIN public.sports_schools s ON s.id=en.school_id
 WHERE en.event_id=p_event AND en.competition_id=ev.competition_id AND en.status='approved'
 AND EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.entry_id=en.id AND a.status='active' AND nullif(btrim(a.full_name),'') IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.entry_id=en.id AND nullif(btrim(a.full_name),'') IS NULL)
 AND EXISTS(SELECT 1 FROM sports_bronze_594l94_private.pending q WHERE q.event_id=p_event AND (q.expected_school_id IS NULL OR q.expected_school_id=en.school_id) AND (q.expected_school_ids IS NULL OR en.school_id=ANY(q.expected_school_ids)))
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificate_placements p JOIN public.sports_entries old ON old.id=p.entry_id WHERE p.event_id=p_event AND old.school_id=en.school_id)
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.school_id=en.school_id AND i.certificate_kind='award');
 RETURN jsonb_build_object('event_id',p_event,'pending',true,'updated_at',res.updated_at,'entries',opts,'next_slot',placed_n-1,'target_count',target_n);
END $ctx$;

CREATE OR REPLACE FUNCTION public.sports_team_late_bronze_submit_594l94(p_event uuid,p_entry uuid,p_expected_updated_at timestamptz,p_confirm boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $submit$
DECLARE ev public.sports_events%rowtype; en public.sports_entries%rowtype; ctx jsonb; rec jsonb; old_awards jsonb; old_numbers jsonb; old_places jsonb; new_places jsonb; cfg_enabled boolean; n int; next_slot int; target_n int;
BEGIN
 IF p_confirm IS DISTINCT FROM true OR p_entry IS NULL OR p_expected_updated_at IS NULL THEN RAISE EXCEPTION 'กรุณารับรองผลจริงและโหลดข้อมูลล่าสุด'; END IF;
 IF auth.uid() IS NULL OR NOT coalesce(public.sports_cert_can_record(p_event),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์บันทึกอันดับรายการนี้' USING ERRCODE='42501'; END IF;
 SELECT e.* INTO ev FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE e.id=p_event AND sports_bronze_594l94_private.supported(e.id);
 IF NOT FOUND THEN RAISE EXCEPTION 'รายการนี้ไม่รองรับการเพิ่มอันดับ 3 ร่วมแบบทีม'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94724);
 PERFORM 1 FROM public.sports_certificate_results WHERE event_id=p_event FOR UPDATE;
 PERFORM 1 FROM public.sports_entries WHERE event_id=p_event ORDER BY id FOR SHARE;
 PERFORM 1 FROM public.sports_athletes a WHERE a.entry_id=p_entry ORDER BY a.id FOR SHARE;
 PERFORM 1 FROM public.sports_roster_staff WHERE entry_id=p_entry FOR SHARE;
 ctx:=public.sports_team_late_bronze_context_594l94(p_event);
 IF NOT coalesce((ctx->>'pending')::boolean,false) OR (ctx->>'updated_at')::timestamptz IS DISTINCT FROM p_expected_updated_at OR NOT (ctx->'entries' @> jsonb_build_array(jsonb_build_object('id',p_entry))) THEN RAISE EXCEPTION 'อันดับหรือใบสมัครเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่'; END IF;
 next_slot:=(ctx->>'next_slot')::int; target_n:=(ctx->>'target_count')::int;
 IF next_slot NOT IN (1,2) OR target_n NOT IN (1,2) OR next_slot>target_n THEN RAISE EXCEPTION 'STOP: invalid pending slot'; END IF;
 SELECT * INTO STRICT en FROM public.sports_entries WHERE id=p_entry AND event_id=p_event AND competition_id=ev.competition_id AND status='approved';
 -- Capture original award documents, official number rows, and placements for rollback safety.
 SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.id),'[]'::jsonb) INTO old_awards FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.certificate_kind='award';
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.certificate_id),'[]'::jsonb) INTO old_numbers FROM public.sports_cert_official_numbers x JOIN public.sports_certificates_issued i ON i.id=x.certificate_id WHERE i.event_id=p_event;
 SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.rank,p.slot),'[]'::jsonb) INTO old_places FROM public.sports_certificate_placements p WHERE p.event_id=p_event;
 INSERT INTO public.sports_certificate_placements(event_id,competition_id,entry_id,rank,slot) VALUES(p_event,ev.competition_id,en.id,3,next_slot);
 INSERT INTO public.sports_event_results(event_id,entry_id,school_id,entry_name,rank,recorded_at) VALUES(p_event,en.id,en.school_id,en.entry_name,3,now()) ON CONFLICT(event_id,entry_id) DO UPDATE SET rank=excluded.rank,school_id=excluded.school_id,entry_name=excluded.entry_name,recorded_at=excluded.recorded_at;
 INSERT INTO public.sports_medals(competition_id,event_id,school_id,medal_type) VALUES(ev.competition_id,p_event,en.school_id,'bronze');
 UPDATE public.sports_certificate_results SET updated_at=clock_timestamp() WHERE event_id=p_event;
 -- Issue via the installed certificate machinery, including automatic numbers and participation supersession.
 PERFORM public.sports_cert_issue_internal(p_event,'award');
 SELECT count(*) INTO n FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.entry_id=p_entry AND i.award_rank=3 AND i.certificate_kind='award' AND i.is_active AND i.revoked_at IS NULL;
 IF n=0 OR EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.certificate_kind='award' AND i.entry_id<>p_entry AND NOT (old_awards @> jsonb_build_array(jsonb_build_object('id',i.id)))) THEN RAISE EXCEPTION 'STOP: new award documents outside selected team or no new documents'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(old_awards) b LEFT JOIN public.sports_certificates_issued i ON i.id=(b->>'id')::bigint WHERE to_jsonb(i) IS DISTINCT FROM b) THEN RAISE EXCEPTION 'STOP: existing award document changed'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(old_places) b LEFT JOIN public.sports_certificate_placements p ON p.event_id=p_event AND p.rank=(b->>'rank')::int AND p.slot=(b->>'slot')::int WHERE to_jsonb(p) IS DISTINCT FROM b) THEN RAISE EXCEPTION 'STOP: original placement changed'; END IF;
 -- Existing official numbers are immutable. If automation is enabled, ensure the new team is numbered.
 SELECT EXISTS(SELECT 1 FROM sports_cert_auto_594l_private.config WHERE competition_id=ev.competition_id AND enabled) INTO cfg_enabled;
 IF cfg_enabled THEN
   PERFORM sports_cert_auto_594l_private.allocate(ev.competition_id,p_event);
   IF EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.entry_id=p_entry AND i.certificate_kind='award' AND i.is_active AND i.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers x WHERE x.certificate_id=i.id)) THEN RAISE EXCEPTION 'ระบบจัดสรรเลขเกียรติบัตรยังไม่พร้อม กรุณาลองใหม่'; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(old_numbers) b LEFT JOIN public.sports_cert_official_numbers x ON x.certificate_id=(b->>'certificate_id')::bigint WHERE to_jsonb(x) IS DISTINCT FROM b) THEN RAISE EXCEPTION 'STOP: original official number changed'; END IF;
 -- The original publisher verifies all athlete names, including reserves; match its rule for the new team.
 IF EXISTS((SELECT a.full_name FROM public.sports_athletes a WHERE a.entry_id=p_entry EXCEPT ALL SELECT i.recipient_name FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.entry_id=p_entry AND i.certificate_kind='award' AND i.recipient_type='athlete' AND i.award_rank=3 AND i.is_active AND i.revoked_at IS NULL)
 UNION ALL (SELECT i.recipient_name FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.entry_id=p_entry AND i.certificate_kind='award' AND i.recipient_type='athlete' AND i.award_rank=3 AND i.is_active AND i.revoked_at IS NULL EXCEPT ALL SELECT a.full_name FROM public.sports_athletes a WHERE a.entry_id=p_entry)) THEN RAISE EXCEPTION 'รายชื่อเกียรติบัตรทีมใหม่ไม่ตรงใบสมัคร'; END IF;
 rec:=public.sports_award_receipt(p_event);
 IF NOT coalesce((rec->>'consistent')::boolean,false) OR (rec->>'ranks')::int<>2+next_slot OR (rec->>'medals')::int<>2+next_slot THEN RAISE EXCEPTION 'ผลอันดับ เหรียญ หรือเกียรติบัตรไม่ครบ ระบบคืนข้อมูลเดิม'; END IF;
 SELECT jsonb_agg(jsonb_build_object('rank',p.rank,'slot',p.slot,'entry_id',p.entry_id) ORDER BY p.rank,p.slot) INTO new_places FROM public.sports_certificate_placements p WHERE p.event_id=p_event;
 INSERT INTO public.sports_direct_award_audit_v1(event_id,competition_id,actor,placements,bronze_count) VALUES(p_event,ev.competition_id,auth.uid(),new_places,next_slot);
 IF next_slot=target_n THEN
  DELETE FROM sports_bronze_594l94_private.pending WHERE event_id=p_event;
 ELSE
  UPDATE sports_bronze_594l94_private.pending SET result_updated_at=(SELECT updated_at FROM public.sports_certificate_results WHERE event_id=p_event),expected_school_ids=array_remove(expected_school_ids,en.school_id) WHERE event_id=p_event;
 END IF;
 RETURN rec||jsonb_build_object('new_certificates',n,'numbering_enabled',cfg_enabled);
END $submit$;
REVOKE ALL ON FUNCTION public.sports_team_late_bronze_context_594l94(uuid),public.sports_team_late_bronze_submit_594l94(uuid,uuid,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_team_late_bronze_context_594l94(uuid),public.sports_team_late_bronze_submit_594l94(uuid,uuid,timestamptz,boolean) TO authenticated;

DO $correction$
DECLARE src text; anchor constant text:='IF v_expected NOT IN (3,4) THEN RAISE EXCEPTION ''จำนวนอันดับเดิมไม่ถูกต้อง''; END IF;';
 bronze_guard constant text:='or not exists(select 1 from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) where rank=3 and slot=1)';
BEGIN
 SELECT replace(pg_get_functiondef('public.sports_admin_correct_published_result(uuid,jsonb,text,timestamptz)'::regprocedure),chr(13),'') INTO src;
 IF strpos(src,'IF v_expected NOT IN (2,3,4) THEN')=0 THEN
  IF length(src)-length(replace(src,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'STOP: correction anchor changed'; END IF;
  src:=replace(src,anchor,replace(anchor,'(3,4)','(2,3,4)'));
  IF length(src)-length(replace(src,bronze_guard,''))<>length(bronze_guard) THEN RAISE EXCEPTION 'STOP: correction bronze guard changed'; END IF;
  EXECUTE replace(src,bronze_guard,'or (v_expected>=3 and '||substr(bronze_guard,4)||')');
 END IF;
END $correction$;
DO $verify$
BEGIN
 IF sports_bronze_594l94_private.counts(0)<>'[]'::jsonb OR sports_bronze_594l94_private.counts(1)<>'[]'::jsonb OR sports_bronze_594l94_private.counts(2)<>'[0]'::jsonb OR sports_bronze_594l94_private.counts(3)<>'[1]'::jsonb OR sports_bronze_594l94_private.counts(4)<>'[1,2]'::jsonb OR sports_bronze_594l94_private.counts(10)<>'[1,2]'::jsonb THEN RAISE EXCEPTION 'STOP: award count tests failed'; END IF;
 IF has_function_privilege('anon','public.sports_two_team_award_submit_594l97(uuid,jsonb,integer,boolean)','EXECUTE') OR has_function_privilege('anon','public.sports_team_late_bronze_submit_594l94(uuid,uuid,timestamptz,boolean)','EXECUTE') THEN RAISE EXCEPTION 'STOP: anonymous write privilege'; END IF;
 IF strpos(pg_get_functiondef('public.sports_team_late_bronze_submit_594l94(uuid,uuid,timestamptz,boolean)'::regprocedure),'existing award document changed')=0 THEN RAISE EXCEPTION 'STOP: certificate protection missing'; END IF;
END $verify$;
NOTIFY pgrst,'reload schema';
ROLLBACK;
SELECT 'PASS_TWO_TEAM_AWARDS_594L97_ROLLBACK' AS status;
