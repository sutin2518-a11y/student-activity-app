-- Run entire file. Do not run selected fragments.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '45s';
SET LOCAL search_path = pg_catalog, public;
DO $cutover_gate$
DECLARE production_ready CONSTANT boolean := false; -- change to true ONLY after completing README production checklist
BEGIN
 IF NOT production_ready THEN RAISE EXCEPTION 'SA38B14_PRODUCTION_NOT_CONFIRMED'; END IF;
END;
$cutover_gate$;
LOCK TABLE public.profiles IN ACCESS EXCLUSIVE MODE;
CREATE TEMP TABLE sa38b14_acl_before ON COMMIT DROP AS SELECT 0::integer AS attnum, NULL::text AS column_name, x.grantor, x.grantee, x.privilege_type, x.is_grantable
FROM pg_catalog.pg_class c CROSS JOIN LATERAL pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) x
WHERE c.oid='public.profiles'::regclass
UNION ALL
SELECT a.attnum::integer,a.attname::text,x.grantor,x.grantee,x.privilege_type,x.is_grantable
FROM pg_catalog.pg_attribute a CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) x
WHERE a.attrelid='public.profiles'::regclass AND a.attnum>0 AND NOT a.attisdropped;
CREATE TEMP TABLE sa38b14_rights_before ON COMMIT DROP AS SELECT r.role_name, v.privilege, a.attnum::integer AS attnum,
 CASE WHEN a.attnum=0 THEN has_table_privilege(r.role_name,'public.profiles',v.privilege)
 ELSE has_column_privilege(r.role_name,'public.profiles',a.attnum,v.privilege) END AS allowed
FROM (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) v(privilege)
CROSS JOIN (SELECT 0::smallint AS attnum UNION ALL SELECT attnum FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attnum>0 AND NOT attisdropped) a
WHERE a.attnum=0 OR v.privilege IN ('SELECT','INSERT','UPDATE','REFERENCES');
CREATE TEMP TABLE sa38b14_profiles_before ON COMMIT DROP AS SELECT to_jsonb(p) AS row_data FROM public.profiles p;
CREATE TEMP TABLE sa38b14_meta_before ON COMMIT DROP AS
SELECT relrowsecurity, relforcerowsecurity, pg_get_functiondef(to_regprocedure('public.sports_is_admin()')) AS sports_admin_definition
FROM pg_class WHERE oid='public.profiles'::regclass;
DO $preflight$
BEGIN
 IF (SELECT relowner FROM pg_class WHERE oid='public.profiles'::regclass) <> current_user::regrole::oid THEN RAISE EXCEPTION 'SA38B14_RUN_AS_TABLE_OWNER'; END IF;
 IF (SELECT count(*) FROM public.profiles WHERE lower(btrim(role::text))='admin') <> 1 THEN RAISE EXCEPTION 'SA38B14_ADMIN_COUNT_CHANGED'; END IF;
 IF EXISTS (SELECT 1 FROM public.profiles p LEFT JOIN auth.users u ON u.id=p.id WHERE lower(btrim(p.role::text))='admin' AND (
 u.id IS NULL OR u.email_confirmed_at IS NULL OR NOT coalesce(lower(btrim(u.email)) ~ '^[^@[:space:]]+@chiangkham[.]ac[.]th$',false) OR
 NOT EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id=p.id AND i.provider='google' AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email)) AND i.identity_data->>'email_verified'='true'))) THEN RAISE EXCEPTION 'SA38B14_ADMIN_IDENTITY_CHANGED'; END IF;
 IF NOT (has_table_privilege('service_role','public.profiles','SELECT') AND has_table_privilege('service_role','public.profiles','INSERT') AND has_table_privilege('service_role','public.profiles','UPDATE')) THEN RAISE EXCEPTION 'SA38B14_SERVICE_ROLE_NOT_READY'; END IF;
 IF to_regprocedure('public.sports_is_admin()') IS NULL THEN RAISE EXCEPTION 'SA38B14_SPORTS_ADMIN_MISSING'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_temp.sa38b14_acl_before WHERE (grantee IN (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid)
 AND ((attnum=0 AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER'))
 OR (attnum>0 AND privilege_type IN ('INSERT','UPDATE'))))) THEN RAISE EXCEPTION 'SA38B14_NO_DIRECT_GRANTS_TO_REMOVE_OR_ALREADY_APPLIED'; END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.sa38b14_acl_before WHERE (grantee IN (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid)
 AND ((attnum=0 AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER'))
 OR (attnum>0 AND privilege_type IN ('INSERT','UPDATE')))) AND (grantor<>current_user::regrole::oid OR is_grantable)) THEN RAISE EXCEPTION 'SA38B14_UNEXPECTED_GRANT_CHAIN'; END IF;
END;
$preflight$;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public.profiles FROM PUBLIC, anon, authenticated RESTRICT;
DO $revoke_columns$
DECLARE cols text;
BEGIN
 SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO cols FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attnum>0 AND NOT attisdropped;
 IF cols IS NULL THEN RAISE EXCEPTION 'SA38B14_NO_COLUMNS'; END IF;
 EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON TABLE public.profiles FROM PUBLIC, anon, authenticated RESTRICT',cols,cols);
END;
$revoke_columns$;
CREATE TEMP TABLE sa38b14_acl_after ON COMMIT DROP AS SELECT 0::integer AS attnum, NULL::text AS column_name, x.grantor, x.grantee, x.privilege_type, x.is_grantable
FROM pg_catalog.pg_class c CROSS JOIN LATERAL pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) x
WHERE c.oid='public.profiles'::regclass
UNION ALL
SELECT a.attnum::integer,a.attname::text,x.grantor,x.grantee,x.privilege_type,x.is_grantable
FROM pg_catalog.pg_attribute a CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) x
WHERE a.attrelid='public.profiles'::regclass AND a.attnum>0 AND NOT a.attisdropped;
CREATE TEMP TABLE sa38b14_rights_after ON COMMIT DROP AS SELECT r.role_name, v.privilege, a.attnum::integer AS attnum,
 CASE WHEN a.attnum=0 THEN has_table_privilege(r.role_name,'public.profiles',v.privilege)
 ELSE has_column_privilege(r.role_name,'public.profiles',a.attnum,v.privilege) END AS allowed
FROM (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) v(privilege)
CROSS JOIN (SELECT 0::smallint AS attnum UNION ALL SELECT attnum FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attnum>0 AND NOT attisdropped) a
WHERE a.attnum=0 OR v.privilege IN ('SELECT','INSERT','UPDATE','REFERENCES');
DO $verify$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_temp.sa38b14_rights_after WHERE role_name IN ('anon','authenticated') AND privilege IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER') AND allowed) THEN RAISE EXCEPTION 'SA38B14_CLIENT_WRITE_REMAINS'; END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.sa38b14_rights_before b JOIN pg_temp.sa38b14_rights_after a USING(role_name,privilege,attnum) WHERE (b.role_name='service_role' OR b.privilege IN ('SELECT','REFERENCES')) AND b.allowed IS DISTINCT FROM a.allowed) THEN RAISE EXCEPTION 'SA38B14_READ_OR_SERVICE_CHANGED'; END IF;
 IF EXISTS (SELECT * FROM pg_temp.sa38b14_acl_before WHERE NOT (grantee IN (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid)
 AND ((attnum=0 AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER'))
 OR (attnum>0 AND privilege_type IN ('INSERT','UPDATE')))) EXCEPT SELECT * FROM pg_temp.sa38b14_acl_after)
 OR EXISTS (SELECT * FROM pg_temp.sa38b14_acl_after EXCEPT SELECT * FROM pg_temp.sa38b14_acl_before WHERE NOT (grantee IN (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid)
 AND ((attnum=0 AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER'))
 OR (attnum>0 AND privilege_type IN ('INSERT','UPDATE'))))) THEN RAISE EXCEPTION 'SA38B14_UNEXPECTED_ACL_CHANGE'; END IF;
 IF EXISTS (SELECT row_data FROM pg_temp.sa38b14_profiles_before EXCEPT ALL SELECT to_jsonb(p) FROM public.profiles p)
 OR EXISTS (SELECT to_jsonb(p) FROM public.profiles p EXCEPT ALL SELECT row_data FROM pg_temp.sa38b14_profiles_before) THEN RAISE EXCEPTION 'SA38B14_PROFILE_ROWS_CHANGED'; END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.sa38b14_meta_before b CROSS JOIN pg_class c WHERE c.oid='public.profiles'::regclass AND (b.relrowsecurity IS DISTINCT FROM c.relrowsecurity OR b.relforcerowsecurity IS DISTINCT FROM c.relforcerowsecurity OR b.sports_admin_definition IS DISTINCT FROM pg_get_functiondef(to_regprocedure('public.sports_is_admin()')))) THEN RAISE EXCEPTION 'SA38B14_RLS_OR_SPORTS_FUNCTION_CHANGED'; END IF;
END;
$verify$;
SELECT 'READY_SA38B14_PROFILE_WRITE_PROTECTED' AS status,
 (SELECT count(*) FROM public.profiles) AS total_profiles,
 (SELECT count(*) FROM public.profiles WHERE lower(btrim(role::text))='admin') AS admin_profiles,
 (SELECT count(*) FROM pg_temp.sa38b14_rights_after WHERE role_name IN ('anon','authenticated') AND privilege IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER') AND allowed) AS remaining_client_write_grants,
 true AS read_and_service_unchanged,true AS profile_rows_unchanged,true AS sports_function_unchanged,
 false AS rollback_only,
 (SELECT 'BEGIN;' || E'\n' || string_agg(format('GRANT %s%s ON TABLE public.profiles TO %s%s;', privilege_type,
 CASE WHEN attnum=0 THEN '' ELSE format(' (%I)',column_name) END,
 CASE WHEN grantee=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(grantee)) END,
 CASE WHEN is_grantable THEN ' WITH GRANT OPTION' ELSE '' END), E'\n' ORDER BY attnum,grantee,privilege_type) || E'\nCOMMIT;' FROM pg_temp.sa38b14_acl_before WHERE (grantee IN (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid)
 AND ((attnum=0 AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER'))
 OR (attnum>0 AND privilege_type IN ('INSERT','UPDATE'))))) AS restore_sql;
COMMIT;
