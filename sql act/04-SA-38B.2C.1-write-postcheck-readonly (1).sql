-- SA-38B.2C step 03. Read-only verification after COMMIT.
WITH targets AS (SELECT c.oid, c.relname, c.relowner, c.relrowsecurity, c.relforcerowsecurity
FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('student_database','teachers','classroom_advisors','sa_teacher_directory_22b') AND c.relkind IN ('r','p')),
rights AS (
SELECT t.relname,r.role_name,p.privilege_name,0::integer AS attnum,has_table_privilege(r.role_name,t.oid,p.privilege_name) AS allowed
FROM targets t CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(privilege_name)
UNION ALL
SELECT t.relname,r.role_name,p.privilege_name,a.attnum::integer,has_column_privilege(r.role_name,t.oid,a.attnum,p.privilege_name)
FROM targets t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped
CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) p(privilege_name)
UNION ALL
SELECT t.relname,r.role_name,'MAINTAIN',0::integer,CASE WHEN current_setting('server_version_num')::int>=170000 THEN has_table_privilege(r.role_name,t.oid,'MAINTAIN') ELSE false END
FROM targets t CROSS JOIN (VALUES ('anon'),('authenticated')) r(role_name)
), checks AS (
 SELECT (SELECT count(*) FROM targets) AS target_tables,
 (SELECT count(*) FROM rights WHERE role_name IN ('anon','authenticated') AND privilege_name IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER') AND allowed) AS remaining_client_write_grants,
 (SELECT count(*) FROM rights WHERE role_name IN ('anon','authenticated') AND privilege_name='SELECT' AND attnum=0 AND allowed) AS remaining_client_table_select_grants,
 (SELECT count(*)=16 AND coalesce(bool_and(allowed),false) FROM rights WHERE role_name='service_role' AND attnum=0 AND privilege_name IN ('SELECT','INSERT','UPDATE','DELETE')) AS service_role_all_required,
 NOT EXISTS (SELECT 1 FROM (VALUES ('public.sa_advisor_my_class_23a()'),('public.ckw_parade_student_2569(text)')) v(signature) WHERE NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(v.signature) AND p.prosecdef AND has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('anon',p.oid,'EXECUTE'))) AS reader_rpcs_present,
 to_regprocedure('public.sports_is_admin()') IS NOT NULL AS sports_admin_function_exists
)
SELECT CASE WHEN target_tables=4 AND remaining_client_write_grants=0 AND service_role_all_required AND reader_rpcs_present AND sports_admin_function_exists THEN 'PASS_SA38B2C1_WRITE_POSTCHECK_READONLY' ELSE 'REVIEW_SA38B2C1_WRITE_POSTCHECK' END AS status,
checks.*,(SELECT jsonb_agg(jsonb_build_object('table',relname,'rls',relrowsecurity,'force_rls',relforcerowsecurity) ORDER BY relname) FROM targets) AS rls_flags
FROM checks;
