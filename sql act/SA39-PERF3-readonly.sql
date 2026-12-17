-- Read-only inspection: no student rows or mutations.
SELECT p.proname AS function_name, pg_get_function_identity_arguments(p.oid) AS arguments, pg_get_functiondef(p.oid) AS definition
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND (p.proname LIKE 'sa39g%' OR p.proname LIKE 'sa39%club%')
ORDER BY p.proname, arguments;
