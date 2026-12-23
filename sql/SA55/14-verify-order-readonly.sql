-- SA55.10.2 - READ ONLY. Run after 13-evaluation-by-activity-order.sql
SELECT to_regprocedure('public.sa_rotc_term_progress(text,text[])') IS NOT NULL AS term_rpc_exists,
  has_function_privilege('service_role','public.sa_rotc_term_progress(text,text[])','EXECUTE') AS service_can_execute,
  has_function_privilege('authenticated','public.sa_rotc_term_progress(text,text[])','EXECUTE') AS authenticated_can_execute;
-- Expected: true, true, false.

-- Inspect recent students; by design 6-10 count toward term 2, regardless of when activities happened.
WITH picked AS (
 SELECT student_code FROM public.sa_rotc_students
 WHERE academic_year=(SELECT academic_year FROM public.sa_rotc_config WHERE id=1)
 ORDER BY student_code LIMIT 20
)
SELECT p.student_code,p.term1_counted,p.term2_counted,p.term2_extra,p.term1_passed,p.term2_passed,p.year_passed
FROM public.sa_rotc_term_progress(
 (SELECT academic_year FROM public.sa_rotc_config WHERE id=1),
 ARRAY(SELECT student_code FROM picked)
) p ORDER BY p.student_code;

-- Total results for the active academic year, including all activities >10 as extras.
SELECT count(*) AS students_checked,
       count(*) FILTER (WHERE p.term1_passed) AS term1_passed,
       count(*) FILTER (WHERE p.term2_passed) AS term2_passed,
       count(*) FILTER (WHERE p.year_passed) AS both_terms_passed,
       coalesce(sum(p.term2_extra),0) AS total_extra_activities
FROM public.sa_rotc_term_progress(
 (SELECT academic_year FROM public.sa_rotc_config WHERE id=1),
 ARRAY(SELECT s.student_code FROM public.sa_rotc_students s
       WHERE s.academic_year=(SELECT academic_year FROM public.sa_rotc_config WHERE id=1))
) p;
