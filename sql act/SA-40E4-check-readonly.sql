WITH active AS (
 SELECT btrim(student_id_card::text) AS code FROM public.student_database WHERE is_active
), linked AS (
 SELECT DISTINCT btrim(student_id_card) AS code FROM public.profiles WHERE role::text='student'
)
SELECT count(*) AS active_students, count(l.code) AS linked_students,
 count(*)-count(l.code) AS students_without_link,
 (SELECT count(*) FROM public.sa40e3_catalog() WHERE confirmed AND vacancy>0) AS clubs_with_space,
 (SELECT count(*) FROM public.sa39g_club_requests r WHERE status='PENDING' AND academic_year='2569'
 AND NOT EXISTS (SELECT FROM public.profiles p WHERE p.id=r.requester AND p.role::text='student' AND btrim(p.student_id_card)=r.student_code)) AS pending_without_link
FROM active a LEFT JOIN linked l ON a.code=l.code;
