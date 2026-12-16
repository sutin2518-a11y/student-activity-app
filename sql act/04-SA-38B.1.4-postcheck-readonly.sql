-- SA-38B.1.4 / 04: Read only, verify after Apply in a fresh SQL Editor tab.
WITH rights AS (SELECT r.role_name, v.privilege, a.attnum::integer AS attnum,
 CASE WHEN a.attnum=0 THEN has_table_privilege(r.role_name,'public.profiles',v.privilege)
 ELSE has_column_privilege(r.role_name,'public.profiles',a.attnum,v.privilege) END AS allowed
FROM (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) v(privilege)
CROSS JOIN (SELECT 0::smallint AS attnum UNION ALL SELECT attnum FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attnum>0 AND NOT attisdropped) a
WHERE a.attnum=0 OR v.privilege IN ('SELECT','INSERT','UPDATE','REFERENCES'))
SELECT 'SA38B14_POSTCHECK_READONLY' AS status,
 (SELECT count(*) FROM public.profiles) AS total_profiles,
 (SELECT count(*) FROM public.profiles WHERE lower(btrim(role::text))='admin') AS admin_profiles,
 (SELECT count(*) FROM rights WHERE role_name IN ('anon','authenticated') AND privilege IN ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER') AND allowed) AS remaining_client_write_grants,
 has_table_privilege('service_role','public.profiles','SELECT') AND has_table_privilege('service_role','public.profiles','INSERT') AND has_table_privilege('service_role','public.profiles','UPDATE') AS service_role_all_required,
 to_regprocedure('public.sports_is_admin()') IS NOT NULL AS sports_admin_function_exists,
 (SELECT relrowsecurity FROM pg_class WHERE oid='public.profiles'::regclass) AS profiles_rls;
