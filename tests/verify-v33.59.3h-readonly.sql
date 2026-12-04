with f as (select to_regprocedure('public.sports_opening_return_document_v1(uuid,uuid,integer,text)') as oid)
select oid is not null as installed,
 coalesce(has_function_privilege('authenticated',oid,'EXECUTE'),false) as authenticated_execute,
 not coalesce(has_function_privilege('anon',oid,'EXECUTE'),true) as anon_blocked
from f;
