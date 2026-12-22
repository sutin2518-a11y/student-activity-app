-- CKW Activity Performance Diagnostics (READ ONLY). Does not create indexes or change rows.
select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in (
    'student_database', 'club_activities', 'uniform_activities',
    'sa42_uniform_attendance_sessions', 'sa39_club_attendance_sessions',
    'sa_club_order_registry_24b', 'sa_club_adviser_registry_24b',
    'sa_uniform_teacher_registry_24b', 'sa_teacher_directory_22b'
  )
order by tablename, indexname;

select relname as table_name, n_live_tup as estimated_live_rows,
       seq_scan, idx_scan, last_analyze
from pg_stat_user_tables
where schemaname='public'
  and relname in ('student_database','club_activities','uniform_activities',
                  'sa42_uniform_attendance_sessions','sa39_club_attendance_sessions')
order by relname;
