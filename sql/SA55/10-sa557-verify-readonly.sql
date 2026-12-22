-- SA55.7 verification: read-only; run in Supabase SQL Editor.
select
  to_regclass('public.sa_rotc_review_audit') is not null as audit_table_exists,
  to_regprocedure('public.sa_rotc_correct_review(text,uuid,text,text,text,text,integer,timestamptz)') is not null as correction_rpc_exists,
  has_function_privilege('authenticated', 'public.sa_rotc_correct_review(text,uuid,text,text,text,text,integer,timestamptz)', 'execute') as client_can_correct_directly,
  has_function_privilege('service_role', 'public.sa_rotc_correct_review(text,uuid,text,text,text,text,integer,timestamptz)', 'execute') as server_can_correct;
select count(*) as corrections_logged from public.sa_rotc_review_audit;
