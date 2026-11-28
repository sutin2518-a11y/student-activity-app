-- 065: read-only self-access check for the athletics staff navigation.
-- Does not change existing duties, assignments, registration or results.
begin;
create or replace function public.sports_ath_menu_my_access_v1()
returns boolean
language sql stable security definer set search_path=''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.sports_events e
    join public.sports_competitions c on c.id=e.competition_id
    where c.slug='phayao-secondary-group-sports-2569'
      and e.event_code like 'GS3-AT-%'
      and public.sports_ath_access(e.id,'read')
  );
$$;
revoke all on function public.sports_ath_menu_my_access_v1() from public, anon, authenticated;
grant execute on function public.sports_ath_menu_my_access_v1() to authenticated;
notify pgrst, 'reload schema';
commit;
select case when has_function_privilege('authenticated','public.sports_ath_menu_my_access_v1()','EXECUTE')
  and not has_function_privilege('anon','public.sports_ath_menu_my_access_v1()','EXECUTE')
  then 'READY' else 'CHECK' end as athletics_menu_access;
