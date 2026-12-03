-- Read only: confirm installation, not actual authorization or publication behavior.
SELECT signature, to_regprocedure(signature) IS NOT NULL AS installed,
       CASE WHEN to_regprocedure(signature) IS NOT NULL THEN has_function_privilege('authenticated',to_regprocedure(signature),'EXECUTE') END AS authenticated_execute,
       CASE WHEN to_regprocedure(signature) IS NOT NULL THEN has_function_privilege('anon',to_regprocedure(signature),'EXECUTE') END AS anon_execute
FROM (VALUES ('public.sports_direct_award_context_v1(uuid)'),('public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean)')) f(signature);
SELECT c.relname,c.relrowsecurity AS rls_enabled,has_table_privilege('authenticated',c.oid,'SELECT') AS authenticated_can_read,has_table_privilege('anon',c.oid,'SELECT') AS anon_can_read
FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname='sports_direct_award_audit_v1';
