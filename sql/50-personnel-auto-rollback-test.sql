-- v33.59.4L.8b: shared number claims + automatic personnel certificates.
-- SQL 49 and the enabled v4 official template are prerequisites.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
-- Same lock order as personnel writes; number lock shared with sports allocator.
SELECT pg_catalog.pg_advisory_xact_lock(594107,2569);
SELECT pg_catalog.pg_advisory_xact_lock(259107,2569);
DO $$ DECLARE c uuid; h text; cfg record; BEGIN
 IF to_regprocedure('public.sports_cert_parade_review_594l8(bigint,text,timestamptz)') IS NULL OR to_regprocedure('public.sports_cert_parade_pause_594l8()') IS NULL OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='sports_cert_personnel_594l7' AND column_name='attendance_status') THEN RAISE EXCEPTION 'STOP: install SQL 49 first'; END IF;
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 SELECT md5(btrim(replace(p.prosrc,chr(13),''), E' \n\r\t')) INTO h FROM pg_catalog.pg_proc p WHERE p.oid=to_regprocedure('sports_cert_auto_594l_private.allocate(uuid,uuid)') AND p.prosecdef;
 IF h IS NULL OR h NOT IN('1bb62be7736906760e707943e0c81e66','fdc705d36b7b530285a592d325f31662') THEN RAISE EXCEPTION 'STOP: unexpected sports allocator: %',h; END IF;
 SELECT a.enabled,a.template_id,a.actor,t.fields INTO cfg FROM sports_cert_auto_594l_private.config a JOIN public.sports_cert_template_versions t ON t.id=a.template_id AND t.competition_id=a.competition_id WHERE a.competition_id=c;
 IF NOT FOUND OR NOT coalesce(cfg.enabled,false) OR cfg.actor IS NULL OR cfg.fields->>'layout_version' IS DISTINCT FROM 'phulangka-2569-fixed-v4' THEN RAISE EXCEPTION 'STOP: central auto numbering and saved fixed-v4 template required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sports_cert_number_ranges WHERE competition_id=c AND year_be=2569 AND first_no=8261 AND reference='594L.1: automatic count-based internal register (administrator authorized)') THEN RAISE EXCEPTION 'STOP: central managed range missing'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_cert_number_ranges WHERE year_be=2569 AND last_no>=8261 AND NOT(competition_id=c AND first_no=8261 AND reference='594L.1: automatic count-based internal register (administrator authorized)')) THEN RAISE EXCEPTION 'STOP: overlapping or foreign number range'; END IF;
END $$;
-- Freeze official-number writes only while bootstrapping the unique claim table.
LOCK TABLE public.sports_cert_official_numbers IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE IF NOT EXISTS public.sports_cert_number_claims_594l8b (
 year_be integer NOT NULL CHECK(year_be=2569), number_no integer NOT NULL CHECK(number_no BETWEEN 1 AND 999999999),
 range_id bigint NOT NULL REFERENCES public.sports_cert_number_ranges(id) ON DELETE RESTRICT,
 owner_kind text NOT NULL CHECK(owner_kind IN ('sport','personnel')), owner_id bigint NOT NULL,
 claimed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(year_be,number_no), UNIQUE(owner_kind,owner_id)
);
CREATE TABLE IF NOT EXISTS public.sports_cert_personnel_issued_594l8b (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 personnel_id bigint NOT NULL REFERENCES public.sports_cert_personnel_594l7(id) ON DELETE RESTRICT,
 competition_id uuid NOT NULL REFERENCES public.sports_competitions(id) ON DELETE RESTRICT,
 category text NOT NULL CHECK(category IN ('organizer','judge','helper','parade')),
 full_name text NOT NULL, organization text NOT NULL, sport text NOT NULL, duty text NOT NULL, student_code text NOT NULL,
 year_be integer NOT NULL CHECK(year_be=2569), number_no integer NOT NULL CHECK(number_no BETWEEN 8261 AND 108260),
 range_id bigint NOT NULL REFERENCES public.sports_cert_number_ranges(id) ON DELETE RESTRICT,
 template_id bigint NOT NULL REFERENCES public.sports_cert_template_versions(id) ON DELETE RESTRICT,
 allocated_by uuid NOT NULL, allocated_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz, revocation_reason text,
 UNIQUE(year_be,number_no)
);
CREATE UNIQUE INDEX IF NOT EXISTS personnel_one_live_certificate_594l8b ON public.sports_cert_personnel_issued_594l8b(personnel_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS personnel_issue_comp_594l8b ON public.sports_cert_personnel_issued_594l8b(competition_id,id);
ALTER TABLE public.sports_cert_number_claims_594l8b ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sports_cert_personnel_issued_594l8b ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sports_cert_number_claims_594l8b,public.sports_cert_personnel_issued_594l8b FROM PUBLIC,anon,authenticated;
CREATE TEMP TABLE before_sport_594l8b ON COMMIT DROP AS SELECT * FROM public.sports_cert_official_numbers;
-- Retain claims forever even when the corresponding document is revoked.
INSERT INTO public.sports_cert_number_claims_594l8b(year_be,number_no,range_id,owner_kind,owner_id,claimed_at)
 SELECT year_be,number_no,range_id,'sport',certificate_id,allocated_at FROM public.sports_cert_official_numbers WHERE year_be=2569 ON CONFLICT DO NOTHING;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.sports_cert_official_numbers n WHERE n.year_be=2569 AND NOT EXISTS(SELECT 1 FROM public.sports_cert_number_claims_594l8b k WHERE k.year_be=n.year_be AND k.number_no=n.number_no AND k.range_id=n.range_id AND k.owner_kind='sport' AND k.owner_id=n.certificate_id)) THEN RAISE EXCEPTION 'STOP: existing sport number claim mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b n WHERE NOT EXISTS(SELECT 1 FROM public.sports_cert_number_claims_594l8b k WHERE k.year_be=n.year_be AND k.number_no=n.number_no AND k.range_id=n.range_id AND k.owner_kind='personnel' AND k.owner_id=n.id)) THEN RAISE EXCEPTION 'STOP: existing personnel number claim mismatch'; END IF;
END $$;
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.claim_sport_number_594l8b() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF (OLD.year_be=2569 OR NEW.year_be=2569) AND ROW(OLD.certificate_id,OLD.year_be,OLD.number_no,OLD.range_id) IS DISTINCT FROM ROW(NEW.certificate_id,NEW.year_be,NEW.number_no,NEW.range_id) THEN RAISE EXCEPTION 'STOP: issued number is immutable'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.year_be=2569 THEN
  PERFORM pg_catalog.pg_advisory_xact_lock(259107,2569);
  INSERT INTO public.sports_cert_number_claims_594l8b(year_be,number_no,range_id,owner_kind,owner_id,claimed_at) VALUES(NEW.year_be,NEW.number_no,NEW.range_id,'sport',NEW.certificate_id,NEW.allocated_at);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sports_cert_claim_594l8b ON public.sports_cert_official_numbers;
CREATE TRIGGER sports_cert_claim_594l8b AFTER INSERT OR UPDATE ON public.sports_cert_official_numbers FOR EACH ROW EXECUTE FUNCTION sports_cert_auto_594l_private.claim_sport_number_594l8b();
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.claim_sport_number_594l8b() FROM PUBLIC,anon,authenticated;
-- Keep the complete 594L.4 sports allocation algorithm; change only the high-water mark.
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
 SELECT coalesce(max(x.number_no)::bigint+1,8261) INTO next_no FROM public.sports_cert_number_claims_594l8b x WHERE x.range_id=managed_id AND x.year_be=2569;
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

REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.allocate(uuid,uuid) FROM PUBLIC,anon,authenticated;
-- The old manual allocator is not used by the UI, but protect it too.
DO $$ DECLARE def text; old_line constant text:='select coalesce(max(number_no)+1,r.first_no) into v_next from public.sports_cert_official_numbers where range_id=r.id;'; new_line constant text:='select coalesce(max(number_no)+1,r.first_no) into v_next from public.sports_cert_number_claims_594l8b where range_id=r.id;'; BEGIN
 SELECT pg_get_functiondef(to_regprocedure('public.sports_cert_allocate_numbers(bigint[],bigint,bigint,integer)')) INTO def;
 IF def IS NULL THEN RAISE EXCEPTION 'STOP: manual allocator missing'; END IF;
 IF strpos(lower(def),new_line)>0 THEN RETURN; END IF;
 IF strpos(def,old_line)=0 THEN RAISE EXCEPTION 'STOP: inspect manual allocator before migration'; END IF;
 -- Other years are not migrated; the legacy RPC permits year 2569 ranges only in this app.
 EXECUTE replace(def,old_line,'if r.year_be=2569 then '||new_line||' else '||old_line||' end if;');
END $$;
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.issue_personnel_594l8b(p_id bigint) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.sports_cert_personnel_594l7%rowtype; prev public.sports_cert_personnel_issued_594l8b%rowtype; cfg sports_cert_auto_594l_private.config%rowtype; rid bigint; last_no_used integer; next_no integer; new_id bigint; eligible boolean;
BEGIN
 SELECT * INTO p FROM public.sports_cert_personnel_594l7 WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.sports_competitions c WHERE c.id=p.competition_id AND c.slug='phayao-secondary-group-sports-2569') THEN RETURN NULL; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(259107,2569);
 eligible:=p.active AND (p.source='manual' OR (p.source='parade' AND p.attendance_status='present'));
 SELECT * INTO prev FROM public.sports_cert_personnel_issued_594l8b WHERE personnel_id=p.id AND revoked_at IS NULL;
 IF FOUND THEN
  IF eligible AND ROW(prev.category,prev.full_name,prev.organization,prev.sport,prev.duty,prev.student_code) IS NOT DISTINCT FROM ROW(p.category,p.full_name,p.organization,p.sport,p.duty,p.student_code) THEN RETURN prev.id; END IF;
  UPDATE public.sports_cert_personnel_issued_594l8b SET revoked_at=clock_timestamp(),revocation_reason=CASE WHEN NOT eligible THEN 'พักรายชื่อหรือยังไม่ยืนยันการมางาน' ELSE 'แก้ไขข้อมูลผู้รับหรือหน้าที่' END WHERE id=prev.id;
 END IF;
 IF NOT eligible THEN RETURN NULL; END IF;
 SELECT * INTO cfg FROM sports_cert_auto_594l_private.config WHERE competition_id=p.competition_id AND enabled;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sports_cert_template_versions t WHERE t.id=cfg.template_id AND t.competition_id=p.competition_id AND t.fields->>'layout_version'='phulangka-2569-fixed-v4') THEN RAISE EXCEPTION 'STOP: no approved fixed-v4 template'; END IF;
 SELECT id,last_no INTO STRICT rid,last_no_used FROM public.sports_cert_number_ranges WHERE competition_id=p.competition_id AND year_be=2569 AND first_no=8261 AND reference='594L.1: automatic count-based internal register (administrator authorized)';
 IF EXISTS(SELECT 1 FROM public.sports_cert_number_ranges r WHERE r.year_be=2569 AND r.last_no>=8261 AND r.id<>rid) OR EXISTS(SELECT 1 FROM public.sports_cert_number_claims_594l8b k WHERE k.year_be=2569 AND k.number_no>=8261 AND k.range_id<>rid) THEN RAISE EXCEPTION 'STOP: central number range conflict'; END IF;
 SELECT coalesce(max(number_no)+1,8261) INTO next_no FROM public.sports_cert_number_claims_594l8b WHERE year_be=2569 AND range_id=rid;
 IF next_no>108260 THEN RAISE EXCEPTION 'STOP: central number range limit'; END IF;
 IF last_no_used<next_no THEN UPDATE public.sports_cert_number_ranges SET last_no=next_no WHERE id=rid; END IF;
 INSERT INTO public.sports_cert_personnel_issued_594l8b(personnel_id,competition_id,category,full_name,organization,sport,duty,student_code,year_be,number_no,range_id,template_id,allocated_by)
 VALUES(p.id,p.competition_id,p.category,p.full_name,p.organization,p.sport,p.duty,p.student_code,2569,next_no,rid,cfg.template_id,coalesce(auth.uid(),cfg.actor)) RETURNING id INTO new_id;
 INSERT INTO public.sports_cert_number_claims_594l8b(year_be,number_no,range_id,owner_kind,owner_id) VALUES(2569,next_no,rid,'personnel',new_id);
 RETURN new_id;
END $$;
CREATE OR REPLACE FUNCTION sports_cert_auto_594l_private.personnel_on_change_594l8b() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM sports_cert_auto_594l_private.issue_personnel_594l8b(NEW.id); RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS sports_cert_personnel_auto_594l8b ON public.sports_cert_personnel_594l7;
CREATE TRIGGER sports_cert_personnel_auto_594l8b AFTER INSERT OR UPDATE ON public.sports_cert_personnel_594l7 FOR EACH ROW EXECUTE FUNCTION sports_cert_auto_594l_private.personnel_on_change_594l8b();
REVOKE ALL ON FUNCTION sports_cert_auto_594l_private.issue_personnel_594l8b(bigint),sports_cert_auto_594l_private.personnel_on_change_594l8b() FROM PUBLIC,anon,authenticated;
-- Admin-only retry, e.g. after a temporary pause in central automatic numbering.
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_backfill_594l8b() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); p record; before_count bigint; after_count bigint;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(594107,2569);
 PERFORM pg_catalog.pg_advisory_xact_lock(259107,2569);
 SELECT count(*) INTO before_count FROM public.sports_cert_personnel_issued_594l8b WHERE competition_id=c;
 FOR p IN SELECT id FROM public.sports_cert_personnel_594l7 WHERE competition_id=c ORDER BY category,organization,full_name,id LOOP PERFORM sports_cert_auto_594l_private.issue_personnel_594l8b(p.id); END LOOP;
 SELECT count(*) INTO after_count FROM public.sports_cert_personnel_issued_594l8b WHERE competition_id=c;
 RETURN jsonb_build_object('allocated',after_count-before_count);
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_ledger_594l8b() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin();
BEGIN
 RETURN jsonb_build_object('enabled',coalesce((SELECT enabled FROM sports_cert_auto_594l_private.config WHERE competition_id=c),false),
 'next_no', (SELECT coalesce(max(k.number_no)+1,8261) FROM public.sports_cert_number_claims_594l8b k JOIN public.sports_cert_number_ranges r ON r.id=k.range_id WHERE r.competition_id=c AND r.year_be=2569 AND r.first_no=8261),
 'documents',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'personnel_id',i.personnel_id,'category',i.category,'full_name',i.full_name,'organization',i.organization,'sport',i.sport,'duty',i.duty,'official_number',i.number_no::text||'/'||i.year_be,'template_id',i.template_id,'allocated_at',i.allocated_at,'revoked_at',i.revoked_at,'revocation_reason',i.revocation_reason) ORDER BY i.number_no) FROM public.sports_cert_personnel_issued_594l8b i WHERE i.competition_id=c),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.sports_cert_global_summary_594l8b() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin();
BEGIN
 RETURN jsonb_build_object('next_no',(SELECT coalesce(max(k.number_no)+1,8261) FROM public.sports_cert_number_claims_594l8b k JOIN public.sports_cert_number_ranges r ON r.id=k.range_id WHERE r.competition_id=c AND r.year_be=2569 AND r.first_no=8261),
 'total_used',(SELECT count(*) FROM public.sports_cert_number_claims_594l8b k JOIN public.sports_cert_number_ranges r ON r.id=k.range_id WHERE r.competition_id=c AND r.year_be=2569),
 'personnel_ready',(SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b WHERE competition_id=c AND revoked_at IS NULL),
 'personnel_used',(SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b WHERE competition_id=c),
 'range_usage',coalesce((SELECT jsonb_object_agg(r.id::text,(SELECT count(*) FROM public.sports_cert_number_claims_594l8b k WHERE k.range_id=r.id)) FROM public.sports_cert_number_ranges r WHERE r.competition_id=c AND r.year_be=2569),'{}'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.sports_cert_global_summary_594l8b() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_global_summary_594l8b() TO authenticated;
CREATE OR REPLACE FUNCTION public.sports_cert_personnel_print_594l8b(p_ids bigint[]) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid:=public.sports_cert_number_admin(); docs jsonb; templates jsonb;
BEGIN
 IF coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 200 OR array_position(p_ids,NULL) IS NOT NULL OR (SELECT count(DISTINCT x) FROM unnest(p_ids) x)<>cardinality(p_ids) THEN RAISE EXCEPTION 'เลือก 1–200 ใบต่อชุดและไม่ซ้ำ'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'personnel_id',i.personnel_id,'category',i.category,'full_name',i.full_name,'organization',i.organization,'sport',i.sport,'duty',i.duty,'official_number',i.number_no::text||'/'||i.year_be,'template_id',i.template_id,'allocated_at',i.allocated_at,'revoked_at',i.revoked_at) ORDER BY array_position(p_ids,i.id)),'[]'::jsonb) INTO docs
 FROM public.sports_cert_personnel_issued_594l8b i JOIN public.sports_cert_personnel_594l7 p ON p.id=i.personnel_id AND p.competition_id=c
 WHERE i.id=ANY(p_ids) AND i.competition_id=c AND i.revoked_at IS NULL AND p.active AND (p.source='manual' OR p.attendance_status='present');
 IF jsonb_array_length(docs)<>cardinality(p_ids) THEN RAISE EXCEPTION 'มีเอกสารถูกยกเลิกหรือไม่พร้อมพิมพ์ กรุณาโหลดล่าสุด'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'image_data',t.image_data,'fields',t.fields)),'[]'::jsonb) INTO templates FROM public.sports_cert_template_versions t WHERE t.competition_id=c AND t.id IN(SELECT (d->>'template_id')::bigint FROM jsonb_array_elements(docs) d);
 RETURN jsonb_build_object('documents',docs,'templates',templates);
END $$;
REVOKE ALL ON FUNCTION public.sports_cert_personnel_backfill_594l8b(),public.sports_cert_personnel_ledger_594l8b(),public.sports_cert_personnel_print_594l8b(bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cert_personnel_backfill_594l8b(),public.sports_cert_personnel_ledger_594l8b(),public.sports_cert_personnel_print_594l8b(bigint[]) TO authenticated;
-- Backfill eligible existing rows only. Pending/absent parade participants are not issued.
DO $$ DECLARE p record; BEGIN
 FOR p IN SELECT r.id FROM public.sports_cert_personnel_594l7 r JOIN public.sports_competitions c ON c.id=r.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' ORDER BY r.category,r.organization,r.full_name,r.id LOOP PERFORM sports_cert_auto_594l_private.issue_personnel_594l8b(p.id); END LOOP;
END $$;

-- Test only: synthetic rows and their numbers are removed by a nested rollback.
-- Identity sequence gaps are possible in this test; official certificate numbers are not sequences.
DO $$ DECLARE c uuid; actor_id uuid; p1 bigint; p2 bigint; n1 integer; n2 integer; n3 integer; base integer; rid bigint; marker text:=pg_catalog.txid_current()::text; BEGIN
 SELECT id INTO STRICT c FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 SELECT actor INTO STRICT actor_id FROM sports_cert_auto_594l_private.config WHERE competition_id=c AND enabled;
 SELECT id INTO STRICT rid FROM public.sports_cert_number_ranges WHERE competition_id=c AND year_be=2569 AND first_no=8261;
 SELECT coalesce(max(number_no),8260) INTO base FROM public.sports_cert_number_claims_594l8b WHERE range_id=rid;
 BEGIN
  INSERT INTO public.sports_cert_personnel_594l7(competition_id,category,full_name,organization,duty,created_by,updated_by) VALUES(c,'organizer','TEST-594L8B-'||marker,'TEST ONLY','TEST ONLY',actor_id,actor_id) RETURNING id INTO p1;
  SELECT number_no INTO STRICT n1 FROM public.sports_cert_personnel_issued_594l8b WHERE personnel_id=p1 AND revoked_at IS NULL;
  IF n1<>base+1 THEN RAISE EXCEPTION 'TEST FAIL: first new number'; END IF;
  UPDATE public.sports_cert_personnel_594l7 SET updated_at=clock_timestamp() WHERE id=p1;
  IF (SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b WHERE personnel_id=p1)<>1 THEN RAISE EXCEPTION 'TEST FAIL: unchanged record issued twice'; END IF;
  INSERT INTO public.sports_cert_personnel_594l7(competition_id,category,full_name,organization,duty,source,source_key,created_by,updated_by) VALUES(c,'parade','TEST-PARADE-'||marker,'TEST ONLY','TEST ONLY','parade','TEST-'||marker,actor_id,actor_id) RETURNING id INTO p2;
  IF EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b WHERE personnel_id=p2) THEN RAISE EXCEPTION 'TEST FAIL: pending parade issued'; END IF;
  UPDATE public.sports_cert_personnel_594l7 SET attendance_status='present' WHERE id=p2;
  SELECT number_no INTO STRICT n2 FROM public.sports_cert_personnel_issued_594l8b WHERE personnel_id=p2 AND revoked_at IS NULL;
  IF n2<>n1+1 THEN RAISE EXCEPTION 'TEST FAIL: present parade next number'; END IF;
  UPDATE public.sports_cert_personnel_594l7 SET attendance_status='absent' WHERE id=p2;
  IF EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b WHERE personnel_id=p2 AND revoked_at IS NULL) THEN RAISE EXCEPTION 'TEST FAIL: absent certificate still active'; END IF;
  UPDATE public.sports_cert_personnel_594l7 SET attendance_status='present' WHERE id=p2;
  SELECT number_no INTO STRICT n3 FROM public.sports_cert_personnel_issued_594l8b WHERE personnel_id=p2 AND revoked_at IS NULL;
  IF n3<>n2+1 THEN RAISE EXCEPTION 'TEST FAIL: revoked number reused'; END IF;
  BEGIN
   INSERT INTO public.sports_cert_number_claims_594l8b(year_be,number_no,range_id,owner_kind,owner_id) VALUES(2569,n3,rid,'sport',-99999999);
   RAISE EXCEPTION 'TEST FAIL: cross-group duplicate accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='rollback synthetic rows';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF (SELECT coalesce(max(number_no),8260) FROM public.sports_cert_number_claims_594l8b WHERE range_id=rid)<>base THEN RAISE EXCEPTION 'TEST FAIL: synthetic claims leaked'; END IF;
END $$;

DO $$ BEGIN
 IF EXISTS((SELECT * FROM pg_temp.before_sport_594l8b EXCEPT SELECT * FROM public.sports_cert_official_numbers) UNION ALL (SELECT * FROM public.sports_cert_official_numbers EXCEPT SELECT * FROM pg_temp.before_sport_594l8b)) THEN RAISE EXCEPTION 'STOP: existing sports numbers changed'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b i JOIN public.sports_cert_personnel_594l7 p ON p.id=i.personnel_id WHERE i.revoked_at IS NULL AND (NOT p.active OR (p.source='parade' AND p.attendance_status<>'present'))) THEN RAISE EXCEPTION 'STOP: ineligible live personnel certificate'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_cert_personnel_594l7 p JOIN public.sports_competitions c ON c.id=p.competition_id WHERE c.slug='phayao-secondary-group-sports-2569' AND p.active AND (p.source='manual' OR p.attendance_status='present') AND NOT EXISTS(SELECT 1 FROM public.sports_cert_personnel_issued_594l8b i WHERE i.personnel_id=p.id AND i.revoked_at IS NULL)) THEN RAISE EXCEPTION 'STOP: eligible personnel missing certificate'; END IF;
END $$;
WITH c AS (SELECT id FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569')
SELECT 'READY_PERSONNEL_AUTO_594L8B' AS status,
 (SELECT count(*) FROM public.sports_cert_official_numbers n JOIN public.sports_certificates_issued i ON i.id=n.certificate_id JOIN c ON c.id=i.competition_id) AS sports_numbered,
 (SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b i JOIN c ON c.id=i.competition_id WHERE i.revoked_at IS NULL) AS personnel_ready,
 (SELECT count(*) FROM public.sports_cert_personnel_issued_594l8b i JOIN c ON c.id=i.competition_id WHERE i.revoked_at IS NOT NULL) AS personnel_revoked,
 (SELECT count(*) FROM public.sports_cert_personnel_594l7 p JOIN c ON c.id=p.competition_id WHERE p.source='parade' AND p.active AND p.attendance_status='pending') AS parade_pending,
 (SELECT count(*) FROM public.sports_cert_personnel_594l7 p JOIN c ON c.id=p.competition_id WHERE p.source='parade' AND p.active AND p.attendance_status='present') AS parade_present,
 (SELECT coalesce(max(k.number_no)+1,8261) FROM public.sports_cert_number_claims_594l8b k JOIN public.sports_cert_number_ranges r ON r.id=k.range_id JOIN c ON c.id=r.competition_id WHERE r.year_be=2569 AND r.first_no=8261) AS next_no;
NOTIFY pgrst,'reload schema';
ROLLBACK;
