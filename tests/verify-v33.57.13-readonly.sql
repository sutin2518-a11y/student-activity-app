-- Optional read-only checks, run from SQL Editor as database administrator.
-- Counts are dynamic. No athlete information or email addresses are returned.
select e.event_code,e.sport_name,count(s.id) as valid_rounds,
       string_agg(distinct r.kind,', ' order by r.kind) filter(where s.id is not null) as kinds
from public.sports_events e
join public.sports_competitions c on c.id=e.competition_id
left join public.sports_ath_rounds r on r.event_id=e.id
left join public.sports_schedule_sessions s on s.id=r.session_id and s.event_id=e.id and s.competition_id=c.id
where c.slug='phayao-secondary-group-sports-2569'
  and (e.event_code like 'GS3-AT-%' or e.event_type='athletics' or r.event_id is not null)
group by e.id,e.event_code,e.sport_name
having count(s.id)=0 or count(distinct r.kind) filter(where s.id is not null)<>1
order by e.event_code;
