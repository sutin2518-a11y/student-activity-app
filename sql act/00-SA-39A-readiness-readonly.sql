-- Read-only coverage: verified club mapping and at least one usable confirmed adviser.
WITH clubs AS (
 SELECT * FROM public.sa_club_order_registry_24b WHERE academic_year='2569' AND is_active AND transcription_reviewed
), good_groups AS (
 SELECT g.source_title,g.suggested_order_no FROM public.sa_club_group_review_24b g JOIN clubs c ON c.order_no=g.suggested_order_no
 WHERE g.academic_year='2569' AND g.approved AND btrim(g.source_title)<>'' AND
 (g.suggestion_type='REVIEW_ALIAS' OR (g.suggestion_type='EXACT_TITLE' AND lower(regexp_replace(btrim(g.source_title),'\s+',' ','g'))=lower(regexp_replace(btrim(c.title),'\s+',' ','g'))))
), directory AS (
 SELECT teacher_id,lower(btrim(directory_email)) AS email FROM public.sa_teacher_directory_22b
 WHERE teacher_id IS NOT NULL
), good_teachers AS (
 SELECT d.teacher_id FROM directory d JOIN public.teachers t ON t.id::text=d.teacher_id::text
 WHERE d.email ~ '^[a-z0-9._%+\-]+@chiangkham\.ac\.th$'
 AND (SELECT count(*) FROM directory x WHERE x.email=d.email)=1
 AND (SELECT count(*) FROM directory x WHERE x.teacher_id=d.teacher_id)=1
), grants AS (
 SELECT DISTINCT a.order_no,a.candidate_master_teacher_id FROM public.sa_club_adviser_registry_24b a JOIN good_teachers t ON t.teacher_id::text=a.candidate_master_teacher_id::text
 WHERE a.academic_year='2569' AND a.is_active AND a.approved AND a.review_status='ADMIN_CONFIRMED'
), coverage AS (
 SELECT c.order_no,c.title,EXISTS(SELECT 1 FROM good_groups g WHERE g.suggested_order_no=c.order_no) AS mapped,
 EXISTS(SELECT 1 FROM grants a WHERE a.order_no=c.order_no) AS assigned FROM clubs c
)
SELECT 'SA39A_READINESS_READONLY' AS status, count(*) AS reviewed_active_clubs,
 count(*) FILTER(WHERE mapped AND assigned) AS clubs_ready_for_teacher,
 count(*) FILTER(WHERE NOT mapped) AS clubs_without_approved_group,
 count(*) FILTER(WHERE NOT assigned) AS clubs_without_confirmed_adviser,
 (SELECT count(*) FROM good_groups) AS approved_groups,
 (SELECT count(DISTINCT candidate_master_teacher_id) FROM grants) AS confirmed_teacher_ids,
 coalesce(jsonb_agg(jsonb_build_object('order_no',order_no,'title',title,'mapped',mapped,'assigned',assigned) ORDER BY order_no) FILTER(WHERE NOT mapped OR NOT assigned),'[]'::jsonb) AS pending_clubs
FROM coverage;
