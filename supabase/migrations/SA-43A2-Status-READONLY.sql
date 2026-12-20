-- SA-43A.2.1 | safe DB status check, READ ONLY
-- Run in the actual Supabase project used by student-activity-app (.env.local).
-- No data or schema is modified.
BEGIN READ ONLY;
WITH state AS (
  SELECT
    to_regclass('public.student_database') IS NOT NULL AS student_master_ready,
    to_regclass('public.volunteer_records') IS NOT NULL AS legacy_records_ready,
    to_regclass('public.profiles') IS NOT NULL AS profiles_ready,
    to_regclass('public.system_settings') IS NOT NULL AS settings_ready,
    to_regclass('public.sa43_social_records') IS NOT NULL AS sa43_records_ready,
    to_regclass('public.sa43_social_audit') IS NOT NULL AS sa43_audit_ready,
    to_regclass('public.sa43_social_change_audit') IS NOT NULL AS change_history_ready,
    to_regclass('public.sa43_activity_catalog') IS NOT NULL AS activity_catalog_ready,
    to_regprocedure('public.sa43_review_legacy(bigint,uuid,text,text)') IS NOT NULL AS legacy_review_function_ready,
    to_regprocedure('public.sa43_revise_group_attendance(uuid,uuid,text[],integer)') IS NOT NULL AS group_revision_function_ready,
    to_regprocedure('public.sa43_cancel_group_event(uuid,uuid,integer)') IS NOT NULL AS group_cancel_function_ready,
    to_regprocedure('public.sa43_list_group_events(text,integer)') IS NOT NULL AS group_listing_function_ready,
    to_regprocedure('public.sa_advisor_my_class_23a()') IS NOT NULL AS teacher_room_lookup_ready,
    (SELECT COUNT(DISTINCT column_name) = 5
     FROM information_schema.columns
     WHERE table_schema='public' AND table_name='sa43_social_records'
       AND column_name IN ('activity_kind','event_scope','participated','approved_minutes','evidence_urls')) AS group_columns_ready
)
SELECT *,
  CASE
    WHEN NOT (student_master_ready AND legacy_records_ready AND profiles_ready AND settings_ready)
      THEN 'STOP_CHECK_EXISTING_CORE_TABLES'
    WHEN sa43_records_ready <> sa43_audit_ready
      THEN 'STOP_PARTIAL_SA43_BASE'
    WHEN NOT sa43_records_ready
      THEN 'RUN_01_BASE_THEN_04_UPGRADE'
    WHEN NOT (change_history_ready AND activity_catalog_ready AND legacy_review_function_ready
              AND group_revision_function_ready AND group_cancel_function_ready
              AND group_listing_function_ready AND group_columns_ready)
      THEN 'RUN_04_UPGRADE_ONLY'
    WHEN NOT teacher_room_lookup_ready
      THEN 'CHECK_TEACHER_ROOM_ACCESS_FUNCTION'
    ELSE 'READY_SA43A2_SOCIAL_DB'
  END AS next_step
FROM state;
COMMIT;
