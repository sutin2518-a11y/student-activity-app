-- Read-only: check installed functions, plus real document state for every returned school.
select p.oid::regprocedure::text as function_name,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
  not has_function_privilege('anon',p.oid,'EXECUTE') as anon_blocked
from pg_proc p where p.oid in (
  to_regprocedure('public.sports_opening_school_resubmit_v1(uuid,uuid,integer,text,text)'),
  to_regprocedure('public.sports_school_submission_progress_v2(uuid)'));
