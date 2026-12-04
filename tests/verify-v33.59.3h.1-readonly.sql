with f as (select unnest(array[
 'public.sports_opening_reopen_submission_v1(uuid,uuid,integer,text)',
 'public.sports_opening_return_document_v1(uuid,uuid,integer,text)'
 ]) as signature), p as (select signature,to_regprocedure(signature) as oid from f)
select signature,oid is not null as installed,
 coalesce(has_function_privilege('authenticated',oid,'EXECUTE'),false) as authenticated_execute,
 not coalesce(has_function_privilege('anon',oid,'EXECUTE'),true) as anon_blocked
from p;
