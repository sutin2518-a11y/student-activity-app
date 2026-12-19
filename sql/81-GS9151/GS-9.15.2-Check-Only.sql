-- GS 9.15.2 | ตรวจรุ่นและบัญชีจากภาพแบบอ่านอย่างเดียวสำหรับ SQL Editor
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
   AND to_regprocedure('gs_late_915.admin_9152(uuid)') IS NULL THEN 'CAN_APPLY_9152'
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
   AND NOT has_function_privilege('anon',to_regprocedure('gs_late_915.admin_9152(uuid)'),'EXECUTE') THEN 'READY_9152'
  ELSE 'CHECK_VERSION_9152' END AS status,base_ok,guard_ok,counts_ok,registry_ok FROM cfg
)
, target AS (
 SELECT c.id,coalesce(to_jsonb(c)->>'status','—') competition_status,e.id event_id,e.status::text event_status
 FROM public.sports_competitions c LEFT JOIN public.sports_events e ON e.competition_id=c.id AND e.event_code='GS3-BB-UF'
 WHERE c.slug='phayao-secondary-group-sports-2569'
), account_check AS (
 -- Read-only lookup of the account visible in the screenshot. Never used as an authorization rule.
 SELECT u.id FROM auth.users u WHERE lower(btrim(u.email))='sutin@chiangkham.ac.th'
)
SELECT s.status,
 CASE WHEN (SELECT count(*) FROM account_check)<>1 THEN 'CHECK_ACCOUNT'
 WHEN t.id IS NULL THEN 'CHECK_COMPETITION'
 WHEN EXISTS(SELECT FROM public.sports_user_roles r JOIN account_check a ON a.id=r.user_id
   WHERE r.is_active AND ((r.role='super_admin' AND (r.competition_id IS NULL OR r.competition_id=t.id))
    OR (r.role='competition_admin' AND r.competition_id=t.id))) THEN 'ADMIN_ACTIVE'
 ELSE 'CHECK_ADMIN_ROLE' END AS admin_role,
 CASE WHEN t.event_id IS NULL THEN 'CHECK_BB_UF'
 WHEN t.competition_status NOT IN ('draft','cancelled','canceled') AND t.event_status IN ('registration','scheduled','closed','finished','completed','published','ended')
 THEN 'STATUS_ALLOWED_9151' ELSE 'STATUS_FILTERED_9151' END AS bb_uf,
 t.competition_status,t.event_status,s.base_ok,s.guard_ok,s.counts_ok,s.registry_ok
 FROM status915 s LEFT JOIN target t ON true;
