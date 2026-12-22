-- First disable SA50_READ_RPC and redeploy. Only use after successful SA50 installation.
begin;
drop function if exists public.sa50_uniform_page_v1(text,text,text,text,text[],integer);
drop function if exists public.sa50_uniform_summary_v1(text,text,text,date);
drop function if exists public.sa50_roster_v1(text,text,text,text);
drop function if exists public.sa50_uniform_groups_v1(text);
drop function if exists public.sa50_teacher_scope_v1(text,text,text);
drop function if exists public.sa50_teacher_config_v1(uuid);
drop function if exists public.sa50_grade_v1(text);
drop function if exists public.sa50_trim_v1(text);
commit;
