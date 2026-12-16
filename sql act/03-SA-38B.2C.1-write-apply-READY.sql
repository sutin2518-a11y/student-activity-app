-- SA-38B.2C.1 - Registry Write Protection (APPLY)
-- Production deployment reported Ready, commit 862f546; rollback CSV PASS.
-- IMPORTANT: Before running, verify the deployed admin registry and school sports
-- account workflows work, including authorized and unauthorized account checks.
-- Ready deployment alone does not establish runtime compatibility.
-- If checks fail, DO NOT RUN. Keep the step 01 restore SQL offline.
-- Run the entire file in a low-traffic window. This is a real COMMIT.
-- Only INSERT, UPDATE, DELETE, TRUNCATE and TRIGGER grants are revoked here.
-- SELECT, REFERENCES, remaining MAINTAIN grants and RLS are not changed.
-- The original ACL fingerprint and transactional verification guards are retained.
BEGIN;
DO $production_gate$
DECLARE
 production_ready CONSTANT boolean := true;
 expected_acl_fingerprint CONSTANT text := 'ad0549bada5c14e8e0d36b9cd9e9a3f3';
BEGIN
 IF NOT production_ready THEN
  RAISE EXCEPTION 'SA38B2C_PRODUCTION_NOT_CONFIRMED'
   USING HINT = 'Confirm deployed production code and account tests before setting production_ready to true.';
 END IF;
 IF expected_acl_fingerprint !~ '^[a-f0-9]{32}$' THEN
  RAISE EXCEPTION 'SA38B2C_ACL_FINGERPRINT_MISSING_OR_INVALID'
   USING HINT = 'Run step 01, export restore_sql, and use the latest acl_fingerprint.';
 END IF;
 PERFORM set_config('sa38b2c.expected_acl_fingerprint',expected_acl_fingerprint,true);
END;
$production_gate$;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '45s';
LOCK TABLE public.classroom_advisors, public.sa_teacher_directory_22b, public.student_database, public.teachers IN ACCESS EXCLUSIVE MODE;
CREATE TEMP TABLE sa38b2b_targets ON COMMIT DROP AS
SELECT c.oid, c.relname, c.relowner, c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('student_database','teachers','classroom_advisors','sa_teacher_directory_22b') AND c.relkind IN ('r','p');
CREATE TEMP VIEW sa38b2b_acl AS
SELECT t.oid AS table_oid, t.relname, 0::integer AS attnum, NULL::text AS column_name, x.grantor,x.grantee,x.privilege_type,x.is_grantable
FROM pg_temp.sa38b2b_targets t JOIN pg_class c ON c.oid=t.oid CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) x
UNION ALL
SELECT t.oid,t.relname,a.attnum::integer,a.attname::text,x.grantor,x.grantee,x.privilege_type,x.is_grantable
FROM pg_temp.sa38b2b_targets t JOIN pg_attribute a ON a.attrelid=t.oid CROSS JOIN LATERAL aclexplode(a.attacl) x
WHERE a.attnum>0 AND NOT a.attisdropped;
CREATE TEMP TABLE sa38b2b_acl_before ON COMMIT DROP AS SELECT * FROM pg_temp.sa38b2b_acl;
CREATE TEMP VIEW sa38b2b_rights AS
SELECT t.relname,r.role_name,p.privilege_name,0::integer AS attnum,has_table_privilege(r.role_name,t.oid,p.privilege_name) AS allowed
FROM pg_temp.sa38b2b_targets t CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(privilege_name)
UNION ALL
SELECT t.relname,r.role_name,p.privilege_name,a.attnum::integer,has_column_privilege(r.role_name,t.oid,a.attnum,p.privilege_name)
FROM pg_temp.sa38b2b_targets t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped
CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) p(privilege_name);
CREATE TEMP TABLE sa38b2b_rights_before ON COMMIT DROP AS SELECT * FROM pg_temp.sa38b2b_rights;
-- Snapshot all public routine definitions/ACLs, excluding aggregate definitions.
CREATE TEMP VIEW sa38b2b_routines AS
SELECT p.oid, p.proname, p.proowner,p.proacl::text AS acl,p.proconfig,p.prosecdef,
md5(pg_get_functiondef(p.oid)) AS definition_hash,
has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind IN ('f','p','w');
CREATE TEMP TABLE sa38b2b_routines_before ON COMMIT DROP AS SELECT * FROM pg_temp.sa38b2b_routines;
DO $preflight$
BEGIN
 IF (SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY relname,attnum,grantor,grantee,privilege_type,is_grantable)::text,'[]')) FROM pg_temp.sa38b2b_acl_before a WHERE grantee IN (0,'anon'::regrole::oid,'authenticated'::regrole::oid)) IS DISTINCT FROM current_setting('sa38b2c.expected_acl_fingerprint') THEN RAISE EXCEPTION 'SA38B2C_ACL_CHANGED_SINCE_BACKUP'; END IF;
 IF (SELECT count(*) FROM pg_temp.sa38b2b_targets)<>4 THEN RAISE EXCEPTION 'SA38B2B_TARGETS_MISSING'; END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.sa38b2b_targets WHERE relowner<>current_user::regrole::oid) THEN RAISE EXCEPTION 'SA38B2B_RUN_AS_TABLE_OWNER'; END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.sa38b2b_acl_before WHERE grantee IN (0,'anon'::regrole::oid,'authenticated'::regrole::oid) AND (grantor<>current_user::regrole::oid OR is_grantable)) THEN RAISE EXCEPTION 'SA38B2B_UNEXPECTED_GRANT_CHAIN'; END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.sa38b2b_rights_before WHERE role_name='service_role' AND attnum=0 AND privilege_name IN ('SELECT','INSERT','UPDATE','DELETE') AND NOT allowed) THEN RAISE EXCEPTION 'SA38B2B_SERVICE_ROLE_MISSING_REQUIRED_GRANT'; END IF;
 IF EXISTS (SELECT 1 FROM (VALUES ('public.sa_advisor_my_class_23a()'),('public.ckw_parade_student_2569(text)')) v(signature) WHERE to_regprocedure(v.signature) IS NULL OR NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(v.signature) AND p.prosecdef AND has_function_privilege('authenticated',p.oid,'EXECUTE'))) THEN RAISE EXCEPTION 'SA38B2B_READER_RPC_MISSING_OR_CHANGED'; END IF;
 IF to_regprocedure('public.sports_is_admin()') IS NULL THEN RAISE EXCEPTION 'SA38B2B_SPORTS_RPC_MISSING'; END IF;
END;
$preflight$;
DO $revoke$
DECLARE t record; cols text;
BEGIN
 FOR t IN SELECT * FROM pg_temp.sa38b2b_targets ORDER BY relname LOOP
  EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public.%I FROM PUBLIC, anon, authenticated RESTRICT',t.relname);
  SELECT string_agg(quote_ident(attname),', ' ORDER BY attnum) INTO cols FROM pg_attribute WHERE attrelid=t.oid AND attnum>0 AND NOT attisdropped;
  IF cols IS NULL THEN RAISE EXCEPTION 'SA38B2B_NO_COLUMNS'; END IF;
  EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON TABLE public.%I FROM PUBLIC, anon, authenticated RESTRICT',cols,cols,t.relname);
 END LOOP;
END;
$revoke$;
DO $verify$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_temp.sa38b2b_rights WHERE role_name IN ('anon','authenticated') AND privilege_name IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER') AND allowed) THEN RAISE EXCEPTION 'SA38B2B_CLIENT_ACCESS_REMAINS'; END IF;
 IF EXISTS (SELECT * FROM pg_temp.sa38b2b_rights_before WHERE role_name IN ('anon','authenticated') AND privilege_name IN ('SELECT','REFERENCES') EXCEPT SELECT * FROM pg_temp.sa38b2b_rights WHERE role_name IN ('anon','authenticated') AND privilege_name IN ('SELECT','REFERENCES')) OR EXISTS (SELECT * FROM pg_temp.sa38b2b_rights WHERE role_name IN ('anon','authenticated') AND privilege_name IN ('SELECT','REFERENCES') EXCEPT SELECT * FROM pg_temp.sa38b2b_rights_before WHERE role_name IN ('anon','authenticated') AND privilege_name IN ('SELECT','REFERENCES')) THEN RAISE EXCEPTION 'SA38B2C1_CLIENT_READ_OR_REFERENCES_CHANGED'; END IF;
 IF EXISTS (SELECT * FROM pg_temp.sa38b2b_rights_before WHERE role_name='service_role' EXCEPT SELECT * FROM pg_temp.sa38b2b_rights WHERE role_name='service_role') OR EXISTS (SELECT * FROM pg_temp.sa38b2b_rights WHERE role_name='service_role' EXCEPT SELECT * FROM pg_temp.sa38b2b_rights_before WHERE role_name='service_role') THEN RAISE EXCEPTION 'SA38B2B_SERVICE_RIGHTS_CHANGED'; END IF;
 IF EXISTS (SELECT * FROM pg_temp.sa38b2b_acl_before WHERE (grantee NOT IN (0,'anon'::regrole::oid,'authenticated'::regrole::oid) OR privilege_type NOT IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER')) EXCEPT SELECT * FROM pg_temp.sa38b2b_acl WHERE (grantee NOT IN (0,'anon'::regrole::oid,'authenticated'::regrole::oid) OR privilege_type NOT IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER'))) OR EXISTS (SELECT * FROM pg_temp.sa38b2b_acl WHERE (grantee NOT IN (0,'anon'::regrole::oid,'authenticated'::regrole::oid) OR privilege_type NOT IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER')) EXCEPT SELECT * FROM pg_temp.sa38b2b_acl_before WHERE (grantee NOT IN (0,'anon'::regrole::oid,'authenticated'::regrole::oid) OR privilege_type NOT IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER'))) THEN RAISE EXCEPTION 'SA38B2B_UNEXPECTED_ACL_CHANGE'; END IF;
 IF EXISTS (SELECT * FROM pg_temp.sa38b2b_routines_before EXCEPT SELECT * FROM pg_temp.sa38b2b_routines) OR EXISTS (SELECT * FROM pg_temp.sa38b2b_routines EXCEPT SELECT * FROM pg_temp.sa38b2b_routines_before) THEN RAISE EXCEPTION 'SA38B2B_RPC_CHANGED'; END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.sa38b2b_targets t JOIN pg_class c ON c.oid=t.oid WHERE (t.relrowsecurity,t.relforcerowsecurity) IS DISTINCT FROM (c.relrowsecurity,c.relforcerowsecurity)) THEN RAISE EXCEPTION 'SA38B2B_RLS_CHANGED'; END IF;
END;
$verify$;
SELECT 'READY_SA38B2C1_REGISTRY_WRITE_PROTECTED' AS status,
 (SELECT count(*) FROM pg_temp.sa38b2b_targets) AS target_tables,
 (SELECT count(*) FROM pg_temp.sa38b2b_rights_before WHERE role_name IN ('anon','authenticated') AND attnum=0 AND allowed) AS client_table_grants_before,
 (SELECT count(*) FROM pg_temp.sa38b2b_rights WHERE role_name IN ('anon','authenticated') AND privilege_name IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER') AND allowed) AS remaining_client_write_grants,
 true AS client_read_and_references_unchanged,true AS service_grants_unchanged,true AS public_routines_unchanged,true AS rls_unchanged,false AS rollback_only,
 (SELECT jsonb_agg(jsonb_build_object('table',t.relname,'client_table_grants_before',(SELECT count(*) FROM pg_temp.sa38b2b_rights_before b WHERE b.relname=t.relname AND b.role_name IN ('anon','authenticated') AND b.attnum=0 AND b.allowed)) ORDER BY t.relname) FROM pg_temp.sa38b2b_targets t) AS breakdown;
NOTIFY pgrst, 'reload schema';
COMMIT;
