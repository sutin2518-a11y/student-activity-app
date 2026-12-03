-- Read-only structural checks; not a substitute for account-based tests.
SELECT position('role_name IS NULL AND code' in pg_get_functiondef(to_regprocedure('public.ckw_parade_actor_2569()'))) > 0 AS teacher_fallback_ready,
       position('NOT IN (''student'',''teacher'',''admin'')' in pg_get_functiondef(to_regprocedure('public.ckw_parade_student_2569(text)'))) > 0 AS lookup_role_guard_ready,
       NOT has_function_privilege('anon','public.ckw_parade_student_2569(text)','EXECUTE') AS anon_lookup_denied,
       NOT has_function_privilege('authenticated','public.ckw_parade_actor_2569()','EXECUTE') AS internal_actor_private,
       (SELECT sum(quota) FROM public.ckw_parade_slots_2569) AS total_quota;
