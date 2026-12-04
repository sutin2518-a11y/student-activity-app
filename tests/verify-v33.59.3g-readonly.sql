SELECT v.fn, coalesce(md5(replace(p.prosrc,chr(13),''))=v.expected,false) AS matches_expected,
 coalesce(has_function_privilege('authenticated',p.oid,'EXECUTE'),false) AS authenticated_execute,
 coalesce(NOT has_function_privilege('anon',p.oid,'EXECUTE'),false) AS anon_blocked
FROM (VALUES
 ('public.sports_direct_award_context_v1(uuid)','b6f13506af0bd327b0fa12d480cee190'),
 ('public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean)','f62a6aeed327c7fe6693e12cab324270')
) v(fn,expected) LEFT JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(v.fn);
