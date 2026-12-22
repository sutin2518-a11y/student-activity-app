-- Read-only verification for SA55.6
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema='public' and table_name='sa_rotc_activities' and column_name='archived_at';
select count(*) filter (where archived_at is null) as visible,
       count(*) filter (where archived_at is not null) as archived,
       count(*) as total
from public.sa_rotc_activities where academic_year='2569';
