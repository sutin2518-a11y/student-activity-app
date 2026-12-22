-- CKW Activity v1.2 - READ ONLY. ใช้ตรวจสอบดัชนีและแผนการอ่านข้อมูล
-- แนะนำให้รันแต่ละบล็อกแยกกันใน Supabase SQL Editor

-- บล็อก 1: ดูดัชนีปัจจุบัน (ไม่แก้ฐานข้อมูล)
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
     'club_activities', 'uniform_activities', 'student_database',
     'sa39_club_attendance_sessions', 'sa42_uniform_attendance_sessions',
     'sa_uniform_teacher_registry_24b', 'sa_teacher_directory_22b'
  )
ORDER BY tablename, indexname;

-- บล็อก 2: ดูตัวเลขสะสมและสถานะสถิติของแต่ละตาราง (ไม่ใช่เวลาของคำขอล่าสุด)
SELECT relname AS table_name, n_live_tup AS estimated_live_rows,
       seq_scan, idx_scan, last_analyze
FROM pg_stat_user_tables
WHERE schemaname = 'public'
  AND relname IN ('club_activities','uniform_activities','student_database')
ORDER BY relname;

-- บล็อก 3: ตรวจวิธีที่ PostgreSQL อ่านทะเบียนชุมนุมปี 2569
-- ผลลัพธ์เป็น Query Plan ไม่แสดงรายชื่อหรือรหัสนักเรียน
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, academic_year, student_id, grade_level, classroom, club_name
FROM public.club_activities
WHERE academic_year = '2569'
ORDER BY id
LIMIT 500;

-- บล็อก 4: ตรวจวิธีอ่านทะเบียนกิจกรรมเครื่องแบบปี 2569
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, student_id_card, full_name, grade_level, classroom, no,
       activity_name, level_1, level_2, level_3
FROM public.uniform_activities
WHERE academic_year = '2569' AND activity_name = 'ลูกเสือ'
ORDER BY id
LIMIT 500;
