-- READ ONLY: no changes to data, privileges, or schema.
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema='public' and table_name='student_database'
order by ordinal_position;
select indexname, indexdef from pg_indexes
where schemaname='public' and tablename='student_database';
select p.oid::regprocedure::text as signature, p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname='manage_student_master';
select count(*) as total, count(*) filter(where is_active is true) as active,
 count(*) filter(where is_active is false) as inactive,
 count(*) filter(where is_active is null) as unknown_status
from public.student_database;
select count(*) as duplicate_student_id_groups from (
 select student_id_card from public.student_database group by student_id_card having count(*)>1
) duplicates;
