-- SA55.10.12: READ-ONLY. Confirm the data still exists in Supabase.
-- Same RPC used by the ROTC evaluation API; no updates or imports.
SELECT count(*) AS students,
       count(*) FILTER (WHERE term1_passed) AS passed_term1,
       count(*) FILTER (WHERE term2_passed) AS passed_term2,
       coalesce(sum(term1_counted),0) AS counted_term1,
       coalesce(sum(term2_counted),0) AS counted_term2
FROM public.sa_rotc_term_progress(
  (SELECT academic_year FROM public.sa_rotc_config WHERE id=1),
  ARRAY(SELECT student_code FROM public.sa_rotc_students
        WHERE academic_year=(SELECT academic_year FROM public.sa_rotc_config WHERE id=1))
);

-- Inspect a few codes from the example screenshot; remove any if not needed.
SELECT student_code,term1_counted,term1_minutes,term1_passed,
       term2_counted,term2_minutes,term2_passed
FROM public.sa_rotc_term_progress(
  (SELECT academic_year FROM public.sa_rotc_config WHERE id=1),
  ARRAY['32491','32497','32514']::text[]
)
ORDER BY student_code;
