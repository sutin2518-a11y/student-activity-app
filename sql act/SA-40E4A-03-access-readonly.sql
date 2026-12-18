-- Aggregate metadata only. SELECT only, no function bodies or personal rows.
WITH rel AS (
 SELECT c.oid,c.relname FROM pg_class c WHERE c.oid IN ('public.profiles'::regclass,'public.student_database'::regclass)
), cols AS (
 SELECT t.relname,r.rolname,
 string_agg(a.attname::text,', ' ORDER BY a.attnum) FILTER (WHERE has_column_privilege(r.oid,t.oid,a.attnum,'SELECT')) readable,
 string_agg(a.attname::text,', ' ORDER BY a.attnum) FILTER (WHERE has_column_privilege(r.oid,t.oid,a.attnum,'INSERT,UPDATE')) writable
 FROM rel t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped
 CROSS JOIN pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
 GROUP BY t.relname,r.rolname
), triggers AS (
 SELECT t.tgrelid::regclass::text AS target,t.tgname::text AS label,n.nspname||'.'||p.proname AS fn,
 (p.prosrc ILIKE '%profiles%') AS mentions_profiles
 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE t.tgrelid IN ('auth.users'::regclass,'public.profiles'::regclass) AND NOT t.tgisinternal AND t.tgenabled<>'D'
), deps AS (
 SELECT DISTINCT n.nspname||'.'||v.relname AS view_name,t.relname::text AS base_name,
 has_table_privilege('anon',v.oid,'SELECT') AS anon_read,has_table_privilege('authenticated',v.oid,'SELECT') AS user_read
 FROM rel t JOIN pg_depend d ON d.refclassid='pg_class'::regclass AND d.refobjid=t.oid AND d.classid='pg_rewrite'::regclass
 JOIN pg_rewrite w ON w.oid=d.objid JOIN pg_class v ON v.oid=w.ev_class JOIN pg_namespace n ON n.oid=v.relnamespace WHERE v.relkind IN ('v','m')
)
SELECT '1_COLUMNS' AS section,relname::text AS target,rolname::text AS item,coalesce(readable,'none') AS details,coalesce(writable,'none') AS insert_or_update FROM cols
UNION ALL SELECT '2_TRIGGER',target,label,fn||' | references profiles: '||mentions_profiles::text,NULL FROM triggers
UNION ALL SELECT '3_VIEW',base_name,view_name,'table SELECT anon='||anon_read::text||', authenticated='||user_read::text,NULL FROM deps
ORDER BY 1,2,3;
