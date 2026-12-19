-- Restore SQL 82B API only. No registration or staff records are removed.
BEGIN;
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
DROP FUNCTION public.sports_registration_roster_9153(uuid);
DROP FUNCTION public.sports_registration_add_9153(uuid,uuid,uuid,integer,jsonb,jsonb);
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
 SELECT result INTO s FROM check83; IF s IS NULL OR s NOT IN ('CAN_APPLY_9153') THEN RAISE EXCEPTION 'STOP GS 9.15.3 %',s; END IF; END $v83$;
NOTIFY pgrst, 'reload schema';
COMMIT;
SELECT 'RESTORED_9152B' AS status;
