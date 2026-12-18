-- PRIVATE: inspect only on the school computer. Do not forward this result.
SELECT t.code, s.full_name, s.grade_level,s.classroom,s.no,
 EXISTS (SELECT FROM sa40_reset8.saved_profiles p WHERE p.id=t.id) AS has_profile,
 (SELECT count(*) FROM sa40_reset8.saved_volunteer v WHERE v.student_id::text=t.id::text) AS volunteer_rows,
 (SELECT count(*) FROM sa40_reset8.saved_clubs c WHERE btrim(c.student_id::text)=t.code) AS club_rows
FROM sa40_reset8.targets t JOIN public.student_database s ON btrim(s.student_id_card)=t.code AND s.is_active ORDER BY 3,4,5;
