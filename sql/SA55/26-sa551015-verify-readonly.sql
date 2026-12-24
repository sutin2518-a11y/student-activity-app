-- SA55.10.15: READ ONLY verification, run in Supabase SQL Editor.
-- 1) New targeting field and updated SQL signup guard
SELECT 'audience_year_column' AS check_item,
       EXISTS(SELECT 1 FROM information_schema.columns
              WHERE table_schema='public' AND table_name='sa_rotc_activities' AND column_name='audience_year') AS ok
UNION ALL
SELECT 'YEAR_in_eligibility',
       POSITION('WHEN ''YEAR''' IN pg_get_functiondef('public.sa_rotc_activity_is_eligible(public.sa_rotc_activities,public.sa_rotc_students)'::regprocedure))>0
UNION ALL
SELECT 'YEAR_in_update_rpc',
       POSITION('audience_year' IN pg_get_functiondef('public.sa_rotc_update_published_activity(text,uuid,jsonb)'::regprocedure))>0;

-- 2) Student distribution by actual ROTC training year, including all three years in company 4.
SELECT academic_year, company, training_year, COUNT(*) AS students
FROM public.sa_rotc_students
WHERE academic_year=(SELECT academic_year FROM public.sa_rotc_config WHERE id=1)
GROUP BY academic_year,company,training_year
ORDER BY company,training_year;

-- 3) Any records missing a valid training year won't see a year-only announcement.
SELECT COUNT(*) AS students_needing_year_review
FROM public.sa_rotc_students
WHERE academic_year=(SELECT academic_year FROM public.sa_rotc_config WHERE id=1)
  AND (training_year IS NULL OR training_year NOT IN (1,2,3));

-- 4) ตรวจสังกัดที่ผิดโครงสร้างจริง (อ่านอย่างเดียว): กองร้อย 1=ปี 1, 2=ปี 2, 3=ปี 3, 4=หญิงคละปี
-- หากพบรายการผิด ต้องตรวจทะเบียนก่อน ไม่แก้ข้อมูลโดยอัตโนมัติ
SELECT student_code,full_name,company,training_year
FROM public.sa_rotc_students
WHERE academic_year=(SELECT academic_year FROM public.sa_rotc_config WHERE id=1)
  AND training_year IN (1,2,3)
  AND company NOT IN (training_year::text,'4')
ORDER BY student_code LIMIT 100;
