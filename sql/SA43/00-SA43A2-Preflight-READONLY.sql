-- SA-43A.2 preflight; READ ONLY. No table changes.
BEGIN READ ONLY;
SELECT
  (SELECT academic_year FROM public.system_settings WHERE id=1 LIMIT 1) AS current_academic_year,
  to_regclass('public.student_database') IS NOT NULL AS student_master_ready,
  to_regclass('public.sa43_social_records') IS NOT NULL AS sa43_base_table_ready,
  to_regclass('public.sa43_social_audit') IS NOT NULL AS sa43_audit_table_ready,
  to_regclass('public.sa43_social_change_audit') IS NOT NULL AS sa43a2_change_history_ready,
  to_regclass('public.sa43_activity_catalog') IS NOT NULL AS sa43a2_activity_catalog_ready,
  to_regprocedure('public.sa43_revise_group_attendance(uuid,uuid,text[],integer)') IS NOT NULL AS group_revision_ready,
  to_regprocedure('public.sa43_list_group_events(text,integer)') IS NOT NULL AS group_listing_ready;
COMMIT;
