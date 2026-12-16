-- SA-38A: metadata-only audit for the existing student-activity-app Supabase project.
-- Run the whole file in SQL Editor. Export the single result as CSV.
-- No table row data, DDL, DML, grants, policy changes, or RPC calls to application functions.
-- RLS enabled is not a proof of isolation. Inspect policies, grants and application paths together.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '60s';
WITH target(name, area) AS (VALUES
 ('profiles','identity/shared'), ('teachers','identity'), ('student_database','identity/shared'),
 ('sa_teacher_directory_22b','identity'), ('classroom_advisors','advisor'), ('sa_advisor_changes_22c','advisor'),
 ('system_settings','settings/shared'), ('special_dates','attendance'), ('activities','legacy'), ('enrollments','legacy'),
 ('club_activities','club'), ('club_teachers','club'), ('uniform_activities','uniform'), ('uniform_teachers','uniform'),
 ('attendance_records','attendance'), ('volunteer_records','volunteer'), ('sa_volunteer_student_links_24b1','volunteer'),
 ('sa_club_order_registry_24b','club'), ('sa_club_adviser_registry_24b','club'), ('sa_club_group_review_24b','club'),
 ('sa_club_registry_audit_24b','club'), ('sa_uniform_teacher_registry_24b','uniform'),
 ('sa_uniform_registry_audit_24b','uniform'), ('sa_uniform_student_move_audit_24b','uniform'),
 ('sa_uniform_duplicate_archive_2569','uniform')
), roles(role_name) AS (VALUES ('anon'),('authenticated'),('service_role')),
privs(priv) AS (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')),
column_privs(priv) AS (VALUES ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')),
rels AS (
 SELECT t.name,t.area,c.oid,c.relkind,c.relrowsecurity,c.relforcerowsecurity,c.relowner
 FROM target t LEFT JOIN pg_namespace n ON n.nspname='public'
 LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=t.name AND c.relkind IN ('r','p','v','m','f')
), present AS (SELECT * FROM rels WHERE oid IS NOT NULL),
role_access AS (
 SELECT t.name,r.role_name,
 ARRAY(SELECT p.priv FROM privs p WHERE has_table_privilege(r.role_name,t.oid,p.priv) ORDER BY p.priv) AS table_privileges,
 ARRAY(SELECT p.priv FROM column_privs p WHERE has_any_column_privilege(r.role_name,t.oid,p.priv) ORDER BY p.priv) AS any_column_privileges
 FROM present t CROSS JOIN roles r
),
column_only AS (
 SELECT t.name,r.role_name,a.attname,p.priv
 FROM present t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped
 CROSS JOIN roles r CROSS JOIN column_privs p
 WHERE r.role_name IN ('anon','authenticated') AND NOT has_table_privilege(r.role_name,t.oid,p.priv)
 AND has_column_privilege(r.role_name,t.oid,a.attnum,p.priv)
),
pol AS (SELECT p.* FROM pg_policies p JOIN target t ON t.name=p.tablename WHERE p.schemaname='public'),
func_candidates AS (
 SELECT p.oid,n.nspname,p.proname,p.prosecdef,p.proconfig,p.proowner,p.prosrc,p.prokind
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.prokind IN ('f','p') AND (
 p.proname ~ '^sa_' OR p.proname ~ '^sa[0-9]' OR p.proname='manage_student_master'
 OR EXISTS (SELECT 1 FROM target t WHERE strpos(lower(p.prosrc),lower(t.name))>0))
),
function_info AS (
 SELECT f.*,f.proname||'('||pg_get_function_identity_arguments(f.oid)||')' AS signature,
 ARRAY(SELECT t.name FROM target t WHERE strpos(lower(f.prosrc),lower(t.name))>0 ORDER BY t.name) AS possible_sa_refs
 FROM func_candidates f
),
records AS (
 SELECT '00_SUMMARY'::text AS section,'SA38A_SECURITY_AUDIT'::text AS object,
 jsonb_build_object('status','READY_SA38A_SECURITY_AUDIT_READONLY','target_tables',(SELECT count(*) FROM target),
 'found_tables',(SELECT count(*) FROM present), 'missing_tables',(SELECT count(*) FROM rels WHERE oid IS NULL),
 'tables_rls_off',(SELECT count(*) FROM present WHERE relkind IN ('r','p') AND NOT relrowsecurity),
 'rls_off_with_client_access',(SELECT count(DISTINCT t.name) FROM present t JOIN role_access a ON a.name=t.name WHERE t.relkind IN ('r','p') AND NOT t.relrowsecurity AND a.role_name IN ('anon','authenticated') AND (cardinality(a.table_privileges)>0 OR cardinality(a.any_column_privileges)>0)),
 'candidate_functions',(SELECT count(*) FROM function_info),
 'provision_function_exists',to_regprocedure('public.sa35_provision_teacher_profile(uuid,text,bigint)') IS NOT NULL,
 'note','Metadata only; not proof of authorization or complete dependency coverage') AS detail
 UNION ALL
 SELECT '01_RELATION',t.name,jsonb_build_object('area',t.area,'exists',t.oid IS NOT NULL,'kind',t.relkind,'rls_enabled',t.relrowsecurity,'rls_forced',t.relforcerowsecurity,'owner',pg_get_userbyid(t.relowner),'policy_count',(SELECT count(*) FROM pol p WHERE p.tablename=t.name)) FROM rels t
 UNION ALL
 SELECT '02_EFFECTIVE_ACCESS',a.name,jsonb_build_object('role',a.role_name,'table_privileges',a.table_privileges,'any_column_privileges',a.any_column_privileges) FROM role_access a
 UNION ALL
 SELECT '03_COLUMN_ONLY_ACCESS',c.name,jsonb_build_object('role',c.role_name,'column',c.attname,'privilege',c.priv) FROM column_only c
 UNION ALL
 SELECT '04_POLICY',p.tablename,jsonb_build_object('name',p.policyname,'permissive',p.permissive,'roles',p.roles,'command',p.cmd,'using',p.qual,'with_check',p.with_check) FROM pol p
 UNION ALL
 SELECT '05_RPC_CANDIDATE',f.signature,jsonb_build_object('security_definer',f.prosecdef,'owner',pg_get_userbyid(f.proowner),'search_path_settings',ARRAY(SELECT cfg FROM unnest(coalesce(f.proconfig,ARRAY[]::text[])) AS x(cfg) WHERE cfg LIKE 'search_path=%'),'anon_execute',has_function_privilege('anon',f.oid,'EXECUTE'),'authenticated_execute',has_function_privilege('authenticated',f.oid,'EXECUTE'),'service_role_execute',has_function_privilege('service_role',f.oid,'EXECUTE'),'possible_sa_refs',f.possible_sa_refs) FROM function_info f
 UNION ALL
 SELECT '06_FOREIGN_KEY',c.conrelid::regclass::text||'.'||c.conname,jsonb_build_object('referenced_relation',c.confrelid::regclass::text,'definition',pg_get_constraintdef(c.oid),'validated',c.convalidated) FROM pg_constraint c WHERE c.contype='f' AND (c.conrelid IN (SELECT oid FROM present) OR c.confrelid IN (SELECT oid FROM present))
 UNION ALL
 SELECT '07_TRIGGER',t.name||'.'||g.tgname,jsonb_build_object('enabled',g.tgenabled,'function',g.tgfoid::regprocedure::text,'type_bits',g.tgtype) FROM present t JOIN pg_trigger g ON g.tgrelid=t.oid WHERE NOT g.tgisinternal
 UNION ALL
 SELECT '08_IDENTITY_COLUMN',t.name,jsonb_build_object('column',a.attname,'type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull,
 'anon_insert',has_column_privilege('anon',t.oid,a.attnum,'INSERT'),'anon_update',has_column_privilege('anon',t.oid,a.attnum,'UPDATE'),
 'authenticated_insert',has_column_privilege('authenticated',t.oid,a.attnum,'INSERT'),'authenticated_update',has_column_privilege('authenticated',t.oid,a.attnum,'UPDATE'))
 FROM present t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped
 WHERE t.name IN ('profiles','teachers','student_database','sa_teacher_directory_22b')
 AND a.attname IN ('id','role','student_id_card','teacher_id','directory_email','email','full_name','is_active','status','grade_level','classroom')
)
SELECT section,object,detail FROM records ORDER BY section,object,detail::text;
COMMIT;
