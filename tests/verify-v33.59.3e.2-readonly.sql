SELECT v.fn, coalesce(md5(replace(p.prosrc,chr(13),''))=v.expected,false) AS matches_expected
FROM (VALUES
 ('public.sports_direct_award_context_v1(uuid)','d403794b60303bae31e2752c9c4208e7'),
 ('public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean)','9b36f76d63ebe82808f42c5d5ab16b0b'),
 ('public.sports_admin_correct_published_result(uuid,jsonb,text,timestamptz)','95c4a2a97126ca501a10d9d9efb7c0ff')
) v(fn,expected) LEFT JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(v.fn);
