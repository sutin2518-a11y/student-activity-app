-- 594L.2: registration-based participation after published results. Installation only.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF to_regprocedure('sports_cert_auto_594l_private.allocate(uuid,uuid)') IS NULL OR to_regprocedure('public.sports_cert_auto_config_594l(boolean,boolean,bigint)') IS NULL OR (SELECT count(*) FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569')<>1 THEN RAISE EXCEPTION 'STOP: install SQL 37 first'; END IF;
END $$;
-- Private candidate source; no names returned without permission checks.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.participation_candidates(p_comp uuid,p_event uuid,p_school uuid)
RETURNS TABLE(event_id uuid,entry_id uuid,school_id uuid,recipient_type text,recipient_key text,recipient_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH entries AS (
 SELECT en.id,en.event_id,en.school_id,en.coach_name,e.event_code FROM public.sports_entries en
 JOIN public.sports_events e ON e.id=en.event_id AND e.competition_id=en.competition_id
 JOIN public.sports_certificate_results r ON r.event_id=e.id AND r.competition_id=e.competition_id AND r.status='published'
 WHERE en.competition_id=p_comp AND (p_event IS NULL OR en.event_id=p_event) AND (p_school IS NULL OR en.school_id=p_school)
 AND en.status IN ('approved','submitted') AND e.status IS DISTINCT FROM 'cancelled'
 AND e.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|BX|AT|ES)-'
 AND NOT EXISTS(SELECT 1 FROM public.sports_certificate_placements p WHERE p.event_id=e.id AND p.entry_id=en.id)
 ), athletes AS (
 SELECT en.event_id,en.id entry_id,en.school_id,'athlete'::text recipient_type,'athlete:'||a.roster_position::text recipient_key,btrim(a.full_name) recipient_name
 FROM entries en JOIN public.sports_athletes a ON a.entry_id=en.id
 WHERE a.status='active' AND nullif(btrim(a.full_name),'') IS NOT NULL AND a.roster_position IS NOT NULL
 -- For athletics, when the saved call-room roster establishes who actually competed,
 -- prefer it; otherwise allow the active registration roster as requested by admin.
 AND (en.event_code NOT LIKE 'GS3-AT-%' OR EXISTS(
 SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id
 WHERE r.event_id=en.event_id AND p.entry_id=en.id AND p.attendance='present' AND p.result_status IS DISTINCT FROM 'DNS'
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.roster)='array' THEN p.roster ELSE '[]'::jsonb END) j WHERE j->>'id'=a.id::text)
 ) OR NOT EXISTS(
 SELECT 1 FROM public.sports_ath_people p JOIN public.sports_ath_rounds r ON r.session_id=p.session_id
 WHERE r.event_id=en.event_id AND p.entry_id=en.id AND (p.attendance IN ('present','absent') OR p.result_status='DNS')
 ))
 ), coaches AS (
 SELECT en.event_id,en.id entry_id,en.school_id,'coach'::text recipient_type,'coach:'||staff.pos::text recipient_key,btrim(staff.person->>'name') recipient_name
 FROM entries en LEFT JOIN public.sports_roster_staff st ON st.entry_id=en.id
 CROSS JOIN LATERAL jsonb_array_elements(coalesce(nullif(st.coaches,'[]'::jsonb),CASE WHEN nullif(btrim(en.coach_name),'') IS NOT NULL THEN jsonb_build_array(jsonb_build_object('name',en.coach_name)) ELSE '[]'::jsonb END)) WITH ORDINALITY staff(person,pos)
 WHERE nullif(btrim(staff.person->>'name'),'') IS NOT NULL
 AND EXISTS(SELECT 1 FROM athletes a WHERE a.entry_id=en.id)
 ), candidates AS (
 SELECT x.*,regexp_replace(lower(btrim(x.recipient_name)),'[[:space:]]+','','g') name_key FROM (SELECT * FROM athletes UNION ALL SELECT * FROM coaches) x
 ), dedup AS (
 SELECT DISTINCT ON (x.event_id,x.school_id,x.recipient_type,x.name_key) x.* FROM candidates x
 ORDER BY x.event_id,x.school_id,x.recipient_type,x.name_key,x.entry_id,x.recipient_key
 )
 SELECT x.event_id,x.entry_id,x.school_id,x.recipient_type,x.recipient_key,x.recipient_name FROM dedup x
 WHERE NOT EXISTS(SELECT 1 FROM public.sports_certificates_issued i WHERE i.event_id=x.event_id AND i.school_id=x.school_id AND i.recipient_type=x.recipient_type
 AND (regexp_replace(lower(btrim(i.recipient_name)),'[[:space:]]+','','g')=x.name_key OR (i.entry_id=x.entry_id AND i.recipient_key=x.recipient_key)))
$$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.participation_candidates(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.sync_participation_594l2(p_comp uuid,p_event uuid,p_school uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg sports_cert_auto_594l_private.config%rowtype; ev record; n integer:=0; added integer;
BEGIN
 SELECT * INTO cfg FROM sports_cert_auto_594l_private.config WHERE competition_id=p_comp AND enabled AND include_participation;
 IF NOT FOUND THEN RETURN 0; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(259107,2569) THEN RETURN 0; END IF;
 SELECT * INTO cfg FROM sports_cert_auto_594l_private.config WHERE competition_id=p_comp AND enabled AND include_participation;
 IF NOT FOUND THEN RETURN 0; END IF;
 FOR ev IN SELECT e.id FROM public.sports_events e JOIN public.sports_certificate_results r ON r.event_id=e.id AND r.competition_id=e.competition_id AND r.status='published'
 WHERE e.competition_id=p_comp AND (p_event IS NULL OR e.id=p_event) AND e.status IS DISTINCT FROM 'cancelled' AND e.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|BX|AT|ES)-'
 AND EXISTS(SELECT 1 FROM public.sports_entries en WHERE en.event_id=e.id AND (p_school IS NULL OR en.school_id=p_school) AND en.status IN ('approved','submitted')) ORDER BY e.id LOOP
  -- Skip a concurrently edited event rather than wait while holding the numbering lock.
  IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtext(ev.id::text),94723) THEN CONTINUE; END IF;
  INSERT INTO public.sports_certificate_event_settings(event_id,competition_id,participation_released,released_at,released_by)
  VALUES(ev.id,p_comp,true,now(),cfg.actor) ON CONFLICT(event_id) DO UPDATE SET participation_released=true,released_at=excluded.released_at,released_by=excluded.released_by WHERE NOT public.sports_certificate_event_settings.participation_released;
  INSERT INTO public.sports_certificates_issued(competition_id,event_id,entry_id,school_id,recipient_type,recipient_key,recipient_name,school_name,event_name,competition_name,certificate_title,award_rank,certificate_kind,signer_name,signer_position)
  SELECT p_comp,x.event_id,x.entry_id,x.school_id,x.recipient_type,x.recipient_key,x.recipient_name,s.name,e.sport_name,c.name,coalesce(cs.title,'เกียรติบัตร'),NULL,'participation',coalesce(cs.signer_name,''),coalesce(cs.signer_position,'')
  FROM sports_cert_auto_594l_private.participation_candidates(p_comp,ev.id,p_school) x
  JOIN public.sports_events e ON e.id=x.event_id JOIN public.sports_schools s ON s.id=x.school_id JOIN public.sports_competitions c ON c.id=p_comp
  LEFT JOIN public.sports_certificate_settings cs ON cs.competition_id=p_comp
  ON CONFLICT(event_id,entry_id,recipient_type,recipient_key,certificate_kind) DO NOTHING;
  GET DIAGNOSTICS added=ROW_COUNT; n:=n+added;
 END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.sync_participation_594l2(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
-- Keep award issuance body unchanged. Route legacy participation calls to the same policy.
DO $$ DECLARE def text; body text; needle text:=' select * into strict v_event from public.sports_events where id=p_event;'; BEGIN
 SELECT pg_catalog.pg_get_functiondef(p.oid),replace(p.prosrc,chr(13),'') INTO def,body FROM pg_catalog.pg_proc p WHERE p.oid=to_regprocedure('public.sports_cert_issue_internal(uuid,text)');
 IF strpos(body,'sync_participation_594l2')>0 THEN RETURN; END IF;
 IF md5(body)<>'c80508f655a383ba7b7f415332541a57' OR strpos(def,needle)=0 THEN RAISE EXCEPTION 'STOP: award issuance differs; inspect before updating'; END IF;
 EXECUTE replace(def,needle,needle||E'\n if p_kind=\'participation\' and exists(select 1 from public.sports_competitions c where c.id=v_event.competition_id and c.slug=\'phayao-secondary-group-sports-2569\') then return sports_cert_auto_594l_private.sync_participation_594l2(v_event.competition_id,p_event,NULL); end if;');
END $$;
REVOKE ALL ON FUNCTION public.sports_cert_issue_internal(uuid,text) FROM PUBLIC,anon,authenticated;
create or replace function public.sports_cert_participation(p_event uuid,p_enable boolean)
returns void language plpgsql security definer set search_path='' as $$
declare v_comp uuid;
begin
  select competition_id into v_comp from public.sports_events where id=p_event;
  if not public.sports_stage3_admin(v_comp) then raise exception 'ไม่มีสิทธิ์เปิดเกียรติบัตรเข้าร่วม' using errcode='42501'; end if;
  if p_enable is null then raise exception 'กรุณาระบุสถานะ'; end if;
  if exists(select 1 from public.sports_competitions c where c.id=v_comp and c.slug='phayao-secondary-group-sports-2569') then
    raise exception 'ปี 2569 ใช้การเปิดระบบเกียรติบัตรอัตโนมัติที่หน้าทะเบียนเลข ไม่ต้องเปิดรายรายการ';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
  insert into public.sports_certificate_event_settings(event_id,competition_id,participation_released,released_at,released_by)
  values(p_event,v_comp,p_enable,case when p_enable then now() end,auth.uid())
  on conflict(event_id) do update set participation_released=excluded.participation_released,
    released_at=excluded.released_at,released_by=auth.uid();
  update public.sports_certificates_issued set is_active=p_enable
    where event_id=p_event and certificate_kind='participation' and revoked_at is null;
  if p_enable then perform public.sports_cert_issue_internal(p_event,'participation'); end if;
end; $$;
revoke all on function public.sports_cert_participation(uuid,boolean) from public,anon;
grant execute on function public.sports_cert_participation(uuid,boolean) to authenticated;


-- Same original school/central access model. No anonymous access or client-controlled school id.
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.easy_scope_594l2(p_central boolean)
RETURNS TABLE(comp uuid,school uuid,admin boolean) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 SELECT c.id INTO comp FROM public.sports_competitions c WHERE c.slug='phayao-secondary-group-sports-2569';
 IF auth.uid() IS NULL OR comp IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
 admin:=coalesce(public.sports_stage3_admin(comp),false);
 IF p_central THEN IF NOT coalesce(public.sports_central_cert_my_access(),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์พิมพ์ส่วนกลาง' USING ERRCODE='42501'; END IF;
 ELSIF NOT admin THEN
 SELECT r.school_id INTO school FROM public.sports_user_roles r WHERE r.user_id=auth.uid() AND r.role='school_manager' AND r.is_active AND (r.competition_id=comp OR r.competition_id IS NULL) AND r.school_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.sports_school_accounts a WHERE a.user_id=auth.uid() AND a.school_id=r.school_id AND a.competition_id=comp AND a.is_active) LIMIT 1;
 IF school IS NULL THEN RAISE EXCEPTION 'ไม่มีสิทธิ์พิมพ์เกียรติบัตรโรงเรียน' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.easy_scope_594l2(boolean) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.easy_docs_594l2(p_comp uuid,p_school uuid,p_ids bigint[])
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'token',i.verify_token,'official_number',n.number_no::text||'/'||n.year_be::text,'template_id',n.template_id,'recipient_name',i.recipient_name,'recipient_type',i.recipient_type,'school_name',i.school_name,'event_name',i.event_name,'event_id',i.event_id,'event_code',e.event_code,'competition_name',i.competition_name,'certificate_title',i.certificate_title,'rank',i.award_rank,'kind',i.certificate_kind,'signer_name',i.signer_name,'signer_position',i.signer_position,'issued_at',n.allocated_at,'replaces_id',i.replaces_id) ORDER BY CASE WHEN p_ids IS NOT NULL THEN array_position(p_ids,i.id) END,e.event_code,i.school_name,i.recipient_name,i.id),'[]'::jsonb)
 FROM public.sports_certificates_issued i JOIN public.sports_cert_official_numbers n ON n.certificate_id=i.id JOIN public.sports_events e ON e.id=i.event_id
 WHERE i.competition_id=p_comp AND (p_school IS NULL OR i.school_id=p_school) AND (p_ids IS NULL OR i.id=ANY(p_ids)) AND i.is_active AND i.revoked_at IS NULL
$$;
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.easy_docs_594l2(uuid,uuid,bigint[]) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_cert_easy_list_594l2(p_central boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; cfg sports_cert_auto_594l_private.config%rowtype; a jsonb;
BEGIN
 SELECT * INTO s FROM sports_cert_auto_594l_private.easy_scope_594l2(p_central);
 SELECT * INTO cfg FROM sports_cert_auto_594l_private.config WHERE competition_id=s.comp;
 IF cfg.enabled THEN
  PERFORM sports_cert_auto_594l_private.sync_participation_594l2(s.comp,NULL,s.school);
  a:=sports_cert_auto_594l_private.allocate(s.comp,NULL);
 ELSE a:=jsonb_build_object('status','off'); END IF;
 RETURN jsonb_build_object('admin',s.admin,'enabled',coalesce(cfg.enabled,false),'include_participation',coalesce(cfg.include_participation,false),'allocation_status',a->>'status','documents',sports_cert_auto_594l_private.easy_docs_594l2(s.comp,s.school,NULL));
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_easy_print_594l2(p_central boolean,p_ids bigint[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; docs jsonb; templates jsonb;
BEGIN
 SELECT * INTO s FROM sports_cert_auto_594l_private.easy_scope_594l2(p_central);
 IF coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 200 OR array_position(p_ids,NULL) IS NOT NULL OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x)<>cardinality(p_ids) THEN RAISE EXCEPTION 'เลือกไม่เกิน 200 ฉบับต่อชุดและไม่ซ้ำ'; END IF;
 docs:=sports_cert_auto_594l_private.easy_docs_594l2(s.comp,s.school,p_ids);
 IF jsonb_array_length(docs)<>cardinality(p_ids) THEN RAISE EXCEPTION 'บางเอกสารไม่พร้อมหรือไม่มีสิทธิ์ กรุณาโหลดล่าสุด'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'image_data',t.image_data,'fields',t.fields)),'[]'::jsonb) INTO templates FROM public.sports_cert_template_versions t WHERE t.competition_id=s.comp AND t.id IN(SELECT (d->>'template_id')::bigint FROM jsonb_array_elements(docs) d);
 RETURN jsonb_build_object('documents',docs,'templates',templates);
END $$;
REVOKE ALL ON FUNCTION public.sports_cert_easy_list_594l2(boolean),public.sports_cert_easy_print_594l2(boolean,bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_easy_list_594l2(boolean),public.sports_cert_easy_print_594l2(boolean,bigint[]) TO authenticated;
CREATE OR REPLACE FUNCTION public.sports_cert_auto_config_594l(p_enable boolean,p_participation boolean,p_template bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); result jsonb; before_count bigint; after_count bigint;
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
 PERFORM sports_cert_auto_594l_private.sync_participation_594l2(c,NULL,NULL);
 result:=sports_cert_auto_594l_private.allocate(c,NULL);
 IF result->>'status' <> 'ready' THEN RAISE EXCEPTION 'STOP: %',result->>'status'; END IF;
 SELECT count(*) INTO after_count FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c;
 RETURN result || jsonb_build_object('allocated',after_count-before_count);
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_auto_backfill_594l() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); before_count bigint; after_count bigint; result jsonb;
BEGIN
 IF NOT pg_catalog.pg_try_advisory_xact_lock(259107,2569) THEN RETURN jsonb_build_object('status','busy','allocated',0); END IF;
 SELECT count(*) INTO before_count FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c;
 PERFORM sports_cert_auto_594l_private.sync_participation_594l2(c,NULL,NULL); result:=sports_cert_auto_594l_private.allocate(c,NULL);
 SELECT count(*) INTO after_count FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id WHERE i.competition_id=c;
 RETURN result || jsonb_build_object('allocated',after_count-before_count); END $$;
REVOKE ALL ON FUNCTION public.sports_cert_auto_config_594l(boolean,boolean,bigint),public.sports_cert_auto_backfill_594l() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_auto_config_594l(boolean,boolean,bigint),public.sports_cert_auto_backfill_594l() TO authenticated;
-- Candidate counts only; no issuance or allocation at installation.
WITH c AS (SELECT id FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569')
SELECT 'READY_EASY_CERT_594L2' AS status,
 (SELECT count(*) FROM c CROSS JOIN LATERAL sports_cert_auto_594l_private.participation_candidates(c.id,NULL,NULL) x WHERE x.recipient_type='athlete') AS new_athlete_candidates,
 (SELECT count(*) FROM c CROSS JOIN LATERAL sports_cert_auto_594l_private.participation_candidates(c.id,NULL,NULL) x WHERE x.recipient_type='coach') AS new_coach_candidates,
 (SELECT count(*) FROM public.sports_certificates_issued i JOIN c ON c.id=i.competition_id WHERE i.is_active AND i.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n WHERE n.certificate_id=i.id)) AS existing_pending;
NOTIFY pgrst,'reload schema';
ROLLBACK;
