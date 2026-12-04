with f as (select to_regprocedure('public.sports_opening_school_reopen_v1(uuid,uuid,integer)') as oid)
select oid is not null as installed,
 coalesce((select p.prosecdef from pg_proc p where p.oid=f.oid),false) as security_definer,
 coalesce(has_function_privilege('authenticated',oid,'EXECUTE'),false) as authenticated_execute,
 coalesce(not has_function_privilege('anon',oid,'EXECUTE'),false) as anon_blocked
from f;
