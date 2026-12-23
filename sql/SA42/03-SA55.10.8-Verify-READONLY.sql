-- SA55.10.8 · READ-ONLY verification; no changes.
SELECT 'uniform attendance RPC' AS item,
  to_regprocedure('public.sa42_save_uniform_attendance(text,text,text,date,integer,jsonb,uuid)') IS NOT NULL AS ready
UNION ALL
SELECT 'audited uniform roster CRUD RPC',
  to_regprocedure('public.sa55108_uniform_roster_mutate(text,text,text,text,text,text,jsonb,jsonb,text,uuid)') IS NOT NULL
UNION ALL
SELECT 'uniform roster audit table',
  to_regclass('public.sa55108_uniform_roster_audit') IS NOT NULL;
-- Review read-only mismatches in the current year; this should not be used to auto-fix records.
SELECT u.activity_name, u.grade_level,
  COUNT(*) AS uniform_rows,
  COUNT(*) FILTER (WHERE m.student_id_card IS NULL) AS missing_active_master,
  COUNT(*) FILTER (WHERE m.student_id_card IS NOT NULL AND (
     btrim(u.grade_level::text) <> btrim(m.grade_level::text)
     OR btrim(coalesce(u.classroom::text,'')) <> btrim(coalesce(m.classroom::text,''))
  )) AS grade_or_room_mismatch
FROM public.uniform_activities u
LEFT JOIN public.student_database m
  ON m.student_id_card::text = u.student_id_card::text AND m.is_active IS TRUE
WHERE u.academic_year::text = '2569'
GROUP BY u.activity_name, u.grade_level
ORDER BY u.activity_name, u.grade_level;
