-- SA-38B.2C step 01. Read only. Export the full result; do not run restore_sql.
WITH targets AS (SELECT c.oid, c.relname, c.relowner, c.relrowsecurity, c.relforcerowsecurity
FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('student_database','teachers','classroom_advisors','sa_teacher_directory_22b') AND c.relkind IN ('r','p')),
acl AS (SELECT t.oid AS table_oid,t.relname,0::integer AS attnum,NULL::text AS column_name,x.grantor,x.grantee,x.privilege_type,x.is_grantable
FROM targets t JOIN pg_catalog.pg_class c ON c.oid=t.oid CROSS JOIN LATERAL pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) x
UNION ALL
SELECT t.oid,t.relname,a.attnum::integer,a.attname::text,x.grantor,x.grantee,x.privilege_type,x.is_grantable
FROM targets t JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) x
WHERE a.attnum>0 AND NOT a.attisdropped),
affected AS (SELECT * FROM acl WHERE grantee IN (0,'anon'::regrole::oid,'authenticated'::regrole::oid))
SELECT 'READY_SA38B2C_ACL_BACKUP_READONLY' AS status,
(SELECT count(*) FROM targets) AS target_tables,
count(*) AS direct_grants_to_remove,
((SELECT count(*) FROM targets)=4 AND NOT EXISTS (SELECT 1 FROM targets WHERE relowner<>current_user::regrole::oid) AND NOT EXISTS (SELECT 1 FROM affected WHERE grantor<>current_user::regrole::oid OR is_grantable)) AS supported_grant_structure,
md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY relname,attnum,grantor,grantee,privilege_type,is_grantable)::text,'[]')) AS acl_fingerprint,
'BEGIN;' || E'\n' || coalesce(string_agg(format('GRANT %s%s ON TABLE public.%I TO %s%s;',privilege_type,CASE WHEN attnum=0 THEN '' ELSE format(' (%I)',column_name) END,relname,CASE WHEN grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(grantee)) END,CASE WHEN is_grantable THEN ' WITH GRANT OPTION' ELSE '' END), E'\n' ORDER BY relname,attnum,grantor,grantee,privilege_type),'-- No direct grants to restore') || E'\nCOMMIT;' AS restore_sql
FROM affected a;
