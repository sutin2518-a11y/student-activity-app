-- SA55.10.14 - ROTC amendment: rejected registrations should not block audience changes.
-- Issue: when editing an existing announcement, a student's registration with
-- pre_status='REJECTED' was still counted by the audience compatibility guard.
-- Fix: exclude only REJECTED registrations from the incompatible-audience count.
-- Approved and pending registrations STILL block target changes that exclude them.
-- Rejected records, volunteer activity history and audits are NOT deleted.
-- This replaces ONLY the existing stored function, preserving all other rules.
-- Prerequisite: SA55.10.10 migration (targeted activity announcements).
-- Backup database before executing in Supabase SQL Editor.

BEGIN;

CREATE OR REPLACE FUNCTION public.sa_rotc_update_published_activity(p_year text,p_id uuid,p_payload jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_old public.sa_rotc_activities%ROWTYPE;
        v_new public.sa_rotc_activities%ROWTYPE;
        v_participants bigint;
        v_excluded bigint;
        v_codes text[];
BEGIN
 SELECT * INTO v_old FROM public.sa_rotc_activities
 WHERE id=p_id AND academic_year=p_year FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบประกาศกิจกรรม'; END IF;
 v_codes:=ARRAY(SELECT DISTINCT jsonb_array_elements_text(COALESCE(p_payload->'audience_student_codes','[]'::jsonb)));
 IF cardinality(v_codes)>1000 THEN RAISE EXCEPTION 'เลือกนักเรียนเกิน 1,000 คน'; END IF;
 v_new:=v_old;
 v_new.title:=p_payload->>'title';
 v_new.activity_type:=p_payload->>'activity_type';
 v_new.activity_date:=(p_payload->>'activity_date')::date;
 v_new.start_time:=NULLIF(p_payload->>'start_time','')::time;
 v_new.end_time:=NULLIF(p_payload->>'end_time','')::time;
 v_new.minutes:=(p_payload->>'minutes')::integer;
 v_new.location:=p_payload->>'location';
 v_new.capacity:=(p_payload->>'capacity')::integer;
 v_new.company:=p_payload->>'company';
 v_new.status:=p_payload->>'status';
 v_new.audience_type:=p_payload->>'audience_type';
 v_new.audience_company:=NULLIF(p_payload->>'audience_company','');
 v_new.audience_platoon:=NULLIF(p_payload->>'audience_platoon','');
 v_new.audience_squad:=NULLIF(p_payload->>'audience_squad','');
 v_new.audience_student_codes:=v_codes;
 IF v_new.audience_type NOT IN ('ALL','COMPANY','PLATOON','SQUAD','INDIVIDUAL')
    OR v_new.company NOT IN ('ทุกกองร้อย','1','2','3','4')
    OR (v_new.audience_type IN ('COMPANY','PLATOON','SQUAD') AND v_new.audience_company IS NULL)
    OR (v_new.audience_type IN ('PLATOON','SQUAD') AND v_new.audience_platoon IS NULL)
    OR (v_new.audience_type='SQUAD' AND v_new.audience_squad IS NULL)
    OR (v_new.audience_type='INDIVIDUAL' AND cardinality(v_codes)=0)
    OR (v_new.audience_type IN ('COMPANY','PLATOON','SQUAD') AND v_new.company<>v_new.audience_company)
 THEN RAISE EXCEPTION 'กลุ่มเป้าหมายประกาศไม่ถูกต้อง'; END IF;
 IF v_new.capacity<1 OR v_new.minutes<1 OR v_new.minutes>1440 THEN
    RAISE EXCEPTION 'จำนวนรับหรือชั่วโมงกิจกรรมไม่ถูกต้อง'; END IF;
 SELECT COUNT(*) INTO v_participants FROM public.sa_rotc_volunteers
 WHERE activity_id=p_id AND pre_status<>'REJECTED';
 IF v_participants>v_new.capacity THEN
    RAISE EXCEPTION 'จำนวนรับน้อยกว่าจำนวนผู้สมัครเดิม % คน',v_participants; END IF;
 SELECT COUNT(*) INTO v_excluded
 FROM public.sa_rotc_volunteers v
 JOIN public.sa_rotc_students s ON s.academic_year=v.academic_year AND s.student_code=v.student_code
 WHERE v.activity_id=p_id AND v.pre_status<>'REJECTED'
   AND NOT public.sa_rotc_activity_is_eligible(v_new,s);
 IF v_excluded>0 THEN
    RAISE EXCEPTION 'ไม่สามารถเปลี่ยนกลุ่มเป้าหมาย: มีผู้สมัครเดิม % คนที่อยู่นอกเป้าหมายใหม่ กรุณาคงกลุ่มเดิมหรือจัดการผู้สมัครก่อน',v_excluded;
 END IF;
 -- Pending-only records follow edited announcement; reviewed records keep their historical facts.
 UPDATE public.sa_rotc_volunteers SET
    activity_name=v_new.title, activity_type=v_new.activity_type,
    activity_date=v_new.activity_date, location=v_new.location,
    minutes_requested=v_new.minutes, updated_at=now()
 WHERE activity_id=p_id AND pre_status='PENDING' AND post_status='NOT_SUBMITTED';
 UPDATE public.sa_rotc_activities SET
    title=v_new.title,activity_type=v_new.activity_type,activity_date=v_new.activity_date,
    start_time=v_new.start_time,end_time=v_new.end_time,minutes=v_new.minutes,
    location=v_new.location,capacity=v_new.capacity,company=v_new.company,status=v_new.status,
    audience_type=v_new.audience_type,audience_company=v_new.audience_company,
    audience_platoon=v_new.audience_platoon,audience_squad=v_new.audience_squad,
    audience_student_codes=v_new.audience_student_codes,updated_at=now()
 WHERE id=p_id AND academic_year=p_year;
 INSERT INTO public.sa_rotc_activity_change_audit(academic_year,activity_id,actor_email,before_data,after_data)
 VALUES (p_year,p_id,COALESCE(NULLIF(p_payload->>'actor_email',''),'unknown@chiangkham.ac.th'),to_jsonb(v_old),to_jsonb(v_new));
 RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.sa_rotc_update_published_activity(text,uuid,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_update_published_activity(text,uuid,jsonb)
  TO service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
