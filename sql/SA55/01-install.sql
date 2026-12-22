-- SA55 | นักศึกษาวิชาทหาร (นศท.) | ADDITIVE / ไม่แก้ข้อมูลระบบกิจกรรมเดิม
-- RUN ONCE in Supabase SQL Editor, after taking a backup.
-- All tables have RLS enabled; NO anon/authenticated data access. API verifies JWT + scope then uses server secret.

create extension if not exists pgcrypto;

create table if not exists public.sa_rotc_config (
  id integer primary key default 1 check (id=1),
  academic_year text not null check (academic_year ~ '^25[0-9]{2}$'),
  pass_activities integer not null default 5 check (pass_activities between 1 and 99),
  updated_at timestamptz not null default now()
);
insert into public.sa_rotc_config (id, academic_year, pass_activities)
values (1, (extract(year from (now() at time zone 'Asia/Bangkok'))::int + 543 -
            case when extract(month from (now() at time zone 'Asia/Bangkok'))::int < 5 then 1 else 0 end)::text, 5)
on conflict (id) do nothing;

create table if not exists public.sa_rotc_instructors (
  email text primary key,
  name text not null,
  company text not null default 'ทุกกองร้อย',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint sa_rotc_instructors_email_lower check(email=lower(email))
);

create table if not exists public.sa_rotc_students (
  academic_year text not null,
  student_code text not null check (student_code ~ '^[0-9]{5}$'),
  email text,
  full_name text not null,
  grade_level text not null default '',
  classroom text not null default '',
  class_no text not null default '',
  company text not null default '',
  platoon text not null default '',
  squad text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(academic_year,student_code),
  constraint sa_rotc_student_email_domain check (email is null or email like '%@chiangkham.ac.th')
);
create index if not exists sa_rotc_students_group_idx
  on public.sa_rotc_students(academic_year,company,platoon,squad,student_code);

create table if not exists public.sa_rotc_sessions (
  id uuid primary key default gen_random_uuid(),
  academic_year text not null,
  session_date date not null,
  company text not null,
  platoon text not null,
  squad text not null,
  recorder_email text not null,
  updated_at timestamptz not null default now(),
  unique(academic_year,session_date,company,platoon,squad)
);
create table if not exists public.sa_rotc_attendance (
  session_id uuid not null references public.sa_rotc_sessions(id) on delete cascade,
  academic_year text not null,
  student_code text not null,
  status text not null check(status in ('PRESENT','ABSENT','LEAVE','SICK')),
  updated_at timestamptz not null default now(),
  primary key(session_id,student_code),
  foreign key(academic_year,student_code) references public.sa_rotc_students(academic_year,student_code) on delete restrict
);
create index if not exists sa_rotc_attendance_student_idx on public.sa_rotc_attendance(academic_year,student_code);

create table if not exists public.sa_rotc_activities (
  id uuid primary key default gen_random_uuid(),
  academic_year text not null,
  title text not null,
  activity_type text not null check(activity_type in ('INTERNAL','EXTERNAL')),
  activity_date date not null,
  start_time time,
  end_time time,
  minutes integer not null check(minutes>0 and minutes<=6000),
  location text not null default '',
  capacity integer not null check(capacity>0),
  company text not null default 'ทุกกองร้อย',
  status text not null default 'OPEN' check(status in ('OPEN','CLOSED')),
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sa_rotc_activity_year_idx on public.sa_rotc_activities(academic_year,status,created_at desc);

create table if not exists public.sa_rotc_volunteers (
  id uuid primary key default gen_random_uuid(),
  academic_year text not null,
  student_code text not null,
  company text not null,
  activity_id uuid references public.sa_rotc_activities(id) on delete restrict,
  activity_name text not null,
  activity_type text not null check(activity_type in ('INTERNAL','EXTERNAL')),
  location text not null default '',
  activity_date date not null,
  minutes_requested integer not null check(minutes_requested>0 and minutes_requested<=6000),
  pre_status text not null default 'PENDING' check(pre_status in ('PENDING','APPROVED','REJECTED')),
  post_status text not null default 'NOT_SUBMITTED' check(post_status in ('NOT_SUBMITTED','REVIEW','PASSED','FAILED')),
  minutes_awarded integer check(minutes_awarded is null or (minutes_awarded>=0 and minutes_awarded<=6000)),
  approver_email text,
  evaluator_email text,
  evidence_paths text[] not null default '{}',
  legacy_evidence_urls text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(academic_year,student_code) references public.sa_rotc_students(academic_year,student_code) on delete restrict
);
create unique index if not exists sa_rotc_volunteer_signup_once_idx
  on public.sa_rotc_volunteers(student_code,activity_id) where activity_id is not null;
create index if not exists sa_rotc_volunteer_teacher_idx
  on public.sa_rotc_volunteers(academic_year,company,created_at desc);
create index if not exists sa_rotc_volunteer_student_idx
  on public.sa_rotc_volunteers(academic_year,student_code,created_at desc);

-- Summary calculations stay in Postgres; no need to transfer all registrations to the browser.
create or replace function public.sa_rotc_activity_counts(p_year text)
returns table(activity_id uuid, registered bigint) language sql stable security definer set search_path=public as $$
  select v.activity_id, count(*)::bigint from public.sa_rotc_volunteers v
  where v.academic_year=p_year and v.activity_id is not null and v.pre_status <> 'REJECTED'
  group by v.activity_id;
$$;
revoke all on function public.sa_rotc_activity_counts(text) from public,anon,authenticated;
grant execute on function public.sa_rotc_activity_counts(text) to service_role;

create or replace function public.sa_rotc_dashboard(p_year text,p_company text)
returns jsonb language sql stable security definer set search_path=public as $$
 select jsonb_build_object(
  'students',(select count(*) from public.sa_rotc_students s where s.academic_year=p_year and (p_company='ทุกกองร้อย' or s.company=p_company)),
  'pending',(select count(*) from public.sa_rotc_volunteers v where v.academic_year=p_year and v.pre_status='PENDING' and (p_company='ทุกกองร้อย' or v.company=p_company)),
  'activities',(select count(*) from public.sa_rotc_activities a where a.academic_year=p_year and (p_company='ทุกกองร้อย' or a.company in ('ทุกกองร้อย',p_company))),
  'completed',(select count(*) from public.sa_rotc_volunteers v where v.academic_year=p_year and v.pre_status='APPROVED' and v.post_status='PASSED' and (p_company='ทุกกองร้อย' or v.company=p_company)),
  'passedHours',(select coalesce(round(sum(coalesce(v.minutes_awarded,v.minutes_requested))::numeric / 60,1),0) from public.sa_rotc_volunteers v where v.academic_year=p_year and v.pre_status='APPROVED' and v.post_status='PASSED' and (p_company='ทุกกองร้อย' or v.company=p_company))
 );
$$;
revoke all on function public.sa_rotc_dashboard(text,text) from public,anon,authenticated;
grant execute on function public.sa_rotc_dashboard(text,text) to service_role;

-- Exact student totals, independent of the 300 most recent rows shown in the booklet.
create or replace function public.sa_rotc_student_summary(p_year text,p_code text)
returns jsonb language sql stable security definer set search_path=public as $$
 select jsonb_build_object(
   'attendance',(select jsonb_build_object(
       'PRESENT',count(*) filter(where a.status='PRESENT'),
       'ABSENT',count(*) filter(where a.status='ABSENT'),
       'LEAVE',count(*) filter(where a.status='LEAVE'),
       'SICK',count(*) filter(where a.status='SICK'))
      from public.sa_rotc_attendance a where a.academic_year=p_year and a.student_code=p_code),
   'completed',(select count(*) from public.sa_rotc_volunteers v where v.academic_year=p_year and v.student_code=p_code and v.pre_status='APPROVED' and v.post_status='PASSED'),
   'awardedMinutes',(select coalesce(sum(coalesce(v.minutes_awarded,v.minutes_requested)),0) from public.sa_rotc_volunteers v where v.academic_year=p_year and v.student_code=p_code and v.pre_status='APPROVED' and v.post_status='PASSED')
 );
$$;
revoke all on function public.sa_rotc_student_summary(text,text) from public,anon,authenticated;
grant execute on function public.sa_rotc_student_summary(text,text) to service_role;

-- Efficient assessment for a page of students without reading all rows into Next.js.
create or replace function public.sa_rotc_page_evaluations(p_year text,p_codes text[])
returns table(student_code text,completed bigint,minutes bigint)
language sql stable security definer set search_path=public as $$
 select v.student_code,count(*)::bigint,coalesce(sum(coalesce(v.minutes_awarded,v.minutes_requested)),0)::bigint
 from public.sa_rotc_volunteers v
 where v.academic_year=p_year and v.student_code=any(p_codes)
   and v.pre_status='APPROVED' and v.post_status='PASSED'
 group by v.student_code;
$$;
revoke all on function public.sa_rotc_page_evaluations(text,text[]) from public,anon,authenticated;
grant execute on function public.sa_rotc_page_evaluations(text,text[]) to service_role;

-- Atomic signup: locks the activity row so two simultaneous signups cannot exceed capacity.
create or replace function public.sa_rotc_signup(p_year text, p_code text, p_activity uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_activity public.sa_rotc_activities%rowtype;
        v_student public.sa_rotc_students%rowtype;
        v_count bigint; v_id uuid;
begin
 select * into v_activity from public.sa_rotc_activities
 where id=p_activity and academic_year=p_year for update;
 if not found or v_activity.status <> 'OPEN' then raise exception 'กิจกรรมไม่ได้เปิดรับสมัคร'; end if;
 select * into v_student from public.sa_rotc_students
 where academic_year=p_year and student_code=p_code;
 if not found then raise exception 'ไม่พบรหัสนักศึกษาวิชาทหาร'; end if;
 if v_activity.company <> 'ทุกกองร้อย' and v_activity.company <> v_student.company then
   raise exception 'กิจกรรมไม่ได้เปิดรับสมัครสำหรับกองร้อยนี้'; end if;
 select count(*) into v_count from public.sa_rotc_volunteers where activity_id=p_activity and pre_status <> 'REJECTED';
 if v_count >= v_activity.capacity then raise exception 'กิจกรรมเต็มจำนวนแล้ว'; end if;
 insert into public.sa_rotc_volunteers(academic_year,student_code,company,activity_id,activity_name,activity_type,location,activity_date,minutes_requested)
 values (p_year,p_code,v_student.company,v_activity.id,v_activity.title,v_activity.activity_type,v_activity.location,v_activity.activity_date,v_activity.minutes)
 returning id into v_id;
 return v_id;
exception when unique_violation then raise exception 'ลงทะเบียนกิจกรรมนี้แล้ว';
end $$;
revoke all on function public.sa_rotc_signup(text,text,uuid) from public,anon,authenticated;
grant execute on function public.sa_rotc_signup(text,text,uuid) to service_role;

-- Atomic attendance save; rejects foreign roster entries and invalid statuses.
create or replace function public.sa_rotc_save_attendance(
 p_year text,p_day date,p_company text,p_platoon text,p_squad text,p_recorder text,p_marks jsonb)
returns integer language plpgsql security definer set search_path=public as $$
declare v_session uuid; v_mark jsonb; v_code text; v_status text; v_count integer:=0;
begin
 if jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks)>500 then raise exception 'รายชื่อไม่ถูกต้อง'; end if;
 insert into public.sa_rotc_sessions(academic_year,session_date,company,platoon,squad,recorder_email)
 values(p_year,p_day,p_company,p_platoon,p_squad,p_recorder)
 on conflict(academic_year,session_date,company,platoon,squad)
 do update set updated_at=now(),recorder_email=excluded.recorder_email
 returning id into v_session;
 for v_mark in select value from jsonb_array_elements(p_marks) loop
   v_code:=v_mark->>'code'; v_status:=v_mark->>'status';
   if v_status not in ('PRESENT','ABSENT','LEAVE','SICK') or not exists (
    select 1 from public.sa_rotc_students where academic_year=p_year and student_code=v_code
     and company=p_company and platoon=p_platoon and squad=p_squad
   ) then raise exception 'พบรายชื่อหรือสถานะที่ไม่ตรงกับกองร้อย/หมวด/หมู่'; end if;
   insert into public.sa_rotc_attendance(session_id,academic_year,student_code,status)
   values(v_session,p_year,v_code,v_status)
   on conflict(session_id,student_code) do update set status=excluded.status,updated_at=now();
   v_count:=v_count+1;
 end loop;
 return v_count;
end $$;
revoke all on function public.sa_rotc_save_attendance(text,date,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.sa_rotc_save_attendance(text,date,text,text,text,text,jsonb) to service_role;

create or replace function public.sa_rotc_append_evidence(p_id uuid,p_path text)
returns integer language plpgsql security definer set search_path=public as $$
declare v_size integer;
begin
 update public.sa_rotc_volunteers
 set evidence_paths=array_append(evidence_paths,p_path),post_status='REVIEW',updated_at=now()
 where id=p_id and pre_status='APPROVED' and post_status in ('NOT_SUBMITTED','REVIEW') and cardinality(evidence_paths)<15
 returning cardinality(evidence_paths) into v_size;
 if not found then raise exception 'ไม่พบกิจกรรมหรือแนบหลักฐานเกินจำนวน'; end if;
 return v_size;
end $$;
revoke all on function public.sa_rotc_append_evidence(uuid,text) from public,anon,authenticated;
grant execute on function public.sa_rotc_append_evidence(uuid,text) to service_role;

-- No API access to tables from the browser: server uses trusted service_role after checking identity.
alter table public.sa_rotc_config enable row level security;
alter table public.sa_rotc_instructors enable row level security;
alter table public.sa_rotc_students enable row level security;
alter table public.sa_rotc_sessions enable row level security;
alter table public.sa_rotc_attendance enable row level security;
alter table public.sa_rotc_activities enable row level security;
alter table public.sa_rotc_volunteers enable row level security;
revoke all on public.sa_rotc_config,public.sa_rotc_instructors,public.sa_rotc_students,
 public.sa_rotc_sessions,public.sa_rotc_attendance,public.sa_rotc_activities,public.sa_rotc_volunteers from anon, authenticated;

grant all on public.sa_rotc_config,public.sa_rotc_instructors,public.sa_rotc_students,
 public.sa_rotc_sessions,public.sa_rotc_attendance,public.sa_rotc_activities,public.sa_rotc_volunteers to service_role;

-- Evidence stored privately; application creates time-limited URLs for the owner or responsible teacher.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('sa-rotc-evidence','sa-rotc-evidence',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
