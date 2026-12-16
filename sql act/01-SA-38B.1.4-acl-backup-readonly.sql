-- SA-38B.1.4 / 01: Read only. Export and save restore_sql privately BEFORE apply.
-- This is a snapshot of direct ACL entries, not a backup of row data.
WITH acl AS (SELECT 0::integer AS attnum, NULL::text AS column_name, x.grantor, x.grantee, x.privilege_type, x.is_grantable
FROM pg_catalog.pg_class c CROSS JOIN LATERAL pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) x
WHERE c.oid='public.profiles'::regclass
UNION ALL
SELECT a.attnum::integer,a.attname::text,x.grantor,x.grantee,x.privilege_type,x.is_grantable
FROM pg_catalog.pg_attribute a CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) x
WHERE a.attrelid='public.profiles'::regclass AND a.attnum>0 AND NOT a.attisdropped), affected AS (SELECT * FROM acl WHERE (grantee IN (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid)
 AND ((attnum=0 AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER'))
 OR (attnum>0 AND privilege_type IN ('INSERT','UPDATE')))))
SELECT 'READY_SA38B14_ACL_BACKUP_READONLY' AS status, count(*) AS direct_grants_to_remove,
 coalesce(bool_and(grantor=(SELECT relowner FROM pg_class WHERE oid='public.profiles'::regclass) AND NOT is_grantable),false) AS supported_grant_structure,
 'BEGIN;' || E'\n' || coalesce(string_agg(format('GRANT %s%s ON TABLE public.profiles TO %s%s;', privilege_type,
 CASE WHEN attnum=0 THEN '' ELSE format(' (%I)',column_name) END,
 CASE WHEN grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(grantee)) END,
 CASE WHEN is_grantable THEN ' WITH GRANT OPTION' ELSE '' END), E'\n' ORDER BY attnum,grantee,privilege_type),'-- No grants to restore') || E'\nCOMMIT;' AS restore_sql
FROM affected;
