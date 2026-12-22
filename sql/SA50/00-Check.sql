-- Run before installation. This single SELECT reads metadata only.
-- Look for OK in every status. A name collision also includes a previous installation.
-- This is a structural preflight, not a test of real role policies, column types or data.
with required(relation_name,columns_needed) as (
 values
 ('profiles','id role full_name'),
 ('system_settings','academic_year'),
 ('sa_central_academic_year_config','id academic_year revision'),
 ('sa_teacher_directory_22b','teacher_id directory_email'),
 ('teachers','id full_name'),
 ('sa_club_adviser_registry_24b','academic_year order_no adviser_no candidate_master_teacher_id review_status approved is_active'),
 ('sa_club_order_registry_24b','academic_year order_no title transcription_reviewed is_active'),
 ('sa_club_group_review_24b','academic_year source_title suggested_order_no suggestion_type approved'),
 ('sa_uniform_teacher_registry_24b','academic_year master_teacher_id source_key source_name activity_name grade assignment_role level_1 level_2 level_3 is_active'),
 ('club_activities','id academic_year student_id grade_level classroom club_name'),
 ('uniform_activities','id academic_year student_id_card grade_level classroom no activity_name level_1 level_2 level_3 attendance total_present evaluation_result'),
 ('student_database','id student_id_card full_name grade_level classroom no is_active'),
 ('sa42_uniform_attendance_sessions','academic_year activity_name grade attendance_date revision updated_at marks')
), missing as (
 select r.relation_name, string_agg(c.col,', ' order by c.col) filter (where a.attname is null) as absent
 from required r
 cross join lateral unnest(string_to_array(r.columns_needed,' ')) c(col)
 left join pg_catalog.pg_attribute a on a.attrelid=to_regclass('public.'||r.relation_name)
  and a.attname=c.col and a.attnum>0 and not a.attisdropped
 group by r.relation_name
), functions as (
 select string_agg(distinct p.proname::text,', ') as existing
 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('sa50_trim_v1','sa50_grade_v1','sa50_teacher_config_v1',
 'sa50_teacher_scope_v1','sa50_uniform_groups_v1','sa50_roster_v1','sa50_uniform_summary_v1','sa50_uniform_page_v1')
), roles as (
 select string_agg(r.name,', ') as absent
 from (values ('anon'),('authenticated'),('service_role')) r(name)
 where not exists(select from pg_catalog.pg_roles u where u.rolname=r.name)
)
select 'public.'||relation_name as item, case when absent is null then 'OK' else 'MISSING' end as status, absent as detail from missing
union all select 'SA50 functions',case when existing is null then 'OK' else 'ALREADY EXISTS' end,existing from functions
union all select 'Supabase roles',case when absent is null then 'OK' else 'MISSING' end,absent from roles
order by item;
