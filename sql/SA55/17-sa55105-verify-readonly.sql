-- SA55.10.5: ตรวจสอบเท่านั้น ไม่แก้ไขข้อมูล
SELECT 'training_year' AS field,
       EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='sa_rotc_students'
            AND column_name='training_year'
       ) AS exists_in_db
UNION ALL
SELECT 'training_years (ครู)',
       EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='sa_rotc_instructors'
            AND column_name='training_years'
       )
UNION ALL
SELECT 'can_view_all_evaluations (ครู)',
       EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='sa_rotc_instructors'
            AND column_name='can_view_all_evaluations'
       )
UNION ALL
SELECT 'sa_rotc_term_progress (RPC)',
       to_regprocedure('public.sa_rotc_term_progress(text,text[])') IS NOT NULL
UNION ALL
SELECT 'sa_rotc_dashboard_v2 (RPC)',
       to_regprocedure('public.sa_rotc_dashboard_v2(text,text,integer)') IS NOT NULL
UNION ALL
SELECT 'sa_rotc_update_published_activity (RPC)',
       to_regprocedure('public.sa_rotc_update_published_activity(text,uuid,jsonb)') IS NOT NULL;
-- ควรได้ exists_in_db=true ทั้ง 6 แถว

-- ตรวจชั้นปีที่ประเมินจริง (ม.4=นศท.ปี 1, ม.5=ปี 2, ม.6=ปี 3 เป็นค่าเริ่มต้น)
SELECT s.academic_year, s.grade_level, s.training_year, count(*) AS students
FROM public.sa_rotc_students AS s
WHERE s.academic_year=(SELECT academic_year FROM public.sa_rotc_config WHERE id=1)
GROUP BY s.academic_year,s.grade_level,s.training_year
ORDER BY s.grade_level,s.training_year;

-- บันทึกประเมินจากกิจกรรมที่อนุมัติ: นับตามลำดับ ไม่อิงวันที่ภาคเรียน
SELECT count(*) AS students,
       count(*) FILTER (WHERE p.term1_passed) AS passed_term1,
       count(*) FILTER (WHERE p.term2_passed) AS passed_term2,
       count(*) FILTER (WHERE p.year_passed) AS passed_both,
       coalesce(sum(p.term2_extra),0) AS extra_activities_after_10
FROM public.sa_rotc_term_progress(
  (SELECT academic_year FROM public.sa_rotc_config WHERE id=1),
  ARRAY(SELECT student_code FROM public.sa_rotc_students
        WHERE academic_year=(SELECT academic_year FROM public.sa_rotc_config WHERE id=1))
) AS p;
