-- Read-only. 10 buckets, 9 displayed positions; 174 fixed, 52 RD, 1 unlimited.
SELECT count(*) AS quota_buckets, count(*) FILTER (WHERE quota IS NOT NULL) AS fixed_buckets,
 sum(quota) AS fixed_quota, sum(quota) FILTER (WHERE rd_required) AS rd_quota,
 count(*) FILTER (WHERE slot='other_help' AND quota IS NULL AND NOT rd_required AND gender IS NULL AND display_order=10) AS helper_ready,
 NOT has_function_privilege('anon','public.ckw_parade_register_2569(text,text,boolean)','EXECUTE') AS anon_register_denied
 FROM public.ckw_parade_slots_2569;
SELECT s.label,s.gender,s.quota,count(r.student_code)::int AS registered,
 CASE WHEN s.quota IS NULL THEN NULL ELSE greatest(s.quota-count(r.student_code)::int,0) END AS remaining
 FROM public.ckw_parade_slots_2569 s LEFT JOIN public.ckw_parade_registrations_2569 r ON r.slot=s.slot AND r.active
 GROUP BY s.slot,s.label,s.gender,s.quota,s.display_order ORDER BY s.display_order;
