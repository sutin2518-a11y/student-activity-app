-- GS 9.15.3 | add two registration RPCs only
BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='45s';
SET LOCAL TIME ZONE 'UTC';

DO $gs_protect$
DECLARE
 v_diff text; v_total int; v_shared text;
BEGIN
WITH baseline(table_name, row_count, fingerprint) AS (
  VALUES
    ('sports_ath_people', 482::bigint, '5d0e8d60a1f80dd5c143590ec9cd1970'),
    ('sports_ath_rounds', 84::bigint, 'd94e63cd7f2df8bcdc0766013450c8d6'),
    ('sports_boxing_bouts', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_boxing_draws', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_cert_number_ranges', 1::bigint, '0ae20e886a81e67932039b58e668cff9'),
    ('sports_cert_official_numbers', 3774::bigint, '4cee1ed196332b0a71e1f6cb09ce89cc'),
    ('sports_certificate_event_settings', 112::bigint, '5b369a4f5f8ca86503cd19042a05e710'),
    ('sports_certificate_placements', 289::bigint, '89f3c73eaaa5b6c499d7e908d5b46458'),
    ('sports_certificate_results', 86::bigint, 'e925a29d7298f6f0bd7d640ab9724630'),
    ('sports_certificates_issued', 3783::bigint, 'ceecb3be0b922f99ea6c5a761b02debb'),
    ('sports_esports_matches', 67::bigint, 'e63ab1b52baf77214a0740f7955c0039'),
    ('sports_event_results', 289::bigint, 'f0f44b934dd414f68a1ec9fcf74493b9'),
    ('sports_events', 120::bigint, 'c8511b542e2adac410ae2356d539f784'),
    ('sports_football_matches', 489::bigint, 'ebe07d180e7c6c78783ebc1f05c19364'),
    ('sports_match_results', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_matches', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_medals', 289::bigint, 'c12013ffbbedd1555fe5a3f8d10f5571')
), current_state AS (
SELECT 'sports_events' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_events AS r) AS q
UNION ALL
SELECT 'sports_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_matches AS r) AS q
UNION ALL
SELECT 'sports_match_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_match_results AS r) AS q
UNION ALL
SELECT 'sports_football_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_football_matches AS r) AS q
UNION ALL
SELECT 'sports_esports_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_esports_matches AS r) AS q
UNION ALL
SELECT 'sports_boxing_draws' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_boxing_draws AS r) AS q
UNION ALL
SELECT 'sports_boxing_bouts' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_boxing_bouts AS r) AS q
UNION ALL
SELECT 'sports_ath_rounds' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_ath_rounds AS r) AS q
UNION ALL
SELECT 'sports_ath_people' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_ath_people AS r) AS q
UNION ALL
SELECT 'sports_event_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_event_results AS r) AS q
UNION ALL
SELECT 'sports_medals' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_medals AS r) AS q
UNION ALL
SELECT 'sports_certificate_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_results AS r) AS q
UNION ALL
SELECT 'sports_certificate_placements' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_placements AS r) AS q
UNION ALL
SELECT 'sports_certificate_event_settings' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_event_settings AS r) AS q
UNION ALL
SELECT 'sports_certificates_issued' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificates_issued AS r) AS q
UNION ALL
SELECT 'sports_cert_official_numbers' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_cert_official_numbers AS r) AS q
UNION ALL
SELECT 'sports_cert_number_ranges' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_cert_number_ranges AS r) AS q
), verification AS (
  SELECT coalesce(b.table_name,c.table_name) AS table_name,
         b.row_count AS original_rows, c.row_count AS current_rows,
         CASE WHEN b.table_name IS NULL THEN 'UNEXPECTED_TABLE'
              WHEN c.table_name IS NULL THEN 'MISSING_TABLE'
              WHEN b.row_count IS DISTINCT FROM c.row_count THEN 'ROW_COUNT_CHANGED'
              WHEN b.fingerprint IS DISTINCT FROM c.fingerprint THEN 'CONTENT_CHANGED'
              ELSE 'MATCH' END AS comparison
    FROM baseline b FULL JOIN current_state c USING (table_name)
)

 SELECT count(*),string_agg(table_name,', ' ORDER BY table_name) FILTER(WHERE comparison<>'MATCH')
 INTO v_total,v_diff FROM verification;
 IF v_total<>17 OR v_diff IS NOT NULL THEN
    RAISE EXCEPTION 'STOP GS_9153 DATA_CHANGED %',coalesce(v_diff,'CHECK_TABLE_COUNT');
 END IF;
 -- The additional check verifies the latest sports certificate, its number and shared claim together.
 IF NOT EXISTS (
   SELECT 1 FROM public.sports_cert_official_numbers n
   JOIN public.sports_certificates_issued i ON i.id=n.certificate_id
   JOIN public.sports_cert_number_claims_594l8b c ON c.owner_kind='sport' AND c.owner_id=n.certificate_id
     AND c.year_be=n.year_be AND c.number_no=n.number_no AND c.range_id=n.range_id
   WHERE n.year_be=2569 AND n.number_no=12040 AND i.id=(SELECT max(id) FROM public.sports_certificates_issued)
 ) THEN RAISE EXCEPTION 'STOP GS_9153 CHECK_LATEST_DOCUMENT_AND_NUMBER'; END IF;
 IF EXISTS (
   SELECT 1 FROM public.sports_cert_official_numbers n
   LEFT JOIN public.sports_cert_number_claims_594l8b c ON c.owner_kind='sport' AND c.owner_id=n.certificate_id
     AND c.year_be=n.year_be AND c.number_no=n.number_no AND c.range_id=n.range_id
   WHERE n.year_be=2569 AND c.number_no IS NULL
 ) THEN RAISE EXCEPTION 'STOP GS_9153 CHECK_SHARED_NUMBER_LINKS'; END IF;
 -- These two tables were not exported in the 17-table CSV. Compare them within this transaction only.
 SELECT (SELECT md5(coalesce(string_agg(h,'' ORDER BY h),'')) FROM
         (SELECT md5(to_jsonb(c)::text) h FROM public.sports_cert_number_claims_594l8b c) q)
       ||(SELECT md5(coalesce(string_agg(h,'' ORDER BY h),'')) FROM
         (SELECT md5(to_jsonb(p)::text) h FROM public.sports_cert_personnel_issued_594l8b p) q)
 INTO v_shared;
 PERFORM set_config('gs9152b.registry_before',v_shared,true);
END $gs_protect$;
DO $v83$ DECLARE s text; BEGIN
WITH existing AS (
 SELECT to_regprocedure('public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)') AS f,
 to_regprocedure('public.sports_ath_lock_roster()') AS guard_fn,
 to_regclass('sports_ath_594e_private.permit') AS permit,
 to_regprocedure('public.sports_official_roster_911(uuid)') AS roster,
 to_regprocedure('public.sports_registration_roster_915(uuid)') AS rd,
 to_regprocedure('public.sports_registration_add_915(uuid,uuid,uuid,integer,jsonb)') AS wr
), cfg AS (
 SELECT *,
 coalesce((SELECT pr.prosecdef AND md5(btrim(replace(pr.prosrc,chr(13),''),E'\n\t ')) IN
 ('91f514d366b3103d5c382219a3a69529','d350a4b1ae96657648d3b5bd0f4ee94e')
 AND has_function_privilege('authenticated',f,'EXECUTE') AND NOT has_function_privilege('anon',f,'EXECUTE')
 AND has_function_privilege('authenticated',roster,'EXECUTE') FROM pg_proc pr WHERE pr.oid=f),false)
 AND to_regprocedure('gs_late_910.schools(uuid,uuid,text)') IS NOT NULL
 AND to_regprocedure('gs_late_910.name_key(text)') IS NOT NULL
 AND to_regclass('gs_late_910.history') IS NOT NULL AS base_ok,
 coalesce(permit IS NOT NULL AND NOT has_table_privilege('authenticated',permit,'INSERT')
 AND NOT has_table_privilege('anon',permit,'INSERT')
 AND EXISTS (SELECT FROM pg_proc g WHERE g.oid=guard_fn AND strpos(g.prosrc,'sports_ath_594e_private.permit')>0 AND strpos(g.prosrc,'k.kind=''reserve''')>0)
 AND EXISTS (SELECT FROM pg_trigger t WHERE t.tgfoid=guard_fn AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A')),false) AS guard_ok,
 (current_setting('track_counts')='on') AS counts_ok,
 (SELECT count(*)=5 FROM pg_class cl JOIN pg_namespace ns ON ns.oid=cl.relnamespace
   WHERE ns.nspname='public' AND cl.relname IN ('sports_cert_official_numbers','sports_cert_number_ranges',
    'sports_certificates_issued','sports_certificate_placements','sports_event_results')) AS registry_ok
 FROM existing
), status915 AS (
 SELECT CASE
  WHEN NOT base_ok THEN 'CHECK_SQL_77_78'
  WHEN NOT guard_ok THEN 'CHECK_ATHLETICS_594E'
  WHEN NOT counts_ok THEN 'CHECK_TRACK_COUNTS'
  WHEN NOT registry_ok THEN 'CHECK_RESULTS_REGISTRY'
  WHEN NOT EXISTS(SELECT FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569') THEN 'CHECK_COMPETITION'
  WHEN EXISTS(SELECT FROM pg_trigger t WHERE t.tgrelid=to_regclass('public.sports_athletes') AND t.tgname='gs_first_roster_9151'
   AND t.tgfoid IS DISTINCT FROM to_regprocedure('gs_late_915.guard_first()')::oid) THEN 'CHECK_TRIGGER_9151'
  WHEN rd IS NOT NULL AND wr IS NOT NULL AND has_function_privilege('authenticated',rd,'EXECUTE')
   AND has_function_privilege('authenticated',wr,'EXECUTE') AND NOT has_function_privilege('anon',rd,'EXECUTE')
   AND NOT has_function_privilege('anon',wr,'EXECUTE') AND NOT has_schema_privilege('authenticated',to_regnamespace('gs_late_915'),'USAGE')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.settled(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='29d7ab2c98a435e3500a69d88a8580a4' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.empty_roster(uuid,uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='8d11a4921bf1e52f7b5f3e7019561ce6' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.guard_first()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='edf3a98ea4ab6d0b34c5f53c53b4efb1' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.events(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='6ce638eb3ff956ddaef84804649bf618' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.schools(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='4f2b07801cf53ccc3c17c33bd200b899' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.write_counts()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='d8abf9b7bebce9f47744339608f23d2d' AND p.prosecdef=false)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_roster_915(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='3617b29a33a44ac74ce00e8d88958be3' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_add_915(uuid,uuid,uuid,integer,jsonb)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='3b96ccc7d968838b1eaf4d1697efa6a1' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_trigger t WHERE t.tgname='gs_first_roster_9151' AND t.tgfoid=to_regprocedure('gs_late_915.guard_first()') AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A') AND t.tgtype=29)
   AND NOT has_table_privilege('authenticated',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND NOT has_table_privilege('anon',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND to_regprocedure('gs_late_915.admin_9152(uuid)') IS NULL THEN 'CAN_APPLY_9152B'
  WHEN rd IS NOT NULL AND wr IS NOT NULL AND has_function_privilege('authenticated',rd,'EXECUTE')
   AND has_function_privilege('authenticated',wr,'EXECUTE') AND NOT has_function_privilege('anon',rd,'EXECUTE')
   AND NOT has_function_privilege('anon',wr,'EXECUTE') AND NOT has_schema_privilege('authenticated',to_regnamespace('gs_late_915'),'USAGE')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.settled(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='29d7ab2c98a435e3500a69d88a8580a4' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.empty_roster(uuid,uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='8d11a4921bf1e52f7b5f3e7019561ce6' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.guard_first()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='edf3a98ea4ab6d0b34c5f53c53b4efb1' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.events(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='cd616da1637f94fc3ea18fb0cc6695b9' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.schools(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='b52f6ab5336fbd7d8282d6de3ae7461a' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.write_counts()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='d8abf9b7bebce9f47744339608f23d2d' AND p.prosecdef=false)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_roster_915(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='f4729b55ede8a2e2efa26ed7f5fb9318' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_add_915(uuid,uuid,uuid,integer,jsonb)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='a2bef0747b0017f2ed72520a5d37bf3c' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_trigger t WHERE t.tgname='gs_first_roster_9151' AND t.tgfoid=to_regprocedure('gs_late_915.guard_first()') AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A') AND t.tgtype=29)
   AND NOT has_table_privilege('authenticated',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND NOT has_table_privilege('anon',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.admin_9152(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='de15cf5b53bce0ec835bf766f2e8ea77' AND p.prosecdef=true)
   AND NOT has_function_privilege('authenticated',to_regprocedure('gs_late_915.admin_9152(uuid)'),'EXECUTE')
   AND NOT has_function_privilege('anon',to_regprocedure('gs_late_915.admin_9152(uuid)'),'EXECUTE') THEN 'CAN_UPGRADE_9152B'
  WHEN rd IS NOT NULL AND wr IS NOT NULL AND has_function_privilege('authenticated',rd,'EXECUTE')
   AND has_function_privilege('authenticated',wr,'EXECUTE') AND NOT has_function_privilege('anon',rd,'EXECUTE')
   AND NOT has_function_privilege('anon',wr,'EXECUTE') AND NOT has_schema_privilege('authenticated',to_regnamespace('gs_late_915'),'USAGE')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.settled(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='29d7ab2c98a435e3500a69d88a8580a4' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.empty_roster(uuid,uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='8d11a4921bf1e52f7b5f3e7019561ce6' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.guard_first()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='edf3a98ea4ab6d0b34c5f53c53b4efb1' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.events(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='cece1543fa2c84bebca4de3bce2eb226' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.schools(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='b52f6ab5336fbd7d8282d6de3ae7461a' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.write_counts()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='d8abf9b7bebce9f47744339608f23d2d' AND p.prosecdef=false)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_roster_915(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='f4729b55ede8a2e2efa26ed7f5fb9318' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_add_915(uuid,uuid,uuid,integer,jsonb)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='a2bef0747b0017f2ed72520a5d37bf3c' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_trigger t WHERE t.tgname='gs_first_roster_9151' AND t.tgfoid=to_regprocedure('gs_late_915.guard_first()') AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A') AND t.tgtype=29)
   AND NOT has_table_privilege('authenticated',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND NOT has_table_privilege('anon',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.admin_9152(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='de15cf5b53bce0ec835bf766f2e8ea77' AND p.prosecdef=true)
   AND NOT has_function_privilege('authenticated',to_regprocedure('gs_late_915.admin_9152(uuid)'),'EXECUTE')
   AND NOT has_function_privilege('anon',to_regprocedure('gs_late_915.admin_9152(uuid)'),'EXECUTE') THEN 'READY_9152B'
  ELSE 'CHECK_VERSION_9152B' END AS status,base_ok,guard_ok,counts_ok,registry_ok FROM cfg
)
, prereq AS (
 SELECT to_regprocedure('public.sports_registration_roster_9153(uuid)') AS read_fn,to_regprocedure('public.sports_registration_add_9153(uuid,uuid,uuid,integer,jsonb,jsonb)') AS write_fn,
 (SELECT count(*)=2 FROM pg_attribute WHERE attrelid='public.sports_entries'::regclass AND NOT attisdropped AND attname IN ('coach_name','assistant_coach'))
 AND EXISTS(SELECT FROM pg_attribute WHERE attrelid=to_regclass('public.sports_roster_staff') AND attname='coaches' AND atttypid='jsonb'::regtype AND NOT attisdropped)
 AND EXISTS(SELECT FROM pg_constraint WHERE conrelid=to_regclass('public.sports_roster_staff') AND contype IN ('p','u') AND conkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid=to_regclass('public.sports_roster_staff') AND attname='entry_id')])
 AS staff_ok
), check83 AS (
 SELECT CASE WHEN status<>'READY_9152B' THEN 'CHECK_SQL_82B'
  WHEN NOT staff_ok THEN 'CHECK_STAFF_SCHEMA'
  WHEN read_fn IS NULL AND write_fn IS NULL THEN 'CAN_APPLY_9153'
  WHEN true
  AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=read_fn AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='3ce516758733930f83d61bc6b4fc55fe' AND p.prosecdef)
  AND has_function_privilege('authenticated',read_fn,'EXECUTE') AND NOT has_function_privilege('anon',read_fn,'EXECUTE')
  AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=write_fn AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='118ad7f62896e652562de6cf37586b0d' AND p.prosecdef)
  AND has_function_privilege('authenticated',write_fn,'EXECUTE') AND NOT has_function_privilege('anon',write_fn,'EXECUTE')
  THEN 'READY_9153' ELSE 'CHECK_VERSION_9153' END AS result,status AS base_version, staff_ok,guard_ok,counts_ok,registry_ok
 FROM status915 CROSS JOIN prereq
)
 SELECT result INTO s FROM check83; IF s IS NULL OR s NOT IN ('CAN_APPLY_9153','READY_9153') THEN RAISE EXCEPTION 'STOP GS 9.15.3 %',s; END IF; END $v83$;
CREATE OR REPLACE FUNCTION public.sports_registration_roster_9153(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE ev record;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบ' USING ERRCODE='42501'; END IF;
 IF p_event IS NULL THEN
 RETURN (SELECT coalesce(jsonb_agg((to_jsonb(e)-'comp')||jsonb_build_object('first_only',true,'admin',gs_late_915.admin_9152(e.comp)) ORDER BY e.code),'[]') FROM gs_late_915.events(p_event) e);
 END IF;
 SELECT * INTO ev FROM gs_late_915.events(p_event) WHERE id=p_event;
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่มีสิทธิ์รับลงทะเบียนรายการนี้' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,
 'empty_roster',gs_late_915.empty_roster(p_event,s.id),'entries',
 (SELECT coalesce(jsonb_agg(jsonb_build_object('id',en.id,'label',en.entry_name,'status',en.status,
 'staff', CASE WHEN EXISTS(SELECT FROM public.sports_roster_staff st WHERE st.entry_id=en.id)
   OR nullif(btrim(en.coach_name),'') IS NOT NULL OR nullif(btrim(en.assistant_coach),'') IS NOT NULL
 THEN (SELECT jsonb_build_object(
   'name',coalesce(nullif(j.a->0->>'name',''),en.coach_name,''),
   'assistant_name',coalesce(nullif(j.a->1->>'name',''),en.assistant_coach,''),
   'manager_name',coalesce(j.a->0->>'manager_name',''))
   FROM (SELECT (SELECT st.coaches FROM public.sports_roster_staff st WHERE st.entry_id=en.id) a) j)
 ELSE NULL END,
 'shirts',(SELECT coalesce(jsonb_agg(coalesce(d.jersey_number::text,v.jersey_number::text,t.jersey_number::text) ORDER BY a.roster_position,a.id),'[]')
 FROM public.sports_athletes a LEFT JOIN public.sports_football_player_details d ON d.entry_id=a.entry_id AND d.roster_position=a.roster_position
 LEFT JOIN public.sports_volleyball_player_forms v ON v.athlete_id=a.id LEFT JOIN public.sports_takraw_player_forms t ON t.athlete_id=a.id WHERE a.entry_id=en.id),
 'names',(SELECT coalesce(jsonb_agg(a.full_name ORDER BY a.roster_position,a.id),'[]') FROM public.sports_athletes a WHERE a.entry_id=en.id))
 ORDER BY en.id),'[]') FROM public.sports_entries en WHERE en.competition_id=ev.comp AND en.event_id=p_event AND en.school_id=s.id AND en.status<>'withdrawn'))
 ORDER BY s.label),'[]') FROM gs_late_915.schools(p_event) s);
END $$;
CREATE OR REPLACE FUNCTION public.sports_registration_add_9153(p_event uuid,p_school uuid,p_entry uuid,p_count integer,p_players jsonb,p_staff jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE
 staff_locked boolean:=false; v_staff jsonb; v_staff_inserts bigint; v_staff_before bigint;
 f text; who text; tel text; i int; names text[]; phones text[];
 is_admin boolean:=false; before_counts bigint[]; after_counts bigint[]; ev record; sc record; en uuid; n integer; pos integer; nm text; k text; aid uuid; added int:=0; tag text; ign_value text;
 p jsonb; p_names text[]; v_jersey integer; v_birth date; v_mode text; v_student text; v_gender text; v_grade text;
BEGIN
 IF auth.uid() IS NULL OR p_event IS NULL OR p_school IS NULL THEN RAISE EXCEPTION 'กรุณาเข้าสู่ระบบและเลือกโรงเรียน' USING ERRCODE='42501'; END IF;
 IF current_setting('track_counts')<>'on' THEN RAISE EXCEPTION 'ตรวจสอบการเปลี่ยนแปลงไม่ได้ จึงยังไม่บันทึก'; END IF;
 IF jsonb_typeof(p_players) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'รูปแบบไม่ถูกต้อง'; END IF;
 IF jsonb_array_length(p_players) NOT BETWEEN 1 AND 20 OR octet_length(p_players::text)>60000 THEN RAISE EXCEPTION 'ตรวจจำนวนผู้เล่น'; END IF;
 SELECT array_agg((p1->>'prefix')||btrim(p1->>'name') ORDER BY ix) INTO p_names FROM jsonb_array_elements(p_players) WITH ORDINALITY a(p1,ix);
 IF coalesce(cardinality(p_names),0) NOT BETWEEN 1 AND 20 OR array_ndims(p_names)<>1 OR array_lower(p_names,1)<>1 OR p_school IS NULL
 THEN RAISE EXCEPTION 'ตรวจจำนวนรายชื่อ'; END IF;
 IF NOT EXISTS(SELECT FROM gs_late_915.events(p_event) WHERE id=p_event) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ในรายการนี้' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT FROM gs_late_915.schools(p_event) WHERE id=p_school) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ในโรงเรียนนี้' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(p_school::text),73576);
 PERFORM pg_advisory_xact_lock(hashtext(p_event::text),94723);
 PERFORM 1 FROM public.sports_events WHERE id=p_event FOR UPDATE;
 SELECT * INTO ev FROM gs_late_915.events(p_event) WHERE id=p_event;
 IF NOT FOUND THEN RAISE EXCEPTION 'สิทธิ์เปลี่ยน กรุณาโหลดใหม่' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT sc FROM gs_late_915.schools(p_event) WHERE id=p_school;
 IF EXISTS(SELECT FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid
   JOIN pg_catalog.pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname='public' AND NOT t.tgisinternal
   AND c.relname IN ('sports_entries','sports_athletes','sports_football_player_details','sports_tt_player_forms',
   'sports_volleyball_player_forms','sports_takraw_player_forms','sports_late_registration_audit_v1','sports_roster_staff')
   AND t.tgdeferrable AND t.tgenabled IN ('O','A') AND t.tgtype & 4 = 4)
 THEN RAISE EXCEPTION 'พบการบันทึกต่อเนื่องที่ต้องตรวจสอบ จึงยังไม่บันทึก'; END IF;
 -- Under both transaction locks. Never trust the entry or client count in isolation.
 is_admin:=gs_late_915.admin_9152(ev.comp) IS TRUE;
 IF ev.late THEN
  PERFORM 1 FROM public.sports_entries x WHERE x.event_id=p_event AND x.school_id=p_school ORDER BY x.id FOR UPDATE;
  IF NOT is_admin AND (p_count IS DISTINCT FROM 0 OR NOT gs_late_915.empty_roster(p_event,p_school)) THEN
   RAISE EXCEPTION 'โรงเรียนนี้มีรายชื่อนักกีฬาในรายการและรุ่นนี้แล้ว ไม่สามารถส่งเพิ่มหรือแก้ไขได้';
  END IF;
 END IF;
 IF current_setting('track_counts')<>'on' THEN RAISE EXCEPTION 'ไม่สามารถตรวจการบันทึกได้ กรุณาแจ้งแอดมิน'; END IF;
 before_counts:=gs_late_915.write_counts();
 SELECT coalesce(sum(n_tup_ins),0) INTO v_staff_before FROM pg_catalog.pg_stat_xact_user_tables
 WHERE relid='public.sports_roster_staff'::regclass;
 IF p_entry IS NULL THEN
  IF EXISTS(SELECT FROM public.sports_entries x WHERE x.event_id=p_event AND x.school_id=p_school AND x.status<>'withdrawn')
  THEN RAISE EXCEPTION 'มีใบสมัครแล้ว กรุณาโหลดรายชื่อเดิม'; END IF;
  n:=0; pos:=0;
 ELSE
  SELECT x.id INTO en FROM public.sports_entries x WHERE x.id=p_entry AND x.competition_id=ev.comp AND x.event_id=p_event AND x.school_id=p_school
  AND x.status IN ('approved','submitted') AND (ev.sport<>'ES' OR x.esports_team_id=sc.team) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ใบสมัครไม่ตรงกับรายการหรือโรงเรียน'; END IF;
  SELECT count(*),coalesce(max(a.roster_position),0) INTO n,pos FROM public.sports_athletes a WHERE a.entry_id=en;
  IF pos<>n OR EXISTS(SELECT FROM public.sports_athletes a WHERE a.entry_id=en AND a.roster_position<1) OR (SELECT count(DISTINCT a.roster_position) FROM public.sports_athletes a WHERE a.entry_id=en)<>n OR EXISTS(SELECT FROM public.sports_athletes a WHERE a.entry_id=en AND a.status IS DISTINCT FROM 'active')
  THEN RAISE EXCEPTION 'ลำดับเดิมหรือสถานะผิดปกติ กรุณาให้แอดมินตรวจ'; END IF;
 END IF;
 IF p_count IS DISTINCT FROM n THEN RAISE EXCEPTION 'จำนวนรายชื่อเปลี่ยน กรุณาโหลดใหม่'; END IF;
 IF n+cardinality(p_names) NOT BETWEEN ev.minimum AND ev.maximum THEN RAISE EXCEPTION 'จำนวนรวมต้องอยู่ระหว่าง % ถึง % คน',ev.minimum,ev.maximum; END IF;
 -- The entry is locked and checked for school, event and team above. Never replace the original staff.
 IF en IS NOT NULL THEN
   SELECT EXISTS(SELECT FROM public.sports_roster_staff st WHERE st.entry_id=en)
       OR EXISTS(SELECT FROM public.sports_entries x WHERE x.id=en AND
         (nullif(btrim(x.coach_name),'') IS NOT NULL OR nullif(btrim(x.assistant_coach),'') IS NOT NULL))
   INTO staff_locked;
 END IF;
 IF p_staff IS NULL OR p_staff='null'::jsonb THEN
   IF n=0 AND NOT staff_locked THEN RAISE EXCEPTION 'กรุณากรอกชื่อและเบอร์โทรศัพท์ผู้ฝึกสอน'; END IF;
 ELSE
   IF staff_locked THEN RAISE EXCEPTION 'มีผู้ควบคุมทีมอยู่แล้ว กรุณาโหลดข้อมูลใหม่เพื่อเก็บข้อมูลเดิม'; END IF;
   IF jsonb_typeof(p_staff)<>'object' OR octet_length(p_staff::text)>3500 THEN RAISE EXCEPTION 'ตรวจข้อมูลผู้ควบคุมทีม'; END IF;
   IF EXISTS(SELECT FROM jsonb_each(p_staff) x WHERE x.key NOT IN
      ('name','phone','assistant_name','assistant_phone','manager_name','manager_phone')
       OR jsonb_typeof(x.value)<>'string')
      THEN RAISE EXCEPTION 'รูปแบบข้อมูลผู้ควบคุมทีมไม่ถูกต้อง'; END IF;
   FOR i IN 1..3 LOOP
     f:=(ARRAY['','assistant_','manager_'])[i];
     who:=btrim(coalesce(p_staff->>(f||'name'),''));
     tel:=btrim(coalesce(p_staff->>(f||'phone'),''));
     IF i=1 OR who<>'' OR tel<>'' THEN
       IF who='' OR length(who)>160 OR who ~ '[|<>[:cntrl:]]' OR length(tel)>30 OR
         regexp_replace(tel,'[ ()-]','','g') !~ '^[+]?[0-9]{9,15}$'
       THEN RAISE EXCEPTION 'กรุณาตรวจชื่อและเบอร์โทรศัพท์ของ% ▸ ต้องกรอกทั้งสองช่อง',
          (ARRAY['ผู้ฝึกสอน','ผู้ช่วยผู้ฝึกสอน','ผู้จัดการทีม'])[i]; END IF;
     END IF;
     names[i]:=who; phones[i]:=tel;
   END LOOP;
   v_staff:=jsonb_build_array(jsonb_build_object('name',names[1],'phone',phones[1],
     'manager_name',names[3],'manager_phone',phones[3]));
   IF names[2]<>'' THEN v_staff:=v_staff||jsonb_build_array(jsonb_build_object('name',names[2],'phone',phones[2])); END IF;
 END IF;
 IF en IS NULL THEN
  INSERT INTO public.sports_entries(competition_id,event_id,school_id,entry_type,entry_name,status,submitted_by,esports_team_id,coach_name,assistant_coach)
  SELECT ev.comp,p_event,p_school,CASE WHEN e.event_type='team' THEN 'team' ELSE 'individual' END,
   CASE WHEN ev.sport='BX' OR (ev.sport='AT' AND NOT ev.relay) THEN btrim(p_names[1]) ELSE sc.label END,'submitted',auth.uid(),sc.team,names[1],nullif(names[2],'')
  FROM public.sports_events e WHERE e.id=p_event RETURNING id INTO STRICT en;
 END IF;
 v_mode:=CASE ev.sport WHEN 'FB' THEN 'football' WHEN 'FS' THEN 'futsal' WHEN 'BB' THEN 'basketball' WHEN 'ST' THEN 'takraw' WHEN 'VB' THEN 'volleyball' WHEN 'TT' THEN 'tabletennis' ELSE ev.sport END;
 v_gender:=CASE WHEN ev.gender IN ('ชาย','หญิง') THEN ev.gender WHEN ev.code ~ '^GS3-(BB|FB|FS|VB|ST|TT|PT|ES)-[0-9US]+F(-|$)' THEN 'หญิง' WHEN ev.code ~ '^GS3-(BB|FB|FS|VB|ST|TT|PT|ES)-[0-9US]+M(-|$)' THEN 'ชาย' WHEN ev.title ~ 'หญิง *$' THEN 'หญิง' WHEN ev.title ~ 'ชาย *$' THEN 'ชาย' END;
 FOREACH nm IN ARRAY p_names LOOP
  p:=p_players->added;
  IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR jsonb_typeof(p->'name') IS DISTINCT FROM 'string'
  THEN RAISE EXCEPTION 'ตรวจรูปแบบนักกีฬาคนที่ %',pos+1; END IF;
  IF coalesce(p->>'prefix','') NOT IN ('เด็กชาย','เด็กหญิง','นาย','นางสาว') OR btrim(coalesce(p->>'name','')) ~ '^(เด็กชาย|เด็กหญิง|นาย |นางสาว)' THEN RAISE EXCEPTION 'ตรวจคำนำหน้าคนที่ %',pos+1; END IF;
  v_student:=nullif(btrim(p->>'student_code'),'');v_grade:=nullif(btrim(p->>'grade_level'),'');
  IF length(v_student)>80 OR v_student ~ '[[:cntrl:]]' OR (ev.sport='FS' AND v_grade IS NULL) OR (v_grade IS NOT NULL AND v_grade !~ '^ม[.][1-6]$') OR length(p->>'play_position')>50 THEN RAISE EXCEPTION 'ตรวจรหัส ชั้น หรือข้อมูลตำแหน่งคนที่ %',pos+1; END IF;
  IF nm IS NULL OR length(nm)>240 OR nm ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'ชื่อไม่ถูกต้อง'; END IF;
  ign_value:=NULL; tag:=NULL;
  IF ev.sport='ES' THEN
   ign_value:=btrim(coalesce(p->>'ign',''));
   IF length(ign_value) NOT BETWEEN 1 AND 50 OR EXISTS(SELECT FROM public.sports_athletes a WHERE a.entry_id=en AND lower(btrim(a.ign))=lower(ign_value))
   THEN RAISE EXCEPTION 'ชื่อในเกมว่างหรือซ้ำ'; END IF;
   tag:=CASE WHEN pos=0 THEN 'หัวหน้าทีม' WHEN pos<5 THEN 'ตัวจริง' ELSE 'ตัวสำรอง' END;
  END IF;
  nm:=regexp_replace(btrim(nm),'[[:space:]]+',' ','g');k:=gs_late_910.name_key(nm);
  IF nm !~ '^(เด็กชาย|เด็กหญิง|นางสาว|นาย) *[ก-๙A-Za-z][^ ]* [ก-๙A-Za-z][^ ]*' OR length(nm)>160 OR length(k)<3 OR nm ~ '[|<>]' THEN RAISE EXCEPTION 'ตรวจคำนำหน้า ชื่อ และนามสกุล ลำดับ %',pos+1; END IF;
  IF v_gender IN ('ชาย','หญิง') AND v_gender<>(CASE WHEN nm ~ '^(เด็กหญิง|นางสาว)' THEN 'หญิง' ELSE 'ชาย' END) THEN RAISE EXCEPTION 'คำนำหน้าไม่ตรงประเภทการแข่งขัน'; END IF;
  IF EXISTS(SELECT FROM public.sports_athletes a JOIN public.sports_entries x ON x.id=a.entry_id JOIN public.sports_events e ON e.id=x.event_id
   WHERE x.school_id=p_school AND x.competition_id=ev.comp AND x.status<>'withdrawn' AND (x.event_id=p_event OR
   (ev.sport IN ('ST','VB','FB','FS','BB') AND split_part(e.event_code,'-',2)=ev.sport)) AND (gs_late_910.name_key(a.full_name)=k OR (v_student IS NOT NULL AND a.student_code=v_student)))
  OR EXISTS(SELECT FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.school_id=p_school AND i.recipient_type='athlete' AND gs_late_910.name_key(i.recipient_name)=k)
  THEN RAISE EXCEPTION 'พบชื่อซ้ำในทะเบียนหรือประวัติเกียรติบัตร ลำดับ %',pos+1; END IF;
  IF ev.sport='TT' AND (SELECT count(DISTINCT x.event_id) FROM public.sports_athletes a JOIN public.sports_entries x ON x.id=a.entry_id
  JOIN public.sports_events e ON e.id=x.event_id JOIN public.sports_events curr ON curr.id=p_event WHERE x.school_id=p_school AND x.competition_id=ev.comp AND x.status<>'withdrawn'
  AND e.event_code LIKE 'GS3-TT-%' AND e.level_rule IS NOT DISTINCT FROM curr.level_rule AND (gs_late_910.name_key(a.full_name)=k OR (v_student IS NOT NULL AND a.student_code=v_student)))>=2
  THEN RAISE EXCEPTION 'เทเบิลเทนนิสลงได้ไม่เกินสองรายการต่อรุ่น'; END IF;
   v_jersey:=NULL; v_birth:=NULL;
   IF v_mode IN ('football','futsal','basketball','volleyball','takraw') THEN
     IF coalesce(p->>'jersey_number','') !~ '^[0-9]{1,3}$' THEN RAISE EXCEPTION 'ระบุหมายเลขเสื้อนักกีฬา %',nm; END IF;
     v_jersey:=(p->>'jersey_number')::int;
     IF (v_mode IN ('football','futsal','basketball') AND (v_jersey>99 OR p->>'jersey_number' !~ '^(0|[1-9][0-9]?)$')) OR
        (v_mode='takraw' AND v_jersey NOT BETWEEN 1 AND 36) THEN RAISE EXCEPTION 'หมายเลขเสื้ออยู่นอกช่วงที่อนุญาต'; END IF;
     IF EXISTS(SELECT 1 FROM public.sports_football_player_details d WHERE d.entry_id=en AND d.jersey_number=v_jersey) OR
        (v_mode='volleyball' AND EXISTS(SELECT 1 FROM public.sports_volleyball_player_forms f JOIN public.sports_athletes a ON a.id=f.athlete_id WHERE a.entry_id=en AND f.jersey_number::int=v_jersey)) OR
        (v_mode='takraw' AND EXISTS(SELECT 1 FROM public.sports_takraw_player_forms f JOIN public.sports_athletes a ON a.id=f.athlete_id WHERE a.entry_id=en AND f.jersey_number=v_jersey)) THEN
       RAISE EXCEPTION 'หมายเลขเสื้อ % ซ้ำในใบสมัครเดิม',v_jersey; END IF;
     IF (SELECT count(*) FROM jsonb_array_elements(p_players) q WHERE (q->>'jersey_number') ~ '^[0-9]{1,3}$' AND (q->>'jersey_number')::int=v_jersey)>1 THEN
       RAISE EXCEPTION 'หมายเลขเสื้อซ้ำในรายชื่อที่จะเพิ่ม'; END IF;
   END IF;
   IF v_mode IN ('football','futsal','volleyball','takraw','tabletennis') OR
      (v_mode='basketball' AND nullif(p->>'birth_date','') IS NOT NULL) THEN
     IF coalesce(p->>'birth_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
       RAISE EXCEPTION 'กรุณาระบุวันเกิด (ค.ศ. YYYY-MM-DD) ให้ %',nm; END IF;
     v_birth:=(p->>'birth_date')::date;
     IF v_birth<'1900-01-01' OR v_birth>(now() at time zone 'Asia/Bangkok')::date THEN RAISE EXCEPTION 'วันเกิดไม่ถูกต้อง'; END IF;
   END IF;
   IF v_mode='volleyball' AND (
        coalesce(p->>'weight_kg','') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR
        coalesce(p->>'height_cm','') !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' OR
        (p->>'weight_kg')::numeric<=0 OR (p->>'height_cm')::numeric<=0 OR
        length(coalesce(p->>'note',''))>200) THEN RAISE EXCEPTION 'กรุณาระบุน้ำหนักและส่วนสูงของ %',nm; END IF;
   -- Respect the same published age cutoff used by the existing 15-year-old basketball/futsal registrations.
   IF ev.code IN ('GS3-BB-15M','GS3-BB-15F','GS3-FS-15M','GS3-VB-15M','GS3-VB-15F','GS3-FB-15M','GS3-ST-15M','GS3-ST-15F')
      AND v_birth IS NOT NULL AND v_birth < DATE '2011-01-01' THEN
       RAISE EXCEPTION 'นักกีฬา % ไม่ผ่านเกณฑ์รุ่นอายุไม่เกิน 15 ปี',nm; END IF;
   IF ev.code='GS3-FB-13M' AND v_birth IS NOT NULL AND v_birth < DATE '2013-01-01' THEN
       RAISE EXCEPTION 'นักกีฬา % ไม่ผ่านเกณฑ์รุ่นอายุไม่เกิน 13 ปี',nm; END IF;
  pos:=pos+1;
  -- GS913: authorize one exact insert on an existing athletics entry only.
  IF ev.sport='AT' AND p_entry IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.sports_ath_people ap WHERE ap.entry_id=en
  ) THEN
    INSERT INTO sports_ath_594e_private.permit(tx,actor,kind,entry_id,name,student_code,pos)
      VALUES(pg_catalog.txid_current(),auth.uid(),'reserve',en,nm,v_student,pos);
  END IF;
  IF ev.late THEN
   INSERT INTO gs_late_915.first_slot(tx,actor,entry_id,pos,name_digest)
   VALUES(pg_catalog.txid_current(),auth.uid(),en,pos,sha256(convert_to(nm,'UTF8')));
  END IF;
  INSERT INTO public.sports_athletes(entry_id,full_name,roster_position,status,ign,team_role,student_code,grade_level,play_position)
  VALUES(en,nm,pos,'active',ign_value,tag,v_student,v_grade,CASE WHEN ev.sport='ES' THEN nullif(btrim(p->>'play_position'),'') END) RETURNING id INTO STRICT aid;
  IF ev.sport='AT' AND p_entry IS NOT NULL THEN
    DELETE FROM sports_ath_594e_private.permit
     WHERE tx=pg_catalog.txid_current() AND actor=auth.uid() AND kind='reserve'
       AND entry_id=en AND name=nm AND student_code IS NOT DISTINCT FROM v_student;
  END IF;
   IF v_mode IN ('football','futsal','basketball') THEN
     INSERT INTO public.sports_football_player_details(entry_id,roster_position,birth_date,jersey_number,player_role,player_note)
       VALUES(en,pos,v_birth,v_jersey,left(coalesce(p->>'player_role',''),59),left(coalesce(p->>'player_note',''),299));
   ELSIF v_mode='volleyball' THEN
     INSERT INTO public.sports_volleyball_player_forms(athlete_id,jersey_number,birth_date,weight_kg,height_cm,note)
       VALUES(aid,v_jersey::text,v_birth,(p->>'weight_kg')::numeric,(p->>'height_cm')::numeric,coalesce(p->>'note',''));
   ELSIF v_mode='takraw' THEN
     INSERT INTO public.sports_takraw_player_forms(athlete_id,birth_date,jersey_number)
       VALUES(aid,v_birth,v_jersey);
   ELSIF v_mode='tabletennis' THEN
     INSERT INTO public.sports_tt_player_forms(athlete_id,birth_date) VALUES(aid,v_birth);
   END IF;
  INSERT INTO gs_late_910.history(athlete_id,entry_id,event_id,school_id,actor_id,created_entry) VALUES(aid,en,p_event,p_school,auth.uid(),p_entry IS NULL);
  added:=added+1;
 END LOOP;
 IF ev.late AND (EXISTS(SELECT FROM gs_late_915.first_slot WHERE tx=pg_catalog.txid_current())
  OR (NOT is_admin AND added<>(SELECT count(*) FROM public.sports_entries x JOIN public.sports_athletes a ON a.entry_id=x.id
              WHERE x.school_id=p_school AND x.event_id=p_event))) THEN
  RAISE EXCEPTION 'ยกเลิกการบันทึกเพราะจำนวนรายชื่อที่ตรวจพบไม่ตรงกับชุดแรก';
 END IF;
 -- The original counter treats every staff insert as a protected-table write.
 -- Account for exactly one verified staff row, with no allowance for updates or deletions.
 IF v_staff IS NOT NULL THEN
  INSERT INTO public.sports_roster_staff(entry_id,coaches) VALUES(en,v_staff);
  IF NOT EXISTS(SELECT 1 FROM public.sports_roster_staff st WHERE st.entry_id=en AND st.coaches=v_staff)
  THEN RAISE EXCEPTION 'ไม่พบข้อมูลผู้ควบคุมทีมที่บันทึก ยกเลิกทั้งรายการ'; END IF;
 END IF;
 SELECT coalesce(sum(n_tup_ins),0)-v_staff_before INTO v_staff_inserts FROM pg_catalog.pg_stat_xact_user_tables
 WHERE relid='public.sports_roster_staff'::regclass;
 after_counts:=gs_late_915.write_counts();
 IF v_staff_inserts IS DISTINCT FROM (CASE WHEN v_staff IS NULL THEN 0 ELSE 1 END)
    OR (after_counts[3]-before_counts[3]) IS DISTINCT FROM v_staff_inserts
    OR (after_counts[1]-before_counts[1]) IS DISTINCT FROM (CASE WHEN p_entry IS NULL THEN 1 ELSE 0 END)
    OR (after_counts[2]-before_counts[2]) IS DISTINCT FROM added
    OR added<>jsonb_array_length(p_players)
    OR pos<>(SELECT count(*) FROM public.sports_athletes a WHERE a.entry_id=en)
 THEN RAISE EXCEPTION 'ยกเลิกการบันทึกทั้งหมดเพื่อป้องกันการเปลี่ยนข้อมูลนอกทะเบียนนักกีฬา กรุณาแจ้งผู้ดูแล'; END IF;
 RETURN jsonb_build_object('entry',en,'added',added,'total',pos,'late',ev.late,'staff_added',v_staff IS NOT NULL);
END $$;
REVOKE ALL ON FUNCTION public.sports_registration_roster_9153(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_registration_roster_9153(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.sports_registration_add_9153(uuid,uuid,uuid,integer,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_registration_add_9153(uuid,uuid,uuid,integer,jsonb,jsonb) TO authenticated;
DO $v83$ DECLARE s text; BEGIN
WITH existing AS (
 SELECT to_regprocedure('public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)') AS f,
 to_regprocedure('public.sports_ath_lock_roster()') AS guard_fn,
 to_regclass('sports_ath_594e_private.permit') AS permit,
 to_regprocedure('public.sports_official_roster_911(uuid)') AS roster,
 to_regprocedure('public.sports_registration_roster_915(uuid)') AS rd,
 to_regprocedure('public.sports_registration_add_915(uuid,uuid,uuid,integer,jsonb)') AS wr
), cfg AS (
 SELECT *,
 coalesce((SELECT pr.prosecdef AND md5(btrim(replace(pr.prosrc,chr(13),''),E'\n\t ')) IN
 ('91f514d366b3103d5c382219a3a69529','d350a4b1ae96657648d3b5bd0f4ee94e')
 AND has_function_privilege('authenticated',f,'EXECUTE') AND NOT has_function_privilege('anon',f,'EXECUTE')
 AND has_function_privilege('authenticated',roster,'EXECUTE') FROM pg_proc pr WHERE pr.oid=f),false)
 AND to_regprocedure('gs_late_910.schools(uuid,uuid,text)') IS NOT NULL
 AND to_regprocedure('gs_late_910.name_key(text)') IS NOT NULL
 AND to_regclass('gs_late_910.history') IS NOT NULL AS base_ok,
 coalesce(permit IS NOT NULL AND NOT has_table_privilege('authenticated',permit,'INSERT')
 AND NOT has_table_privilege('anon',permit,'INSERT')
 AND EXISTS (SELECT FROM pg_proc g WHERE g.oid=guard_fn AND strpos(g.prosrc,'sports_ath_594e_private.permit')>0 AND strpos(g.prosrc,'k.kind=''reserve''')>0)
 AND EXISTS (SELECT FROM pg_trigger t WHERE t.tgfoid=guard_fn AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A')),false) AS guard_ok,
 (current_setting('track_counts')='on') AS counts_ok,
 (SELECT count(*)=5 FROM pg_class cl JOIN pg_namespace ns ON ns.oid=cl.relnamespace
   WHERE ns.nspname='public' AND cl.relname IN ('sports_cert_official_numbers','sports_cert_number_ranges',
    'sports_certificates_issued','sports_certificate_placements','sports_event_results')) AS registry_ok
 FROM existing
), status915 AS (
 SELECT CASE
  WHEN NOT base_ok THEN 'CHECK_SQL_77_78'
  WHEN NOT guard_ok THEN 'CHECK_ATHLETICS_594E'
  WHEN NOT counts_ok THEN 'CHECK_TRACK_COUNTS'
  WHEN NOT registry_ok THEN 'CHECK_RESULTS_REGISTRY'
  WHEN NOT EXISTS(SELECT FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569') THEN 'CHECK_COMPETITION'
  WHEN EXISTS(SELECT FROM pg_trigger t WHERE t.tgrelid=to_regclass('public.sports_athletes') AND t.tgname='gs_first_roster_9151'
   AND t.tgfoid IS DISTINCT FROM to_regprocedure('gs_late_915.guard_first()')::oid) THEN 'CHECK_TRIGGER_9151'
  WHEN rd IS NOT NULL AND wr IS NOT NULL AND has_function_privilege('authenticated',rd,'EXECUTE')
   AND has_function_privilege('authenticated',wr,'EXECUTE') AND NOT has_function_privilege('anon',rd,'EXECUTE')
   AND NOT has_function_privilege('anon',wr,'EXECUTE') AND NOT has_schema_privilege('authenticated',to_regnamespace('gs_late_915'),'USAGE')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.settled(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='29d7ab2c98a435e3500a69d88a8580a4' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.empty_roster(uuid,uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='8d11a4921bf1e52f7b5f3e7019561ce6' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.guard_first()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='edf3a98ea4ab6d0b34c5f53c53b4efb1' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.events(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='6ce638eb3ff956ddaef84804649bf618' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.schools(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='4f2b07801cf53ccc3c17c33bd200b899' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.write_counts()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='d8abf9b7bebce9f47744339608f23d2d' AND p.prosecdef=false)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_roster_915(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='3617b29a33a44ac74ce00e8d88958be3' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_add_915(uuid,uuid,uuid,integer,jsonb)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='3b96ccc7d968838b1eaf4d1697efa6a1' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_trigger t WHERE t.tgname='gs_first_roster_9151' AND t.tgfoid=to_regprocedure('gs_late_915.guard_first()') AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A') AND t.tgtype=29)
   AND NOT has_table_privilege('authenticated',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND NOT has_table_privilege('anon',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND to_regprocedure('gs_late_915.admin_9152(uuid)') IS NULL THEN 'CAN_APPLY_9152B'
  WHEN rd IS NOT NULL AND wr IS NOT NULL AND has_function_privilege('authenticated',rd,'EXECUTE')
   AND has_function_privilege('authenticated',wr,'EXECUTE') AND NOT has_function_privilege('anon',rd,'EXECUTE')
   AND NOT has_function_privilege('anon',wr,'EXECUTE') AND NOT has_schema_privilege('authenticated',to_regnamespace('gs_late_915'),'USAGE')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.settled(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='29d7ab2c98a435e3500a69d88a8580a4' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.empty_roster(uuid,uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='8d11a4921bf1e52f7b5f3e7019561ce6' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.guard_first()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='edf3a98ea4ab6d0b34c5f53c53b4efb1' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.events(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='cd616da1637f94fc3ea18fb0cc6695b9' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.schools(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='b52f6ab5336fbd7d8282d6de3ae7461a' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.write_counts()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='d8abf9b7bebce9f47744339608f23d2d' AND p.prosecdef=false)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_roster_915(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='f4729b55ede8a2e2efa26ed7f5fb9318' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_add_915(uuid,uuid,uuid,integer,jsonb)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='a2bef0747b0017f2ed72520a5d37bf3c' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_trigger t WHERE t.tgname='gs_first_roster_9151' AND t.tgfoid=to_regprocedure('gs_late_915.guard_first()') AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A') AND t.tgtype=29)
   AND NOT has_table_privilege('authenticated',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND NOT has_table_privilege('anon',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.admin_9152(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='de15cf5b53bce0ec835bf766f2e8ea77' AND p.prosecdef=true)
   AND NOT has_function_privilege('authenticated',to_regprocedure('gs_late_915.admin_9152(uuid)'),'EXECUTE')
   AND NOT has_function_privilege('anon',to_regprocedure('gs_late_915.admin_9152(uuid)'),'EXECUTE') THEN 'CAN_UPGRADE_9152B'
  WHEN rd IS NOT NULL AND wr IS NOT NULL AND has_function_privilege('authenticated',rd,'EXECUTE')
   AND has_function_privilege('authenticated',wr,'EXECUTE') AND NOT has_function_privilege('anon',rd,'EXECUTE')
   AND NOT has_function_privilege('anon',wr,'EXECUTE') AND NOT has_schema_privilege('authenticated',to_regnamespace('gs_late_915'),'USAGE')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.settled(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='29d7ab2c98a435e3500a69d88a8580a4' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.empty_roster(uuid,uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='8d11a4921bf1e52f7b5f3e7019561ce6' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.guard_first()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='edf3a98ea4ab6d0b34c5f53c53b4efb1' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.events(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='cece1543fa2c84bebca4de3bce2eb226' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.schools(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='b52f6ab5336fbd7d8282d6de3ae7461a' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.write_counts()') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='d8abf9b7bebce9f47744339608f23d2d' AND p.prosecdef=false)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_roster_915(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='f4729b55ede8a2e2efa26ed7f5fb9318' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('public.sports_registration_add_915(uuid,uuid,uuid,integer,jsonb)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='a2bef0747b0017f2ed72520a5d37bf3c' AND p.prosecdef=true)
   AND EXISTS(SELECT FROM pg_trigger t WHERE t.tgname='gs_first_roster_9151' AND t.tgfoid=to_regprocedure('gs_late_915.guard_first()') AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A') AND t.tgtype=29)
   AND NOT has_table_privilege('authenticated',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND NOT has_table_privilege('anon',to_regclass('gs_late_915.first_slot'),'INSERT')
   AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure('gs_late_915.admin_9152(uuid)') AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='de15cf5b53bce0ec835bf766f2e8ea77' AND p.prosecdef=true)
   AND NOT has_function_privilege('authenticated',to_regprocedure('gs_late_915.admin_9152(uuid)'),'EXECUTE')
   AND NOT has_function_privilege('anon',to_regprocedure('gs_late_915.admin_9152(uuid)'),'EXECUTE') THEN 'READY_9152B'
  ELSE 'CHECK_VERSION_9152B' END AS status,base_ok,guard_ok,counts_ok,registry_ok FROM cfg
)
, prereq AS (
 SELECT to_regprocedure('public.sports_registration_roster_9153(uuid)') AS read_fn,to_regprocedure('public.sports_registration_add_9153(uuid,uuid,uuid,integer,jsonb,jsonb)') AS write_fn,
 (SELECT count(*)=2 FROM pg_attribute WHERE attrelid='public.sports_entries'::regclass AND NOT attisdropped AND attname IN ('coach_name','assistant_coach'))
 AND EXISTS(SELECT FROM pg_attribute WHERE attrelid=to_regclass('public.sports_roster_staff') AND attname='coaches' AND atttypid='jsonb'::regtype AND NOT attisdropped)
 AND EXISTS(SELECT FROM pg_constraint WHERE conrelid=to_regclass('public.sports_roster_staff') AND contype IN ('p','u') AND conkey=ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid=to_regclass('public.sports_roster_staff') AND attname='entry_id')])
 AS staff_ok
), check83 AS (
 SELECT CASE WHEN status<>'READY_9152B' THEN 'CHECK_SQL_82B'
  WHEN NOT staff_ok THEN 'CHECK_STAFF_SCHEMA'
  WHEN read_fn IS NULL AND write_fn IS NULL THEN 'CAN_APPLY_9153'
  WHEN true
  AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=read_fn AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='3ce516758733930f83d61bc6b4fc55fe' AND p.prosecdef)
  AND has_function_privilege('authenticated',read_fn,'EXECUTE') AND NOT has_function_privilege('anon',read_fn,'EXECUTE')
  AND EXISTS(SELECT FROM pg_proc p WHERE p.oid=write_fn AND md5(btrim(replace(p.prosrc,chr(13),''),E'\n\t '))='118ad7f62896e652562de6cf37586b0d' AND p.prosecdef)
  AND has_function_privilege('authenticated',write_fn,'EXECUTE') AND NOT has_function_privilege('anon',write_fn,'EXECUTE')
  THEN 'READY_9153' ELSE 'CHECK_VERSION_9153' END AS result,status AS base_version, staff_ok,guard_ok,counts_ok,registry_ok
 FROM status915 CROSS JOIN prereq
)
 SELECT result INTO s FROM check83; IF s IS NULL OR s NOT IN ('READY_9153') THEN RAISE EXCEPTION 'STOP GS 9.15.3 %',s; END IF; END $v83$;
DO $gs_protect$
DECLARE
 v_diff text; v_total int; v_shared text;
BEGIN
WITH baseline(table_name, row_count, fingerprint) AS (
  VALUES
    ('sports_ath_people', 482::bigint, '5d0e8d60a1f80dd5c143590ec9cd1970'),
    ('sports_ath_rounds', 84::bigint, 'd94e63cd7f2df8bcdc0766013450c8d6'),
    ('sports_boxing_bouts', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_boxing_draws', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_cert_number_ranges', 1::bigint, '0ae20e886a81e67932039b58e668cff9'),
    ('sports_cert_official_numbers', 3774::bigint, '4cee1ed196332b0a71e1f6cb09ce89cc'),
    ('sports_certificate_event_settings', 112::bigint, '5b369a4f5f8ca86503cd19042a05e710'),
    ('sports_certificate_placements', 289::bigint, '89f3c73eaaa5b6c499d7e908d5b46458'),
    ('sports_certificate_results', 86::bigint, 'e925a29d7298f6f0bd7d640ab9724630'),
    ('sports_certificates_issued', 3783::bigint, 'ceecb3be0b922f99ea6c5a761b02debb'),
    ('sports_esports_matches', 67::bigint, 'e63ab1b52baf77214a0740f7955c0039'),
    ('sports_event_results', 289::bigint, 'f0f44b934dd414f68a1ec9fcf74493b9'),
    ('sports_events', 120::bigint, 'c8511b542e2adac410ae2356d539f784'),
    ('sports_football_matches', 489::bigint, 'ebe07d180e7c6c78783ebc1f05c19364'),
    ('sports_match_results', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_matches', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_medals', 289::bigint, 'c12013ffbbedd1555fe5a3f8d10f5571')
), current_state AS (
SELECT 'sports_events' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_events AS r) AS q
UNION ALL
SELECT 'sports_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_matches AS r) AS q
UNION ALL
SELECT 'sports_match_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_match_results AS r) AS q
UNION ALL
SELECT 'sports_football_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_football_matches AS r) AS q
UNION ALL
SELECT 'sports_esports_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_esports_matches AS r) AS q
UNION ALL
SELECT 'sports_boxing_draws' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_boxing_draws AS r) AS q
UNION ALL
SELECT 'sports_boxing_bouts' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_boxing_bouts AS r) AS q
UNION ALL
SELECT 'sports_ath_rounds' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_ath_rounds AS r) AS q
UNION ALL
SELECT 'sports_ath_people' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_ath_people AS r) AS q
UNION ALL
SELECT 'sports_event_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_event_results AS r) AS q
UNION ALL
SELECT 'sports_medals' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_medals AS r) AS q
UNION ALL
SELECT 'sports_certificate_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_results AS r) AS q
UNION ALL
SELECT 'sports_certificate_placements' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_placements AS r) AS q
UNION ALL
SELECT 'sports_certificate_event_settings' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_event_settings AS r) AS q
UNION ALL
SELECT 'sports_certificates_issued' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificates_issued AS r) AS q
UNION ALL
SELECT 'sports_cert_official_numbers' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_cert_official_numbers AS r) AS q
UNION ALL
SELECT 'sports_cert_number_ranges' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_cert_number_ranges AS r) AS q
), verification AS (
  SELECT coalesce(b.table_name,c.table_name) AS table_name,
         b.row_count AS original_rows, c.row_count AS current_rows,
         CASE WHEN b.table_name IS NULL THEN 'UNEXPECTED_TABLE'
              WHEN c.table_name IS NULL THEN 'MISSING_TABLE'
              WHEN b.row_count IS DISTINCT FROM c.row_count THEN 'ROW_COUNT_CHANGED'
              WHEN b.fingerprint IS DISTINCT FROM c.fingerprint THEN 'CONTENT_CHANGED'
              ELSE 'MATCH' END AS comparison
    FROM baseline b FULL JOIN current_state c USING (table_name)
)

 SELECT count(*),string_agg(table_name,', ' ORDER BY table_name) FILTER(WHERE comparison<>'MATCH')
 INTO v_total,v_diff FROM verification;
 IF v_total<>17 OR v_diff IS NOT NULL THEN
    RAISE EXCEPTION 'STOP GS_9153 DATA_CHANGED %',coalesce(v_diff,'CHECK_TABLE_COUNT');
 END IF;
 -- The additional check verifies the latest sports certificate, its number and shared claim together.
 IF NOT EXISTS (
   SELECT 1 FROM public.sports_cert_official_numbers n
   JOIN public.sports_certificates_issued i ON i.id=n.certificate_id
   JOIN public.sports_cert_number_claims_594l8b c ON c.owner_kind='sport' AND c.owner_id=n.certificate_id
     AND c.year_be=n.year_be AND c.number_no=n.number_no AND c.range_id=n.range_id
   WHERE n.year_be=2569 AND n.number_no=12040 AND i.id=(SELECT max(id) FROM public.sports_certificates_issued)
 ) THEN RAISE EXCEPTION 'STOP GS_9153 CHECK_LATEST_DOCUMENT_AND_NUMBER'; END IF;
 IF EXISTS (
   SELECT 1 FROM public.sports_cert_official_numbers n
   LEFT JOIN public.sports_cert_number_claims_594l8b c ON c.owner_kind='sport' AND c.owner_id=n.certificate_id
     AND c.year_be=n.year_be AND c.number_no=n.number_no AND c.range_id=n.range_id
   WHERE n.year_be=2569 AND c.number_no IS NULL
 ) THEN RAISE EXCEPTION 'STOP GS_9153 CHECK_SHARED_NUMBER_LINKS'; END IF;
 -- These two tables were not exported in the 17-table CSV. Compare them within this transaction only.
 SELECT (SELECT md5(coalesce(string_agg(h,'' ORDER BY h),'')) FROM
         (SELECT md5(to_jsonb(c)::text) h FROM public.sports_cert_number_claims_594l8b c) q)
       ||(SELECT md5(coalesce(string_agg(h,'' ORDER BY h),'')) FROM
         (SELECT md5(to_jsonb(p)::text) h FROM public.sports_cert_personnel_issued_594l8b p) q)
 INTO v_shared;
 IF current_setting('gs9152b.registry_before',true) IS DISTINCT FROM v_shared THEN
    RAISE EXCEPTION 'STOP GS_9153 SHARED_REGISTRY_CHANGED';
 END IF;
END $gs_protect$;

NOTIFY pgrst, 'reload schema';
COMMIT;
WITH baseline(table_name, row_count, fingerprint) AS (
  VALUES
    ('sports_ath_people', 482::bigint, '5d0e8d60a1f80dd5c143590ec9cd1970'),
    ('sports_ath_rounds', 84::bigint, 'd94e63cd7f2df8bcdc0766013450c8d6'),
    ('sports_boxing_bouts', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_boxing_draws', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_cert_number_ranges', 1::bigint, '0ae20e886a81e67932039b58e668cff9'),
    ('sports_cert_official_numbers', 3774::bigint, '4cee1ed196332b0a71e1f6cb09ce89cc'),
    ('sports_certificate_event_settings', 112::bigint, '5b369a4f5f8ca86503cd19042a05e710'),
    ('sports_certificate_placements', 289::bigint, '89f3c73eaaa5b6c499d7e908d5b46458'),
    ('sports_certificate_results', 86::bigint, 'e925a29d7298f6f0bd7d640ab9724630'),
    ('sports_certificates_issued', 3783::bigint, 'ceecb3be0b922f99ea6c5a761b02debb'),
    ('sports_esports_matches', 67::bigint, 'e63ab1b52baf77214a0740f7955c0039'),
    ('sports_event_results', 289::bigint, 'f0f44b934dd414f68a1ec9fcf74493b9'),
    ('sports_events', 120::bigint, 'c8511b542e2adac410ae2356d539f784'),
    ('sports_football_matches', 489::bigint, 'ebe07d180e7c6c78783ebc1f05c19364'),
    ('sports_match_results', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_matches', 0::bigint, 'd41d8cd98f00b204e9800998ecf8427e'),
    ('sports_medals', 289::bigint, 'c12013ffbbedd1555fe5a3f8d10f5571')
), current_state AS (
SELECT 'sports_events' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_events AS r) AS q
UNION ALL
SELECT 'sports_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_matches AS r) AS q
UNION ALL
SELECT 'sports_match_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_match_results AS r) AS q
UNION ALL
SELECT 'sports_football_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_football_matches AS r) AS q
UNION ALL
SELECT 'sports_esports_matches' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_esports_matches AS r) AS q
UNION ALL
SELECT 'sports_boxing_draws' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_boxing_draws AS r) AS q
UNION ALL
SELECT 'sports_boxing_bouts' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_boxing_bouts AS r) AS q
UNION ALL
SELECT 'sports_ath_rounds' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_ath_rounds AS r) AS q
UNION ALL
SELECT 'sports_ath_people' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_ath_people AS r) AS q
UNION ALL
SELECT 'sports_event_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_event_results AS r) AS q
UNION ALL
SELECT 'sports_medals' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_medals AS r) AS q
UNION ALL
SELECT 'sports_certificate_results' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_results AS r) AS q
UNION ALL
SELECT 'sports_certificate_placements' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_placements AS r) AS q
UNION ALL
SELECT 'sports_certificate_event_settings' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificate_event_settings AS r) AS q
UNION ALL
SELECT 'sports_certificates_issued' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_certificates_issued AS r) AS q
UNION ALL
SELECT 'sports_cert_official_numbers' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_cert_official_numbers AS r) AS q
UNION ALL
SELECT 'sports_cert_number_ranges' AS table_name,count(*) AS row_count,md5(coalesce(string_agg(digest,'' ORDER BY digest),'')) AS fingerprint
 FROM (SELECT md5(to_jsonb(r)::text) AS digest FROM public.sports_cert_number_ranges AS r) AS q
), verification AS (
  SELECT coalesce(b.table_name,c.table_name) AS table_name,
         b.row_count AS original_rows, c.row_count AS current_rows,
         CASE WHEN b.table_name IS NULL THEN 'UNEXPECTED_TABLE'
              WHEN c.table_name IS NULL THEN 'MISSING_TABLE'
              WHEN b.row_count IS DISTINCT FROM c.row_count THEN 'ROW_COUNT_CHANGED'
              WHEN b.fingerprint IS DISTINCT FROM c.fingerprint THEN 'CONTENT_CHANGED'
              ELSE 'MATCH' END AS comparison
    FROM baseline b FULL JOIN current_state c USING (table_name)
)
SELECT 'READY_9153' AS status,
  CASE WHEN count(*)=17 AND bool_and(comparison='MATCH') THEN 'MATCH_17_OF_17' ELSE 'REVIEW_CHANGES' END AS protected_data,
  count(*) FILTER(WHERE comparison='MATCH') AS tables_matched,
  (SELECT count(*) FROM public.sports_cert_number_claims_594l8b WHERE owner_kind='personnel' AND year_be=2569) AS personnel_claims,
  string_agg(table_name,', ' ORDER BY table_name) FILTER(WHERE comparison<>'MATCH') AS review_tables
FROM verification;
