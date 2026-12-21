-- SA-49.4D · READ-ONLY diagnostic for historical volunteer semester mismatches.
-- No UPDATE / DELETE. Output is aggregated without student identifiers.
WITH reviewed AS (
  SELECT r.academic_year, r.activity_date, r.semester AS saved_semester,
         CASE
           WHEN r.activity_date BETWEEN c.term1_start AND c.term1_end THEN 1
           WHEN r.activity_date BETWEEN c.term2_start AND c.term2_end THEN 2
           ELSE NULL
         END AS calendar_semester
  FROM public.sa43_social_records AS r
  JOIN public.sa49_academic_calendar AS c
    ON c.academic_year = r.academic_year AND c.revision > 0
  WHERE r.academic_year = '2569'
)
SELECT academic_year, activity_date, saved_semester,
       calendar_semester, COUNT(*) AS record_count
FROM reviewed
WHERE saved_semester IS DISTINCT FROM calendar_semester
GROUP BY academic_year, activity_date, saved_semester, calendar_semester
ORDER BY activity_date, saved_semester;
