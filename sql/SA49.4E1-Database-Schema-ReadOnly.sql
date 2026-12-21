-- SA-49.4E1: READ ONLY. Schema inventory only; NO UPDATE / DELETE / INSERT / ALTER.
-- Run in Supabase SQL Editor to check which annual data tables have academic_year.
WITH expected(table_name, function_area) AS (
 VALUES
  ('student_database', 'ทะเบียนนักเรียนกลาง (ไม่ใช่ snapshot รายปี)'),
  ('club_activities', 'สมาชิกชุมนุม'),
  ('uniform_activities', 'สมาชิกเครื่องแบบ'),
  ('sa43_social_records', 'จิตอาสา'),
  ('sa39_club_attendance_sessions', 'เช็กชื่อชุมนุม'),
  ('sa42_uniform_attendance_sessions', 'เช็กชื่อเครื่องแบบ'),
  ('sa39d_club_evaluations', 'ประเมินชุมนุม'),
  ('sa49_uniform_evaluations', 'ประเมินเครื่องแบบ'),
  ('sa49_volunteer_evaluations', 'ประเมินจิตอาสา')
)
SELECT e.function_area, e.table_name,
       (t.table_name IS NOT NULL) AS table_exists,
       EXISTS (
         SELECT 1 FROM information_schema.columns c
         WHERE c.table_schema = 'public' AND c.table_name = e.table_name
           AND c.column_name = 'academic_year'
       ) AS has_academic_year_column
FROM expected e
LEFT JOIN information_schema.tables t
  ON t.table_schema = 'public' AND t.table_name = e.table_name
ORDER BY e.table_name;
