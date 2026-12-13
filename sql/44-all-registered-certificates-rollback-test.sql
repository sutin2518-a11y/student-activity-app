-- v33.59.4L.6 | School-registration based certificates (all eligible active registrations).
-- Initial seed only: no official numbers allocated, no changes to results or registrations.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
DO $$ DECLARE c uuid; BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 PERFORM pg_catalog.pg_advisory_xact_lock(259107,2569);
 IF to_regprocedure('sports_cert_auto_594l_private.participation_candidates(uuid,uuid,uuid)') IS NULL
 OR to_regprocedure('sports_cert_auto_594l_private.sync_participation_594l2(uuid,uuid,uuid)') IS NULL
 OR to_regprocedure('sports_cert_auto_594l_private.allocate(uuid,uuid)') IS NULL
 OR strpos(pg_get_functiondef('public.sports_cert_auto_config_594l(boolean,boolean,bigint)'::regprocedure),'sports_cert_594l4.defer_numbering')=0 THEN
  RAISE EXCEPTION 'STOP: install SQL 41 and 43 first';
 END IF;
 IF EXISTS(SELECT 1 FROM sports_cert_auto_594l_private.config WHERE competition_id=c AND enabled) THEN RAISE EXCEPTION 'STOP: pause automatic numbering in central admin first'; END IF;
 -- This seed is intentionally for the initial setup before any official certificate numbers.
 IF EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c) THEN RAISE EXCEPTION 'STOP: official numbers already exist; audit migration before applying'; END IF;
END $$;

-- Registration roster: every active athlete row, including reserves, plus coaches
-- deduplicated per school/event. No dependence on result, placement, or call-room status.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.registered_roster_594l6(p_comp uuid,p_event uuid,p_school uuid)
RETURNS TABLE(event_id uuid,entry_id uuid,school_id uuid,recipient_type text,recipient_key text,recipient_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH entries AS (
  SELECT en.* FROM public.sports_entries en
  JOIN public.sports_events e ON e.id=en.event_id AND e.competition_id=en.competition_id
  JOIN public.sports_competitions c ON c.id=en.competition_id AND c.slug='phayao-secondary-group-sports-2569'
  WHERE en.competition_id=p_comp AND (p_event IS NULL OR en.event_id=p_event) AND (p_school IS NULL OR en.school_id=p_school)
  AND en.status IN ('approved','submitted') AND e.status IS DISTINCT FROM 'cancelled'
  AND e.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|BX|AT|ES)-'
 ), athletes AS (
  SELECT en.event_id,en.id entry_id,en.school_id,'athlete'::text recipient_type,
   'reg-athlete:'||a.id::text recipient_key,btrim(a.full_name) recipient_name
  FROM entries en JOIN public.sports_athletes a ON a.entry_id=en.id
  WHERE a.status='active' AND nullif(btrim(a.full_name),'') IS NOT NULL
 ), coaches AS (
  SELECT en.event_id,en.id entry_id,en.school_id,'coach'::text recipient_type,
   'reg-coach:'||md5(regexp_replace(lower(btrim(staff.person->>'name')),'[[:space:]]+','','g')) recipient_key,btrim(staff.person->>'name') recipient_name
  FROM entries en LEFT JOIN public.sports_roster_staff st ON st.entry_id=en.id
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(st.coaches)='array' AND st.coaches<>'[]'::jsonb THEN st.coaches
   ELSE jsonb_build_array(jsonb_build_object('name',en.coach_name),jsonb_build_object('name',to_jsonb(en)->>'assistant_coach')) END) WITH ORDINALITY staff(person,pos)
  WHERE nullif(btrim(staff.person->>'name'),'') IS NOT NULL
 ), coach_unique AS (
  SELECT DISTINCT ON (x.event_id,x.school_id,regexp_replace(lower(x.recipient_name),'[[:space:]]+','','g')) x.* FROM coaches x
  ORDER BY x.event_id,x.school_id,regexp_replace(lower(x.recipient_name),'[[:space:]]+','','g'),x.entry_id,x.recipient_key
 )
 SELECT * FROM athletes UNION ALL SELECT * FROM coach_unique
$$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.registered_roster_594l6(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;

-- Keep existing award/revoked/replacement history. An athlete's name is matched within
-- its entry, a coach within the school/event. Never use an athlete's name across schools.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.participation_candidates(p_comp uuid,p_event uuid,p_school uuid)
RETURNS TABLE(event_id uuid,entry_id uuid,school_id uuid,recipient_type text,recipient_key text,recipient_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT x.* FROM sports_cert_auto_594l_private.registered_roster_594l6(p_comp,p_event,p_school) x
 WHERE NOT EXISTS(SELECT 1 FROM public.sports_certificates_issued i
  WHERE i.competition_id=p_comp AND i.event_id=x.event_id AND i.school_id=x.school_id AND i.recipient_type=x.recipient_type
  AND ((i.entry_id=x.entry_id AND i.recipient_key=x.recipient_key) OR
   ((x.recipient_type='coach' OR i.entry_id=x.entry_id) AND regexp_replace(lower(btrim(i.recipient_name)),'[[:space:]]+','','g')=regexp_replace(lower(btrim(x.recipient_name)),'[[:space:]]+','','g'))))
$$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.participation_candidates(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.seed_registered_594l6(p_comp uuid,p_event uuid,p_school uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.sports_certificates_issued(competition_id,event_id,entry_id,school_id,recipient_type,recipient_key,recipient_name,school_name,event_name,competition_name,certificate_title,award_rank,certificate_kind,signer_name,signer_position)
 SELECT p_comp,x.event_id,x.entry_id,x.school_id,x.recipient_type,x.recipient_key,x.recipient_name,s.name,e.sport_name,c.name,coalesce(cs.title,'เกียรติบัตร'),NULL,'participation',coalesce(cs.signer_name,''),coalesce(cs.signer_position,'')
 FROM sports_cert_auto_594l_private.participation_candidates(p_comp,p_event,p_school) x
 JOIN public.sports_events e ON e.id=x.event_id JOIN public.sports_schools s ON s.id=x.school_id JOIN public.sports_competitions c ON c.id=p_comp
 LEFT JOIN public.sports_certificate_settings cs ON cs.competition_id=p_comp
 ON CONFLICT(event_id,entry_id,recipient_type,recipient_key,certificate_kind) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.seed_registered_594l6(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;

-- Reuse existing central switch, permissions, numbering and school download RPCs.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.sync_participation_594l2(p_comp uuid,p_event uuid,p_school uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg sports_cert_auto_594l_private.config%rowtype; ev record; n integer:=0; previous_defer text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.sports_competitions WHERE id=p_comp AND slug='phayao-secondary-group-sports-2569') THEN RETURN 0; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(259107,2569) THEN RETURN 0; END IF;
 SELECT * INTO cfg FROM sports_cert_auto_594l_private.config WHERE competition_id=p_comp AND enabled AND include_participation;
 IF NOT FOUND THEN RETURN 0; END IF;
 previous_defer:=coalesce(pg_catalog.current_setting('sports_cert_594l4.defer_numbering',true),'');
 PERFORM pg_catalog.set_config('sports_cert_594l4.defer_numbering','on',true);
 FOR ev IN SELECT DISTINCT x.event_id id FROM sports_cert_auto_594l_private.registered_roster_594l6(p_comp,p_event,p_school) x ORDER BY x.event_id LOOP
  IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtext(ev.id::text),94723) THEN CONTINUE; END IF;
  INSERT INTO public.sports_certificate_event_settings(event_id,competition_id,participation_released,released_at,released_by)
  VALUES(ev.id,p_comp,true,now(),cfg.actor) ON CONFLICT(event_id) DO UPDATE SET participation_released=true,released_at=excluded.released_at,released_by=excluded.released_by WHERE NOT public.sports_certificate_event_settings.participation_released;
  n:=n+sports_cert_auto_594l_private.seed_registered_594l6(p_comp,ev.id,p_school);
 END LOOP;
 PERFORM pg_catalog.set_config('sports_cert_594l4.defer_numbering',previous_defer,true);
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.sync_participation_594l2(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;

-- If a later published award produces an award certificate, withdraw the earlier
-- registration-based participation document for the same recipient/event, retaining
-- its original row and official number (if any). Never recycle that number.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.supersede_participation_594l6()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE public.sports_certificates_issued i SET is_active=false,revoked_at=now(),revoked_by=auth.uid(),revocation_reason='ได้รับเกียรติบัตรรางวัลในรายการเดียวกัน (594L.6)'
 WHERE i.certificate_kind='participation' AND i.is_active AND i.revoked_at IS NULL
 AND EXISTS(SELECT 1 FROM new_awards a JOIN public.sports_competitions c ON c.id=a.competition_id AND c.slug='phayao-secondary-group-sports-2569'
  WHERE a.certificate_kind='award' AND a.is_active AND a.revoked_at IS NULL AND a.competition_id=i.competition_id AND a.event_id=i.event_id AND a.school_id=i.school_id AND a.recipient_type=i.recipient_type
  AND (a.recipient_type='coach' OR a.entry_id=i.entry_id)
  AND regexp_replace(lower(btrim(a.recipient_name)),'[[:space:]]+','','g')=regexp_replace(lower(btrim(i.recipient_name)),'[[:space:]]+','','g'));
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.supersede_participation_594l6() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS sports_cert_00_supersede_participation_594l6 ON public.sports_certificates_issued;
CREATE TRIGGER sports_cert_00_supersede_participation_594l6 AFTER INSERT ON public.sports_certificates_issued REFERENCING NEW TABLE AS new_awards FOR EACH STATEMENT EXECUTE FUNCTION sports_cert_auto_594l_private.supersede_participation_594l6();

-- Capture counts and seed without releasing or numbering. Transaction rollback test
-- executes the same statements as apply. Existing registrations/results are untouched.
CREATE TEMP TABLE cert_594l6_before ON COMMIT DROP AS
SELECT i.id,i.certificate_kind,i.is_active,i.revoked_at FROM public.sports_certificates_issued i JOIN public.sports_competitions c ON c.id=i.competition_id WHERE c.slug='phayao-secondary-group-sports-2569';
DO $$ DECLARE c uuid; ev record; BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 PERFORM pg_catalog.set_config('sports_cert_594l4.defer_numbering','on',true);
 FOR ev IN SELECT DISTINCT x.event_id id FROM sports_cert_auto_594l_private.registered_roster_594l6(c,NULL,NULL) x ORDER BY x.event_id LOOP
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(ev.id::text),94723);
  PERFORM sports_cert_auto_594l_private.seed_registered_594l6(c,ev.id,NULL);
 END LOOP;
 IF EXISTS(SELECT 1 FROM sports_cert_auto_594l_private.participation_candidates(c,NULL,NULL)) THEN RAISE EXCEPTION 'STOP: not all missing registrations were created'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c) THEN RAISE EXCEPTION 'STOP: unexpected official numbers'; END IF;
 IF EXISTS(SELECT 1 FROM pg_temp.cert_594l6_before b LEFT JOIN public.sports_certificates_issued i ON i.id=b.id WHERE i.id IS NULL OR i.certificate_kind IS DISTINCT FROM b.certificate_kind OR i.is_active IS DISTINCT FROM b.is_active OR i.revoked_at IS DISTINCT FROM b.revoked_at) THEN RAISE EXCEPTION 'STOP: existing certificate changed'; END IF;
END $$;
-- One receipt per sport + total. Covers active athlete registration rows and deduplicated coaches.
WITH c AS (SELECT id FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569'),
 roster AS (SELECT x.*,split_part(e.event_code,'-',2) sport FROM c CROSS JOIN LATERAL sports_cert_auto_594l_private.registered_roster_594l6(c.id,NULL,NULL) x JOIN public.sports_events e ON e.id=x.event_id),
 coverage AS (
 SELECT x.*,EXISTS(SELECT 1 FROM public.sports_certificates_issued i JOIN c ON i.competition_id=c.id
  WHERE i.event_id=x.event_id AND i.school_id=x.school_id AND i.recipient_type=x.recipient_type AND i.is_active AND i.revoked_at IS NULL
  AND ((i.entry_id=x.entry_id AND i.recipient_key=x.recipient_key) OR ((x.recipient_type='coach' OR i.entry_id=x.entry_id)
  AND regexp_replace(lower(btrim(i.recipient_name)),'[[:space:]]+','','g')=regexp_replace(lower(btrim(x.recipient_name)),'[[:space:]]+','','g')))) has_active FROM roster x
 ),
 dashboard AS (SELECT split_part(e.event_code,'-',2) sport,count(*) dashboard_approved_rows FROM c JOIN public.sports_entries en ON en.competition_id=c.id AND en.status='approved' JOIN public.sports_athletes a ON a.entry_id=en.id JOIN public.sports_events e ON e.id=en.event_id GROUP BY 1),
 r AS (SELECT sport,count(*) FILTER(WHERE recipient_type='athlete') athletes,count(*) FILTER(WHERE recipient_type='coach') coaches,count(*) FILTER(WHERE NOT has_active) history_only FROM coverage GROUP BY sport),
 docs AS (SELECT i.*,split_part(e.event_code,'-',2) sport FROM c JOIN public.sports_certificates_issued i ON i.competition_id=c.id JOIN public.sports_events e ON e.id=i.event_id WHERE i.is_active AND i.revoked_at IS NULL),
 d AS (SELECT sport,count(*) FILTER(WHERE certificate_kind='award') awards,count(*) FILTER(WHERE certificate_kind='participation') participation,count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM pg_temp.cert_594l6_before b WHERE b.id=docs.id)) added,count(*) pending FROM docs GROUP BY sport),
 report AS (SELECT coalesce(r.sport,d.sport,dashboard.sport) sport,coalesce(r.athletes,0) registered_athletes,coalesce(r.coaches,0) registered_coaches,coalesce(d.awards,0) award_docs,coalesce(d.participation,0) participation_docs,coalesce(d.added,0) new_docs,coalesce(d.pending,0) pending_numbers,coalesce(r.history_only,0) roster_without_active_doc,coalesce(dashboard.dashboard_approved_rows,0) dashboard_approved_rows FROM r FULL JOIN d USING(sport) FULL JOIN dashboard USING(sport))
SELECT 'READY_REGISTERED_CERT_594L6' status,sport,registered_athletes,registered_coaches,award_docs,participation_docs,new_docs,pending_numbers,roster_without_active_doc,dashboard_approved_rows FROM report
UNION ALL SELECT 'READY_REGISTERED_CERT_594L6','TOTAL',sum(registered_athletes),sum(registered_coaches),sum(award_docs),sum(participation_docs),sum(new_docs),sum(pending_numbers),sum(roster_without_active_doc),sum(dashboard_approved_rows) FROM report ORDER BY sport;
NOTIFY pgrst,'reload schema';

ROLLBACK;
