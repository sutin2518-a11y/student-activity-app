-- v33.58.4: school flag quota 21 -> 48. Run after migration 091.
BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT pg_catalog.pg_advisory_xact_lock(2569,174089);
DO $guard$
DECLARE old_quota integer;
BEGIN
  IF (SELECT count(*) FROM public.ckw_parade_slots_2569) <> 10
     OR NOT EXISTS (SELECT 1 FROM public.ckw_parade_slots_2569 WHERE slot='other_help' AND quota IS NULL)
     OR (SELECT sum(quota) FROM public.ckw_parade_slots_2569 WHERE slot <> 'school_flag') IS DISTINCT FROM 153::bigint
     OR (SELECT sum(quota) FILTER (WHERE rd_required) FROM public.ckw_parade_slots_2569) IS DISTINCT FROM 52::bigint THEN
    RAISE EXCEPTION 'STOP: unexpected quotas; verify migration 091 and existing data';
  END IF;
  SELECT quota INTO old_quota FROM public.ckw_parade_slots_2569
  WHERE slot='school_flag' AND label='เชิญธงโรงเรียนขึ้นเสา' AND NOT rd_required AND gender IS NULL;
  IF NOT FOUND OR old_quota IS NULL OR old_quota NOT IN (21,48) THEN
    RAISE EXCEPTION 'STOP: unexpected school_flag slot or quota';
  END IF;
  UPDATE public.ckw_parade_slots_2569 SET quota=48 WHERE slot='school_flag' AND quota=21;
  IF (SELECT sum(quota) FROM public.ckw_parade_slots_2569) IS DISTINCT FROM 201::bigint THEN
    RAISE EXCEPTION 'STOP: fixed quota must equal 201';
  END IF;
END;
$guard$;
COMMIT;
