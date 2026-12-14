-- v33.59.4L.9.3: ONLY GS3-ST-UM, Phayao 2569. Installation never publishes awards.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $guard$
DECLARE src text; anchor constant text:=' IF jsonb_array_length(opts)<2+slots AND NOT rov AND reason='''' THEN';
  patched constant text:=$patch$
 -- 594L93_TAKRAW_PENDING_BRONZE: one bronze may be published while the other roster is pending.
 IF e.event_code='GS3-ST-UM' AND NOT boxing AND NOT ath AND NOT rov AND reason='' THEN
   RETURN jsonb_build_object('event_id',p_event,
     'allowed',(SELECT count(DISTINCT en.school_id) FROM public.sports_entries en JOIN jsonb_array_elements(opts) o ON en.id=(o->>'id')::uuid WHERE en.event_id=p_event AND en.competition_id=e.competition_id)>=3,
     'reason',CASE WHEN jsonb_array_length(opts)>=3 THEN '' ELSE 'ต้องมีใบสมัครพร้อมรายชื่ออย่างน้อย 3 โรงเรียน' END, 'entries',opts,
     'three_team_exception',false,'takraw_pending_bronze',true,
     'counts',CASE WHEN (SELECT count(DISTINCT en.school_id) FROM public.sports_entries en JOIN jsonb_array_elements(opts) o ON en.id=(o->>'id')::uuid WHERE en.event_id=p_event AND en.competition_id=e.competition_id)>=4 THEN jsonb_build_array(1,2) ELSE jsonb_build_array(1) END);
 END IF;
$patch$;
BEGIN
 IF (SELECT count(*) FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_code='GS3-ST-UM')<>1 THEN RAISE EXCEPTION 'STOP: target event not unique'; END IF;
 IF to_regprocedure('public.sports_school_late_reg_allowed_v1(uuid,uuid)') IS NULL OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_takraw_save_form(uuid,uuid,uuid,jsonb,jsonb)') AND prosrc LIKE '%sports_school_late_reg_allowed_v1%') THEN RAISE EXCEPTION 'STOP: school late registration (SQL 074) missing'; END IF;
 IF to_regprocedure('public.sports_cert_issue_internal(uuid,text)') IS NULL OR to_regprocedure('public.sports_award_receipt(uuid)') IS NULL OR to_regprocedure('sports_cert_auto_594l_private.allocate(uuid,uuid)') IS NULL OR to_regprocedure('public.sports_cert_can_record(uuid)') IS NULL THEN RAISE EXCEPTION 'STOP: prerequisites missing'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean)') AND prosecdef AND prosrc LIKE '%sports_direct_award_context_v1(p_event)%' AND prosrc LIKE '%sports_cert_issue_internal(p_event,%' AND prosrc LIKE '%sports_direct_award_audit_v1%') THEN RAISE EXCEPTION 'STOP: inspect deployed direct award publisher'; END IF;
 PERFORM a.status,a.full_name FROM public.sports_athletes a LIMIT 0;
 PERFORM i.revoked_at,i.is_active FROM public.sports_certificates_issued i LIMIT 0;
 PERFORM n.certificate_id FROM public.sports_cert_official_numbers n LIMIT 0;
 PERFORM cfg.enabled FROM sports_cert_auto_594l_private.config cfg LIMIT 0;
 SELECT replace(pg_get_functiondef(to_regprocedure('public.sports_direct_award_context_v1(uuid)')),chr(13),'') INTO src;
 IF src IS NULL THEN RAISE EXCEPTION 'STOP: missing award context'; END IF;
 IF strpos(src,'594L93_TAKRAW_PENDING_BRONZE')=0 THEN
   IF length(src)-length(replace(src,anchor,''))<>length(anchor) OR strpos(src,'c.slug=''phayao-secondary-group-sports-2569''')=0 OR strpos(src,'sports_cert_can_record(p_event)')=0 THEN RAISE EXCEPTION 'STOP: unexpected deployed context definition'; END IF;
   EXECUTE replace(src,anchor,patched||anchor);
 END IF;
END $guard$;

-- Read-only, scoped to authorized award officials and the single event.
CREATE OR REPLACE FUNCTION public.sports_takraw_late_bronze_context_594l93(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $ctx$
DECLARE ev public.sports_events%rowtype; res public.sports_certificate_results%rowtype; opts jsonb; rec jsonb;
BEGIN
 SELECT e.* INTO ev FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE e.id=p_event AND e.event_code='GS3-ST-UM' AND c.slug='phayao-secondary-group-sports-2569';
 IF NOT FOUND OR NOT coalesce(public.sports_cert_can_record(p_event),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์บันทึกอันดับรายการนี้' USING ERRCODE='42501'; END IF;
 SELECT * INTO res FROM public.sports_certificate_results WHERE event_id=p_event AND competition_id=ev.competition_id;
 IF NOT FOUND OR res.status<>'published' THEN RETURN jsonb_build_object('event_id',p_event,'pending',false,'entries','[]'::jsonb); END IF;
 IF (SELECT count(*) FROM public.sports_certificate_placements WHERE event_id=p_event)<>3 OR (SELECT count(*) FROM public.sports_certificate_placements WHERE event_id=p_event AND competition_id=ev.competition_id AND rank IN (1,2,3) AND slot=1)<>3 THEN RETURN jsonb_build_object('event_id',p_event,'pending',false,'entries','[]'::jsonb); END IF;
 rec:=public.sports_award_receipt(p_event);
 IF NOT coalesce((rec->>'consistent')::boolean,false) THEN RAISE EXCEPTION 'ผลเดิมไม่สอดคล้อง กรุณาติดต่อแม่แอดมินก่อนเพิ่มอันดับ'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',en.id,'school_name',s.name,'entry_name',en.entry_name,'athletes', (SELECT coalesce(jsonb_agg(a.full_name ORDER BY a.roster_position NULLS LAST,a.full_name),'[]'::jsonb) FROM public.sports_athletes a WHERE a.entry_id=en.id)) ORDER BY s.name,en.id),'[]'::jsonb) INTO opts
 FROM public.sports_entries en JOIN public.sports_schools s ON s.id=en.school_id
 WHERE en.event_id=p_event AND en.competition_id=ev.competition_id AND en.status='approved'
 AND (SELECT count(*) FROM public.sports_athletes a WHERE a.entry_id=en.id AND a.status='active' AND nullif(btrim(a.full_name),'') IS NOT NULL)>=3
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificate_placements p JOIN public.sports_entries old ON old.id=p.entry_id WHERE p.event_id=p_event AND old.school_id=en.school_id)
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.school_id=en.school_id AND i.certificate_kind='award');
 RETURN jsonb_build_object('event_id',p_event,'pending',true,'updated_at',res.updated_at,'entries',opts);
END $ctx$;

-- Append a single missing bronze. No generic correction or revocation of original awards.
CREATE OR REPLACE FUNCTION public.sports_takraw_late_bronze_submit_594l93(p_event uuid,p_entry uuid,p_expected_updated_at timestamptz,p_confirm boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $submit$
DECLARE ev public.sports_events%rowtype; en public.sports_entries%rowtype; ctx jsonb; rec jsonb; old_awards jsonb; old_numbers jsonb; old_places jsonb; new_places jsonb; cfg_enabled boolean; n int;
BEGIN
 IF p_confirm IS DISTINCT FROM true OR p_entry IS NULL OR p_expected_updated_at IS NULL THEN RAISE EXCEPTION 'กรุณารับรองผลจริงและโหลดข้อมูลล่าสุด'; END IF;
 IF NOT coalesce(public.sports_cert_can_record(p_event),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์บันทึกอันดับรายการนี้' USING ERRCODE='42501'; END IF;
 SELECT e.* INTO ev FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE e.id=p_event AND e.event_code='GS3-ST-UM' AND c.slug='phayao-secondary-group-sports-2569';
 IF NOT FOUND THEN RAISE EXCEPTION 'รองรับเฉพาะตะกร้อไม่จำกัดอายุ ชาย ปี 2569'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94724);
 PERFORM 1 FROM public.sports_certificate_results WHERE event_id=p_event FOR UPDATE;
 PERFORM 1 FROM public.sports_entries WHERE event_id=p_event ORDER BY id FOR SHARE;
 PERFORM 1 FROM public.sports_athletes a WHERE a.entry_id=p_entry ORDER BY a.id FOR SHARE;
 PERFORM 1 FROM public.sports_roster_staff WHERE entry_id=p_entry FOR SHARE;
 ctx:=public.sports_takraw_late_bronze_context_594l93(p_event);
 IF NOT coalesce((ctx->>'pending')::boolean,false) OR (ctx->>'updated_at')::timestamptz IS DISTINCT FROM p_expected_updated_at OR NOT (ctx->'entries' @> jsonb_build_array(jsonb_build_object('id',p_entry))) THEN RAISE EXCEPTION 'อันดับหรือใบสมัครเปลี่ยนแปลงแล้ว กรุณาโหลดใหม่'; END IF;
 SELECT * INTO STRICT en FROM public.sports_entries WHERE id=p_entry AND event_id=p_event AND competition_id=ev.competition_id AND status='approved';
 -- Capture original award documents, official number rows, and placements for rollback safety.
 SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.id),'[]'::jsonb) INTO old_awards FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.certificate_kind='award';
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.certificate_id),'[]'::jsonb) INTO old_numbers FROM public.sports_cert_official_numbers x JOIN public.sports_certificates_issued i ON i.id=x.certificate_id WHERE i.event_id=p_event;
 SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.rank,p.slot),'[]'::jsonb) INTO old_places FROM public.sports_certificate_placements p WHERE p.event_id=p_event;
 INSERT INTO public.sports_certificate_placements(event_id,competition_id,entry_id,rank,slot) VALUES(p_event,ev.competition_id,en.id,3,2);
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
 IF NOT coalesce((rec->>'consistent')::boolean,false) OR (rec->>'ranks')::int<>4 OR (rec->>'medals')::int<>4 THEN RAISE EXCEPTION 'ผลอันดับ เหรียญ หรือเกียรติบัตรไม่ครบ ระบบคืนข้อมูลเดิม'; END IF;
 SELECT jsonb_agg(jsonb_build_object('rank',p.rank,'slot',p.slot,'entry_id',p.entry_id) ORDER BY p.rank,p.slot) INTO new_places FROM public.sports_certificate_placements p WHERE p.event_id=p_event;
 INSERT INTO public.sports_direct_award_audit_v1(event_id,competition_id,actor,placements,bronze_count) VALUES(p_event,ev.competition_id,auth.uid(),new_places,2);
 RETURN rec||jsonb_build_object('new_certificates',n,'numbering_enabled',cfg_enabled);
END $submit$;
REVOKE ALL ON FUNCTION public.sports_takraw_late_bronze_context_594l93(uuid),public.sports_takraw_late_bronze_submit_594l93(uuid,uuid,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_takraw_late_bronze_context_594l93(uuid),public.sports_takraw_late_bronze_submit_594l93(uuid,uuid,timestamptz,boolean) TO authenticated;
DO $$ BEGIN
 IF strpos(pg_get_functiondef('public.sports_direct_award_context_v1(uuid)'::regprocedure),'594L93_TAKRAW_PENDING_BRONZE')=0 THEN RAISE EXCEPTION 'STOP: context installation failed'; END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
-- Diagnostic only. No user or athlete personal data in the installation result.
SELECT 'READY_TAKRAW_LATE_BRONZE_594L93' AS status,e.event_code,
 (SELECT count(*) FROM public.sports_entries en WHERE en.event_id=e.id AND en.status='approved' AND EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.entry_id=en.id)) AS eligible_entries,
 (SELECT count(*) FROM public.sports_certificate_placements p WHERE p.event_id=e.id) AS existing_placements,
 (SELECT count(*) FROM public.sports_medals m WHERE m.event_id=e.id) AS existing_medals
FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_code='GS3-ST-UM';
