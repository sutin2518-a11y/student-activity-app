-- SA-24: Correct confirmed mislabeled club roster year only (2567 -> 2569).
-- Source: SA-23 audit (2682 rows, 2682 distinct student codes), user confirmation.
-- Run during maintenance after backing up the database. Stop on any error.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '90s';
LOCK TABLE public.system_settings IN SHARE MODE;
LOCK TABLE public.club_activities IN ACCESS EXCLUSIVE MODE;

DO $preflight$
DECLARE
    n bigint;
    n_old bigint;
    n_codes bigint;
BEGIN
    IF (SELECT count(DISTINCT nullif(btrim(academic_year), '')) FROM public.system_settings) <> 1
       OR (SELECT min(nullif(btrim(academic_year), '')) FROM public.system_settings) IS DISTINCT FROM '2569' THEN
        RAISE EXCEPTION 'SA24: current system year is not uniquely 2569; stop';
    END IF;
    SELECT count(*), count(*) FILTER (WHERE btrim(academic_year) = '2567'),
           count(DISTINCT nullif(btrim(student_id), ''))
    INTO n, n_old, n_codes FROM public.club_activities;
    IF n <> 2682 OR n_old <> 2682 OR n_codes <> 2682 THEN
        RAISE EXCEPTION 'SA24: roster differs from SA-23: total %, year2567 %, distinct codes %; stop', n, n_old, n_codes;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.club_activities
        WHERE btrim(student_id) = '33355' AND btrim(academic_year) = '2567'
          AND regexp_replace(btrim(grade_level), '^ม[.]?\s*', '') = '4'
    ) THEN RAISE EXCEPTION 'SA24: confirmed reference student not found in expected grade/year; stop'; END IF;
END;
$preflight$;

-- Compare every field except the year, by primary key, inside the transaction.
-- Temporary snapshot is dropped automatically and never exposed through an API.
CREATE TEMP TABLE sa24_before ON COMMIT DROP AS
SELECT id, to_jsonb(c) - 'academic_year' AS other_fields
FROM public.club_activities c;
CREATE TEMP TABLE sa24_default_before ON COMMIT DROP AS
SELECT column_default AS old_default FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'club_activities' AND column_name = 'academic_year';

DO $change$
DECLARE n bigint;
BEGIN
    UPDATE public.club_activities SET academic_year = '2569'
    WHERE btrim(academic_year) = '2567';
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 2682 THEN RAISE EXCEPTION 'SA24: unexpected update count %; stop', n; END IF;
END;
$change$;

-- Temporary compatibility default for the current academic year only.
-- Before the next school year, both import paths must explicitly pass the selected year.
ALTER TABLE public.club_activities ALTER COLUMN academic_year SET DEFAULT '2569';

DO $verify$
BEGIN
    IF (SELECT count(*) FROM public.club_activities) <> 2682
       OR (SELECT count(*) FROM public.club_activities WHERE academic_year = '2569') <> 2682 THEN
        RAISE EXCEPTION 'SA24: unexpected final roster count/year; stop';
    END IF;
    IF EXISTS (
        SELECT 1 FROM pg_temp.sa24_before b
        FULL JOIN public.club_activities c ON c.id = b.id
        WHERE b.id IS NULL OR c.id IS NULL
           OR b.other_fields IS DISTINCT FROM (to_jsonb(c) - 'academic_year')
    ) THEN RAISE EXCEPTION 'SA24: non-year roster data changed; stop'; END IF;
END;
$verify$;

SELECT 'PASS_SA24_CLUB_YEAR_ROLLBACK' AS status,
       count(*) AS total_rows,
       count(*) FILTER (WHERE academic_year = '2569') AS year_2569,
       count(*) FILTER (WHERE btrim(academic_year) = '2567') AS year_2567,
       true AS non_year_fields_unchanged,
       (SELECT old_default FROM pg_temp.sa24_default_before) AS old_default,
       (SELECT column_default FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'club_activities' AND column_name = 'academic_year') AS new_default
FROM public.club_activities;
ROLLBACK;
