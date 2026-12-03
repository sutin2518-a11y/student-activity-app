-- v33.59.3a: scoped award permission fix only; no result writes.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
DECLARE actual text;
BEGIN
 SELECT prosrc INTO actual FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_cert_can_record(uuid)');
 IF actual IS NULL OR regexp_replace(actual,'[[:space:]]+','','g') NOT IN (regexp_replace($old$
 select auth.uid() is not null and exists (
   select 1 from public.sports_events e
   join public.sports_competitions c on c.id=e.competition_id
   join auth.users u on u.id=auth.uid()
   where e.id=p_event and c.slug='phayao-secondary-group-sports-2569'
     and u.email_confirmed_at is not null
     and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google')
     and (exists(select 1 from public.sports_certificate_officials o
       where o.event_id=e.id and o.competition_id=e.competition_id and o.is_active and o.email=lower(btrim(u.email)))
       or exists(select 1 from public.sports_event_referees o
       where o.event_id=e.id and o.competition_id=e.competition_id and o.is_active and o.email=lower(btrim(u.email))))
 );
$old$,'[[:space:]]+','','g'),regexp_replace($new$
 select auth.uid() is not null and exists (
   select 1 from public.sports_events e
   join public.sports_competitions c on c.id=e.competition_id
   join auth.users u on u.id=auth.uid()
   where e.id=p_event and c.slug='phayao-secondary-group-sports-2569'
     and (public.sports_stage3_admin(e.competition_id) OR (
     u.email_confirmed_at is not null
     and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google')
     and (exists(select 1 from public.sports_certificate_officials o
       where o.event_id=e.id and o.competition_id=e.competition_id and o.is_active and o.email=lower(btrim(u.email)))
       or exists(select 1 from public.sports_event_referees o
       where o.event_id=e.id and o.competition_id=e.competition_id and o.is_active and o.email=lower(btrim(u.email))))))
 );
$new$,'[[:space:]]+','','g')) THEN
  RAISE EXCEPTION 'STOP: deployed sports_cert_can_record differs from inspected migration 038; review before applying';
 END IF;
 IF to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL THEN RAISE EXCEPTION 'STOP: missing sports role helper'; END IF;
END $guard$;
create or replace function public.sports_cert_can_record(p_event uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists (
   select 1 from public.sports_events e
   join public.sports_competitions c on c.id=e.competition_id
   join auth.users u on u.id=auth.uid()
   where e.id=p_event and c.slug='phayao-secondary-group-sports-2569'
     and (public.sports_stage3_admin(e.competition_id) OR (
     u.email_confirmed_at is not null
     and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google')
     and (exists(select 1 from public.sports_certificate_officials o
       where o.event_id=e.id and o.competition_id=e.competition_id and o.is_active and o.email=lower(btrim(u.email)))
       or exists(select 1 from public.sports_event_referees o
       where o.event_id=e.id and o.competition_id=e.competition_id and o.is_active and o.email=lower(btrim(u.email))))))
 );
$$;
revoke all on function public.sports_cert_can_record(uuid) from public,anon;
grant execute on function public.sports_cert_can_record(uuid) to authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
