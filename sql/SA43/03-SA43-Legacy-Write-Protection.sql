-- SA43: run ONLY after the new app has been deployed and verified.
-- Supabase direct browser writes to legacy volunteer_records will be disabled.
-- Legacy SELECT and records remain unchanged; new app uses the guarded server API.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '45s';
DO $$ BEGIN
 IF to_regclass('public.sa43_social_records') IS NULL OR
    to_regprocedure('public.sa43_review_legacy(bigint,uuid,text,text)') IS NULL
 THEN RAISE EXCEPTION 'SA43 must be installed and verified before hardening legacy writes'; END IF;
END $$;
-- Old client pages are replaced with server APIs in this patch.
-- Keep old SELECT/report access intact but remove direct client mutations.
REVOKE INSERT, UPDATE, DELETE ON public.volunteer_records FROM PUBLIC, anon, authenticated;
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT attname FROM pg_attribute
    WHERE attrelid='public.volunteer_records'::regclass AND attnum>0 AND NOT attisdropped
  LOOP
    EXECUTE format('REVOKE INSERT (%I), UPDATE (%I) ON public.volunteer_records FROM PUBLIC, anon, authenticated',c,c);
  END LOOP;
  IF has_table_privilege('authenticated','public.volunteer_records','INSERT') OR
     has_any_column_privilege('authenticated','public.volunteer_records','INSERT') OR
     has_any_column_privilege('authenticated','public.volunteer_records','UPDATE') OR
     has_table_privilege('authenticated','public.volunteer_records','DELETE') OR
     has_table_privilege('anon','public.volunteer_records','INSERT') OR
     has_any_column_privilege('anon','public.volunteer_records','UPDATE') OR
     has_table_privilege('anon','public.volunteer_records','DELETE') THEN
    RAISE EXCEPTION 'SA43 cannot safely revoke legacy browser write permissions';
  END IF;
END $$;

SELECT 'READY_SA43_LEGACY_BROWSER_WRITES_DISABLED' AS result;
COMMIT;
