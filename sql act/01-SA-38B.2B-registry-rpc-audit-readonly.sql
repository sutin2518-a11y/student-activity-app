-- SA-38B.2B: metadata and three known reader/actor function definitions only. No personal rows or DDL.
-- Review definitions for secrets before sharing the CSV. No database changes.
-- Candidate functions are detected from source and dependencies, not an exhaustive call graph.
WITH targets AS (
  SELECT c.oid, n.nspname AS schema_name, c.relname, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname IN ('student_database','teachers','classroom_advisors','sa_teacher_directory_22b') AND c.relkind IN ('r','p')
), grants AS (
  SELECT t.relname, r.role_name, p.privilege_name,
         has_table_privilege(r.role_name,t.oid,p.privilege_name) AS table_allowed,
         CASE WHEN p.privilege_name IN ('SELECT','INSERT','UPDATE','REFERENCES') THEN has_any_column_privilege(r.role_name,t.oid,p.privilege_name) ELSE NULL END AS column_allowed
  FROM targets t CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
  CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(privilege_name)
), functions AS (
  SELECT n.nspname AS schema_name,p.proname,pg_get_function_identity_arguments(p.oid) AS args,p.prosecdef AS security_definer,
     has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
     has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
     has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute,
     array(SELECT t.relname FROM targets t WHERE p.prosrc ~* ('\m'||t.relname||'\M') OR EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.refclassid='pg_class'::regclass AND d.refobjid=t.oid) ORDER BY t.relname) AS matched_tables
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.prokind IN ('f','p')
), views AS (
  SELECT DISTINCT nv.nspname AS view_schema,v.relname AS view_name,t.relname AS referenced_table,
      has_table_privilege('anon',v.oid,'SELECT') AS anon_select,
      has_table_privilege('authenticated',v.oid,'SELECT') AS authenticated_select
  FROM targets t JOIN pg_depend d ON d.refclassid='pg_class'::regclass AND d.refobjid=t.oid AND d.classid='pg_rewrite'::regclass
    JOIN pg_rewrite rw ON rw.oid=d.objid JOIN pg_class v ON v.oid=rw.ev_class JOIN pg_namespace nv ON nv.oid=v.relnamespace
  WHERE v.relkind IN ('v','m')
), output AS (
  SELECT '00_SUMMARY' AS section, jsonb_build_object('status','READY_SA38B2B_REGISTRY_RPC_AUDIT_READONLY','target_tables',(SELECT count(*) FROM targets),'candidate_functions',(SELECT count(*) FROM functions WHERE cardinality(matched_tables)>0),'direct_client_table_grants',(SELECT count(*) FROM grants WHERE role_name IN ('anon','authenticated') AND table_allowed),'related_views',(SELECT count(*) FROM views)) AS detail
  UNION ALL SELECT '01_TABLE',to_jsonb(t)-'oid' FROM targets t
  UNION ALL SELECT '02_GRANT',to_jsonb(g) FROM grants g
  UNION ALL SELECT '03_FUNCTION',to_jsonb(f) FROM functions f WHERE cardinality(matched_tables)>0
  UNION ALL SELECT '04_VIEW',to_jsonb(v) FROM views v
  UNION ALL SELECT '05_READER_DEFINITION',jsonb_build_object('function',p.oid::regprocedure::text,'definition',pg_get_functiondef(p.oid),'owner',pg_get_userbyid(p.proowner),'settings',p.proconfig)
  FROM pg_proc p WHERE p.oid IN (to_regprocedure('public.sa_advisor_my_class_23a()'),to_regprocedure('public.ckw_parade_student_2569(text)'),to_regprocedure('public.ckw_parade_actor_2569()'))
)
SELECT section,detail FROM output ORDER BY section,detail::text;
