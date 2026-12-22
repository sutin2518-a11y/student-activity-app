-- SA55 Verification: read-only, after 01-install.sql and optional CSV import
select academic_year,pass_activities from public.sa_rotc_config where id=1;
select 'instructors' as item,count(*) as total from public.sa_rotc_instructors
union all select 'students',count(*) from public.sa_rotc_students
union all select 'sessions',count(*) from public.sa_rotc_sessions
union all select 'attendance',count(*) from public.sa_rotc_attendance
union all select 'activities',count(*) from public.sa_rotc_activities
union all select 'volunteers',count(*) from public.sa_rotc_volunteers;
select tablename, rowsecurity from pg_tables where schemaname='public' and tablename like 'sa_rotc_%' order by tablename;
select proname from pg_proc where proname like 'sa_rotc_%' order by proname;
