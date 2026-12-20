-- SA-39A.2 targeted diagnostic: นางประวินวรรณ ธรรมโม
-- READ ONLY: no INSERT/UPDATE/DELETE, no permission changes.
-- Run in the student-activity-app Supabase SQL Editor and share the single result set.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '60s';

WITH target AS (
  SELECT
    'prawinwan@chiangkham.ac.th'::text AS expected_email,
    ARRAY[
      'นางประวินวรรณ ธรรมโม',
      'นางประวันวรรณ ธรรมโธ'
    ]::text[] AS name_variants
),
target_keys AS (
  SELECT lower(regexp_replace(
           regexp_replace(btrim(name_variant), '^(ครู[[:space:]]*)?(นางสาว|นาย|นาง|ครู)[[:space:]]*', '', 'i'),
           '[[:space:]]+', '', 'g'
         )) AS name_key
  FROM target CROSS JOIN LATERAL unnest(name_variants) AS u(name_variant)
),
teacher_matches AS (
  SELECT
    t.id,
    t.full_name,
    coalesce(
      nullif(to_jsonb(t)->>'email',''),
      nullif(to_jsonb(t)->>'teacher_email',''),
      nullif(to_jsonb(t)->>'work_email','')
    ) AS teacher_email
  FROM public.teachers t
  WHERE EXISTS (
    SELECT 1
    FROM target_keys k
    WHERE k.name_key = lower(regexp_replace(
      regexp_replace(btrim(coalesce(t.full_name,'')), '^(ครู[[:space:]]*)?(นางสาว|นาย|นาง|ครู)[[:space:]]*', '', 'i'),
      '[[:space:]]+', '', 'g'
    ))
  )
  OR EXISTS (
    SELECT 1
    FROM public.sa_teacher_directory_22b d, target x
    WHERE d.teacher_id = t.id
      AND lower(btrim(d.directory_email)) = x.expected_email
  )
),
directory_emails AS (
  SELECT
    tm.id,
    string_agg(DISTINCT lower(btrim(d.directory_email)), ', ' ORDER BY lower(btrim(d.directory_email))) AS directory_email
  FROM teacher_matches tm
  LEFT JOIN public.sa_teacher_directory_22b d ON d.teacher_id = tm.id
  GROUP BY tm.id
),
adviser_rows AS (
  SELECT
    a.academic_year,
    a.order_no,
    a.adviser_no,
    a.source_name,
    a.candidate_master_teacher_id,
    a.candidate_count,
    a.review_status,
    a.approved,
    a.is_active,
    c.title AS club_title,
    c.is_active AS club_active,
    c.transcription_reviewed,
    coalesce(g.group_rows,0) AS group_rows,
    coalesce(g.approved_group_rows,0) AS approved_group_rows,
    g.group_sources
  FROM public.sa_club_adviser_registry_24b a
  LEFT JOIN public.sa_club_order_registry_24b c
    ON c.academic_year = a.academic_year
   AND c.order_no = a.order_no
  LEFT JOIN LATERAL (
    SELECT
      count(*) AS group_rows,
      count(*) FILTER (WHERE gr.approved IS TRUE) AS approved_group_rows,
      string_agg(gr.source_title, ' | ' ORDER BY gr.source_title) AS group_sources
    FROM public.sa_club_group_review_24b gr
    WHERE gr.academic_year = a.academic_year
      AND gr.suggested_order_no = a.order_no
  ) g ON true
  WHERE a.academic_year = '2569'
    AND (
      a.candidate_master_teacher_id IN (SELECT id FROM teacher_matches)
      OR EXISTS (
        SELECT 1 FROM target_keys k
        WHERE k.name_key = lower(regexp_replace(
          regexp_replace(btrim(coalesce(a.source_name,'')), '^(ครู[[:space:]]*)?(นางสาว|นาย|นาง|ครู)[[:space:]]*', '', 'i'),
          '[[:space:]]+', '', 'g'
        ))
      )
    )
),
legacy_club_assignments AS (
  SELECT
    'activities'::text AS source_table,
    a.id::text AS source_id,
    btrim(a.title) AS club_title,
    a.teacher_name,
    coalesce(nullif(btrim(a.academic_year),''),'(ไม่ระบุปี)') AS academic_year
  FROM public.activities a
  WHERE a.category::text = 'CLUB'
  UNION ALL
  SELECT
    'club_teachers'::text,
    ct.id::text,
    btrim(ct.club_name),
    ct.teacher_name,
    '(ตารางเดิมไม่ระบุปี)'::text
  FROM public.club_teachers ct
),
legacy_matches AS (
  SELECT l.*
  FROM legacy_club_assignments l
  WHERE EXISTS (
    SELECT 1
    FROM regexp_split_to_table(coalesce(l.teacher_name,''), E'[,;\\n]+') AS tokens(token)
    JOIN target_keys k
      ON k.name_key = lower(regexp_replace(
        regexp_replace(btrim(token), '^(ครู[[:space:]]*)?(นางสาว|นาย|นาง|ครู)[[:space:]]*', '', 'i'),
        '[[:space:]]+', '', 'g'
      ))
  )
),
auth_match AS (
  SELECT
    u.email,
    (u.email_confirmed_at IS NOT NULL) AS email_confirmed,
    (p.id IS NOT NULL) AS profile_exists,
    p.role::text AS profile_role
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  CROSS JOIN target x
  WHERE lower(btrim(u.email)) = x.expected_email
)

SELECT
  '01_TEACHER_MASTER' AS section,
  coalesce(tm.id::text,'NO_MATCH') AS record_key,
  jsonb_build_object(
    'teacher_name', tm.full_name,
    'teacher_id', tm.id,
    'teacher_email_field', tm.teacher_email,
    'directory_email', de.directory_email,
    'matched_teacher_count', (SELECT count(*) FROM teacher_matches)
  ) AS detail
FROM (SELECT 1) seed
LEFT JOIN teacher_matches tm ON true
LEFT JOIN directory_emails de ON de.id = tm.id

UNION ALL

SELECT
  '02_GOOGLE_ACCOUNT',
  coalesce(am.email,'ACCOUNT_NOT_FOUND'),
  jsonb_build_object(
    'expected_email','prawinwan@chiangkham.ac.th',
    'email_confirmed',am.email_confirmed,
    'profile_exists',am.profile_exists,
    'profile_role',am.profile_role
  )
FROM (SELECT 1) seed
LEFT JOIN auth_match am ON true

UNION ALL

SELECT
  '03_CLUB_ADVISER_LINK',
  concat(ar.order_no, '/', ar.adviser_no),
  jsonb_build_object(
    'source_name',ar.source_name,
    'candidate_master_teacher_id',ar.candidate_master_teacher_id,
    'matched_teacher_id',ar.candidate_master_teacher_id IN (SELECT id FROM teacher_matches),
    'candidate_count',ar.candidate_count,
    'review_status',ar.review_status,
    'adviser_approved',ar.approved,
    'adviser_active',ar.is_active,
    'club_title',ar.club_title,
    'club_active',ar.club_active,
    'club_title_reviewed',ar.transcription_reviewed,
    'group_rows',ar.group_rows,
    'approved_group_rows',ar.approved_group_rows,
    'group_sources',ar.group_sources
  )
FROM adviser_rows ar

UNION ALL

SELECT
  '04_LEGACY_CLUB_ASSIGNMENT',
  concat(lm.source_table, ':', lm.source_id),
  jsonb_build_object(
    'club_title',lm.club_title,
    'teacher_name_source',lm.teacher_name,
    'academic_year',lm.academic_year
  )
FROM legacy_matches lm

UNION ALL

SELECT
  '05_NO_ADVISER_REGISTRY_ROW',
  'NO_MATCHING_ADVISER_ROW',
  jsonb_build_object(
    'message','ไม่พบแถวผู้รับผิดชอบชุมนุมใน sa_club_adviser_registry_24b ที่เชื่อมกับครูคนนี้หรือชื่อสะกดเดิม'
  )
WHERE NOT EXISTS (SELECT 1 FROM adviser_rows)

UNION ALL

SELECT
  '06_NO_LEGACY_CLUB_ASSIGNMENT',
  'NO_LEGACY_ASSIGNMENT',
  jsonb_build_object(
    'message','ไม่พบชื่อครูใน activities หรือ club_teachers'
  )
WHERE NOT EXISTS (SELECT 1 FROM legacy_matches)

ORDER BY section, record_key;

COMMIT;
