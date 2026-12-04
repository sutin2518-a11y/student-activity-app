-- v33.59.3j: allocated official numbers, immutable template versions. No numbers issued on installation.
begin;
-- Stop rather than overwrite a live function that differs from the reviewed project.
do $guard$
declare f record; actual text;
begin
 for f in select * from (values
  ('public.sports_cert_my_documents(uuid)','81c0d6d67bfce304123ac3446466c9c8'),
  ('public.sports_central_cert_documents(uuid)','99a03434c12af6291b8be6a8fabef704'),
  ('public.sports_cert_verify(uuid)','f7486d3aa8cb90d87e585e1c164a1e70')
 ) as expected(signature,body_hash) loop
  select md5(btrim(regexp_replace(p.prosrc,'[[:space:]]+',' ','g'))) into actual
  from pg_catalog.pg_proc p where p.oid=to_regprocedure(f.signature) and p.prosecdef and p.provolatile='s';
  if actual is distinct from f.body_hash then raise exception 'STOP: unexpected existing function %, inspect live definition before migration',f.signature; end if;
 end loop;
end; $guard$;
create table public.sports_cert_number_ranges (
 id bigint generated always as identity primary key,
 competition_id uuid not null references public.sports_competitions(id) on delete restrict,
 year_be integer not null check(year_be between 2500 and 2700),
 first_no integer not null check(first_no between 1 and 999999999),
 last_no integer not null check(last_no between first_no and 999999999),
 reference text not null check(length(btrim(reference)) between 1 and 500),
 created_by uuid not null, created_at timestamptz not null default now(),
 check(last_no-first_no < 100000)
);
create table public.sports_cert_template_versions (
 id bigint generated always as identity primary key,
 competition_id uuid not null references public.sports_competitions(id) on delete restrict,
 image_data text not null check(length(image_data) <= 2800000 and image_data ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'),
 fields jsonb not null check(jsonb_typeof(fields)='object'),
 created_by uuid not null, created_at timestamptz not null default now()
);
create table public.sports_cert_official_numbers (
 certificate_id bigint primary key references public.sports_certificates_issued(id) on delete restrict,
 range_id bigint not null references public.sports_cert_number_ranges(id) on delete restrict,
 template_id bigint not null references public.sports_cert_template_versions(id) on delete restrict,
 year_be integer not null check(year_be between 2500 and 2700), number_no integer not null check(number_no between 1 and 999999999),
 allocated_by uuid not null, allocated_at timestamptz not null default now(),
 unique(year_be,number_no)
);
alter table public.sports_cert_number_ranges enable row level security;
alter table public.sports_cert_template_versions enable row level security;
alter table public.sports_cert_official_numbers enable row level security;
revoke all on public.sports_cert_number_ranges,public.sports_cert_template_versions,public.sports_cert_official_numbers from public,anon,authenticated;
create function public.sports_cert_number_admin() returns uuid language plpgsql stable security definer set search_path='' as $$
declare c uuid;
begin
 select id into c from public.sports_competitions where slug='phayao-secondary-group-sports-2569';
 if auth.uid() is null or c is null or not coalesce(public.sports_stage3_admin(c),false) then raise exception 'เฉพาะแม่แอดมิน' using errcode='42501'; end if;
 return c;
end; $$;
revoke all on function public.sports_cert_number_admin() from public,anon,authenticated;
create function public.sports_cert_add_number_range(p_year integer,p_first integer,p_last integer,p_reference text) returns bigint language plpgsql security definer set search_path='' as $$
declare c uuid:=public.sports_cert_number_admin(); rid bigint;
begin
 if p_year is distinct from 2569 or p_first is null or p_last is null or p_first<1 or p_last<p_first or p_last>999999999 or p_last-p_first>=100000 or nullif(btrim(p_reference),'') is null then raise exception 'ช่วงเลขหรือหลักฐานจัดสรรไม่ถูกต้อง (ปี 2569)'; end if;
 perform pg_catalog.pg_advisory_xact_lock(259107, p_year);
 if exists(select 1 from public.sports_cert_number_ranges r where r.year_be=p_year and r.first_no<=p_last and r.last_no>=p_first) then raise exception 'ช่วงเลขทับซ้อนกับช่วงที่ลงทะเบียนแล้ว'; end if;
 insert into public.sports_cert_number_ranges(competition_id,year_be,first_no,last_no,reference,created_by) values(c,p_year,p_first,p_last,btrim(p_reference),auth.uid()) returning id into rid;
 return rid;
end; $$;
create function public.sports_cert_save_template_v1(p_image text,p_fields jsonb) returns bigint language plpgsql security definer set search_path='' as $$
declare c uuid:=public.sports_cert_number_admin(); tid bigint; k text; f jsonb;
begin
 if p_image is null or length(p_image)>2800000 or p_image !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$' or jsonb_typeof(p_fields) is distinct from 'object' then raise exception 'ไฟล์หรือรูปแบบแม่แบบไม่ถูกต้อง'; end if;
 foreach k in array array['name','school','event','award','number','role'] loop
  f:=p_fields->k;
  if jsonb_typeof(f) is distinct from 'object' or jsonb_typeof(f->'enabled') is distinct from 'boolean' or jsonb_typeof(f->'x') is distinct from 'number' or jsonb_typeof(f->'y') is distinct from 'number' or jsonb_typeof(f->'size') is distinct from 'number' or jsonb_typeof(f->'width') is distinct from 'number' or coalesce(f->>'color','') !~ '^#[0-9a-fA-F]{6}$' or coalesce(f->>'align','') not in ('left','center','right') then raise exception 'ตำแหน่งแม่แบบไม่ถูกต้อง: %',k; end if;
  if (f->>'x')::numeric not between 0 and 100 or (f->>'y')::numeric not between 0 and 100 or (f->>'size')::numeric not between 8 and 60 or (f->>'width')::numeric not between 5 and 100 then raise exception 'ขนาดหรือตำแหน่งไม่ถูกต้อง: %',k; end if;
  if (f->>'x')::numeric + (f->>'width')::numeric >100 then raise exception 'ช่องข้อความเกินขอบกระดาษ: %',k; end if;
  if k in ('name','event','award','number') and not (f->>'enabled')::boolean then raise exception 'ต้องแสดงช่อง %',k; end if;
 end loop;
 perform pg_catalog.pg_advisory_xact_lock(259107,2569);
 insert into public.sports_cert_template_versions(competition_id,image_data,fields,created_by) values(c,p_image,p_fields,auth.uid()) returning id into tid;
 return tid;
end; $$;
create function public.sports_cert_number_context() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c uuid:=public.sports_cert_number_admin();
begin
 return jsonb_build_object(
 'ranges',coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('used',(select count(*) from public.sports_cert_official_numbers n where n.range_id=r.id)) order by r.first_no) from public.sports_cert_number_ranges r where r.competition_id=c),'[]'::jsonb),
 'template_id',(select max(id) from public.sports_cert_template_versions where competition_id=c),
 'documents',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'recipient_name',i.recipient_name,'school_name',i.school_name,'event_name',i.event_name,'recipient_type',i.recipient_type,'kind',i.certificate_kind,'rank',i.award_rank,'event_code',e.event_code,'status',case when i.revoked_at is not null then 'revoked' when i.is_active then 'active' else 'inactive' end,'official_number',case when n.certificate_id is not null then n.number_no::text||'/'||n.year_be::text end,'allocated_at',n.allocated_at,'reference',r.reference,'template_id',n.template_id) order by e.event_code,i.school_name,i.recipient_type,i.recipient_name,i.id) from public.sports_certificates_issued i join public.sports_events e on e.id=i.event_id left join public.sports_cert_official_numbers n on n.certificate_id=i.id left join public.sports_cert_number_ranges r on r.id=n.range_id where i.competition_id=c),'[]'::jsonb));
end; $$;
create function public.sports_cert_latest_template() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c uuid:=public.sports_cert_number_admin();
begin return (select jsonb_build_object('id',id,'image_data',image_data,'fields',fields) from public.sports_cert_template_versions where competition_id=c order by id desc limit 1); end; $$;
create function public.sports_cert_allocate_numbers(p_ids bigint[],p_range bigint,p_template bigint,p_expected_first integer) returns integer language plpgsql security definer set search_path='' as $$
declare c uuid:=public.sports_cert_number_admin(); r public.sports_cert_number_ranges%rowtype; v_id bigint; v_next integer; v_count integer:=0;
begin
 if coalesce(cardinality(p_ids),0) not between 1 and 1000 or array_position(p_ids,null) is not null or (select count(distinct x) from unnest(p_ids) x)<>cardinality(p_ids) then raise exception 'เลือกเกียรติบัตรไม่เกิน 1000 ใบและไม่ซ้ำ'; end if;
 select * into r from public.sports_cert_number_ranges where id=p_range and competition_id=c;
 if not found then raise exception 'ไม่พบช่วงเลข'; end if;
 perform pg_catalog.pg_advisory_xact_lock(259107,r.year_be);
 if p_template is distinct from (select max(id) from public.sports_cert_template_versions where competition_id=c) or p_template is null then raise exception 'ยังไม่มีแม่แบบที่ยืนยัน'; end if;
 -- Lock certificate rows in consistent ID order; all-or-nothing, no silent partial allocation.
 perform i.id from public.sports_certificates_issued i where i.id=any(p_ids) order by i.id for update;
 if (select count(*) from public.sports_certificates_issued i where i.id=any(p_ids) and i.competition_id=c and i.is_active and i.revoked_at is null and not exists(select 1 from public.sports_cert_official_numbers n where n.certificate_id=i.id))<>cardinality(p_ids) then raise exception 'มีรายการไม่พร้อมหรือได้รับเลขแล้ว กรุณาโหลดข้อมูลล่าสุด'; end if;
 select coalesce(max(number_no)+1,r.first_no) into v_next from public.sports_cert_official_numbers where range_id=r.id;
 if v_next is distinct from p_expected_first then raise exception 'เลขเริ่มต้นเปลี่ยนแล้ว กรุณาโหลดล่าสุดและยืนยันใหม่'; end if;
 if v_next::bigint+cardinality(p_ids)-1>r.last_no then raise exception 'เลขคงเหลือไม่พอ ไม่มีการจัดสรร'; end if;
 foreach v_id in array p_ids loop
  insert into public.sports_cert_official_numbers(certificate_id,range_id,template_id,year_be,number_no,allocated_by) values(v_id,r.id,p_template,r.year_be,v_next,auth.uid());
  v_next:=v_next+1; v_count:=v_count+1;
 end loop;
 return v_count;
end; $$;

create or replace function public.sports_cert_my_documents(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_comp uuid; v_school uuid; v_admin boolean; v_data jsonb;
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบก่อนพิมพ์เกียรติบัตร' using errcode='42501'; end if;
  select competition_id into v_comp from public.sports_events where id=p_event;
  if v_comp is null then raise exception 'ไม่พบรายการ'; end if;
  v_admin:=coalesce(public.sports_stage3_admin(v_comp),false);
  if not v_admin then
    select r.school_id into v_school from public.sports_user_roles r
    where r.user_id=auth.uid() and r.role='school_manager' and r.is_active
      and (r.competition_id=v_comp or r.competition_id is null) and r.school_id is not null
      and exists(select 1 from public.sports_school_accounts sa
        where sa.user_id=auth.uid() and sa.school_id=r.school_id and sa.competition_id=v_comp and sa.is_active)
    limit 1;
    if v_school is null then raise exception 'ไม่มีสิทธิ์พิมพ์เกียรติบัตรรายการนี้' using errcode='42501'; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'token',i.verify_token,'recipient_name',i.recipient_name,
    'recipient_type',i.recipient_type,'school_name',i.school_name,'event_name',i.event_name,
    'competition_name',i.competition_name,'certificate_title',i.certificate_title,
    'rank',i.award_rank,'kind',i.certificate_kind,'signer_name',i.signer_name,
    'signer_position',i.signer_position,'issued_at',i.issued_at,'replaces_id',i.replaces_id
  ) order by i.school_name,i.certificate_kind,i.award_rank nulls last,i.recipient_name),'[]'::jsonb)
  into v_data from public.sports_certificates_issued i
  where i.event_id=p_event and not exists(select 1 from public.sports_competitions c where c.id=i.competition_id and c.slug='phayao-secondary-group-sports-2569') and i.is_active and i.revoked_at is null
    and (v_admin or i.school_id=v_school);
  return v_data;
end; $$;

create or replace function public.sports_cert_official_my_documents(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_comp uuid; v_school uuid; v_admin boolean; v_data jsonb;
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบก่อนพิมพ์เกียรติบัตร' using errcode='42501'; end if;
  select competition_id into v_comp from public.sports_events where id=p_event;
  if v_comp is null then raise exception 'ไม่พบรายการ'; end if;
  v_admin:=coalesce(public.sports_stage3_admin(v_comp),false);
  if not v_admin then
    select r.school_id into v_school from public.sports_user_roles r
    where r.user_id=auth.uid() and r.role='school_manager' and r.is_active
      and (r.competition_id=v_comp or r.competition_id is null) and r.school_id is not null
      and exists(select 1 from public.sports_school_accounts sa
        where sa.user_id=auth.uid() and sa.school_id=r.school_id and sa.competition_id=v_comp and sa.is_active)
    limit 1;
    if v_school is null then raise exception 'ไม่มีสิทธิ์พิมพ์เกียรติบัตรรายการนี้' using errcode='42501'; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'token',i.verify_token,'official_number',n.number_no::text||'/'||n.year_be::text,'template_id',n.template_id,'recipient_name',i.recipient_name,
    'recipient_type',i.recipient_type,'school_name',i.school_name,'event_name',i.event_name,
    'competition_name',i.competition_name,'certificate_title',i.certificate_title,
    'rank',i.award_rank,'kind',i.certificate_kind,'signer_name',i.signer_name,
    'signer_position',i.signer_position,'issued_at',n.allocated_at,'replaces_id',i.replaces_id
  ) order by i.school_name,i.certificate_kind,i.award_rank nulls last,i.recipient_name),'[]'::jsonb)
  into v_data from public.sports_certificates_issued i join public.sports_cert_official_numbers n on n.certificate_id=i.id
  where i.event_id=p_event and i.is_active and i.revoked_at is null
    and (v_admin or i.school_id=v_school);
  return v_data;
end; $$;

create or replace function public.sports_central_cert_documents(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_data jsonb;
begin
  if not public.sports_central_cert_my_access() then
    raise exception 'บัญชีนี้ไม่มีสิทธิ์พิมพ์เกียรติบัตรส่วนกลาง' using errcode='42501';
  end if;
  if not exists(select 1 from public.sports_events e join public.sports_competitions c on c.id=e.competition_id where e.id=p_event and c.slug='phayao-secondary-group-sports-2569') then
    raise exception 'ไม่พบรายการแข่งขันนี้';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'token',i.verify_token,'recipient_name',i.recipient_name,
    'recipient_type',i.recipient_type,'school_name',i.school_name,'event_name',i.event_name,
    'competition_name',i.competition_name,'certificate_title',i.certificate_title,
    'rank',i.award_rank,'kind',i.certificate_kind,'signer_name',i.signer_name,
    'signer_position',i.signer_position,'issued_at',i.issued_at,'replaces_id',i.replaces_id
  ) order by i.school_name,i.certificate_kind,i.award_rank nulls last,i.recipient_name),'[]'::jsonb)
  into v_data from public.sports_certificates_issued i
  where i.event_id=p_event and not exists(select 1 from public.sports_competitions c where c.id=i.competition_id and c.slug='phayao-secondary-group-sports-2569') and i.is_active and i.revoked_at is null;
  return v_data;
end; $$;

create or replace function public.sports_cert_official_central_documents(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_data jsonb;
begin
  if not public.sports_central_cert_my_access() then
    raise exception 'บัญชีนี้ไม่มีสิทธิ์พิมพ์เกียรติบัตรส่วนกลาง' using errcode='42501';
  end if;
  if not exists(select 1 from public.sports_events e join public.sports_competitions c on c.id=e.competition_id where e.id=p_event and c.slug='phayao-secondary-group-sports-2569') then
    raise exception 'ไม่พบรายการแข่งขันนี้';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'token',i.verify_token,'official_number',n.number_no::text||'/'||n.year_be::text,'template_id',n.template_id,'recipient_name',i.recipient_name,
    'recipient_type',i.recipient_type,'school_name',i.school_name,'event_name',i.event_name,
    'competition_name',i.competition_name,'certificate_title',i.certificate_title,
    'rank',i.award_rank,'kind',i.certificate_kind,'signer_name',i.signer_name,
    'signer_position',i.signer_position,'issued_at',n.allocated_at,'replaces_id',i.replaces_id
  ) order by i.school_name,i.certificate_kind,i.award_rank nulls last,i.recipient_name),'[]'::jsonb)
  into v_data from public.sports_certificates_issued i join public.sports_cert_official_numbers n on n.certificate_id=i.id
  where i.event_id=p_event and i.is_active and i.revoked_at is null;
  return v_data;
end; $$;

create function public.sports_cert_official_print_payload(p_event uuid,p_ids bigint[],p_central boolean) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare docs jsonb; chosen jsonb; templates jsonb;
begin
 if coalesce(cardinality(p_ids),0) not between 1 and 1000 or array_position(p_ids,null) is not null then raise exception 'เลือกรายการไม่เกิน 1000 ใบ'; end if;
 if p_central then docs:=public.sports_cert_official_central_documents(p_event); else docs:=public.sports_cert_official_my_documents(p_event); end if;
 select coalesce(jsonb_agg(d order by array_position(p_ids,(d->>'id')::bigint)),'[]'::jsonb) into chosen from jsonb_array_elements(docs) d where (d->>'id')::bigint=any(p_ids);
 if jsonb_array_length(chosen)<>cardinality(p_ids) then raise exception 'รายการถูกเปลี่ยนแปลงหรือยังไม่ได้รับเลข กรุณาโหลดใหม่'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'image_data',t.image_data,'fields',t.fields)),'[]'::jsonb) into templates from public.sports_cert_template_versions t where t.id in (select (d->>'template_id')::bigint from jsonb_array_elements(chosen) d);
 return jsonb_build_object('documents',chosen,'templates',templates);
end; $$;

create or replace function public.sports_cert_verify(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_doc public.sports_certificates_issued%rowtype; v_replacement bigint; v_number text; v_allocated_at timestamptz;
begin
  select * into v_doc from public.sports_certificates_issued where verify_token=p_token;
  if not found then return jsonb_build_object('valid',false,'status','not_found'); end if;
  select number_no::text||'/'||year_be::text,allocated_at into v_number,v_allocated_at from public.sports_cert_official_numbers where certificate_id=v_doc.id;
  if v_doc.revoked_at is not null then
    select id into v_replacement from public.sports_certificates_issued where id=v_doc.replaced_by;
    return jsonb_build_object(
      'valid',false,'status','revoked','id',v_doc.id,'official_number',v_number,
      'recipient_name',v_doc.recipient_name,'school_name',v_doc.school_name,
      'event_name',v_doc.event_name,'revoked_at',v_doc.revoked_at,
      'revocation_reason',v_doc.revocation_reason,
      'replacement_id',v_replacement
    );
  end if;
  if not v_doc.is_active then
    return jsonb_build_object('valid',false,'status','inactive','id',v_doc.id,'official_number',v_number,
      'recipient_name',v_doc.recipient_name,'school_name',v_doc.school_name,
      'event_name',v_doc.event_name);
  end if;
  if v_number is null and exists(select 1 from public.sports_competitions where id=v_doc.competition_id and slug='phayao-secondary-group-sports-2569') then return jsonb_build_object('valid',false,'status','pending_number'); end if;
  return jsonb_build_object('valid',true,'status','valid','id',v_doc.id,'official_number',v_number,
    'recipient_name',v_doc.recipient_name,'recipient_type',v_doc.recipient_type,
    'school_name',v_doc.school_name,'event_name',v_doc.event_name,
    'competition_name',v_doc.competition_name,'kind',v_doc.certificate_kind,
    'rank',v_doc.award_rank,'issued_at',coalesce(v_allocated_at,v_doc.issued_at),
    'replaces_id',v_doc.replaces_id);
end; $$;
revoke all on function public.sports_cert_add_number_range(integer,integer,integer,text) from public,anon,authenticated;
grant execute on function public.sports_cert_add_number_range(integer,integer,integer,text) to authenticated;
revoke all on function public.sports_cert_save_template_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.sports_cert_save_template_v1(text,jsonb) to authenticated;
revoke all on function public.sports_cert_number_context() from public,anon,authenticated;
grant execute on function public.sports_cert_number_context() to authenticated;
revoke all on function public.sports_cert_latest_template() from public,anon,authenticated;
grant execute on function public.sports_cert_latest_template() to authenticated;
revoke all on function public.sports_cert_allocate_numbers(bigint[],bigint,bigint,integer) from public,anon,authenticated;
grant execute on function public.sports_cert_allocate_numbers(bigint[],bigint,bigint,integer) to authenticated;
revoke all on function public.sports_cert_official_my_documents(uuid) from public,anon,authenticated;
grant execute on function public.sports_cert_official_my_documents(uuid) to authenticated;
revoke all on function public.sports_cert_official_central_documents(uuid) from public,anon,authenticated;
grant execute on function public.sports_cert_official_central_documents(uuid) to authenticated;
revoke all on function public.sports_cert_official_print_payload(uuid,bigint[],boolean) from public,anon,authenticated;
grant execute on function public.sports_cert_official_print_payload(uuid,bigint[],boolean) to authenticated;

-- Existing endpoint grants are preserved by CREATE OR REPLACE.
commit;
select 'READY: v33.59.3j' as status;
