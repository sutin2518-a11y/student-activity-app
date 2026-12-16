-- SA-38B.1.2: focused profile access and indirect write-path inventory.
-- Run the entire file. Export the single result as CSV for review.
-- No application rows, no function execution, no changes to grants or schema.
-- Definitions are private technical material: inspect for embedded secrets before sharing.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '60s';
WITH RECURSIVE
root AS (SELECT 'public.profiles'::regclass::oid AS oid),
roles(role_name) AS (VALUES ('anon'::text),('authenticated'),('service_role')),
privs(priv) AS (VALUES ('SELECT'::text),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')),
cols AS (
 SELECT a.attnum,a.attname FROM pg_attribute a JOIN root r ON r.oid=a.attrelid
 WHERE a.attnum>0 AND NOT a.attisdropped
),
-- Follow catalog view/rule dependencies in both direct and nested views.
related_rel(oid) AS (
 SELECT oid FROM root
 UNION
 SELECT rw.ev_class FROM related_rel rr
 JOIN pg_depend d ON d.refclassid='pg_class'::regclass AND d.refobjid=rr.oid AND d.classid='pg_rewrite'::regclass
 JOIN pg_rewrite rw ON rw.oid=d.objid
 JOIN pg_class c ON c.oid=rw.ev_class AND c.relkind IN ('v','m')
 WHERE rw.ev_class<>rr.oid
),
relations AS (
 SELECT c.*,n.nspname FROM related_rel rr JOIN pg_class c ON c.oid=rr.oid
 JOIN pg_namespace n ON n.oid=c.relnamespace
),
-- Inventory non-system, non-extension functions/procedures. Also retain auth triggers below.
funcs AS (
 SELECT p.oid,p.proname,p.prokind,p.prosecdef,p.proowner,p.proconfig,p.provolatile,n.nspname,
        format('%I.%I(%s)',n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)) AS signature,
        pg_get_functiondef(p.oid) AS definition,
        has_schema_privilege('anon',n.oid,'USAGE') AND has_function_privilege('anon',p.oid,'EXECUTE') AS anon_callable,
        has_schema_privilege('authenticated',n.oid,'USAGE') AND has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_callable,
        has_schema_privilege('service_role',n.oid,'USAGE') AND has_function_privilege('service_role',p.oid,'EXECUTE') AS service_callable,
        EXISTS(SELECT 1 FROM pg_depend d JOIN related_rel rr ON rr.oid=d.refobjid
         WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.refclassid='pg_class'::regclass) AS catalog_relation_ref,
        EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgfoid=p.oid AND NOT t.tgisinternal
         AND t.tgrelid IN (SELECT oid FROM related_rel UNION SELECT to_regclass('auth.users')::oid)) AS identity_trigger
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE p.prokind IN ('f','p') AND n.nspname NOT IN ('pg_catalog','information_schema') AND left(n.nspname,3)<>'pg_'
 AND (NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')
      OR EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgfoid=p.oid AND NOT t.tgisinternal AND t.tgrelid IN (SELECT oid FROM related_rel UNION SELECT to_regclass('auth.users')::oid)))
),
flagged AS (
 SELECT f.*,
   (f.definition ~* '(^|[^[:alnum:]_])profiles([^[:alnum:]_]|$)' OR f.catalog_relation_ref OR
    EXISTS(SELECT 1 FROM relations r WHERE r.oid<>(SELECT oid FROM root) AND strpos(lower(f.definition),lower(r.relname))>0)) AS relation_ref,
   (f.definition ~* '(^|[^[:alnum:]_])(insert|update|delete|truncate|merge)([^[:alnum:]_]|$)') AS dml_hint,
   (f.definition ~* '(^|[^[:alnum:]_])(execute|dblink_exec|format)([^[:alnum:]_]|$)') AS dynamic_hint
 FROM funcs f
),
-- One-hop catalog callers and text candidates. This is not a complete call graph.
seeds AS (SELECT * FROM flagged WHERE relation_ref OR identity_trigger),
review AS (
 SELECT f.*,
   EXISTS(SELECT 1 FROM seeds s WHERE s.oid<>f.oid AND (
     EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=f.oid AND d.refclassid='pg_proc'::regclass AND d.refobjid=s.oid)
     OR strpos(lower(f.definition),lower(s.proname)||'(')>0
     OR strpos(lower(f.definition),lower(s.proname)||' (')>0
   )) AS possible_caller
 FROM flagged f
),
records AS (
 SELECT '00_SUMMARY'::text AS section,'SA38B12_PROFILE_RPC_AUDIT'::text AS object,
 jsonb_build_object('status','READY_SA38B12_PROFILE_RPC_AUDIT_READONLY',
  'profiles_rls',(SELECT relrowsecurity FROM relations WHERE oid=(SELECT oid FROM root)),
  'profile_write_table_or_column_grants',(SELECT count(*) FROM roles r CROSS JOIN privs p CROSS JOIN root t WHERE r.role_name IN ('anon','authenticated') AND p.priv IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER') AND (has_table_privilege(r.role_name,t.oid,p.priv) OR CASE WHEN p.priv IN ('INSERT','UPDATE') THEN has_any_column_privilege(r.role_name,t.oid,p.priv) ELSE false END)),
  'routines_inventoried',(SELECT count(*) FROM review),
  'profile_related_routines',(SELECT count(*) FROM review WHERE relation_ref OR identity_trigger),
  'profile_related_client_callable',(SELECT count(*) FROM review WHERE (relation_ref OR identity_trigger) AND (anon_callable OR authenticated_callable)),
  'possible_callers',(SELECT count(*) FROM review WHERE possible_caller),
  'client_callable_security_definers',(SELECT count(*) FROM review WHERE prosecdef AND (anon_callable OR authenticated_callable)),
  'related_views',(SELECT count(*) FROM relations WHERE oid<>(SELECT oid FROM root)),
  'provision_function_exists',to_regprocedure('public.sa35_provision_teacher_profile(uuid,text,bigint)') IS NOT NULL,
  'note','Read-only inventory; keyword hints can be false positives/negatives; PostgREST exposed schemas, dynamic SQL, external callers and deployed code require separate review') AS detail
 UNION ALL
 SELECT '01_PROFILE_ACCESS',r.role_name,jsonb_build_object(
  'table_privileges',ARRAY(SELECT p.priv FROM privs p WHERE has_table_privilege(r.role_name,t.oid,p.priv) ORDER BY p.priv),
  'insert_columns',ARRAY(SELECT c.attname FROM cols c WHERE has_column_privilege(r.role_name,t.oid,c.attnum,'INSERT') ORDER BY c.attnum),
  'update_columns',ARRAY(SELECT c.attname FROM cols c WHERE has_column_privilege(r.role_name,t.oid,c.attnum,'UPDATE') ORDER BY c.attnum))
 FROM roles r CROSS JOIN root t
 UNION ALL
 SELECT '02_PROFILE_POLICIES',p.policyname,jsonb_build_object('roles',p.roles,'cmd',p.cmd,'using',p.qual,'with_check',p.with_check) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename='profiles'
 UNION ALL
 SELECT '03_ROUTINE_INVENTORY',f.signature,jsonb_build_object('owner',pg_get_userbyid(f.proowner),'security_definer',f.prosecdef,'volatility',f.provolatile,'config',f.proconfig,'anon_callable',f.anon_callable,'authenticated_callable',f.authenticated_callable,'service_callable',f.service_callable,'profile_relation_ref',f.relation_ref,'identity_trigger',f.identity_trigger,'possible_caller',f.possible_caller,'dml_keyword_hint',f.dml_hint,'dynamic_keyword_hint',f.dynamic_hint,'definition_md5',md5(f.definition))
 FROM review f WHERE f.nspname='public' OR f.relation_ref OR f.identity_trigger OR f.possible_caller OR f.anon_callable OR f.authenticated_callable
 UNION ALL
 -- Focused source only: direct profile/view references, identity triggers and likely callers.
 SELECT '04_REVIEW_DEFINITION',f.signature,jsonb_build_object('definition',f.definition,'profile_relation_ref',f.relation_ref,'identity_trigger',f.identity_trigger,'possible_caller',f.possible_caller)
 FROM review f WHERE f.relation_ref OR f.identity_trigger OR f.possible_caller
 UNION ALL
 SELECT '05_RELATED_RELATION',format('%I.%I',v.nspname,v.relname),jsonb_build_object('kind',v.relkind,'owner',pg_get_userbyid(v.relowner),'options',v.reloptions,'updatable_mask',pg_relation_is_updatable(v.oid,true),'definition',CASE WHEN v.relkind IN ('v','m') THEN pg_get_viewdef(v.oid,true) ELSE NULL END,
 'anon_write',has_schema_privilege('anon',v.relnamespace,'USAGE') AND (has_any_column_privilege('anon',v.oid,'INSERT') OR has_any_column_privilege('anon',v.oid,'UPDATE') OR has_table_privilege('anon',v.oid,'DELETE')),
 'authenticated_write',has_schema_privilege('authenticated',v.relnamespace,'USAGE') AND (has_any_column_privilege('authenticated',v.oid,'INSERT') OR has_any_column_privilege('authenticated',v.oid,'UPDATE') OR has_table_privilege('authenticated',v.oid,'DELETE')))
 FROM relations v
 UNION ALL
 SELECT '06_TRIGGER',format('%I.%I.%I',n.nspname,c.relname,t.tgname),jsonb_build_object('enabled',t.tgenabled,'routine',t.tgfoid::regprocedure::text,'definition',pg_get_triggerdef(t.oid,true))
 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE NOT t.tgisinternal AND (t.tgrelid IN (SELECT oid FROM related_rel UNION SELECT to_regclass('auth.users')::oid) OR t.tgfoid IN (SELECT oid FROM seeds))
 UNION ALL
 SELECT '07_RULE',format('%I.%I.%I',n.nspname,c.relname,r.rulename),jsonb_build_object('enabled',r.ev_enabled,'definition',pg_get_ruledef(r.oid,true)) FROM pg_rewrite r JOIN pg_class c ON c.oid=r.ev_class JOIN pg_namespace n ON n.oid=c.relnamespace WHERE r.rulename<>'_RETURN' AND (r.ev_class IN (SELECT oid FROM related_rel) OR EXISTS(SELECT 1 FROM pg_depend d JOIN related_rel rr ON rr.oid=d.refobjid WHERE d.classid='pg_rewrite'::regclass AND d.objid=r.oid AND d.refclassid='pg_class'::regclass))
 UNION ALL
 SELECT '08_FOREIGN_KEY',c.conrelid::regclass::text||'.'||c.conname,jsonb_build_object('referenced',c.confrelid::regclass::text,'definition',pg_get_constraintdef(c.oid),'validated',c.convalidated) FROM pg_constraint c WHERE c.contype='f' AND (c.conrelid=(SELECT oid FROM root) OR c.confrelid=(SELECT oid FROM root))
)
SELECT section,object,detail FROM records ORDER BY section,object;
COMMIT;
