-- SA-34 read-only preflight. This file does not change database objects or data.
DO $check$
BEGIN
  IF to_regclass('public.sa_club_order_registry_24b') IS NULL
     OR to_regclass('public.sa_club_adviser_registry_24b') IS NULL
     OR to_regclass('public.sa_club_group_review_24b') IS NULL THEN
    RAISE EXCEPTION 'SA34_SA33_TABLES_MISSING';
  END IF;
  IF to_regclass('public.teachers') IS NULL OR to_regclass('public.sa_teacher_directory_22b') IS NULL THEN
    RAISE EXCEPTION 'SA34_TEACHER_DIRECTORY_MISSING';
  END IF;
  IF (SELECT count(*) FROM public.sa_club_order_registry_24b WHERE academic_year='2569') <> 117
     OR (SELECT count(*) FROM public.sa_club_adviser_registry_24b WHERE academic_year='2569') <> 139
     OR (SELECT count(*) FROM public.sa_club_group_review_24b WHERE academic_year='2569') <> 138 THEN
    RAISE EXCEPTION 'SA34_BASELINE_MISMATCH';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(ARRAY['anon','authenticated']) AS r(role_name)
    CROSS JOIN unnest(ARRAY[
      'public.sa_club_order_registry_24b',
      'public.sa_club_adviser_registry_24b',
      'public.sa_club_group_review_24b'
    ]) AS t(table_name)
    WHERE has_table_privilege(r.role_name,t.table_name,'SELECT')
  ) THEN RAISE EXCEPTION 'SA34_CLIENT_TABLE_ACCESS_DETECTED'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_class c
    WHERE c.oid IN (
      'public.sa_club_order_registry_24b'::regclass,
      'public.sa_club_adviser_registry_24b'::regclass,
      'public.sa_club_group_review_24b'::regclass
    ) AND NOT c.relrowsecurity
  ) THEN RAISE EXCEPTION 'SA34_RLS_DISABLED'; END IF;
END;
$check$;

SELECT 'READY_SA34_PREFLIGHT' AS status,
  (SELECT count(*) FROM public.sa_club_order_registry_24b WHERE academic_year='2569') AS official_clubs,
  (SELECT count(*) FROM public.sa_club_adviser_registry_24b WHERE academic_year='2569') AS adviser_assignments,
  (SELECT count(*) FROM public.sa_club_group_review_24b WHERE academic_year='2569') AS registration_groups,
  (SELECT count(*) FROM public.sa_club_order_registry_24b WHERE academic_year='2569' AND transcription_reviewed) AS reviewed_titles,
  (SELECT count(*) FROM public.sa_club_adviser_registry_24b WHERE academic_year='2569' AND approved) AS approved_advisers,
  (SELECT count(*) FROM public.sa_club_group_review_24b WHERE academic_year='2569' AND approved) AS approved_groups,
  (to_regclass('public.sa_club_registry_audit_24b') IS NOT NULL) AS sa34_already_installed;
