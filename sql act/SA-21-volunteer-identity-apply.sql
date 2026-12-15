-- SA Phase 2.4B.1: additive legacy volunteer identity bridge.
-- Do not run on an unverified project; schedule during maintenance.
-- Existing data and application query contracts remain unchanged.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '90s';
LOCK TABLE public.student_database, public.profiles, public.volunteer_records IN SHARE ROW EXCLUSIVE MODE;

DO $preflight$
BEGIN
  IF to_regclass('public.sa_volunteer_student_links_24b1') IS NOT NULL THEN
    RAISE EXCEPTION 'SA24B1 already installed or conflicting table exists; stop and inspect';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid='public.volunteer_records'::regclass
      AND c.conname='volunteer_records_student_id_fkey'
      AND c.contype='f' AND c.confrelid='public.profiles'::regclass
      AND c.confdeltype='c' AND c.confupdtype='a' AND c.convalidated
      AND pg_get_constraintdef(c.oid) IN (
        'FOREIGN KEY (student_id) REFERENCES profiles(id) ON DELETE CASCADE',
        'FOREIGN KEY (student_id) REFERENCES public.profiles(id) ON DELETE CASCADE')
  ) THEN RAISE EXCEPTION 'SA24B1 unexpected legacy foreign key; no changes applied'; END IF;
END;
$preflight$;

-- A fingerprint verifies that no legacy record, status, hours or description changes.
CREATE TEMP TABLE sa24b1_before ON COMMIT DROP AS
SELECT count(*) AS n,
       md5(coalesce(string_agg(md5(to_jsonb(v)::text),',' ORDER BY v.id),'')) AS fingerprint
FROM public.volunteer_records v;

CREATE TABLE public.sa_volunteer_student_links_24b1 (
  volunteer_record_id bigint PRIMARY KEY
    REFERENCES public.volunteer_records(id) ON DELETE RESTRICT,
  student_master_id bigint NOT NULL
    REFERENCES public.student_database(id) ON DELETE RESTRICT,
  linked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sa_volunteer_student_links_24b1_master_idx
  ON public.sa_volunteer_student_links_24b1(student_master_id);
ALTER TABLE public.sa_volunteer_student_links_24b1 ENABLE ROW LEVEL SECURITY;
-- This table is not a public identity/authorization source. Future writes require a separate migration.
REVOKE ALL ON TABLE public.sa_volunteer_student_links_24b1 FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.sa_volunteer_student_links_24b1 TO service_role;

WITH profile_counts AS (
  SELECT btrim(student_id_card) AS card, count(*) AS n
  FROM public.profiles WHERE nullif(btrim(student_id_card),'') IS NOT NULL GROUP BY 1
), master_counts AS (
  SELECT btrim(student_id_card) AS card, count(*) AS n, min(id) AS master_id
  FROM public.student_database WHERE nullif(btrim(student_id_card),'') IS NOT NULL GROUP BY 1
), classified AS (
  SELECT v.id AS volunteer_record_id, v.student_id AS legacy_profile_id,
         s.id AS student_master_id,
         CASE
           WHEN v.student_id IS NULL THEN 'NO_LEGACY_PROFILE_ID'
           WHEN p.id IS NULL THEN 'PROFILE_NOT_FOUND'
           WHEN lower(btrim(coalesce(p.role,''))) <> 'student' THEN 'PROFILE_ROLE_NOT_STUDENT'
           WHEN nullif(btrim(p.student_id_card),'') IS NULL THEN 'PROFILE_CARD_MISSING'
           WHEN pc.n IS DISTINCT FROM 1::bigint THEN 'PROFILE_CARD_NOT_UNIQUE'
           WHEN mc.n IS NULL THEN 'MASTER_CARD_NOT_FOUND'
           WHEN mc.n <> 1 THEN 'MASTER_CARD_NOT_UNIQUE'
           WHEN nullif(btrim(p.full_name),'') IS NULL OR nullif(btrim(s.full_name),'') IS NULL
             OR regexp_replace(btrim(p.full_name),'[[:space:]]+',' ','g') IS DISTINCT FROM
                regexp_replace(btrim(s.full_name),'[[:space:]]+',' ','g') THEN 'NAME_REVIEW_REQUIRED'
           ELSE 'MATCHED'
         END AS match_status
  FROM public.volunteer_records v
  LEFT JOIN public.profiles p ON p.id=v.student_id
  LEFT JOIN profile_counts pc ON pc.card=btrim(p.student_id_card)
  LEFT JOIN master_counts mc ON mc.card=btrim(p.student_id_card)
  LEFT JOIN public.student_database s ON s.id=mc.master_id AND mc.n=1
)
INSERT INTO public.sa_volunteer_student_links_24b1(volunteer_record_id,student_master_id)
SELECT volunteer_record_id,student_master_id FROM classified WHERE match_status='MATCHED';

-- Protect all existing records against profile deletion, including unmatched records.
-- Keep the original constraint name and legacy student_id column for existing queries.
ALTER TABLE public.volunteer_records DROP CONSTRAINT volunteer_records_student_id_fkey;
ALTER TABLE public.volunteer_records ADD CONSTRAINT volunteer_records_student_id_fkey
  FOREIGN KEY (student_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;

-- The old UI never reassigns student_id on an existing record. Prevent a linked
-- record from being reassigned through legacy direct table UPDATE access.
CREATE FUNCTION public.sa24b1_guard_legacy_student_id() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $guard$
BEGIN
  IF NEW.student_id IS DISTINCT FROM OLD.student_id AND EXISTS (
    SELECT 1 FROM public.sa_volunteer_student_links_24b1 l WHERE l.volunteer_record_id=OLD.id
  ) THEN RAISE EXCEPTION 'SA24B1 linked record identity cannot be reassigned' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END;
$guard$;
REVOKE ALL ON FUNCTION public.sa24b1_guard_legacy_student_id() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER sa24b1_guard_legacy_student_id BEFORE UPDATE OF student_id ON public.volunteer_records
FOR EACH ROW EXECUTE FUNCTION public.sa24b1_guard_legacy_student_id();

DO $verify$
DECLARE
  b record; a record; r text; p text;
  t regclass := 'public.sa_volunteer_student_links_24b1'::regclass;
BEGIN
  SELECT * INTO b FROM pg_temp.sa24b1_before;
  SELECT count(*) AS n, md5(coalesce(string_agg(md5(to_jsonb(v)::text),',' ORDER BY v.id),'')) AS fingerprint
    INTO a FROM public.volunteer_records v;
  IF b.n IS DISTINCT FROM a.n OR b.fingerprint IS DISTINCT FROM a.fingerprint THEN
    RAISE EXCEPTION 'SA24B1 legacy records changed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid=t AND relrowsecurity) THEN
    RAISE EXCEPTION 'SA24B1 RLS is not enabled';
  END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    FOREACH p IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] LOOP
      IF has_table_privilege(r,t,p) THEN RAISE EXCEPTION 'SA24B1 unexpected table privilege % %',r,p; END IF;
    END LOOP;
    FOREACH p IN ARRAY ARRAY['SELECT','INSERT','UPDATE','REFERENCES'] LOOP
      IF has_any_column_privilege(r,t,p) THEN RAISE EXCEPTION 'SA24B1 unexpected column privilege % %',r,p; END IF;
    END LOOP;
  END LOOP;
  IF NOT has_table_privilege('service_role',t,'SELECT') THEN RAISE EXCEPTION 'SA24B1 missing server read access'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.volunteer_records'::regclass
    AND conname='volunteer_records_student_id_fkey' AND confdeltype='r' AND convalidated) THEN
    RAISE EXCEPTION 'SA24B1 profile deletion protection missing';
  END IF;
  IF (SELECT count(*) FROM public.sa_volunteer_student_links_24b1) > a.n THEN
    RAISE EXCEPTION 'SA24B1 unexpected link count';
  END IF;
END;
$verify$;
CREATE TEMP TABLE sa24b1_link_check(n bigint CHECK(n=0)) ON COMMIT DROP;
WITH profile_counts AS (
  SELECT btrim(student_id_card) AS card, count(*) AS n
  FROM public.profiles WHERE nullif(btrim(student_id_card),'') IS NOT NULL GROUP BY 1
), master_counts AS (
  SELECT btrim(student_id_card) AS card, count(*) AS n, min(id) AS master_id
  FROM public.student_database WHERE nullif(btrim(student_id_card),'') IS NOT NULL GROUP BY 1
), classified AS (
  SELECT v.id AS volunteer_record_id, v.student_id AS legacy_profile_id,
         s.id AS student_master_id,
         CASE
           WHEN v.student_id IS NULL THEN 'NO_LEGACY_PROFILE_ID'
           WHEN p.id IS NULL THEN 'PROFILE_NOT_FOUND'
           WHEN lower(btrim(coalesce(p.role,''))) <> 'student' THEN 'PROFILE_ROLE_NOT_STUDENT'
           WHEN nullif(btrim(p.student_id_card),'') IS NULL THEN 'PROFILE_CARD_MISSING'
           WHEN pc.n IS DISTINCT FROM 1::bigint THEN 'PROFILE_CARD_NOT_UNIQUE'
           WHEN mc.n IS NULL THEN 'MASTER_CARD_NOT_FOUND'
           WHEN mc.n <> 1 THEN 'MASTER_CARD_NOT_UNIQUE'
           WHEN nullif(btrim(p.full_name),'') IS NULL OR nullif(btrim(s.full_name),'') IS NULL
             OR regexp_replace(btrim(p.full_name),'[[:space:]]+',' ','g') IS DISTINCT FROM
                regexp_replace(btrim(s.full_name),'[[:space:]]+',' ','g') THEN 'NAME_REVIEW_REQUIRED'
           ELSE 'MATCHED'
         END AS match_status
  FROM public.volunteer_records v
  LEFT JOIN public.profiles p ON p.id=v.student_id
  LEFT JOIN profile_counts pc ON pc.card=btrim(p.student_id_card)
  LEFT JOIN master_counts mc ON mc.card=btrim(p.student_id_card)
  LEFT JOIN public.student_database s ON s.id=mc.master_id AND mc.n=1
), expected AS (
  SELECT volunteer_record_id, student_master_id FROM classified WHERE match_status='MATCHED'
), delta AS (
  (SELECT * FROM expected EXCEPT SELECT volunteer_record_id,student_master_id FROM public.sa_volunteer_student_links_24b1)
  UNION ALL
  (SELECT volunteer_record_id,student_master_id FROM public.sa_volunteer_student_links_24b1 EXCEPT SELECT * FROM expected)
)
-- The temporary check table uses a CHECK constraint to abort on any mismatch.
INSERT INTO pg_temp.sa24b1_link_check(n) SELECT count(*) FROM delta;

COMMIT;
NOTIFY pgrst, 'reload schema';
SELECT 'READY_SA_VOLUNTEER_IDENTITY_24B1' AS status,
       (SELECT count(*) FROM public.volunteer_records) AS legacy_records,
       (SELECT count(*) FROM public.sa_volunteer_student_links_24b1) AS linked_records,
       (SELECT count(*) FROM public.volunteer_records v WHERE NOT EXISTS (
         SELECT 1 FROM public.sa_volunteer_student_links_24b1 l WHERE l.volunteer_record_id=v.id)) AS unlinked_records;
