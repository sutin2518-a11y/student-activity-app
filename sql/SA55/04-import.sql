begin;
create or replace function public.sa552_import(yr text,actor text,doc jsonb)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if doc is not null then
  lock table public.sa_rotc_config,public.sa_rotc_students,public.sa_rotc_sessions,public.sa_rotc_activities,public.sa_rotc_instructors in share row exclusive mode;
 end if;
 if not exists(select 1 from public.sa_rotc_config where id=1 and academic_year=yr)
 or exists(select 1 from public.sa_rotc_students where academic_year=yr)
 or exists(select 1 from public.sa_rotc_sessions where academic_year=yr)
 or exists(select 1 from public.sa_rotc_activities where academic_year=yr) then return false; end if;
 if doc is null then return true; end if;
 if coalesce(jsonb_array_length(doc->'students'),0)=0 then return false; end if;
 insert into public.sa_rotc_instructors(email,name,company,is_active)
 select email,name,company,false from jsonb_to_recordset(doc->'staff') t(email text,name text,company text)
 on conflict(email) do nothing;
 insert into public.sa_rotc_students(academic_year,student_code,email,full_name,grade_level,classroom,class_no,company,platoon,squad)
 select yr,id,id||'@chiangkham.ac.th',name,grade,room,num,company,pl,sq from jsonb_to_recordset(doc->'students')
 t(id text,name text,grade text,room text,num text,company text,pl text,sq text);
 insert into public.sa_rotc_sessions(academic_year,session_date,company,platoon,squad,recorder_email)
 select distinct yr,day,company,pl,sq,actor from jsonb_to_recordset(doc->'marks') t(day date,company text,pl text,sq text);
 insert into public.sa_rotc_attendance(session_id,academic_year,student_code,status)
 select s.id,yr,m.id,m.status from jsonb_to_recordset(doc->'marks') m(id text,day date,company text,pl text,sq text,status text)
 join public.sa_rotc_sessions s on s.academic_year=yr and s.session_date=m.day and s.company=m.company and s.platoon=m.pl and s.squad=m.sq;
 if (select count(*) from public.sa_rotc_attendance where academic_year=yr)<>jsonb_array_length(doc->'marks') then raise exception 'marks mismatch'; end if;
 insert into public.sa_rotc_activities(academic_year,title,activity_type,activity_date,start_time,end_time,minutes,location,capacity,status,created_by)
 select yr,title,kind,day,"start","end",minutes,place,cap,'CLOSED',actor from jsonb_to_recordset(doc->'events')
 t(title text,kind text,day date,"start" time,"end" time,minutes int,place text,cap int);
 insert into public.sa_rotc_volunteers(academic_year,student_code,company,activity_id,activity_name,activity_type,location,activity_date,minutes_requested,pre_status,post_status,minutes_awarded,legacy_evidence_urls)
 select yr,v.id,s.company,a.id,v.title,v.kind,v.place,v.day,v.minutes,v.pre,v.post,v.actual,v.urls
 from jsonb_to_recordset(doc->'volunteers') v(id text,event text,title text,kind text,place text,day date,minutes int,pre text,post text,actual int,urls text[])
 join public.sa_rotc_students s on s.academic_year=yr and s.student_code=v.id
 left join public.sa_rotc_activities a on v.event is not null and a.academic_year=yr and a.title=v.title and a.activity_date=v.day;
 if (select count(*) from public.sa_rotc_volunteers where academic_year=yr)<>jsonb_array_length(doc->'volunteers') then raise exception 'volunteers mismatch'; end if;
 return true;
end $$;
revoke all on function public.sa552_import(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.sa552_import(text,text,jsonb) to service_role;
commit;
