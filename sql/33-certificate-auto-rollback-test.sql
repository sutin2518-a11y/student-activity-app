-- 594l: opt-in automatic numbering. Installation does not allocate any numbers.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF (SELECT count(*) FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569')<>1 OR
 to_regprocedure('public.sports_cert_number_admin()') IS NULL OR
 to_regprocedure('public.sports_cert_official_my_documents(uuid)') IS NULL OR
 to_regprocedure('public.sports_cert_official_central_documents(uuid)') IS NULL OR
 to_regprocedure('public.sports_cert_allocate_numbers(bigint[],bigint,bigint,integer)') IS NULL THEN
 RAISE EXCEPTION 'STOP: install official certificate numbering v33.59.3j first'; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS sports_cert_auto_594l_private;
REVOKE ALL ON SCHEMA sports_cert_auto_594l_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS sports_cert_auto_594l_private.config(
 competition_id uuid PRIMARY KEY REFERENCES public.sports_competitions(id),
 enabled boolean NOT NULL DEFAULT false,
 include_participation boolean NOT NULL DEFAULT false,
 template_id bigint NOT NULL REFERENCES public.sports_cert_template_versions(id),
 actor uuid NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE sports_cert_auto_594l_private.config FROM PUBLIC,anon,authenticated;
-- Same lock as existing manual allocation, range registration and template save.
-- Try-lock and skip locked rows: never delay an ongoing match to wait for numbering.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.allocate(p_comp uuid,p_event uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg sports_cert_auto_594l_private.config%rowtype; rr record; doc record; ids bigint[]; n int:=0; next_no int; capacity bigint; pending int;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM sports_cert_auto_594l_private.config WHERE competition_id=p_comp AND enabled) THEN RETURN jsonb_build_object('status','off','allocated',0); END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(259107,2569) THEN RETURN jsonb_build_object('status','busy','allocated',0); END IF;
 SELECT * INTO cfg FROM sports_cert_auto_594l_private.config WHERE competition_id=p_comp AND enabled;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','off','allocated',0); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sports_cert_template_versions t WHERE t.id=cfg.template_id AND t.competition_id=p_comp) THEN RETURN jsonb_build_object('status','template_missing','allocated',0); END IF;
 SELECT array_agg(q.id ORDER BY q.id) INTO ids FROM (
 SELECT i.id FROM public.sports_certificates_issued i
 WHERE i.competition_id=p_comp AND (p_event IS NULL OR i.event_id=p_event) AND i.is_active AND i.revoked_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers x WHERE x.certificate_id=i.id)
 AND ((i.certificate_kind='award' AND EXISTS(SELECT 1 FROM public.sports_certificate_results r JOIN public.sports_certificate_placements p ON p.event_id=r.event_id WHERE r.event_id=i.event_id AND r.competition_id=p_comp AND r.status='published' AND p.entry_id=i.entry_id AND p.rank=i.award_rank))
 OR (i.certificate_kind='participation' AND cfg.include_participation AND EXISTS(SELECT 1 FROM public.sports_certificate_event_settings s WHERE s.event_id=i.event_id AND s.competition_id=p_comp AND s.participation_released)))
 ORDER BY i.id FOR UPDATE OF i SKIP LOCKED
 ) q;
 pending:=coalesce(cardinality(ids),0);
 IF pending=0 THEN RETURN jsonb_build_object('status','ready','allocated',0); END IF;
 SELECT coalesce(sum(greatest(0,r.last_no::bigint-coalesce((SELECT max(x.number_no)::bigint+1 FROM public.sports_cert_official_numbers x WHERE x.range_id=r.id),r.first_no)+1)),0) INTO capacity
 FROM public.sports_cert_number_ranges r WHERE r.competition_id=p_comp AND r.year_be=2569 AND r.first_no>=8261;
 IF capacity<pending THEN RETURN jsonb_build_object('status','insufficient_range','allocated',0,'pending',pending,'capacity',capacity); END IF;
 FOR rr IN SELECT r.id,r.first_no,r.last_no FROM public.sports_cert_number_ranges r WHERE r.competition_id=p_comp AND r.year_be=2569 AND r.first_no>=8261 ORDER BY r.first_no,r.id LOOP
  SELECT coalesce(max(x.number_no)+1,rr.first_no) INTO next_no FROM public.sports_cert_official_numbers x WHERE x.range_id=rr.id;
  WHILE next_no<=rr.last_no AND n<pending LOOP
   INSERT INTO public.sports_cert_official_numbers(certificate_id,range_id,template_id,year_be,number_no,allocated_by)
   VALUES(ids[n+1],rr.id,cfg.template_id,2569,next_no,cfg.actor);
   n:=n+1; next_no:=next_no+1;
  END LOOP;
  EXIT WHEN n=pending;
 END LOOP;
 IF n<>pending THEN RAISE EXCEPTION 'allocation incomplete'; END IF;
 RETURN jsonb_build_object('status','ready','allocated',n);
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.allocate(uuid,uuid) FROM PUBLIC,anon,authenticated;
-- Existing issuance functions remain untouched: athlete/coach selection, bronze ties and revocations stay authoritative.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.on_issue() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r record; report jsonb;
BEGIN
 FOR r IN SELECT DISTINCT n.competition_id,n.event_id FROM new_documents n JOIN sports_cert_auto_594l_private.config c ON c.competition_id=n.competition_id AND c.enabled LOOP
  BEGIN
   report:=sports_cert_auto_594l_private.allocate(r.competition_id,r.event_id);
  EXCEPTION WHEN OTHERS THEN RAISE WARNING '594l auto numbering deferred: %',SQLSTATE;
  END;
 END LOOP;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.on_issue() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS sports_cert_auto_594l_issue ON public.sports_certificates_issued;
CREATE TRIGGER sports_cert_auto_594l_issue AFTER INSERT ON public.sports_certificates_issued REFERENCING NEW TABLE AS new_documents FOR EACH STATEMENT EXECUTE FUNCTION sports_cert_auto_594l_private.on_issue();
CREATE OR REPLACE FUNCTION public.sports_cert_auto_status_594l() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); cfg sports_cert_auto_594l_private.config%rowtype;
BEGIN
 SELECT * INTO cfg FROM sports_cert_auto_594l_private.config WHERE competition_id=c;
 RETURN jsonb_build_object('enabled',coalesce(cfg.enabled,false),'include_participation',coalesce(cfg.include_participation,false),'template_id',cfg.template_id,
 'pending_award',(SELECT count(*) FROM public.sports_certificates_issued i WHERE i.competition_id=c AND i.certificate_kind='award' AND i.is_active AND i.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n WHERE n.certificate_id=i.id)),
 'published_without_award_docs',(SELECT count(*) FROM public.sports_certificate_results r WHERE r.competition_id=c AND r.status='published' AND NOT EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.event_id=r.event_id AND i.certificate_kind='award' AND i.is_active AND i.revoked_at IS NULL)));
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_auto_config_594l(p_enable boolean,p_participation boolean,p_template bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); result jsonb;
BEGIN
 IF p_enable IS NULL OR p_participation IS NULL THEN RAISE EXCEPTION 'invalid configuration'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(259107,2569);
 IF NOT p_enable THEN UPDATE sports_cert_auto_594l_private.config SET enabled=false,changed_at=now() WHERE competition_id=c; RETURN jsonb_build_object('status','off','allocated',0); END IF;
 IF p_template IS NULL OR p_template IS DISTINCT FROM (SELECT max(id) FROM public.sports_cert_template_versions WHERE competition_id=c) THEN RAISE EXCEPTION 'บันทึกและตรวจแม่แบบล่าสุดก่อนเปิดระบบ'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sports_cert_number_ranges WHERE competition_id=c AND year_be=2569 AND first_no=8261) THEN RAISE EXCEPTION 'เพิ่มช่วงเลขที่ สพม. อนุมัติ เริ่ม 8261 ก่อน'; END IF;
 INSERT INTO sports_cert_auto_594l_private.config(competition_id,enabled,include_participation,template_id,actor) VALUES(c,true,p_participation,p_template,auth.uid())
 ON CONFLICT(competition_id) DO UPDATE SET enabled=true,include_participation=excluded.include_participation,template_id=excluded.template_id,actor=excluded.actor,changed_at=now();
 -- Explicit admin activation also backfills all already-issued eligible documents.
 result:=sports_cert_auto_594l_private.allocate(c,NULL); RETURN result;
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_auto_backfill_594l() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin();
BEGIN RETURN sports_cert_auto_594l_private.allocate(c,NULL); END $$;
-- Read-through retry: existing access RPC must succeed before numbering; returned rows still use the original permission checks.
CREATE OR REPLACE FUNCTION public.sports_cert_auto_my_documents_594l(p_event uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE docs jsonb; c uuid;
BEGIN
 docs:=public.sports_cert_official_my_documents(p_event);
 SELECT competition_id INTO c FROM public.sports_events WHERE id=p_event;
 BEGIN PERFORM sports_cert_auto_594l_private.allocate(c,p_event); EXCEPTION WHEN OTHERS THEN RAISE WARNING '594l numbering retry deferred: %',SQLSTATE; END;
 RETURN public.sports_cert_official_my_documents(p_event);
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_auto_central_documents_594l(p_event uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE docs jsonb; c uuid;
BEGIN
 docs:=public.sports_cert_official_central_documents(p_event);
 SELECT competition_id INTO c FROM public.sports_events WHERE id=p_event;
 BEGIN PERFORM sports_cert_auto_594l_private.allocate(c,p_event); EXCEPTION WHEN OTHERS THEN RAISE WARNING '594l numbering retry deferred: %',SQLSTATE; END;
 RETURN public.sports_cert_official_central_documents(p_event);
END $$;
REVOKE ALL ON FUNCTION public.sports_cert_auto_status_594l(),public.sports_cert_auto_config_594l(boolean,boolean,bigint),public.sports_cert_auto_backfill_594l(),public.sports_cert_auto_my_documents_594l(uuid),public.sports_cert_auto_central_documents_594l(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_auto_status_594l(),public.sports_cert_auto_config_594l(boolean,boolean,bigint),public.sports_cert_auto_backfill_594l(),public.sports_cert_auto_my_documents_594l(uuid),public.sports_cert_auto_central_documents_594l(uuid) TO authenticated;
SELECT 'READY_AUTO_CERT_594L' AS status,
 (SELECT count(*) FROM public.sports_certificate_results r JOIN public.sports_competitions c ON c.id=r.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND r.status='published') AS published_events,
 (SELECT count(*) FROM public.sports_certificates_issued i JOIN public.sports_competitions c ON c.id=i.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND i.is_active AND i.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n WHERE n.certificate_id=i.id)) AS unnumbered_documents,
 (SELECT count(*) FROM public.sports_cert_number_ranges r JOIN public.sports_competitions c ON c.id=r.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND r.year_be=2569 AND r.first_no=8261) AS range_8261_exists;
NOTIFY pgrst,'reload schema';
ROLLBACK;
