-- Phase 2.3A audit: export a SINGLE result as CSV. No personal names/emails/IDs.
-- No DDL/DML. Inspect actual policies before changing shared activity permissions.
WITH target(name) AS (VALUES ('classroom_advisors'),('student_database'),('profiles'),('attendance_records'),('volunteer_records'),('system_settings'),('teachers'),('club_teachers'),('uniform_teachers')),
settings AS (SELECT count(DISTINCT nullif(btrim(academic_year::text),'')) AS year_count,min(nullif(btrim(academic_year::text),'')) AS yr FROM public.system_settings),
assignments AS (
  SELECT a.*,lower(btrim(a.teacher_email)) AS email_key FROM public.classroom_advisors a CROSS JOIN settings y
  WHERE y.year_count=1 AND btrim(a.academic_year::text)=y.yr
),
identity_status AS (
 SELECT a.id, a.email_key,
   EXISTS(SELECT 1 FROM auth.users u WHERE lower(btrim(u.email))=a.email_key AND u.email_confirmed_at IS NOT NULL AND EXISTS(SELECT 1 FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google')) AS verified_google,
   EXISTS(SELECT 1 FROM auth.users u WHERE lower(btrim(u.email))=a.email_key AND a.teacher_id IS NOT NULL AND a.teacher_id<>u.id) AS conflicting_id,
   EXISTS(SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id=u.id WHERE lower(btrim(u.email))=a.email_key AND lower(btrim(p.role::text)) IN ('teacher','admin')) AS staff_profile
 FROM assignments a
),
records AS (
 SELECT 'SETTINGS'::text AS record_type,'system_settings'::text AS source,to_jsonb(y) AS payload FROM settings y
 UNION ALL SELECT 'ASSIGNMENT_COUNTS','classroom_advisors',jsonb_build_object('positions',count(*),'rooms',count(DISTINCT (grade_level,classroom)),'missing_email',count(*) FILTER (WHERE nullif(email_key,'') IS NULL)) FROM assignments
 UNION ALL SELECT 'IDENTITY_COUNTS','classroom_advisors',jsonb_build_object('verified_google',count(*) FILTER (WHERE verified_google),'conflicting_id',count(*) FILTER (WHERE conflicting_id),'staff_profile',count(*) FILTER (WHERE staff_profile),'without_verified_google',count(*) FILTER (WHERE NOT verified_google)) FROM identity_status
 UNION ALL SELECT 'TABLE',c.relname,jsonb_build_object('rls_enabled',c.relrowsecurity,'rls_forced',c.relforcerowsecurity,'kind',c.relkind) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN target t ON t.name=c.relname WHERE n.nspname='public'
 UNION ALL SELECT 'COLUMN',c.table_name,jsonb_build_object('column',c.column_name,'type',c.data_type,'nullable',c.is_nullable,'default',c.column_default) FROM information_schema.columns c JOIN target t ON t.name=c.table_name WHERE c.table_schema='public'
 UNION ALL SELECT 'POLICY',p.tablename,jsonb_build_object('name',p.policyname,'permissive',p.permissive,'roles',p.roles,'cmd',p.cmd,'using',p.qual,'check',p.with_check) FROM pg_policies p JOIN target t ON t.name=p.tablename WHERE p.schemaname='public'
 UNION ALL SELECT 'GRANT',g.table_name,jsonb_build_object('grantee',g.grantee,'privilege',g.privilege_type) FROM information_schema.table_privileges g JOIN target t ON t.name=g.table_name WHERE g.table_schema='public' AND g.grantee IN ('anon','authenticated','PUBLIC','service_role')
 UNION ALL SELECT 'CONSTRAINT',c.relname,jsonb_build_object('name',k.conname,'type',k.contype,'definition',pg_get_constraintdef(k.oid)) FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN target t ON t.name=c.relname WHERE n.nspname='public'
 UNION ALL SELECT 'INDEX',i.tablename,jsonb_build_object('name',i.indexname,'definition',i.indexdef) FROM pg_indexes i JOIN target t ON t.name=i.tablename WHERE i.schemaname='public'
)
SELECT * FROM records ORDER BY record_type,source,payload::text;
