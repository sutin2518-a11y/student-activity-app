-- SA55 Preflight: read-only. Execute in Supabase SQL Editor before installing.
select table_name from information_schema.tables
where table_schema='public' and table_name in ('profiles','student_database','sa_rotc_config','sa_rotc_instructors','sa_rotc_students','sa_rotc_sessions','sa_rotc_attendance','sa_rotc_activities','sa_rotc_volunteers')
order by table_name;
select column_name,data_type from information_schema.columns
where table_schema='public' and table_name='profiles' and column_name in ('id','role','student_id_card') order by column_name;
