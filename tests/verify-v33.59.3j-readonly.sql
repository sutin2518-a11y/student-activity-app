-- Read-only: no allocation, no names, no tokens, no document writes.
select f.signature,to_regprocedure(f.signature) is not null as installed,
       has_function_privilege('authenticated',to_regprocedure(f.signature),'execute') as authenticated_execute,
       not has_function_privilege('anon',to_regprocedure(f.signature),'execute') as anon_blocked
from (values ('public.sports_cert_add_number_range(integer,integer,integer,text)'),
 ('public.sports_cert_save_template_v1(text,jsonb)'),('public.sports_cert_number_context()'),
 ('public.sports_cert_latest_template()'),('public.sports_cert_allocate_numbers(bigint[],bigint,bigint,integer)'),
 ('public.sports_cert_official_my_documents(uuid)'),('public.sports_cert_official_central_documents(uuid)'),
 ('public.sports_cert_official_print_payload(uuid,bigint[],boolean)')) f(signature);

with target as (select id from public.sports_competitions where slug='phayao-secondary-group-sports-2569')
select count(*) filter(where i.is_active and i.revoked_at is null) active_documents,
 count(*) filter(where i.is_active and i.revoked_at is null and n.certificate_id is null) awaiting_official_number,
 count(*) filter(where i.is_active and i.revoked_at is null and n.certificate_id is not null) ready_numbered,
 count(*) filter(where i.revoked_at is not null) revoked_documents,
 count(n.certificate_id) allocated_numbers_including_revoked
from public.sports_certificates_issued i left join public.sports_cert_official_numbers n on n.certificate_id=i.id
where i.competition_id=(select id from target);

select r.year_be,r.first_no,r.last_no,r.last_no-r.first_no+1 capacity,count(n.certificate_id) used,
 r.last_no-r.first_no+1-count(n.certificate_id) remaining
from public.sports_cert_number_ranges r left join public.sports_cert_official_numbers n on n.range_id=r.id
where r.competition_id=(select id from public.sports_competitions where slug='phayao-secondary-group-sports-2569')
group by r.id order by r.first_no;

select count(*) as invalid_allocations from public.sports_cert_official_numbers n
join public.sports_cert_number_ranges r on r.id=n.range_id
join public.sports_cert_template_versions t on t.id=n.template_id
join public.sports_certificates_issued i on i.id=n.certificate_id
where n.year_be<>r.year_be or n.number_no not between r.first_no and r.last_no or r.competition_id<>i.competition_id or t.competition_id<>i.competition_id;
