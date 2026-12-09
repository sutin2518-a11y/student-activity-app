-- v33.59.4i: direct athletics awards with explicit recipient selection.
-- Installation changes functions/schema only. No competition rows are changed.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
DECLARE x record; h text;
BEGIN
 FOR x IN SELECT * FROM (VALUES
 ('public.sports_ath_certificate_athlete_v1(uuid,uuid,uuid,text)',ARRAY['b53fd3e5049701cbcdbdaea01f7a5344']),
 ('public.sports_cert_issue_internal(uuid,text)',ARRAY['c80508f655a383ba7b7f415332541a57']),
 ('public.sports_direct_award_context_v1(uuid)',ARRAY['ef60caefc2ecb9da62ac29d5d0072e2d','b6f13506af0bd327b0fa12d480cee190']),
 ('public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean)',ARRAY['f62a6aeed327c7fe6693e12cab324270'])
 ) v(sig,hashes) LOOP
  SELECT md5(replace(prosrc,chr(13),'')) INTO h FROM pg_catalog.pg_proc WHERE oid=to_regprocedure(x.sig);
  IF h IS NULL OR NOT h=ANY(x.hashes) THEN RAISE EXCEPTION 'STOP: unexpected function % (hash %)',x.sig,h; END IF;
 END LOOP;
END $guard$;
CREATE SCHEMA sports_ath_direct_594i_private;
REVOKE ALL ON SCHEMA sports_ath_direct_594i_private FROM PUBLIC,anon,authenticated;
CREATE TABLE sports_ath_direct_594i_private.recipients(
 event_id uuid NOT NULL, entry_id uuid NOT NULL, athlete_id uuid NOT NULL,
 athlete_name text NOT NULL, actor uuid NOT NULL, selected_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(event_id,entry_id,athlete_id)
);
ALTER TABLE sports_ath_direct_594i_private.recipients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE sports_ath_direct_594i_private.recipients FROM PUBLIC,anon,authenticated;
-- Preserve participation and automatic award behavior. Only a direct selection
-- written by the checked transactional RPC below overrides the award roster.
CREATE OR REPLACE FUNCTION public.sports_ath_certificate_athlete_v1(p_event uuid,p_entry uuid,p_athlete uuid,p_kind text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN p_kind='award' AND EXISTS(SELECT 1 FROM sports_ath_direct_594i_private.recipients d WHERE d.event_id=p_event AND d.entry_id=p_entry)
 THEN EXISTS(SELECT 1 FROM sports_ath_direct_594i_private.recipients d WHERE d.event_id=p_event AND d.entry_id=p_entry AND d.athlete_id=p_athlete)
 ELSE NOT (public.sports_ath_individual_v1(p_event) OR public.sports_ath_relay_v1(p_event)) OR EXISTS(
   SELECT 1 FROM public.sports_ath_rounds r JOIN public.sports_ath_people p ON p.session_id=r.session_id
   WHERE r.event_id=p_event AND p.entry_id=p_entry AND r.state='finished'
     AND p.attendance='present' AND p.received_at IS NOT NULL AND p.result_status IS NOT NULL
     AND p.result_status<>'DNS' AND jsonb_array_length(p.roster)=CASE WHEN r.kind='relay' THEN 4 ELSE 1 END
     AND EXISTS(SELECT 1 FROM jsonb_array_elements(p.roster) a WHERE a->>'id'=p_athlete::text)
     AND (p_kind='participation' OR (p_kind='award' AND r.phase='final' AND p.result_status='OK'))
 ) END;
$$;
REVOKE ALL ON FUNCTION public.sports_ath_certificate_athlete_v1(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
-- Eligible identities: registered athletes, restricted to a verified final roster
-- when one exists; never override an existing recorded disqualification/result.
CREATE FUNCTION sports_ath_direct_594i_private.options(p_event uuid,p_entry uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE n int; final_person public.sports_ath_people%rowtype; final_state text; fixed jsonb; opts jsonb;
BEGIN
 n:=CASE WHEN public.sports_ath_relay_v1(p_event) THEN 4 ELSE 1 END;
 IF (SELECT count(*) FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.phase='final')<>1 THEN RETURN '[]'::jsonb; END IF;
 SELECT r.state INTO final_state FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.phase='final';
 SELECT p.* INTO final_person FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id WHERE r.event_id=p_event AND r.phase='final' AND p.entry_id=p_entry;
 IF final_state='finished' AND (NOT FOUND OR final_person.result_status IS DISTINCT FROM 'OK' OR final_person.attendance IS DISTINCT FROM 'present') THEN RETURN '[]'::jsonb; END IF;
 IF FOUND THEN
  IF final_person.result_status IS NOT NULL AND final_person.result_status<>'OK' THEN RETURN '[]'::jsonb; END IF;
  IF final_person.attendance='absent' AND final_person.checked_at IS NOT NULL THEN RETURN '[]'::jsonb; END IF;
  IF final_person.attendance='present' AND (final_person.checked_at IS NOT NULL OR final_person.received_at IS NOT NULL OR final_person.result_status IS NOT NULL) THEN fixed:=final_person.roster; END IF;
 END IF;
 -- A completed online qualifying stage must be respected. For individual events
 -- the same qualified person, not another member of the school, advances.
 IF EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.phase='qualifying')
 AND NOT EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=p_event AND r.phase='qualifying' AND r.state<>'finished') THEN
  IF NOT EXISTS(SELECT 1 FROM public.sports_ath_rounds r JOIN public.sports_ath_people p ON p.session_id=r.session_id WHERE r.event_id=p_event AND r.phase='qualifying' AND p.entry_id=p_entry AND p.qualified AND p.result_status='OK') THEN RETURN '[]'::jsonb; END IF;
  IF n=1 THEN
   IF (SELECT count(*) FROM public.sports_ath_rounds r JOIN public.sports_ath_people p ON p.session_id=r.session_id WHERE r.event_id=p_event AND r.phase='qualifying' AND p.entry_id=p_entry AND p.qualified AND p.result_status='OK')<>1 THEN RETURN '[]'::jsonb; END IF;
   IF fixed IS NULL THEN SELECT p.roster INTO fixed FROM public.sports_ath_rounds r JOIN public.sports_ath_people p ON p.session_id=r.session_id WHERE r.event_id=p_event AND r.phase='qualifying' AND p.entry_id=p_entry AND p.qualified AND p.result_status='OK';
   ELSIF NOT EXISTS(SELECT 1 FROM public.sports_ath_rounds r JOIN public.sports_ath_people p ON p.session_id=r.session_id WHERE r.event_id=p_event AND r.phase='qualifying' AND p.entry_id=p_entry AND p.qualified AND p.result_status='OK' AND p.roster->0->>'id'=fixed->0->>'id') THEN RETURN '[]'::jsonb; END IF;
  END IF;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.full_name,'position',a.roster_position) ORDER BY a.roster_position NULLS LAST,a.id),'[]'::jsonb) INTO opts
 FROM public.sports_athletes a JOIN public.sports_entries en ON en.id=a.entry_id
 WHERE en.id=p_entry AND en.event_id=p_event AND en.status IN ('approved','submitted')
 AND a.status='active' AND nullif(btrim(a.full_name),'') IS NOT NULL
 AND (fixed IS NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(fixed) f WHERE f->>'id'=a.id::text AND f->>'name'=a.full_name));
 IF jsonb_array_length(opts)<n OR (fixed IS NOT NULL AND (jsonb_array_length(fixed)<>n OR jsonb_array_length(opts)<>n)) THEN RETURN '[]'::jsonb; END IF;
 RETURN opts;
END $$;
REVOKE ALL ON FUNCTION sports_ath_direct_594i_private.options(uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.sports_ath_direct_context_594i(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE e public.sports_events%rowtype; n int; opts jsonb; reason text:='';
BEGIN
 SELECT ev.* INTO e FROM public.sports_events ev JOIN public.sports_competitions c ON c.id=ev.competition_id WHERE ev.id=p_event AND c.slug='phayao-secondary-group-sports-2569' AND ev.event_code LIKE 'GS3-AT-%';
 IF NOT FOUND OR auth.uid() IS NULL OR NOT coalesce(public.sports_cert_can_record(p_event),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์บันทึกอันดับกรีฑารายการนี้' USING ERRCODE='42501'; END IF;
 n:=CASE WHEN public.sports_ath_relay_v1(p_event) THEN 4 ELSE 1 END;
 IF public.sports_award_is_published(p_event) THEN reason:='ประกาศผลแล้ว';
 ELSIF e.status='draft' OR NOT (public.sports_ath_individual_v1(p_event) OR public.sports_ath_relay_v1(p_event)) THEN reason:='รายการยังไม่เปิดใช้งานหรือไม่รองรับ'; END IF;
 IF reason<>'' THEN RETURN jsonb_build_object('event_id',p_event,'allowed',false,'reason',reason,'entries','[]'::jsonb,'counts','[]'::jsonb,'athletics_direct',true,'athlete_count',n); END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',en.id,'school_name',s.name,'entry_name',en.entry_name,'athletes',(SELECT jsonb_agg(a->>'name') FROM jsonb_array_elements(o.members) a),'members',o.members) ORDER BY s.name,en.id),'[]'::jsonb) INTO opts
 FROM public.sports_entries en JOIN public.sports_schools s ON s.id=en.school_id
 CROSS JOIN LATERAL (SELECT sports_ath_direct_594i_private.options(p_event,en.id) members OFFSET 0) o
 WHERE en.event_id=p_event AND en.competition_id=e.competition_id AND en.status IN ('approved','submitted') AND jsonb_array_length(o.members)>=n;
 IF jsonb_array_length(opts)<3 THEN reason:='ใบสมัครที่เลือกได้ไม่ครบ 3 อันดับ หรือขัดกับผลที่บันทึกแล้ว'; END IF;
 RETURN jsonb_build_object('event_id',p_event,'allowed',reason='','reason',reason,'entries',opts,'counts',jsonb_build_array(1),'athletics_direct',true,'athlete_count',n);
END $$;
CREATE FUNCTION public.sports_ath_direct_submit_594i(p_event uuid,p_awards jsonb,p_confirm boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ctx jsonb; x record; en jsonb; member jsonb; n int; rec jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.sports_cert_can_record(p_event),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ประกาศผล' USING ERRCODE='42501'; END IF;
 IF p_confirm IS DISTINCT FROM true OR jsonb_typeof(p_awards) IS DISTINCT FROM 'array' OR jsonb_array_length(p_awards)<>3 THEN RAISE EXCEPTION 'ตรวจอันดับและรับรองผลทางการก่อนบันทึก'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 PERFORM 1 FROM public.sports_events WHERE id=p_event FOR SHARE;
 PERFORM 1 FROM public.sports_ath_rounds WHERE event_id=p_event ORDER BY session_id FOR UPDATE;
 PERFORM 1 FROM public.sports_entries WHERE event_id=p_event ORDER BY id FOR SHARE;
 PERFORM 1 FROM public.sports_athletes a JOIN public.sports_entries en ON en.id=a.entry_id WHERE en.event_id=p_event ORDER BY a.id FOR SHARE OF a;
 ctx:=public.sports_ath_direct_context_594i(p_event); n:=(ctx->>'athlete_count')::int;
 IF NOT coalesce((ctx->>'allowed')::boolean,false) THEN RAISE EXCEPTION 'ไม่พร้อมประกาศ: %',ctx->>'reason'; END IF;
 IF EXISTS(SELECT 1 FROM sports_ath_direct_594i_private.recipients WHERE event_id=p_event) THEN RAISE EXCEPTION 'พบข้อมูลผู้ได้รับรางวัลเดิม กรุณาตรวจสอบ'; END IF;
 IF (SELECT count(DISTINCT rank) FROM jsonb_to_recordset(p_awards) x(rank int))<>3 OR (SELECT count(DISTINCT entry_id) FROM jsonb_to_recordset(p_awards) x(entry_id uuid))<>3 THEN RAISE EXCEPTION 'อันดับหรือใบสมัครซ้ำ'; END IF;
 FOR x IN SELECT * FROM jsonb_to_recordset(p_awards) a(rank int,slot int,entry_id uuid,members jsonb) LOOP
  IF x.rank IS NULL OR x.rank NOT BETWEEN 1 AND 3 OR x.slot IS DISTINCT FROM 1 OR x.entry_id IS NULL OR jsonb_typeof(x.members) IS DISTINCT FROM 'array' OR jsonb_array_length(x.members)<>n THEN RAISE EXCEPTION 'เลือกนักกีฬาผู้ได้รับรางวัลให้ครบ % คนต่ออันดับ',n; END IF;
  SELECT v INTO en FROM jsonb_array_elements(ctx->'entries') v WHERE v->>'id'=x.entry_id::text;
  IF NOT FOUND OR (SELECT count(DISTINCT m->>'id') FROM jsonb_array_elements(x.members) m)<>n THEN RAISE EXCEPTION 'รายชื่อไม่ถูกต้องหรือซ้ำ'; END IF;
  FOR member IN SELECT * FROM jsonb_array_elements(x.members) LOOP
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(en->'members') a WHERE a->>'id'=member->>'id' AND a->>'name'=member->>'name') THEN RAISE EXCEPTION 'รายชื่อนักกีฬาเปลี่ยนหรือไม่อยู่ในใบสมัคร กรุณาโหลดใหม่'; END IF;
   INSERT INTO sports_ath_direct_594i_private.recipients(event_id,entry_id,athlete_id,athlete_name,actor) VALUES(p_event,x.entry_id,(member->>'id')::uuid,member->>'name',auth.uid());
  END LOOP;
 END LOOP;
 -- Existing publisher keeps permission, conflict, medal and certificate checks.
 -- Its internal context now resolves precisely the selected award recipients.
 rec:=public.sports_direct_award_submit_v1(p_event,p_awards,1,true);
 IF NOT coalesce((rec->>'consistent')::boolean,false) THEN RAISE EXCEPTION 'ตรวจสอบผลไม่ผ่าน'; END IF;
 IF n=1 THEN
  UPDATE public.sports_event_results r SET entry_name=d.athlete_name FROM sports_ath_direct_594i_private.recipients d WHERE d.event_id=p_event AND r.event_id=d.event_id AND r.entry_id=d.entry_id;
 END IF;
 RETURN rec;
END $$;
REVOKE ALL ON FUNCTION public.sports_ath_direct_context_594i(uuid),public.sports_ath_direct_submit_594i(uuid,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_ath_direct_context_594i(uuid),public.sports_ath_direct_submit_594i(uuid,jsonb,boolean) TO authenticated;
SELECT 'READY_DIRECT_ATHLETICS_594I' AS status,
 count(*) AS event_count,
 (SELECT count(*) FROM public.sports_entries en JOIN public.sports_events ev ON ev.id=en.event_id JOIN public.sports_competitions co ON co.id=ev.competition_id
  WHERE co.slug='phayao-secondary-group-sports-2569' AND ev.event_code='GS3-AT-009' AND en.status IN ('approved','submitted')
  AND jsonb_array_length(sports_ath_direct_594i_private.options(ev.id,en.id))>=1) AS event_109_selectable_entries
 FROM public.sports_events e JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_code LIKE 'GS3-AT-%';
NOTIFY pgrst,'reload schema';
ROLLBACK;
