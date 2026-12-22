-- SA55.7 | Admin corrections and immutable history (ADDITIVE)
-- Precondition: SA55.6 installed; backup first. Run exactly once via Supabase SQL Editor.
-- There is no direct anon/authenticated access. Only the verified Next.js server
-- should call the RPC through the Supabase service role.

create table if not exists public.sa_rotc_review_audit (
  id bigint generated always as identity primary key,
  academic_year text not null,
  volunteer_id uuid not null,
  student_code text not null,
  changed_at timestamptz not null default now(),
  actor_email text not null,
  reason text not null,
  before_data jsonb not null,
  after_data jsonb not null
);
create index if not exists sa_rotc_review_audit_lookup
  on public.sa_rotc_review_audit(academic_year,volunteer_id,changed_at desc);
alter table public.sa_rotc_review_audit enable row level security;
revoke all on table public.sa_rotc_review_audit from public, anon, authenticated;
grant select,insert on table public.sa_rotc_review_audit to service_role;
-- Identity sequence may be used during inserts through the service-role API.
grant usage,select on sequence public.sa_rotc_review_audit_id_seq to service_role;

create or replace function public.sa_rotc_correct_review(
  p_year text,
  p_id uuid,
  p_actor_email text,
  p_reason text,
  p_pre_status text,
  p_post_status text,
  p_minutes_awarded integer,
  p_expected_updated_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  previous public.sa_rotc_volunteers%rowtype;
  changed public.sa_rotc_volunteers%rowtype;
  pre text;
  post text;
  awarded integer;
begin
  if p_year !~ '^25[0-9]{2}$' or p_id is null or p_expected_updated_at is null then
    raise exception 'ข้อมูลอ้างอิงสำหรับแก้ไขไม่ครบถ้วน';
  end if;
  if coalesce(length(btrim(p_reason)),0) < 10 or length(p_reason) > 1000 then
    raise exception 'กรุณาระบุเหตุผลอย่างน้อย 10 และไม่เกิน 1,000 ตัวอักษร';
  end if;
  if p_actor_email is null or lower(btrim(p_actor_email)) !~ '^[^@ ]+@chiangkham[.]ac[.]th$' then
    raise exception 'อีเมลผู้แก้ไขไม่ถูกต้อง';
  end if;

  select * into previous
    from public.sa_rotc_volunteers
    where id=p_id and academic_year=p_year
    for update;
  if not found then raise exception 'ไม่พบรายการจิตอาสา'; end if;
  if previous.updated_at is distinct from p_expected_updated_at then
    raise exception 'ข้อมูลรายการเปลี่ยนไป กรุณาโหลดใหม่ก่อนแก้ไข';
  end if;

  pre := p_pre_status;
  post := p_post_status;
  awarded := p_minutes_awarded;
  if pre not in ('PENDING','APPROVED','REJECTED') or
     post not in ('NOT_SUBMITTED','REVIEW','PASSED','FAILED') then
    raise exception 'สถานะการอนุมัติหรือการตรวจไม่ถูกต้อง';
  end if;
  if awarded is not null and (awarded < 0 or awarded > 6000) then
    raise exception 'จำนวนนาทีที่รับรองไม่ถูกต้อง';
  end if;

  -- Disapproving (or reverting to pending) clears the prior evaluation,
  -- but preserves any uploaded evidence for later re-review.
  if pre <> 'APPROVED' then
    post := 'NOT_SUBMITTED';
    awarded := null;
  elsif post in ('NOT_SUBMITTED','REVIEW') then
    awarded := null;
  elsif post = 'PASSED' then
    if coalesce(awarded,0) < 1 then raise exception 'ผลผ่านต้องระบุชั่วโมงจริงมากกว่า 0'; end if;
    if coalesce(array_length(previous.evidence_paths,1),0)=0 and
       coalesce(array_length(previous.legacy_evidence_urls,1),0)=0 then
      raise exception 'ต้องมีหลักฐานก่อนแก้เป็นผ่าน';
    end if;
  else -- FAILED
    awarded := coalesce(awarded,0);
  end if;

  if previous.pre_status=pre and previous.post_status=post and
     previous.minutes_awarded is not distinct from awarded then
    raise exception 'ไม่มีข้อมูลใดเปลี่ยนแปลง';
  end if;

  update public.sa_rotc_volunteers
  set pre_status=pre,
      post_status=post,
      minutes_awarded=awarded,
      approver_email=case when previous.pre_status is distinct from pre
        then lower(btrim(p_actor_email)) else approver_email end,
      evaluator_email=case when previous.post_status is distinct from post or
        previous.minutes_awarded is distinct from awarded
        then lower(btrim(p_actor_email)) else evaluator_email end,
      updated_at=now()
  where id=p_id and academic_year=p_year
  returning * into changed;

  insert into public.sa_rotc_review_audit
    (academic_year,volunteer_id,student_code,actor_email,reason,before_data,after_data)
  values (p_year,p_id,previous.student_code,lower(btrim(p_actor_email)),btrim(p_reason),
    jsonb_build_object('pre_status',previous.pre_status,'post_status',previous.post_status,
       'minutes_awarded',previous.minutes_awarded,'updated_at',previous.updated_at),
    jsonb_build_object('pre_status',changed.pre_status,'post_status',changed.post_status,
       'minutes_awarded',changed.minutes_awarded,'updated_at',changed.updated_at));

  return jsonb_build_object('ok',true,'updated_at',changed.updated_at);
end;
$$;
revoke all on function public.sa_rotc_correct_review(text,uuid,text,text,text,text,integer,timestamptz)
  from public,anon,authenticated;
grant execute on function public.sa_rotc_correct_review(text,uuid,text,text,text,text,integer,timestamptz)
  to service_role;
