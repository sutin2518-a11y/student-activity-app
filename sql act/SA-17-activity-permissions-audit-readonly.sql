-- SA Phase 2.4A. Read only. Export single result as CSV. No names, emails or student IDs.
-- Includes actual grants (including inherited role grants), column grants, policies and schema.
WITH target(name) AS (VALUES ('activities'),('club_activities'),('uniform_activities'),('uniform_teachers'),('club_teachers'),('attendance_records'),('volunteer_records'),('profiles'),('teachers'),('sa_teacher_directory_22b'),('student_database'),('classroom_advisors'),('system_settings')),
tables AS (SELECT c.oid,c.relname,c.relrowsecurity,c.relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN target t ON t.name=c.relname WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m')),
roles(role_name) AS (VALUES ('anon'),('authenticated'),('service_role')),
privileges(priv) AS (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')),
records AS (
 SELECT 'TABLE'::text AS record_type,t.name::text AS source,jsonb_build_object('exists',c.oid IS NOT NULL,'rls_enabled',c.relrowsecurity,'rls_forced',c.relforcerowsecurity) AS payload FROM target t LEFT JOIN tables c ON c.relname=t.name
 UNION ALL SELECT 'EFFECTIVE_GRANT',t.relname,jsonb_build_object('role',r.role_name,'privilege',p.priv) FROM tables t CROSS JOIN roles r CROSS JOIN privileges p WHERE has_table_privilege(r.role_name,t.oid,p.priv)
 UNION ALL SELECT 'COLUMN_GRANT',c.table_name,jsonb_build_object('role',c.grantee,'column',c.column_name,'privilege',c.privilege_type) FROM information_schema.column_privileges c JOIN target t ON t.name=c.table_name WHERE c.table_schema='public' AND c.grantee IN ('anon','authenticated','service_role','PUBLIC')
 UNION ALL SELECT 'COLUMN',c.table_name,jsonb_build_object('column',c.column_name,'type',c.data_type,'nullable',c.is_nullable) FROM information_schema.columns c JOIN target t ON t.name=c.table_name WHERE c.table_schema='public'
 UNION ALL SELECT 'POLICY',p.tablename,jsonb_build_object('name',p.policyname,'roles',p.roles,'cmd',p.cmd,'using',p.qual,'check',p.with_check) FROM pg_policies p JOIN target t ON t.name=p.tablename WHERE p.schemaname='public'
 UNION ALL SELECT 'CONSTRAINT',t.relname,jsonb_build_object('name',c.conname,'definition',pg_get_constraintdef(c.oid)) FROM pg_constraint c JOIN tables t ON t.oid=c.conrelid
 UNION ALL SELECT 'INDEX',i.tablename,jsonb_build_object('name',i.indexname,'definition',i.indexdef) FROM pg_indexes i JOIN target t ON t.name=i.tablename WHERE i.schemaname='public'
)
SELECT * FROM records ORDER BY record_type,source,payload::text;
