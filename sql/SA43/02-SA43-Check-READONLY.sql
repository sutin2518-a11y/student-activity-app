SELECT
  to_regclass('public.sa43_social_records') IS NOT NULL AS records_table_ready,
  to_regclass('public.sa43_social_audit') IS NOT NULL AS audit_table_ready,
  (SELECT count(*) FROM pg_trigger WHERE tgrelid = to_regclass('public.sa43_social_records') AND NOT tgisinternal) AS trigger_count,
  (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='sa43_social_records') AS client_policies,
  (SELECT count(*) FROM public.sa43_social_records) AS records_now;
