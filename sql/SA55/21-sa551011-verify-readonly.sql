-- SA55.10.11: Read-only verification. NO permission/data changes.
-- 1) Role table and announced_by field must exist.
SELECT
  to_regclass('public.sa_rotc_admin_accounts') IS NOT NULL AS admin_registry_exists,
  EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='sa_rotc_activities'
      AND column_name='announced_by') AS announcement_field_exists,
  to_regprocedure('public.sa_rotc_assign_activity_announcer(text,uuid[],text,text)') IS NOT NULL AS auditable_rpc_exists;

-- 2) Exactly one designated teacher must be enabled; copy the actual email
-- (not the alternate spelling) into your login verification.
SELECT a.email,a.is_active,i.name AS instructor_name,i.is_active AS instructor_active
FROM public.sa_rotc_admin_accounts a
LEFT JOIN public.sa_rotc_instructors i ON lower(btrim(i.email))=a.email
WHERE a.email IN ('pacharpol@chiangkham.ac.th','pacharapol@chiangkham.ac.th');

-- 3) Direct browser writes to the admin table and audit RPC must stay blocked.
SELECT
 has_table_privilege('anon','public.sa_rotc_admin_accounts','SELECT') AS anon_can_read_admins,
 has_table_privilege('authenticated','public.sa_rotc_admin_accounts','SELECT') AS user_can_read_admins,
 has_function_privilege('authenticated',
   'public.sa_rotc_assign_activity_announcer(text,uuid[],text,text)','EXECUTE') AS user_can_change_announcer_directly;
-- All three flags should be FALSE.

-- 4) Preview announcements still displaying the import/service account
-- as the public announcer. This does NOT automatically reassign anyone.
SELECT id,title,activity_date,created_by,announced_by,status,company
FROM public.sa_rotc_activities
WHERE (created_by='sutin@chiangkham.ac.th' OR announced_by='sutin@chiangkham.ac.th')
ORDER BY created_at DESC LIMIT 100;
