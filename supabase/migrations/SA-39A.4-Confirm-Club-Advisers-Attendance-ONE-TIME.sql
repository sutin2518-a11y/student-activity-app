-- SA-39A.4 | CONFIRM CURRENT-YEAR CLUB ADVISERS FOR ATTENDANCE
-- This is the one-time data fix authorized by the administrator.
-- Scope: academic year 2569 only.
-- It confirms every active adviser row already linked to exactly one current teacher,
-- links the two exact-name NO_MASTER rows to the unique current teacher record,
-- and approves group-review rows for active clubs that have a linked active adviser.
-- It does NOT change student records, club membership, attendance history, results,
-- certificates, teacher master records, Google accounts, or email addresses.

BEGIN;

-- 1) Link the two NO_MASTER adviser rows whose names match exactly one current teacher.
WITH target_rows AS (
  SELECT *
  FROM (VALUES
    ('2569'::text, 113::integer, 2::integer, 'นางสาวสุมิตรา มลิวัลย์'::text),
    ('2569'::text, 87::integer, 1::integer, 'นางสาวกนกลักษณ์ กาติ๊บ'::text)
  ) AS v(academic_year, order_no, adviser_no, source_name)
),
normalized_targets AS (
  SELECT
    academic_year,
    order_no,
    adviser_no,
    regexp_replace(
      regexp_replace(
        btrim(source_name),
        '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',
        '',
        'i'
      ),
      '[[:space:]]+',
      '',
      'g'
    ) AS name_key
  FROM target_rows
),
normalized_teachers AS (
  SELECT
    t.id AS teacher_id,
    t.full_name,
    regexp_replace(
      regexp_replace(
        btrim(coalesce(t.full_name, '')),
        '^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|นางสาว|นาย|นาง|ครู)[[:space:]]*',
        '',
        'i'
      ),
      '[[:space:]]+',
      '',
      'g'
    ) AS name_key
  FROM public.teachers t
),
unique_matches AS (
  SELECT
    nt.academic_year,
    nt.order_no,
    nt.adviser_no,
    min(t.teacher_id) AS teacher_id,
    count(t.teacher_id)::integer AS match_count
  FROM normalized_targets nt
  LEFT JOIN normalized_teachers t
    ON t.name_key = nt.name_key
  GROUP BY nt.academic_year, nt.order_no, nt.adviser_no
)
UPDATE public.sa_club_adviser_registry_24b a
SET
  candidate_master_teacher_id = m.teacher_id,
  candidate_count = 1,
  review_status = 'ADMIN_CONFIRMED',
  approved = TRUE
FROM unique_matches m
WHERE m.match_count = 1
  AND a.academic_year = m.academic_year
  AND a.order_no = m.order_no
  AND a.adviser_no = m.adviser_no
  AND a.is_active IS TRUE;

-- 2) Admin confirms all active 2569 adviser rows with a valid current teacher link.
-- Administrator has confirmed that teacher full names are unique at this school.
UPDATE public.sa_club_adviser_registry_24b a
SET
  candidate_count = 1,
  review_status = 'ADMIN_CONFIRMED',
  approved = TRUE
WHERE a.academic_year = '2569'
  AND a.is_active IS TRUE
  AND a.candidate_master_teacher_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.teachers t
    WHERE t.id = a.candidate_master_teacher_id
  );

-- 3) Approve group-review rows for active 2569 clubs that now have
--    at least one active, confirmed adviser linked to the current teacher register.
UPDATE public.sa_club_group_review_24b gr
SET approved = TRUE
WHERE gr.academic_year = '2569'
  AND EXISTS (
    SELECT 1
    FROM public.sa_club_adviser_registry_24b a
    JOIN public.teachers t
      ON t.id = a.candidate_master_teacher_id
    JOIN public.sa_club_order_registry_24b c
      ON c.academic_year = a.academic_year
     AND c.order_no = a.order_no
    WHERE a.academic_year = gr.academic_year
      AND a.order_no = gr.suggested_order_no
      AND a.is_active IS TRUE
      AND a.approved IS TRUE
      AND c.is_active IS TRUE
  );

-- 4) One result set: confirm what is now ready and show only remaining unlinked rows.
SELECT
  'SA39A4_ATTENDANCE_ACCESS_CONFIRMATION' AS status,
  (
    SELECT count(*)
    FROM public.sa_club_adviser_registry_24b a
    JOIN public.teachers t ON t.id = a.candidate_master_teacher_id
    JOIN public.sa_club_order_registry_24b c
      ON c.academic_year = a.academic_year
     AND c.order_no = a.order_no
    WHERE a.academic_year = '2569'
      AND a.is_active IS TRUE
      AND a.approved IS TRUE
      AND a.review_status = 'ADMIN_CONFIRMED'
      AND c.is_active IS TRUE
  ) AS confirmed_active_adviser_rows,
  (
    SELECT count(DISTINCT a.candidate_master_teacher_id)
    FROM public.sa_club_adviser_registry_24b a
    JOIN public.teachers t ON t.id = a.candidate_master_teacher_id
    WHERE a.academic_year = '2569'
      AND a.is_active IS TRUE
      AND a.approved IS TRUE
      AND a.review_status = 'ADMIN_CONFIRMED'
  ) AS teachers_enabled_for_assigned_clubs,
  (
    SELECT count(*)
    FROM public.sa_club_group_review_24b gr
    WHERE gr.academic_year = '2569'
      AND gr.approved IS TRUE
  ) AS approved_group_review_rows,
  (
    SELECT count(*)
    FROM public.sa_club_adviser_registry_24b a
    WHERE a.academic_year = '2569'
      AND a.is_active IS TRUE
      AND a.candidate_master_teacher_id IS NULL
  ) AS still_unlinked_active_adviser_rows,
  (
    SELECT string_agg(
      concat(a.order_no, '/', a.adviser_no, ': ', a.source_name),
      ' | ' ORDER BY a.order_no, a.adviser_no
    )
    FROM public.sa_club_adviser_registry_24b a
    WHERE a.academic_year = '2569'
      AND a.is_active IS TRUE
      AND a.candidate_master_teacher_id IS NULL
  ) AS remaining_unlinked_names;

COMMIT;
