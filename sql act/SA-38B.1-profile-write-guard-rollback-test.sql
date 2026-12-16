-- SA-38B.1: dry run of client profile write restrictions.
-- Run the entire file together in Supabase SQL Editor. NEVER replace ROLLBACK with COMMIT.
-- No row data is read or written. No RLS, read grants, or sports tables are changed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TEMP TABLE sa38b1_before ON COMMIT DROP AS
SELECT r.role_name, p.privilege,
       has_table_privilege(r.role_name,'public.profiles',p.privilege) AS table_access,
       CASE WHEN p.privilege IN ('INSERT','UPDATE','SELECT','REFERENCES')
            THEN has_any_column_privilege(r.role_name,'public.profiles',p.privilege)
            ELSE NULL END AS column_access
FROM (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
CROSS JOIN (VALUES ('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('SELECT'),('REFERENCES'),('TRIGGER')) p(privilege);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
-- Table REVOKE does not remove separately granted column rights.
DO $guard$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO cols
  FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attnum>0 AND NOT attisdropped;
  IF cols IS NULL THEN RAISE EXCEPTION 'SA38B1_PROFILES_COLUMNS_MISSING'; END IF;
  EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON TABLE public.profiles FROM PUBLIC, anon, authenticated',cols,cols);
END;
$guard$;

CREATE TEMP TABLE sa38b1_after ON COMMIT DROP AS
SELECT role_name, privilege,
       has_table_privilege(role_name,'public.profiles',privilege) AS table_access,
       CASE WHEN privilege IN ('INSERT','UPDATE','SELECT','REFERENCES')
            THEN has_any_column_privilege(role_name,'public.profiles',privilege)
            ELSE NULL END AS column_access
FROM pg_temp.sa38b1_before;

DO $verify$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_temp.sa38b1_after WHERE role_name IN ('anon','authenticated') AND privilege IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER') AND (table_access OR coalesce(column_access,false))) THEN
    RAISE EXCEPTION 'SA38B1_CLIENT_WRITE_STILL_GRANTED';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_temp.sa38b1_before b JOIN pg_temp.sa38b1_after a USING(role_name,privilege)
    WHERE (b.role_name='service_role' OR b.privilege='SELECT') AND (b.table_access IS DISTINCT FROM a.table_access OR b.column_access IS DISTINCT FROM a.column_access)) THEN
    RAISE EXCEPTION 'SA38B1_SERVICE_OR_READ_GRANT_CHANGED';
  END IF;
END;
$verify$;
SELECT 'PASS_SA38B1_PROFILE_GUARD_ROLLBACK' AS status,
       (SELECT count(*) FROM pg_temp.sa38b1_after WHERE role_name IN ('anon','authenticated') AND privilege IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER') AND (table_access OR coalesce(column_access,false))) AS remaining_client_write_grants,
       true AS read_grants_unchanged,
       true AS service_role_grants_unchanged,
       true AS rollback_only;
ROLLBACK;
