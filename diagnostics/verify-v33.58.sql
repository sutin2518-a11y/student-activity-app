-- Read only. Run after migration 089 in Supabase SQL Editor.
SELECT to_regprocedure('public.ckw_parade_status_2569()') IS NOT NULL AS status_ready,
       to_regprocedure('public.ckw_parade_student_2569(text)') IS NOT NULL AS lookup_ready,
       to_regprocedure('public.ckw_parade_register_2569(text,text,boolean)') IS NOT NULL AS register_ready,
       to_regprocedure('public.ckw_parade_list_2569(text)') IS NOT NULL AS list_ready,
       to_regprocedure('public.ckw_parade_cancel_2569(text,text)') IS NOT NULL AS cancel_ready,
       (SELECT count(*) FROM public.ckw_parade_slots_2569) AS quota_buckets,
       (SELECT sum(quota) FROM public.ckw_parade_slots_2569) AS total_quota,
       (SELECT sum(quota) FROM public.ckw_parade_slots_2569 WHERE rd_required) AS rd_quota,
       (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('ckw_parade_slots_2569','ckw_parade_registrations_2569','ckw_parade_audit_2569') AND c.relrowsecurity) AS rls_tables;
SELECT s.label,s.gender,s.rd_required,s.quota,count(r.student_code)::int AS registered,s.quota-count(r.student_code)::int AS remaining
FROM public.ckw_parade_slots_2569 s LEFT JOIN public.ckw_parade_registrations_2569 r ON r.slot=s.slot AND r.active GROUP BY s.slot,s.label,s.gender,s.rd_required,s.quota,s.display_order ORDER BY s.display_order;
