begin;
create or replace function public.sports_registered_schools_v1(p_event uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'school_id', x.school_id, 'school_name', x.school_name,
    'athlete_count', x.athlete_count
  ) order by x.school_name, x.school_id), '[]'::jsonb)
  from (
    select sc.id as school_id, sc.name as school_name, count(*) as athlete_count
    from public.sports_events ev
    join public.sports_competitions co on co.id=ev.competition_id
    join public.sports_entries en on en.event_id=ev.id and en.competition_id=co.id
    join public.sports_schools sc on sc.id=en.school_id
    join public.sports_athletes a on a.entry_id=en.id
    where ev.id=p_event
      and co.slug='phayao-secondary-group-sports-2569'
      and ev.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|ES|BX|AT)-'
      and ev.status <> 'draft'
      and en.status in ('approved','submitted')
      and nullif(btrim(a.full_name),'') is not null
    group by sc.id, sc.name
  ) x;
$$;
revoke all on function public.sports_registered_schools_v1(uuid) from public, anon, authenticated;
grant execute on function public.sports_registered_schools_v1(uuid) to anon, authenticated;
do $$
declare eid uuid; payload jsonb; expected bigint; actual bigint;
begin
  if public.sports_registered_schools_v1(null::uuid) <> '[]'::jsonb then
    raise exception 'NULL event must not return schools';
  end if;
  select ev.id into eid from public.sports_events ev
    join public.sports_competitions co on co.id=ev.competition_id
    where co.slug='phayao-secondary-group-sports-2569' and ev.status<>'draft'
      and ev.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|ES|BX|AT)-'
    order by ev.id limit 1;
  if eid is null then raise exception 'No published event found'; end if;
  payload := public.sports_registered_schools_v1(eid);
  select count(distinct en.school_id) into expected from public.sports_entries en
    join public.sports_events ev on ev.id=en.event_id and ev.competition_id=en.competition_id
    join public.sports_schools sc on sc.id=en.school_id
    join public.sports_athletes a on a.entry_id=en.id
    where en.event_id=eid and en.status in ('approved','submitted') and nullif(btrim(a.full_name),'') is not null;
  actual := jsonb_array_length(payload);
  if actual<>expected then raise exception 'School count mismatch'; end if;
  if exists(select 1 from jsonb_array_elements(payload) as r(v)
    where (r.v->>'athlete_count')::bigint<1 or (r.v - 'school_id' - 'school_name' - 'athlete_count') <> '{}'::jsonb)
    then raise exception 'Invalid aggregate fields'; end if;
end $$;
commit;
notify pgrst, 'reload schema';
select 'READY_REGISTERED_SCHOOLS_594L96' as status;
