-- SA-39A.3 | AUDIT ALL TEACHERS: CLUB ATTENDANCE ACCESS
-- READ ONLY. Does not insert/update/delete or change permissions.
-- Scope: all teachers in public.teachers and all club adviser rows for academic year 2569.
-- Checks: master/directory email mapping, Google auth account, profile, adviser assignment,
-- adviser approval/activity, club activity, and approved club-group records.

BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '90s';

WITH teacher_email_candidates AS (
  SELECT
    t.id AS teacher_id,
    lower(btrim(v.email)) AS email,
    'teachers_master'::text AS email_source
  FROM public.teachers t
  CROSS JOIN LATERAL (
    VALUES
      (to_jsonb(t)->>'email'),
      (to_jsonb(t)->>'teacher_email'),
      (to_jsonb(t)->>'work_email')
  ) AS v(email)
  WHERE nullif(btrim(v.email), '') IS NOT NULL

  UNION

  SELECT
    d.teacher_id,
    lower(btrim(d.directory_email)) AS email,
    'teacher_directory'::text AS email_source
  FROM public.sa_teacher_directory_22b d
  WHERE nullif(btrim(d.directory_email), '') IS NOT NULL
    AND d.teacher_id IS NOT NULL
),
email_summary AS (
  SELECT
    teacher_id,
    count(DISTINCT email)::int AS email_candidate_count,
    string_agg(DISTINCT email, ', ' ORDER BY email) AS candidate_emails,
    string_agg(DISTINCT email_source, ', ' ORDER BY email_source) AS email_sources
  FROM teacher_email_candidates
  GROUP BY teacher_id
),
account_summary AS (
  SELECT
    e.teacher_id,
    count(DISTINCT u.id)::int AS auth_account_count,
    count(DISTINCT u.id) FILTER (
      WHERE u.email_confirmed_at IS NOT NULL
    )::int AS confirmed_auth_account_count,
    count(DISTINCT u.id) FILTER (
      WHERE p.id IS NOT NULL
    )::int AS profile_count,
    count(DISTINCT u.id) FILTER (
      WHERE p.id IS NOT NULL AND p.role IS NULL
    )::int AS profile_role_null_count,
    string_agg(DISTINCT lower(btrim(u.email)), ', ' ORDER BY lower(btrim(u.email)))
      FILTER (WHERE u.id IS NOT NULL) AS matched_auth_emails,
    string_agg(DISTINCT p.role::text, ', ' ORDER BY p.role::text)
      FILTER (WHERE p.role IS NOT NULL) AS profile_roles
  FROM teacher_email_candidates e
  LEFT JOIN auth.users u
    ON lower(btrim(u.email)) = e.email
  LEFT JOIN public.profiles p
    ON p.id = u.id
  GROUP BY e.teacher_id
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
    a.approved AS adviser_approved,
    a.is_active AS adviser_active,
    c.title AS club_title,
    c.is_active AS club_active,
    c.transcription_reviewed AS club_title_reviewed,
    coalesce(g.group_rows, 0)::int AS group_rows,
    coalesce(g.approved_group_rows, 0)::int AS approved_group_rows,
    g.group_sources,
    (
      a.approved IS TRUE
      AND a.is_active IS TRUE
      AND c.is_active IS TRUE
      AND coalesce(g.group_rows, 0) > 0
      AND coalesce(g.approved_group_rows, 0) > 0
    ) AS access_ready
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
  ) g ON TRUE
  WHERE a.academic_year = '2569'
),
adviser_summary AS (
  SELECT
    candidate_master_teacher_id AS teacher_id,
    count(*)::int AS adviser_assignment_count,
    count(*) FILTER (WHERE access_ready)::int AS access_ready_assignment_count,
    count(*) FILTER (WHERE adviser_approved IS TRUE)::int AS approved_adviser_count,
    count(*) FILTER (WHERE adviser_active IS TRUE)::int AS active_adviser_count,
    count(*) FILTER (
      WHERE group_rows > 0 AND approved_group_rows > 0
    )::int AS assignments_with_approved_group_count,
    jsonb_agg(
      jsonb_build_object(
        'club_order', order_no,
        'adviser_no', adviser_no,
        'club_title', club_title,
        'source_teacher_name', source_name,
        'candidate_master_teacher_id', candidate_master_teacher_id,
        'candidate_count', candidate_count,
        'review_status', review_status,
        'adviser_approved', adviser_approved,
        'adviser_active', adviser_active,
        'club_active', club_active,
        'club_title_reviewed', club_title_reviewed,
        'group_rows', group_rows,
        'approved_group_rows', approved_group_rows,
        'group_sources', group_sources,
        'access_ready', access_ready
      )
      ORDER BY order_no, adviser_no
    ) AS club_assignments
  FROM adviser_rows
  WHERE candidate_master_teacher_id IS NOT NULL
  GROUP BY candidate_master_teacher_id
),
teacher_audit AS (
  SELECT
    t.id AS teacher_id,
    t.full_name AS teacher_name,
    coalesce(es.email_candidate_count, 0) AS email_candidate_count,
    es.candidate_emails,
    es.email_sources,
    coalesce(ac.auth_account_count, 0) AS auth_account_count,
    coalesce(ac.confirmed_auth_account_count, 0) AS confirmed_auth_account_count,
    coalesce(ac.profile_count, 0) AS profile_count,
    coalesce(ac.profile_role_null_count, 0) AS profile_role_null_count,
    ac.matched_auth_emails,
    ac.profile_roles,
    coalesce(ads.adviser_assignment_count, 0) AS adviser_assignment_count,
    coalesce(ads.access_ready_assignment_count, 0) AS access_ready_assignment_count,
    coalesce(ads.approved_adviser_count, 0) AS approved_adviser_count,
    coalesce(ads.active_adviser_count, 0) AS active_adviser_count,
    coalesce(ads.assignments_with_approved_group_count, 0) AS assignments_with_approved_group_count,
    coalesce(ads.club_assignments, '[]'::jsonb) AS club_assignments,
    CASE
      WHEN coalesce(es.email_candidate_count, 0) = 0
        THEN 'NO_EMAIL_IN_MASTER_OR_DIRECTORY'
      WHEN coalesce(ac.auth_account_count, 0) = 0
        THEN 'NO_MATCHING_GOOGLE_AUTH_ACCOUNT'
      WHEN coalesce(ac.confirmed_auth_account_count, 0) = 0
        THEN 'GOOGLE_EMAIL_NOT_CONFIRMED'
      WHEN coalesce(ac.profile_count, 0) = 0
        THEN 'AUTH_PROFILE_ROW_MISSING'
      WHEN coalesce(ac.profile_role_null_count, 0) > 0
        THEN 'PROFILE_ROLE_NULL_REVIEW'
      WHEN coalesce(ads.adviser_assignment_count, 0) = 0
        THEN 'NO_CLUB_ADVISER_ASSIGNMENT'
      WHEN coalesce(ads.access_ready_assignment_count, 0) = 0
        THEN 'ADVISER_OR_CLUB_GROUP_NOT_CONFIRMED'
      ELSE 'READY_BY_REGISTRY_CHECK'
    END AS audit_status
  FROM public.teachers t
  LEFT JOIN email_summary es ON es.teacher_id = t.id
  LEFT JOIN account_summary ac ON ac.teacher_id = t.id
  LEFT JOIN adviser_summary ads ON ads.teacher_id = t.id
),
unlinked_advisers AS (
  SELECT ar.*
  FROM adviser_rows ar
  WHERE ar.candidate_master_teacher_id IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM public.teachers t
       WHERE t.id = ar.candidate_master_teacher_id
     )
),
summary AS (
  SELECT
    count(*)::int AS teachers_total,
    count(*) FILTER (WHERE adviser_assignment_count > 0)::int AS teachers_with_club_assignment,
    count(*) FILTER (WHERE adviser_assignment_count = 0)::int AS teachers_without_club_assignment,
    count(*) FILTER (WHERE email_candidate_count = 0)::int AS teachers_without_email_mapping,
    count(*) FILTER (WHERE email_candidate_count > 0 AND auth_account_count = 0)::int AS teachers_without_matching_google_account,
    count(*) FILTER (WHERE auth_account_count > 0 AND confirmed_auth_account_count = 0)::int AS teachers_without_confirmed_google_account,
    count(*) FILTER (WHERE auth_account_count > 0 AND profile_count = 0)::int AS teachers_missing_profile,
    count(*) FILTER (WHERE profile_role_null_count > 0)::int AS teachers_with_null_profile_role,
    count(*) FILTER (WHERE adviser_assignment_count > 0 AND access_ready_assignment_count = 0)::int AS assigned_teachers_with_no_ready_club,
    count(*) FILTER (WHERE adviser_assignment_count > access_ready_assignment_count)::int AS teachers_with_some_unready_club_assignments,
    (SELECT count(*)::int FROM unlinked_advisers) AS unlinked_adviser_rows
  FROM teacher_audit
)

SELECT
  '00_SUMMARY'::text AS section,
  'ALL_TEACHERS'::text AS record_key,
  to_jsonb(summary) AS detail
FROM summary

UNION ALL

SELECT
  '01_TEACHER_AUDIT'::text AS section,
  teacher_id::text AS record_key,
  jsonb_build_object(
    'teacher_id', teacher_id,
    'teacher_name', teacher_name,
    'audit_status', audit_status,
    'email_candidate_count', email_candidate_count,
    'candidate_emails', candidate_emails,
    'email_sources', email_sources,
    'auth_account_count', auth_account_count,
    'confirmed_auth_account_count', confirmed_auth_account_count,
    'matched_auth_emails', matched_auth_emails,
    'profile_count', profile_count,
    'profile_role_null_count', profile_role_null_count,
    'profile_roles', profile_roles,
    'adviser_assignment_count', adviser_assignment_count,
    'access_ready_assignment_count', access_ready_assignment_count,
    'approved_adviser_count', approved_adviser_count,
    'active_adviser_count', active_adviser_count,
    'assignments_with_approved_group_count', assignments_with_approved_group_count,
    'club_assignments', club_assignments
  ) AS detail
FROM teacher_audit

UNION ALL

SELECT
  '02_UNLINKED_ADVISER'::text AS section,
  concat(order_no, '/', adviser_no) AS record_key,
  jsonb_build_object(
    'source_teacher_name', source_name,
    'candidate_master_teacher_id', candidate_master_teacher_id,
    'candidate_count', candidate_count,
    'review_status', review_status,
    'adviser_approved', adviser_approved,
    'adviser_active', adviser_active,
    'club_title', club_title,
    'club_active', club_active,
    'group_rows', group_rows,
    'approved_group_rows', approved_group_rows,
    'group_sources', group_sources
  ) AS detail
FROM unlinked_advisers

ORDER BY section, record_key;

COMMIT;
