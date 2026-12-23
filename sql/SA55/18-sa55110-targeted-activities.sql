-- SA55.10.10 | Announcement targeting + safe editing of published ROTC activities
-- Back up first. Run in Supabase SQL Editor, AFTER SA55.10.5 migrations.
-- Additive schema. Existing attendance, volunteer approvals and awarded hours remain unchanged.
BEGIN;

ALTER TABLE public.sa_rotc_activities
  ADD COLUMN IF NOT EXISTS audience_type text NOT NULL DEFAULT 'ALL',
  ADD COLUMN IF NOT EXISTS audience_company text,
  ADD COLUMN IF NOT EXISTS audience_platoon text,
  ADD COLUMN IF NOT EXISTS audience_squad text,
  ADD COLUMN IF NOT EXISTS audience_student_codes text[] NOT NULL DEFAULT ARRAY[]::text[];

-- Preserve old company-scoped announcements (before the new targeting fields existed).
UPDATE public.sa_rotc_activities
SET audience_type='COMPANY', audience_company=company
WHERE audience_type='ALL' AND company <> 'ทุกกองร้อย';

ALTER TABLE public.sa_rotc_activities
  DROP CONSTRAINT IF EXISTS sa_rotc_activity_audience_type_ck;
ALTER TABLE public.sa_rotc_activities
  ADD CONSTRAINT sa_rotc_activity_audience_type_ck
  CHECK(audience_type IN ('ALL','COMPANY','PLATOON','SQUAD','INDIVIDUAL'));

CREATE TABLE IF NOT EXISTS public.sa_rotc_activity_change_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  academic_year text NOT NULL,
  activity_id uuid NOT NULL, -- Keep the audit trail even if an unused announcement is deleted
  changed_at timestamptz NOT NULL DEFAULT now(),
  actor_email text NOT NULL,
  before_data jsonb,
  after_data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS sa_rotc_activity_change_audit_idx
  ON public.sa_rotc_activity_change_audit(activity_id,changed_at DESC);
ALTER TABLE public.sa_rotc_activity_change_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa_rotc_activity_change_audit FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.sa_rotc_activity_change_audit TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.sa_rotc_activity_change_audit_id_seq TO service_role;

-- Eligibility used by atomic signup. Never rely on the browser's visible list alone.
CREATE OR REPLACE FUNCTION public.sa_rotc_activity_is_eligible(
  p_activity public.sa_rotc_activities, p_student public.sa_rotc_students
) RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
  SELECT p_student.academic_year=p_activity.academic_year
     AND (p_activity.company='ทุกกองร้อย' OR p_activity.company=p_student.company)
     AND CASE p_activity.audience_type
       WHEN 'ALL' THEN true
       WHEN 'COMPANY' THEN p_activity.audience_company=p_student.company
       WHEN 'PLATOON' THEN p_activity.audience_company=p_student.company
                        AND p_activity.audience_platoon=p_student.platoon
       WHEN 'SQUAD' THEN p_activity.audience_company=p_student.company
                      AND p_activity.audience_platoon=p_student.platoon
                      AND p_activity.audience_squad=p_student.squad
       WHEN 'INDIVIDUAL' THEN p_student.student_code=ANY(p_activity.audience_student_codes)
       ELSE false END;
$$;
REVOKE ALL ON FUNCTION public.sa_rotc_activity_is_eligible(public.sa_rotc_activities,public.sa_rotc_students) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_activity_is_eligible(public.sa_rotc_activities,public.sa_rotc_students) TO service_role;

-- Update published announcement atomically without rewriting approved/reviewed volunteer history.
-- Pending applications follow edited details; any new target must continue to include every prior registrant.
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
 WHERE v.activity_id=p_id AND NOT public.sa_rotc_activity_is_eligible(v_new,s);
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
REVOKE ALL ON FUNCTION public.sa_rotc_update_published_activity(text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_update_published_activity(text,uuid,jsonb) TO service_role;

-- Atomic signup: status, capacity and audience are verified under the same lock.
CREATE OR REPLACE FUNCTION public.sa_rotc_signup(p_year text,p_code text,p_activity uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_activity public.sa_rotc_activities%ROWTYPE;
        v_student public.sa_rotc_students%ROWTYPE;
        v_count bigint; v_id uuid;
BEGIN
 SELECT * INTO v_activity FROM public.sa_rotc_activities
 WHERE id=p_activity AND academic_year=p_year FOR UPDATE;
 IF NOT FOUND OR v_activity.status<>'OPEN' OR v_activity.archived_at IS NOT NULL
 THEN RAISE EXCEPTION 'กิจกรรมไม่ได้เปิดรับสมัคร'; END IF;
 SELECT * INTO v_student FROM public.sa_rotc_students
 WHERE academic_year=p_year AND student_code=p_code;
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบรหัสนักศึกษาวิชาทหาร'; END IF;
 IF NOT public.sa_rotc_activity_is_eligible(v_activity,v_student) THEN
   RAISE EXCEPTION 'กิจกรรมนี้ไม่ได้เปิดรับสมัครสำหรับนักเรียนหรือสังกัดของคุณ'; END IF;
 SELECT COUNT(*) INTO v_count FROM public.sa_rotc_volunteers
 WHERE activity_id=p_activity AND pre_status<>'REJECTED';
 IF v_count>=v_activity.capacity THEN RAISE EXCEPTION 'กิจกรรมเต็มจำนวนแล้ว'; END IF;
 INSERT INTO public.sa_rotc_volunteers(academic_year,student_code,company,activity_id,activity_name,activity_type,location,activity_date,minutes_requested)
 VALUES(p_year,p_code,v_student.company,v_activity.id,v_activity.title,v_activity.activity_type,v_activity.location,v_activity.activity_date,v_activity.minutes)
 RETURNING id INTO v_id;
 RETURN v_id;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'ลงทะเบียนกิจกรรมนี้แล้ว';
END $$;
REVOKE ALL ON FUNCTION public.sa_rotc_signup(text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_signup(text,text,uuid) TO service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
