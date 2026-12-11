-- v33.59.4L.4: sport-ordered initial automatic numbering. No issuance at install.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ DECLARE f record; h text; BEGIN
 IF to_regprocedure('sports_cert_auto_594l_private.sync_participation_594l2(uuid,uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'STOP: install SQL 41 first'; END IF;
 FOR f IN SELECT * FROM (VALUES
('sports_cert_auto_594l_private.allocate(uuid,uuid)','f0aa29b80269e04d46dd283a25db54f8','1bb62be7736906760e707943e0c81e66'),
('sports_cert_auto_594l_private.on_issue()','6040c62b617be64786182803e294e25f','82c89836feaba5345c51b8f7b684daf9'),
('public.sports_cert_auto_config_594l(boolean,boolean,bigint)','06c3b869199f68e23c0033b0c71ef0cc','6e87725ccba46ed1bfbbda9cb1b92052')
 ) x(signature,old_hash,new_hash) LOOP
 SELECT md5(btrim(replace(p.prosrc,chr(13),''), E' \n\r\t')) INTO h FROM pg_catalog.pg_proc p WHERE p.oid=to_regprocedure(f.signature) AND p.prosecdef;
 IF h IS NULL OR h NOT IN(f.old_hash,f.new_hash) THEN RAISE EXCEPTION 'STOP: unexpected function % (hash %)',f.signature,h; END IF;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.allocate(p_comp uuid,p_event uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg sports_cert_auto_594l_private.config%rowtype; ids bigint[]; pending int;
 managed_id bigint; managed_last int; next_no bigint; end_no bigint;
 marker constant text:='594L.1: automatic count-based internal register (administrator authorized)';
BEGIN
 IF NOT EXISTS(SELECT 1 FROM sports_cert_auto_594l_private.config WHERE competition_id=p_comp AND enabled) THEN RETURN jsonb_build_object('status','off','allocated',0); END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(259107,2569) THEN RETURN jsonb_build_object('status','busy','allocated',0); END IF;
 SELECT * INTO cfg FROM sports_cert_auto_594l_private.config WHERE competition_id=p_comp AND enabled;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','off','allocated',0); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sports_cert_template_versions t WHERE t.id=cfg.template_id AND t.competition_id=p_comp) THEN RETURN jsonb_build_object('status','template_missing','allocated',0); END IF;
 SELECT array_agg(q.id ORDER BY q.sport_order,q.event_code,q.school_name,q.recipient_type,q.recipient_name,q.id) INTO ids FROM (
 SELECT i.id,CASE split_part(e.event_code,'-',2) WHEN 'FB' THEN 1 WHEN 'FS' THEN 2 WHEN 'BB' THEN 3 WHEN 'VB' THEN 4 WHEN 'ST' THEN 5 WHEN 'PT' THEN 6 WHEN 'TT' THEN 7 WHEN 'BX' THEN 8 WHEN 'AT' THEN 9 WHEN 'ES' THEN 10 ELSE 99 END AS sport_order,e.event_code,i.school_name,i.recipient_type,i.recipient_name FROM public.sports_certificates_issued i JOIN public.sports_events e ON e.id=i.event_id AND e.competition_id=i.competition_id
 WHERE i.competition_id=p_comp AND (p_event IS NULL OR i.event_id=p_event) AND i.is_active AND i.revoked_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers x WHERE x.certificate_id=i.id)
 AND ((i.certificate_kind='award' AND EXISTS(SELECT 1 FROM public.sports_certificate_results r JOIN public.sports_certificate_placements p ON p.event_id=r.event_id WHERE r.event_id=i.event_id AND r.competition_id=p_comp AND r.status='published' AND p.entry_id=i.entry_id AND p.rank=i.award_rank))
 OR (i.certificate_kind='participation' AND cfg.include_participation AND EXISTS(SELECT 1 FROM public.sports_certificate_event_settings s WHERE s.event_id=i.event_id AND s.competition_id=p_comp AND s.participation_released)))
 ORDER BY i.id FOR UPDATE OF i SKIP LOCKED
 ) q;
 pending:=coalesce(cardinality(ids),0);
 IF pending=0 THEN RETURN jsonb_build_object('status','ready','allocated',0); END IF;
 -- Only this dedicated range can grow. Never resize or claim someone else's allocated range.
 SELECT r.id,r.last_no INTO managed_id,managed_last FROM public.sports_cert_number_ranges r
 WHERE r.competition_id=p_comp AND r.year_be=2569 AND r.first_no=8261 AND r.reference=marker;
 IF EXISTS(SELECT 1 FROM public.sports_cert_number_ranges r WHERE r.year_be=2569 AND r.last_no>=8261 AND (managed_id IS NULL OR r.id<>managed_id))
 OR EXISTS(SELECT 1 FROM public.sports_cert_official_numbers x WHERE x.year_be=2569 AND x.number_no>=8261 AND (managed_id IS NULL OR x.range_id<>managed_id)) THEN
  RETURN jsonb_build_object('status','range_conflict','allocated',0,'pending',pending);
 END IF;
 SELECT coalesce(max(x.number_no)::bigint+1,8261) INTO next_no FROM public.sports_cert_official_numbers x WHERE x.range_id=managed_id;
 end_no:=next_no+pending-1;
 IF end_no-8261>=100000 THEN RETURN jsonb_build_object('status','range_limit','allocated',0,'pending',pending); END IF;
 IF managed_id IS NULL THEN
  INSERT INTO public.sports_cert_number_ranges(competition_id,year_be,first_no,last_no,reference,created_by)
  VALUES(p_comp,2569,8261,end_no::int,marker,cfg.actor) RETURNING id INTO managed_id;
 ELSIF managed_last<end_no THEN
  UPDATE public.sports_cert_number_ranges SET last_no=end_no::int WHERE id=managed_id;
 END IF;
 INSERT INTO public.sports_cert_official_numbers(certificate_id,range_id,template_id,year_be,number_no,allocated_by)
 SELECT u.id,managed_id,cfg.template_id,2569,(next_no+u.ord-1)::int,cfg.actor
 FROM unnest(ids) WITH ORDINALITY u(id,ord);
 RETURN jsonb_build_object('status','ready','allocated',pending,'first_no',next_no,'last_no',end_no);
END $$;
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.on_issue() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r record; report jsonb;
BEGIN
 IF pg_catalog.current_setting('sports_cert_594l4.defer_numbering',true)='on' THEN RETURN NULL; END IF;
 FOR r IN SELECT DISTINCT n.competition_id,n.event_id FROM new_documents n JOIN sports_cert_auto_594l_private.config c ON c.competition_id=n.competition_id AND c.enabled LOOP
  BEGIN
   report:=sports_cert_auto_594l_private.allocate(r.competition_id,r.event_id);
  EXCEPTION WHEN OTHERS THEN RAISE WARNING '594l auto numbering deferred: %',SQLSTATE;
  END;
 END LOOP;
 RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_auto_config_594l(p_enable boolean,p_participation boolean,p_template bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); result jsonb; before_count bigint; after_count bigint; previous_defer text;
BEGIN
 IF p_enable IS NULL OR p_participation IS NULL THEN RAISE EXCEPTION 'invalid configuration'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(259107,2569);
 IF NOT p_enable THEN UPDATE sports_cert_auto_594l_private.config SET enabled=false,changed_at=now() WHERE competition_id=c; RETURN jsonb_build_object('status','off','allocated',0); END IF;
 IF p_template IS NULL OR p_template IS DISTINCT FROM (SELECT max(id) FROM public.sports_cert_template_versions WHERE competition_id=c) THEN RAISE EXCEPTION 'บันทึกและตรวจแม่แบบล่าสุดก่อนเปิดระบบ'; END IF;
 -- Authorization remains an explicit admin action; no manual end number required.
 IF EXISTS(SELECT 1 FROM public.sports_cert_number_ranges r WHERE r.year_be=2569 AND r.last_no>=8261
 AND NOT (r.competition_id=c AND r.first_no=8261 AND r.reference='594L.1: automatic count-based internal register (administrator authorized)')) THEN
 RAISE EXCEPTION 'STOP: พบช่วงเลขเดิมตั้งแต่ 8261 ต้องตรวจสอบก่อนเปิดระบบ'; END IF;
 INSERT INTO sports_cert_auto_594l_private.config(competition_id,enabled,include_participation,template_id,actor) VALUES(c,true,p_participation,p_template,auth.uid())
 ON CONFLICT(competition_id) DO UPDATE SET enabled=true,include_participation=excluded.include_participation,template_id=excluded.template_id,actor=excluded.actor,changed_at=now();
 -- Explicit admin activation also backfills all already-issued eligible documents.
 SELECT count(*) INTO before_count FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c;
 previous_defer:=coalesce(pg_catalog.current_setting('sports_cert_594l4.defer_numbering',true),'');
 PERFORM pg_catalog.set_config('sports_cert_594l4.defer_numbering','on',true);
 PERFORM sports_cert_auto_594l_private.sync_participation_594l2(c,NULL,NULL);
 PERFORM pg_catalog.set_config('sports_cert_594l4.defer_numbering',previous_defer,true);
 IF before_count=0 AND p_participation AND EXISTS(SELECT 1 FROM sports_cert_auto_594l_private.participation_candidates(c,NULL,NULL)) THEN
  RAISE EXCEPTION 'STOP: ยังมีรายชื่อเข้าร่วมที่สร้างไม่ครบ กรุณาลองเปิดระบบอีกครั้ง';
 END IF;
 result:=sports_cert_auto_594l_private.allocate(c,NULL);
 IF result->>'status' <> 'ready' THEN RAISE EXCEPTION 'STOP: %',result->>'status'; END IF;
 IF before_count=0 AND EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.competition_id=c AND i.is_active AND i.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers x WHERE x.certificate_id=i.id) AND ((i.certificate_kind='award' AND EXISTS(SELECT 1 FROM public.sports_certificate_results r JOIN public.sports_certificate_placements p ON p.event_id=r.event_id WHERE r.event_id=i.event_id AND r.competition_id=c AND r.status='published' AND p.entry_id=i.entry_id AND p.rank=i.award_rank))
 OR (i.certificate_kind='participation' AND p_participation AND EXISTS(SELECT 1 FROM public.sports_certificate_event_settings s WHERE s.event_id=i.event_id AND s.competition_id=c AND s.participation_released)))) THEN
 RAISE EXCEPTION 'STOP: มีเกียรติบัตรที่ยังล็อกอยู่ กรุณาลองเปิดระบบอีกครั้ง'; END IF;
 SELECT count(*) INTO after_count FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c;
 RETURN result || jsonb_build_object('allocated',after_count-before_count);
END $$;

REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.allocate(uuid,uuid),sports_cert_auto_594l_private.on_issue() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.sports_cert_auto_config_594l(boolean,boolean,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_auto_config_594l(boolean,boolean,bigint) TO authenticated;
WITH c AS (SELECT id FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569'), existing AS (
 SELECT i.id,i.is_active,i.revoked_at,i.certificate_kind,n.number_no FROM public.sports_certificates_issued i JOIN c ON c.id=i.competition_id LEFT JOIN public.sports_cert_official_numbers n ON n.certificate_id=i.id
 ) SELECT 'READY_SPORT_NUMBERING_594L4' AS status,
 (SELECT count(*) FROM existing WHERE number_no IS NOT NULL) AS already_numbered,
 (SELECT count(*) FROM existing WHERE is_active AND revoked_at IS NULL AND number_no IS NULL) AS existing_pending,
 (SELECT count(*) FROM c CROSS JOIN LATERAL sports_cert_auto_594l_private.participation_candidates(c.id,NULL,NULL)) AS new_participation_candidates,
 (SELECT coalesce(max(number_no)+1,8261) FROM existing WHERE number_no>=8261) AS next_no_in_competition,
 (SELECT coalesce(bool_or(enabled),false) FROM sports_cert_auto_594l_private.config JOIN c ON c.id=competition_id) AS auto_enabled;
NOTIFY pgrst,'reload schema';
ROLLBACK;
