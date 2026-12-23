-- Read-only checks. A value of 'false' for authenticated_execute is DESIRED.
SELECT s.academic_year,s.semester,s.start_date,s.end_date
FROM public.sa_rotc_semesters s ORDER BY s.academic_year,s.semester;
SELECT email,name,company,training_years,can_view_all_evaluations,is_active
FROM public.sa_rotc_instructors ORDER BY company,email;
SELECT training_year,count(*) AS students
FROM public.sa_rotc_students WHERE academic_year=(SELECT academic_year FROM public.sa_rotc_config WHERE id=1)
GROUP BY training_year ORDER BY training_year;
SELECT
 to_regprocedure('public.sa_rotc_term_progress(text,text[])') IS NOT NULL AS term_rpc_present,
 has_function_privilege('service_role','public.sa_rotc_term_progress(text,text[])','EXECUTE') AS service_can_read,
 has_function_privilege('authenticated','public.sa_rotc_term_progress(text,text[])','EXECUTE') AS authenticated_execute;
-- Read the last SELECT result tab to see this final check.

SELECT a.academic_year,a.semester AS term_a,b.semester AS term_b
FROM public.sa_rotc_semesters a JOIN public.sa_rotc_semesters b
ON a.academic_year=b.academic_year AND a.semester<b.semester
AND a.start_date<=b.end_date AND b.start_date<=a.end_date;
-- The overlap query above MUST return no rows.
SELECT
 to_regprocedure('public.sa_rotc_update_published_activity(text,uuid,jsonb)') IS NOT NULL AS published_edit_rpc_present,
 has_function_privilege('service_role','public.sa_rotc_update_published_activity(text,uuid,jsonb)','EXECUTE') AS published_edit_service_can_run,
 has_function_privilege('authenticated','public.sa_rotc_update_published_activity(text,uuid,jsonb)','EXECUTE') AS published_edit_client_can_run;
-- published_edit_client_can_run must be false.
