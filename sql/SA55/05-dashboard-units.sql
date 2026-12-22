-- SA55.3 | ROTC dashboard + cascading company/platoon/squad selectors
-- ADDITIVE: no data updates/deletes. Run after 01-install.sql and 04-import.sql.
-- Only the server service_role may execute these RPCs; /api/rotc verifies the signed-in user and company.

create or replace function public.sa_rotc_unit_options(p_year text,p_company text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'company', g.company, 'platoon', g.platoon, 'squad', g.squad, 'students', g.students
  ) order by g.company, g.platoon, g.squad),'[]'::jsonb)
  from (
    select s.company,s.platoon,s.squad,count(*)::integer as students
    from public.sa_rotc_students s
    where s.academic_year=p_year
      and (p_company='ทุกกองร้อย' or s.company=p_company)
      and s.company<>'' and s.platoon<>'' and s.squad<>''
    group by s.company,s.platoon,s.squad
  ) g;
$$;
revoke all on function public.sa_rotc_unit_options(text,text) from public,anon,authenticated;
grant execute on function public.sa_rotc_unit_options(text,text) to service_role;

-- A single aggregated DB call. Small JSON payload, independent of volunteer history length.
-- The scope is based on the students' current company (not a possibly stale volunteer.company).
create or replace function public.sa_rotc_dashboard_v2(
  p_year text, p_company text, p_threshold integer default 5
)
returns jsonb
language sql stable security definer set search_path = public as $$
with
  scope_students as materialized (
    select s.student_code,s.full_name,s.company,s.grade_level
    from public.sa_rotc_students s
    where s.academic_year=p_year
      and (p_company='ทุกกองร้อย' or s.company=p_company)
  ),
  all_volunteers as materialized (
    select v.student_code,v.activity_type,v.pre_status,v.post_status,
           coalesce(v.minutes_awarded,v.minutes_requested) as earned_minutes
    from public.sa_rotc_volunteers v
    join scope_students s on s.student_code=v.student_code
    where v.academic_year=p_year
  ),
  volunteer_by_student as (
    select v.student_code,
           count(*) filter (where v.pre_status='APPROVED' and v.post_status='PASSED')::integer as completed,
           coalesce(sum(v.earned_minutes) filter (where v.pre_status='APPROVED' and v.post_status='PASSED'),0)::bigint as minutes
    from all_volunteers v
    group by v.student_code
  ),
  scoped_progress as materialized (
    select s.student_code,s.full_name,s.company,s.grade_level,
           coalesce(v.completed,0)::integer as completed,
           coalesce(v.minutes,0)::bigint as minutes
    from scope_students s
    left join volunteer_by_student v on v.student_code=s.student_code
  ),
  all_attendance as materialized (
    select a.student_code,a.status
    from public.sa_rotc_attendance a
    join scope_students s on s.student_code=a.student_code
    where a.academic_year=p_year
  ),
  attendance_student as (
    select a.student_code,count(*)::integer as total,
           count(*) filter (where status='PRESENT')::integer as present
    from all_attendance a group by a.student_code
  ),
  company_rows as (
    select s.company,count(*)::integer as students,
           count(*) filter (where s.completed>=greatest(1,p_threshold))::integer as passed,
           count(*) filter (where s.completed<greatest(1,p_threshold))::integer as not_passed,
           round(sum(s.minutes)::numeric/60,1) as hours
    from scoped_progress s group by s.company
  ),
  grade_rows as (
    select s.grade_level,count(*)::integer as students,
           count(*) filter (where s.completed>=greatest(1,p_threshold))::integer as passed,
           round(sum(s.minutes)::numeric/60,1) as hours
    from scoped_progress s group by s.grade_level
  ),
  type_rows as (
    select v.activity_type,count(*)::integer as activities,
           round(coalesce(sum(v.earned_minutes),0)::numeric/60,1) as hours
    from all_volunteers v where v.pre_status='APPROVED' and v.post_status='PASSED'
    group by v.activity_type
  )
select jsonb_build_object(
  'students',(select count(*) from scope_students),
  'passedStudents',(select count(*) from scoped_progress where completed>=greatest(1,p_threshold)),
  'notPassedStudents',(select count(*) from scoped_progress where completed<greatest(1,p_threshold)),
  'passPercent',(select coalesce(round(100.0*count(*) filter(where completed>=greatest(1,p_threshold)) / nullif(count(*),0),1),0) from scoped_progress),
  'activities',(select count(*) from public.sa_rotc_activities x where x.academic_year=p_year and (p_company='ทุกกองร้อย' or x.company in ('ทุกกองร้อย',p_company))),
  'pending',(select count(*) from all_volunteers where pre_status='PENDING'),
  'pendingEvidence',(select count(*) from all_volunteers where pre_status='APPROVED' and post_status in ('NOT_SUBMITTED','REVIEW')),
  'volunteerRecords',(select count(*) from all_volunteers),
  'completed',(select count(*) from all_volunteers where pre_status='APPROVED' and post_status='PASSED'),
  'passedHours',(select coalesce(round(sum(earned_minutes)::numeric/60,1),0) from all_volunteers where pre_status='APPROVED' and post_status='PASSED'),
  'attendanceRecords',(select count(*) from all_attendance),
  'attendanceByStatus',(select jsonb_build_object(
     'PRESENT',count(*) filter(where status='PRESENT'),
     'ABSENT',count(*) filter(where status='ABSENT'),
     'LEAVE',count(*) filter(where status='LEAVE'),
     'SICK',count(*) filter(where status='SICK')) from all_attendance),
  'volunteerStatus',(select jsonb_build_object(
     'PENDING',count(*) filter(where pre_status='PENDING'),
     'APPROVED',count(*) filter(where pre_status='APPROVED'),
     'REJECTED',count(*) filter(where pre_status='REJECTED'),
     'PASSED',count(*) filter(where pre_status='APPROVED' and post_status='PASSED'),
     'REVIEW',count(*) filter(where pre_status='APPROVED' and post_status='REVIEW'),
     'FAILED',count(*) filter(where post_status='FAILED')) from all_volunteers),
  'byCompany',(select coalesce(jsonb_agg(jsonb_build_object(
     'company',company,'students',students,'passed',passed,'notPassed',not_passed,'hours',hours
    ) order by company),'[]'::jsonb) from company_rows),
  'byGrade',(select coalesce(jsonb_agg(jsonb_build_object(
     'grade',grade_level,'students',students,'passed',passed,'hours',hours
    ) order by grade_level),'[]'::jsonb) from grade_rows),
  'byType',(select coalesce(jsonb_agg(jsonb_build_object(
     'type',activity_type,'activities',activities,'hours',hours
    ) order by activity_type),'[]'::jsonb) from type_rows),
  'topVolunteers',(select coalesce(jsonb_agg(to_jsonb(t) order by t.hours desc),'[]'::jsonb)
     from (select student_code,full_name,company,completed,round(minutes::numeric/60,1) as hours
       from scoped_progress where minutes>0 order by minutes desc,student_code limit 5) t),
  'riskStudents',(select coalesce(jsonb_agg(to_jsonb(t) order by t.present_rate,t.total desc),'[]'::jsonb)
     from (select s.student_code,s.full_name,s.company,a.total,a.present,
         round(100.0*a.present/nullif(a.total,0),1) as present_rate
       from scoped_progress s join attendance_student a on a.student_code=s.student_code
       where a.total>0 order by present_rate asc,a.total desc,s.student_code limit 8) t)
);
$$;
revoke all on function public.sa_rotc_dashboard_v2(text,text,integer) from public,anon,authenticated;
grant execute on function public.sa_rotc_dashboard_v2(text,text,integer) to service_role;

-- Invalidate PostgREST schema cache so the new RPCs are immediately discoverable.
notify pgrst, 'reload schema';

-- Read-only smoke test after installation:
-- select public.sa_rotc_dashboard_v2('2569','ทุกกองร้อย',5)->>'students' as student_count;
-- select public.sa_rotc_unit_options('2569','ทุกกองร้อย');
