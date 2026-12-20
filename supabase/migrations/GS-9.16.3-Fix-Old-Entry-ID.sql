-- GS 9.16.3 | Safe trigger dispatch hotfix for GS 9.16.1
-- Root cause: patched public.sports_ath_lock_roster() accessed OLD.entry_id
-- on public.sports_entries updates, whose row type has no entry_id column.
-- This changes ONLY the dispatch branch of ONE trigger function.
-- It does NOT modify sports entries, athletes, results, certificates, QR or official numbers.
-- Re-runnable: prints READY_GS9163 when already fixed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $hotfix$
DECLARE
  fn_oid oid := to_regprocedure('public.sports_ath_lock_roster()');
  original_definition text;
  patched_definition text;
  old_segment text := $original$
  IF TG_TABLE_NAME='sports_athletes' AND OLD.entry_id=NEW.entry_id
    AND pg_catalog.current_setting('gs_admin_916.correction_entry',true)=NEW.entry_id::text
    AND EXISTS(SELECT 1 FROM public.sports_entries e WHERE e.id=NEW.entry_id
       AND public.sports_stage3_admin(e.competition_id) IS TRUE)
  THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME='sports_entries' AND OLD.id=NEW.id
    AND OLD.event_id=NEW.event_id AND OLD.school_id=NEW.school_id
    AND pg_catalog.current_setting('gs_admin_916.correction_entry',true)=NEW.id::text
    AND (to_jsonb(NEW)-ARRAY['coach_name','assistant_coach','updated_at'])
       IS NOT DISTINCT FROM (to_jsonb(OLD)-ARRAY['coach_name','assistant_coach','updated_at'])
    AND public.sports_stage3_admin(NEW.competition_id) IS TRUE
  THEN RETURN NEW; END IF;
$original$;
  new_segment text := $replacement$
  -- GS9163_SAFE_TABLE_DISPATCH: test table identity BEFORE reading OLD/NEW fields.
  IF TG_TABLE_NAME='sports_athletes' THEN
   IF OLD.entry_id=NEW.entry_id
     AND pg_catalog.current_setting('gs_admin_916.correction_entry',true)=NEW.entry_id::text
     AND EXISTS(SELECT 1 FROM public.sports_entries e WHERE e.id=NEW.entry_id
       AND public.sports_stage3_admin(e.competition_id) IS TRUE)
   THEN RETURN NEW; END IF;
  ELSIF TG_TABLE_NAME='sports_entries' THEN
   IF OLD.id=NEW.id
     AND OLD.event_id=NEW.event_id AND OLD.school_id=NEW.school_id
     AND pg_catalog.current_setting('gs_admin_916.correction_entry',true)=NEW.id::text
     AND (to_jsonb(NEW)-ARRAY['coach_name','assistant_coach','updated_at'])
       IS NOT DISTINCT FROM (to_jsonb(OLD)-ARRAY['coach_name','assistant_coach','updated_at'])
     AND public.sports_stage3_admin(NEW.competition_id) IS TRUE
   THEN RETURN NEW; END IF;
  END IF;
$replacement$;
  old_count integer;
BEGIN
  IF fn_oid IS NULL
     OR to_regclass('public.sports_entries') IS NULL
     OR to_regclass('public.sports_athletes') IS NULL
     OR to_regprocedure('public.sports_admin_correct_coaches_916(uuid,jsonb,text,timestamptz)') IS NULL
  THEN RAISE EXCEPTION 'STOP_GS9163: required GS 9.16.1 objects missing'; END IF;

  IF (SELECT prosecdef FROM pg_catalog.pg_proc WHERE oid=fn_oid) IS DISTINCT FROM TRUE
  THEN RAISE EXCEPTION 'STOP_GS9163: trigger SECURITY DEFINER setting differs'; END IF;

  IF NOT EXISTS (
     SELECT 1 FROM pg_catalog.pg_trigger t
     WHERE t.tgrelid = 'public.sports_entries'::regclass
       AND t.tgfoid = fn_oid AND t.tgenabled IN ('O','A') AND NOT t.tgisinternal
  ) OR NOT EXISTS (
     SELECT 1 FROM pg_catalog.pg_trigger t
     WHERE t.tgrelid = 'public.sports_athletes'::regclass
       AND t.tgfoid = fn_oid AND t.tgenabled IN ('O','A') AND NOT t.tgisinternal
  ) THEN RAISE EXCEPTION 'STOP_GS9163: actual trigger bindings differ'; END IF;

  SELECT pg_catalog.pg_get_functiondef(fn_oid) INTO original_definition;
  IF position('GS9163_SAFE_TABLE_DISPATCH' IN original_definition)>0 THEN
    IF position(old_segment IN original_definition)>0 THEN
      RAISE EXCEPTION 'STOP_GS9163: duplicate mixed trigger branches';
    END IF;
    RAISE NOTICE 'GS9163 already installed. No changes.';
    RETURN;
  END IF;

  IF position(old_segment IN original_definition)=0
  THEN RAISE EXCEPTION 'STOP_GS9163: source differs from GS 9.16.1. No changes.'; END IF;
  IF position('gs_admin_916.correction_entry' IN original_definition)=0
     OR position('ckw.ath_coach_entry_v1' IN original_definition)=0
     OR position('-- Freeze only materialized entrants' IN original_definition)=0
  THEN RAISE EXCEPTION 'STOP_GS9163: expected original safeguards absent. No changes.'; END IF;

  patched_definition := replace(original_definition, old_segment, new_segment);
  IF patched_definition IS NOT DISTINCT FROM original_definition
     OR position(old_segment IN patched_definition)>0
     OR position('GS9163_SAFE_TABLE_DISPATCH' IN patched_definition)=0
  THEN RAISE EXCEPTION 'STOP_GS9163: replacement verification failed'; END IF;

  -- CREATE OR REPLACE FUNCTION retains its name, signature, owner and grants.
  EXECUTE patched_definition;
  IF position('GS9163_SAFE_TABLE_DISPATCH' IN
      pg_catalog.pg_get_functiondef('public.sports_ath_lock_roster()'::regprocedure))=0
  THEN RAISE EXCEPTION 'STOP_GS9163: function did not update'; END IF;
END $hotfix$;

SELECT
  CASE WHEN position('GS9163_SAFE_TABLE_DISPATCH' IN
     pg_catalog.pg_get_functiondef('public.sports_ath_lock_roster()'::regprocedure))>0
       THEN 'READY_GS9163'
       ELSE 'STOP_GS9163' END AS status,
  'ONLY_ATHLETICS_ROSTER_TRIGGER_DISPATCH_FIXED' AS change_scope,
  'NO_DATA_ROWS_CHANGED' AS data_effect;
COMMIT;
