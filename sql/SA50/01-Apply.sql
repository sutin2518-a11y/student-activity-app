-- SA50. Install once on a test project first. These are new read-only functions.
-- No replacement of existing functions, table changes, policy changes or row writes.
begin;
set local lock_timeout = '4s';
create function public.sa50_trim_v1(v text) returns text
language sql immutable security invoker set search_path='' as $$
 select btrim(coalesce(v,''), U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
$$;
create function public.sa50_grade_v1(v text) returns text
language sql immutable security invoker set search_path='' as $$
 select public.sa50_trim_v1(regexp_replace(public.sa50_trim_v1(v),'^ม[.]?',''))
$$;

-- One snapshot per request, never a stored permission.
create function public.sa50_teacher_config_v1(p_actor uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'profile',(select jsonb_build_object('role',role,'full_name',full_name) from public.profiles where id=p_actor),
 'settings',coalesce((select jsonb_agg(jsonb_build_object('academic_year',academic_year)) from public.system_settings),'[]'),
 'central',(select jsonb_build_object('academic_year',academic_year,'revision',revision)
            from public.sa_central_academic_year_config where id=1))
$$;
-- Keep duplicate emails, duplicate teacher IDs and duplicate source titles visible
-- to the same fail-closed checks in clubActor / clubScopes.
create function public.sa50_teacher_scope_v1(p_year text,p_email text,p_kind text)
returns jsonb language sql stable security invoker set search_path='' as $$
with ids as (
 select teacher_id from public.sa_teacher_directory_22b
 where lower(public.sa50_trim_v1(directory_email::text))=p_email
), directory as (
 select teacher_id,directory_email from public.sa_teacher_directory_22b
 where teacher_id in (select teacher_id from ids)
    or lower(public.sa50_trim_v1(directory_email::text))=p_email
), teachers as (
 select id,full_name from public.teachers where id::text in (select teacher_id::text from ids)
), advisers as (
 select academic_year,order_no,adviser_no,candidate_master_teacher_id,review_status,approved,is_active
 from public.sa_club_adviser_registry_24b where p_kind='club' and academic_year::text=p_year
 and candidate_master_teacher_id::text in (select teacher_id::text from ids)
), clubs as (
 select academic_year,order_no,title,transcription_reviewed,is_active
 from public.sa_club_order_registry_24b where academic_year::text=p_year
 and order_no::text in (select order_no::text from advisers)
), mappings as (
 select academic_year,source_title,suggested_order_no,suggestion_type,approved
 from public.sa_club_group_review_24b where p_kind='club' and academic_year::text=p_year
), relevant as (
 select * from mappings where source_title in
 (select source_title from mappings where suggested_order_no::text in (select order_no::text from clubs))
), assignments as (
 select academic_year,master_teacher_id,source_key,source_name,activity_name,grade,assignment_role,level_1,level_2,level_3,is_active
 from public.sa_uniform_teacher_registry_24b where p_kind='uniform' and academic_year::text=p_year and is_active
 and master_teacher_id::text in (select teacher_id::text from ids)
)
select jsonb_build_object(
 'directory',coalesce((select jsonb_agg(d) from directory d),'[]'),
 'teachers',coalesce((select jsonb_agg(t) from teachers t),'[]'),
 'clubs',coalesce((select jsonb_agg(c order by c.order_no) from clubs c),'[]'),
 'advisers',coalesce((select jsonb_agg(a) from advisers a),'[]'),
 'groups',coalesce((select jsonb_agg(m order by m.source_title) from relevant m),'[]'),
 'assignments',coalesce((select jsonb_agg(u order by u.source_key) from assignments u),'[]'))
$$;
create function public.sa50_uniform_groups_v1(p_year text)
returns jsonb language sql stable security invoker set search_path='' as $$
 with g as (
   select activity_name::text,grade_level::text as grade from public.uniform_activities where academic_year::text=p_year
   union select activity_name::text,grade::text from public.sa_uniform_teacher_registry_24b where academic_year::text=p_year
 ) select jsonb_build_object('groups',coalesce(jsonb_agg(g),'[]')) from g
$$;

-- Read all conflicting rows for each member, including other clubs/activities.
-- Null/empty codes stay in the candidate roster for unmatched counting.
create function public.sa50_roster_v1(p_year text,p_kind text,p_name text,p_grade text)
returns jsonb language sql stable security invoker set search_path='' as $$
with club as (
 select id,academic_year,student_id,grade_level,classroom,club_name
 from public.club_activities where p_kind='club' and academic_year::text=p_year
), uniform as (
 select id,student_id_card,grade_level,classroom,no,activity_name,level_1,level_2,level_3
 from public.uniform_activities where p_kind='uniform' and academic_year::text=p_year
), chosen as (
 select * from uniform where activity_name=p_name and public.sa50_grade_v1(grade_level::text)=p_grade
), codes as (
 select public.sa50_trim_v1(student_id::text) as code from club where public.sa50_trim_v1(club_name::text)=p_name
 union select public.sa50_trim_v1(student_id_card::text) from chosen
), members as (
 select * from club where public.sa50_trim_v1(student_id::text) in (select code from codes)
), scopes as (
 select * from uniform where public.sa50_trim_v1(student_id_card::text) in (select code from codes where code<>'')
), master as (
 select id,student_id_card,full_name,grade_level,classroom,no,is_active from public.student_database
 where is_active and student_id_card::text in (select code from codes where code<>'')
)
select jsonb_build_object(
 'master',coalesce((select jsonb_agg(m order by m.id) from master m),'[]'),
 'roster',coalesce(case when p_kind='club' then (select jsonb_agg(c order by c.id) from members c)
 else (select jsonb_agg(u order by u.id) from chosen u) end,'[]'),
 'scopes',coalesce((select jsonb_agg(s order by s.id) from scopes s),'[]'))
$$;
-- Same-day marks are sent separately. An edit of an earlier day is reflected on the next read.
create function public.sa50_uniform_summary_v1(p_year text,p_name text,p_grade text,p_day date)
returns jsonb language sql stable security invoker set search_path='' as $$
with sessions as (
 select marks,attendance_date,revision,updated_at from public.sa42_uniform_attendance_sessions
 where academic_year=p_year and activity_name=p_name and grade=p_grade and attendance_date<=p_day
), past as (
 select e.key, count(*) filter(where e.value='มา') as present,
 bool_and(e.value is not null and e.value in ('มา','ลา','ป่วย','ขาด')) as valid
 from sessions s cross join lateral jsonb_each_text(s.marks) e
 where s.attendance_date<p_day group by e.key
), today as (select * from sessions where attendance_date=p_day)
select jsonb_build_object(
 'valid',not exists(select 1 from past where not valid),
 'past',coalesce((select jsonb_object_agg(key,present) from past),'{}'),
 'marks',coalesce((select marks from today),'{}'),
 'revision',coalesce((select revision from today),0),
 'updatedAt',(select updated_at from today),
 'sessionCount',(select count(*) from sessions))
$$;

-- Same categories and global counts as reconcileStudents. Scope details, including
-- conflicts, only travel to the server for the 50 selected rows. No mark history returned.
create function public.sa50_uniform_page_v1(p_year text,p_status text,p_grade text,p_room text,p_terms text[],p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
with master as (
 select id::text as id,student_id_card::text as raw_card,
 public.sa50_trim_v1(student_id_card::text) card,public.sa50_trim_v1(full_name::text) as name,
 public.sa50_grade_v1(grade_level::text) grade,public.sa50_trim_v1(classroom::text) room,
 public.sa50_trim_v1(no::text) as no,
 count(*) over(partition by public.sa50_trim_v1(student_id_card::text)) as copies
 from public.student_database where is_active
), roster as (
 select id,public.sa50_trim_v1(student_id_card::text) card,student_id_card::text raw_card,
 activity_name::text activity,grade_level::text grade,classroom::text room,
 level_1::text l1,level_2::text l2,level_3::text l3,
 (coalesce(to_jsonb(attendance),'null'::jsonb) not in ('{}'::jsonb,'[]'::jsonb,'null'::jsonb)
   or coalesce(total_present::text,'0') !~ '^[+-]?0+([.]0+)?$'
   or public.sa50_trim_v1(evaluation_result::text)<>'') as legacy
 from public.uniform_activities where academic_year::text=p_year
), grouped as (
 select card,count(*) as n,min(raw_card) raw_card,min(activity) activity,min(grade) grade,min(room) room,
 min(l1) l1,min(l2) l2,min(l3) l3,bool_or(legacy) as legacy from roster group by card
), matched as (
 select m.id,m.card,m.name,m.grade,m.room,m.no,coalesce(g.n,0) as n,coalesce(g.legacy,false) as legacy,
 g.activity,g.l1,g.l2,g.l3,
 case when m.card='' or m.copies<>1 or m.room='' then 'MISMATCH'
      when g.n is null then 'MISSING'
      when g.n<>1 then 'MULTIPLE'
      when public.sa50_grade_v1(g.grade)<>m.grade or public.sa50_trim_v1(g.room)<>m.room
       or g.activity is null or g.activity not in ('ลูกเสือ','เนตรนารี','ยุวกาชาด','ผู้บำเพ็ญประโยชน์')
       or g.raw_card is distinct from m.raw_card then 'MISMATCH'
      else 'READY' end as status
 from master m left join grouped g on g.card=m.card where m.grade in ('1','2','3')
), filtered as (
 select * from matched m where (p_status='all' or m.status=p_status)
 and (p_grade='' or m.grade=p_grade) and (p_room='' or m.room=p_room)
 and not exists (select from unnest(p_terms) as t(term)
   where strpos(lower(normalize(m.name||' '||m.card||' #'||m.id||' ม.'||m.grade||'/'||m.room,NFC)),t.term)=0)
), page as (
 select *,row_number() over(order by grade,case when room~'^[0-9]+$' then room::numeric end,
 case when no~'^[0-9]+$' then no::numeric end,id) as pos from filtered
 order by pos offset greatest(p_offset,0) limit 50
), details as (
 select card,jsonb_agg(jsonb_build_object('id',id::text,'activity',activity,'grade',grade,'room',room,
   'l1',l1,'l2',l2,'l3',l3) order by id) as scopes
 from roster where card in (select card from page) group by card
), units as (
 select distinct activity,grade,l1,l2,l3 from matched where status='READY'
)
select jsonb_build_object(
 'students',coalesce((select jsonb_agg(jsonb_build_object(
 'id',p.id,'name',p.name,'card',p.card,'grade',p.grade,'room',p.room,'no',p.no,'status',p.status,
 'count',p.n,'legacyResult',p.legacy,'scopes',coalesce(d.scopes,'[]'),
 'current',case when p.n=1 then d.scopes->0 end) order by p.pos)
 from page p left join details d using(card)),'[]'),
 'active',(select count(*) from matched),'total',(select count(*) from filtered),
 'counts',(select jsonb_build_object('READY',count(*) filter(where status='READY'),
 'MISSING',count(*) filter(where status='MISSING'),'MULTIPLE',count(*) filter(where status='MULTIPLE'),
 'MISMATCH',count(*) filter(where status='MISMATCH')) from matched),
 'units',coalesce((select jsonb_agg(u) from units u),'[]'),
 'orphanRows',(select count(*) from roster r where not exists(select from master m where m.card=r.card)))
$$;

-- No public or browser roles may invoke the helpers. Never store the server key in the browser.
-- Access control and checks
revoke all on function public.sa50_trim_v1(text) from public,anon,authenticated;
grant execute on function public.sa50_trim_v1(text) to service_role;
revoke all on function public.sa50_grade_v1(text) from public,anon,authenticated;
grant execute on function public.sa50_grade_v1(text) to service_role;
revoke all on function public.sa50_teacher_config_v1(uuid) from public,anon,authenticated;
grant execute on function public.sa50_teacher_config_v1(uuid) to service_role;
revoke all on function public.sa50_teacher_scope_v1(text,text,text) from public,anon,authenticated;
grant execute on function public.sa50_teacher_scope_v1(text,text,text) to service_role;
revoke all on function public.sa50_uniform_groups_v1(text) from public,anon,authenticated;
grant execute on function public.sa50_uniform_groups_v1(text) to service_role;
revoke all on function public.sa50_roster_v1(text,text,text,text) from public,anon,authenticated;
grant execute on function public.sa50_roster_v1(text,text,text,text) to service_role;
revoke all on function public.sa50_uniform_summary_v1(text,text,text,date) from public,anon,authenticated;
grant execute on function public.sa50_uniform_summary_v1(text,text,text,date) to service_role;
revoke all on function public.sa50_uniform_page_v1(text,text,text,text,text[],integer) from public,anon,authenticated;
grant execute on function public.sa50_uniform_page_v1(text,text,text,text,text[],integer) to service_role;
do $$ begin
if has_function_privilege('anon','public.sa50_trim_v1(text)','execute') or has_function_privilege('authenticated','public.sa50_trim_v1(text)','execute')
 or not has_function_privilege('service_role','public.sa50_trim_v1(text)','execute') then raise exception 'Unexpected SA50 grants'; end if;
if has_function_privilege('anon','public.sa50_grade_v1(text)','execute') or has_function_privilege('authenticated','public.sa50_grade_v1(text)','execute')
 or not has_function_privilege('service_role','public.sa50_grade_v1(text)','execute') then raise exception 'Unexpected SA50 grants'; end if;
if has_function_privilege('anon','public.sa50_teacher_config_v1(uuid)','execute') or has_function_privilege('authenticated','public.sa50_teacher_config_v1(uuid)','execute')
 or not has_function_privilege('service_role','public.sa50_teacher_config_v1(uuid)','execute') then raise exception 'Unexpected SA50 grants'; end if;
if has_function_privilege('anon','public.sa50_teacher_scope_v1(text,text,text)','execute') or has_function_privilege('authenticated','public.sa50_teacher_scope_v1(text,text,text)','execute')
 or not has_function_privilege('service_role','public.sa50_teacher_scope_v1(text,text,text)','execute') then raise exception 'Unexpected SA50 grants'; end if;
if has_function_privilege('anon','public.sa50_uniform_groups_v1(text)','execute') or has_function_privilege('authenticated','public.sa50_uniform_groups_v1(text)','execute')
 or not has_function_privilege('service_role','public.sa50_uniform_groups_v1(text)','execute') then raise exception 'Unexpected SA50 grants'; end if;
if has_function_privilege('anon','public.sa50_roster_v1(text,text,text,text)','execute') or has_function_privilege('authenticated','public.sa50_roster_v1(text,text,text,text)','execute')
 or not has_function_privilege('service_role','public.sa50_roster_v1(text,text,text,text)','execute') then raise exception 'Unexpected SA50 grants'; end if;
if has_function_privilege('anon','public.sa50_uniform_summary_v1(text,text,text,date)','execute') or has_function_privilege('authenticated','public.sa50_uniform_summary_v1(text,text,text,date)','execute')
 or not has_function_privilege('service_role','public.sa50_uniform_summary_v1(text,text,text,date)','execute') then raise exception 'Unexpected SA50 grants'; end if;
if has_function_privilege('anon','public.sa50_uniform_page_v1(text,text,text,text,text[],integer)','execute') or has_function_privilege('authenticated','public.sa50_uniform_page_v1(text,text,text,text,text[],integer)','execute')
 or not has_function_privilege('service_role','public.sa50_uniform_page_v1(text,text,text,text,text[],integer)','execute') then raise exception 'Unexpected SA50 grants'; end if;
end $$;
commit;
