-- Read-only, aggregate status. No personal data.
WITH summary AS (
SELECT r->>'state' AS state FROM jsonb_array_elements(public.sa40c_accounts((SELECT id FROM public.profiles WHERE role::text='admin' LIMIT 1))) r
)
SELECT count(*) AS active_students,count(*) FILTER(WHERE state='LINKED') AS linked,
count(*) FILTER(WHERE state='READY') AS ready,
count(*) FILTER(WHERE state='WAIT') AS waiting,
count(*) FILTER(WHERE state NOT IN ('READY','LINKED','WAIT')) AS review,
 NOT has_function_privilege('authenticated','public.sa40c_manage(uuid,text,text)','EXECUTE')
 AND NOT has_function_privilege('anon','public.sa40c_manage(uuid,text,text)','EXECUTE') AS manage_restricted
FROM summary;
