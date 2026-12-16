-- SA-38B.1.3: Read-only readiness checks. Does not change grants or profiles.
-- Review ADMIN_REVIEW rows locally against the authorized admin list.
-- Do not share email addresses, user IDs or tokens when exporting results.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '30s';
WITH p AS (
 SELECT id, lower(btrim(coalesce(role::text,''))) AS role_name
 FROM public.profiles
), a AS (
 SELECT p.id, u.id IS NOT NULL AS has_auth_account,
        u.email_confirmed_at IS NOT NULL AS confirmed,
        coalesce(lower(btrim(u.email)) ~ '^[^@[:space:]]+@chiangkham[.]ac[.]th$',false) AS school_email,
        EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id=p.id AND i.provider='google'
          AND lower(btrim(i.identity_data->>'email'))=lower(btrim(u.email))
          AND i.identity_data->>'email_verified'='true') AS google_verified
 FROM p LEFT JOIN auth.users u ON u.id=p.id WHERE p.role_name='admin'
), g AS (
 SELECT r.role_name, v.privilege,
 has_table_privilege(r.role_name,'public.profiles',v.privilege) OR
 CASE WHEN v.privilege IN ('INSERT','UPDATE') THEN has_any_column_privilege(r.role_name,'public.profiles',v.privilege) ELSE false END AS allowed
 FROM (VALUES ('anon'),('authenticated')) r(role_name)
 CROSS JOIN (VALUES ('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('TRIGGER')) v(privilege)
)
SELECT 'READY_SA38B13_PREFLIGHT_READONLY' AS status,
 (SELECT count(*) FROM p) AS total_profiles,
 (SELECT count(*) FROM a) AS admin_profiles,
 (SELECT count(*) FROM a WHERE NOT has_auth_account) AS admins_without_auth,
 (SELECT count(*) FROM a WHERE NOT confirmed OR NOT school_email OR NOT google_verified) AS admins_requiring_identity_review,
 (SELECT count(*) FROM g WHERE allowed) AS client_write_grants,
 (SELECT relrowsecurity FROM pg_class WHERE oid='public.profiles'::regclass) AS profiles_rls,
 has_table_privilege('service_role','public.profiles','SELECT,INSERT,UPDATE') AS service_role_any_read_or_write,
 has_table_privilege('service_role','public.profiles','SELECT') AND has_table_privilege('service_role','public.profiles','INSERT') AND has_table_privilege('service_role','public.profiles','UPDATE') AS service_role_all_required,
 to_regprocedure('public.sports_is_admin()') IS NOT NULL AS sports_admin_function_exists;
-- Separate local review: no changes, no email address or ID exported by this query.
SELECT lower(btrim(coalesce(role::text,''))) AS profile_role, count(*) AS profile_count
FROM public.profiles GROUP BY 1 ORDER BY 1;
COMMIT;
-- Optional local admin identity review (run separately; do not share raw results):
-- SELECT u.email, p.full_name, p.role FROM public.profiles p
-- LEFT JOIN auth.users u ON u.id=p.id
-- WHERE lower(btrim(coalesce(p.role::text,'')))='admin' ORDER BY u.email;
-- Compare with actual authorized admins in both Student Activity and Group Sports.
-- This preflight cannot verify deployed source, environment allowlists or external callers.
