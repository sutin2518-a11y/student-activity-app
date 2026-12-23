-- SA55.10.5: แก้คอลัมน์ training_year ที่หาย และติดตั้งฟังก์ชันประเมิน นศท. ให้ครบ
-- ใช้ต่อจากแพตช์ SA55.10.4 โดยไม่ต้องแก้ไขโค้ดหรือ Build ใหม่
-- สำรอง Supabase ก่อนรัน และรันทั้งไฟล์ใน SQL Editor ด้วยสิทธิ์ผู้ดูแล
--
-- Part 1: SQL SA55.10 (โครงสร้างชั้นปี สิทธิ์ครู และฟังก์ชันเดิม)
-- Part 2: SQL SA55.10.2 (กำหนดให้กิจกรรมลำดับ 1–5 เป็นเทอม 1, 6–10 เป็นเทอม 2, 11+ เป็นกิจกรรมเพิ่มเติม)
-- ลำดับการรันสำคัญ: Part 2 ต้องอยู่หลัง Part 1 เสมอ
-- ไม่ลบกิจกรรมหรือประวัตินักเรียน; อาจเพิ่มคอลัมน์และเติมชั้นปีจาก ม.4–6 ให้รายการที่ยังว่าง
-- ช่วงวันของภาคเรียนใน Part 1 เป็นค่าเริ่มต้นและใช้กับการส่งกิจกรรม/ประกาศ
-- หลังรันควรตรวจปฏิทินโรงเรียนจริงด้วย

-- ========= PART 1 / SA55.10 =========

-- SA55.10: ภาคเรียน นศท. / สิทธิ์ครูแยกชั้นปี / ประเมิน 5+5
-- BACK UP database first. Idempotent; preserves original volunteer and attendance records.
-- WARNING: calendar dates below are PROVISIONAL (May-Oct / Nov-Apr). Confirm against actual school calendar before using results officially.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sa_rotc_semesters (
 academic_year text NOT NULL CHECK (academic_year ~ '^25[0-9]{2}$'),
 semester smallint NOT NULL CHECK (semester IN (1,2)),
 start_date date NOT NULL,
 end_date date NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(academic_year,semester),
 CHECK (end_date>=start_date)
);
ALTER TABLE public.sa_rotc_semesters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa_rotc_semesters FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.sa_rotc_semesters TO service_role;
INSERT INTO public.sa_rotc_semesters (academic_year,semester,start_date,end_date)
SELECT c.academic_year, t.semester,
       make_date(c.academic_year::int-543+t.start_offset,t.start_month,t.start_day),
       make_date(c.academic_year::int-543+t.end_offset,t.end_month,t.end_day)
FROM public.sa_rotc_config c
CROSS JOIN (VALUES (1,0,5,1,0,10,31),(2,0,11,1,1,4,30)) AS t(semester,start_offset,start_month,start_day,end_offset,end_month,end_day)
WHERE c.id=1
ON CONFLICT (academic_year,semester) DO NOTHING;

ALTER TABLE public.sa_rotc_students ADD COLUMN IF NOT EXISTS training_year smallint CHECK (training_year BETWEEN 1 AND 3);
-- Initial mapping only: M4 -> ROTC year 1, M5 -> year 2, M6 -> year 3.
-- Inspect exceptions and correct individually; a repeated ROTC year may differ from the school grade.
UPDATE public.sa_rotc_students
SET training_year=CASE regexp_replace(grade_level,'[^0-9]','','g') WHEN '4' THEN 1 WHEN '5' THEN 2 WHEN '6' THEN 3 ELSE NULL END
WHERE training_year IS NULL AND regexp_replace(grade_level,'[^0-9]','','g') IN ('4','5','6');
CREATE INDEX IF NOT EXISTS sa_rotc_students_training_year_idx ON public.sa_rotc_students(academic_year,training_year,student_code);
CREATE INDEX IF NOT EXISTS sa_rotc_volunteer_semester_idx ON public.sa_rotc_volunteers(academic_year,student_code,activity_date) WHERE pre_status='APPROVED' AND post_status='PASSED';
ALTER TABLE public.sa_rotc_instructors ADD COLUMN IF NOT EXISTS training_years smallint[] NOT NULL DEFAULT '{}'::smallint[];
ALTER TABLE public.sa_rotc_instructors ADD COLUMN IF NOT EXISTS can_view_all_evaluations boolean NOT NULL DEFAULT false;
-- Grant the named school-wide evaluation reader only when BOTH name and email match the imported record.
UPDATE public.sa_rotc_instructors
SET can_view_all_evaluations=true
WHERE email='pacharapol@chiangkham.ac.th' AND trim(name)='นายพชรพล บุญประเสริฐ' AND is_active=true;
-- No implicit permissions for the remaining instructors: assign their actual ROTC training years via the admin UI.

CREATE OR REPLACE FUNCTION public.sa_rotc_term_progress(p_year text,p_codes text[])
RETURNS TABLE(student_code text, term1_total integer,term2_total integer,
  term1_counted integer,term2_counted integer,term1_extra integer,term2_extra integer,
  term1_minutes bigint,term2_minutes bigint,unassigned_total integer,
  term1_passed boolean,term2_passed boolean,year_passed boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH codes AS (SELECT DISTINCT unnest(p_codes) AS student_code),
accepted AS (
  SELECT v.student_code,v.id,v.activity_id,v.activity_date,v.activity_name,v.location,v.created_at,
         coalesce(v.minutes_awarded,v.minutes_requested,0)::bigint AS earned_minutes,
         t.semester,
         CASE WHEN v.activity_id IS NOT NULL THEN 'ACT:'||v.activity_id::text
              ELSE 'SELF:'||md5(concat_ws('|',v.activity_date::text,lower(trim(v.activity_name)),lower(trim(v.location)))) END AS dedup_key
  FROM public.sa_rotc_volunteers v JOIN codes c ON c.student_code=v.student_code
  LEFT JOIN public.sa_rotc_semesters t ON t.academic_year=v.academic_year AND v.activity_date BETWEEN t.start_date AND t.end_date
  WHERE v.academic_year=p_year AND v.pre_status='APPROVED' AND v.post_status='PASSED'
    AND coalesce(v.minutes_awarded,v.minutes_requested,0)>0
),
distinct_approved AS (
 SELECT DISTINCT ON (student_code,semester,dedup_key) *
 FROM accepted ORDER BY student_code,semester,dedup_key,activity_date,created_at,id
),
ranked AS (
 SELECT a.*, row_number() OVER (PARTITION BY a.student_code,a.semester ORDER BY a.activity_date,a.created_at,a.id) AS sequence
 FROM distinct_approved a
),
agg AS (
 SELECT student_code,
   count(*) FILTER (WHERE semester=1)::integer AS t1,
   count(*) FILTER (WHERE semester=2)::integer AS t2,
   count(*) FILTER (WHERE semester IS NULL)::integer AS orphan,
   coalesce(sum(earned_minutes) FILTER (WHERE semester=1),0)::bigint AS mins1,
   coalesce(sum(earned_minutes) FILTER (WHERE semester=2),0)::bigint AS mins2
 FROM ranked GROUP BY student_code
)
SELECT c.student_code,coalesce(a.t1,0),coalesce(a.t2,0),least(5,coalesce(a.t1,0)),least(5,coalesce(a.t2,0)),
  greatest(0,coalesce(a.t1,0)-5),greatest(0,coalesce(a.t2,0)-5),coalesce(a.mins1,0),coalesce(a.mins2,0),coalesce(a.orphan,0),
  coalesce(a.t1,0)>=5,coalesce(a.t2,0)>=5,(coalesce(a.t1,0)>=5 AND coalesce(a.t2,0)>=5)
FROM codes c LEFT JOIN agg a USING(student_code);
$$;
REVOKE ALL ON FUNCTION public.sa_rotc_term_progress(text,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_term_progress(text,text[]) TO service_role;

-- Dashboard "passed" now means BOTH semesters passed, not five anywhere in the year.
create or replace function public.sa_rotc_dashboard_v2(
  p_year text, p_company text, p_threshold integer default 5
)
returns jsonb
language sql stable security definer set search_path = public as $$
with
  scope_students as materialized (
    select s.student_code,s.full_name,s.company,s.grade_level
    from public.sa_rotc_students s
    where s.academic_year=p_year
      and (p_company='ทุกกองร้อย' or s.company=p_company)
  ),
  all_volunteers as materialized (
    select v.student_code,v.activity_type,v.pre_status,v.post_status,
           coalesce(v.minutes_awarded,v.minutes_requested) as earned_minutes
    from public.sa_rotc_volunteers v
    join scope_students s on s.student_code=v.student_code
    where v.academic_year=p_year
  ),
  volunteer_by_student as (
    select v.student_code,
           count(*) filter (where v.pre_status='APPROVED' and v.post_status='PASSED')::integer as completed,
           coalesce(sum(v.earned_minutes) filter (where v.pre_status='APPROVED' and v.post_status='PASSED'),0)::bigint as minutes
    from all_volunteers v
    group by v.student_code
  ),
  scoped_progress as materialized (
    select s.student_code,s.full_name,s.company,s.grade_level,
           coalesce(v.completed,0)::integer as completed,
           coalesce(v.minutes,0)::bigint as minutes,
           coalesce(terms.year_passed,false) as year_passed
    from scope_students s
    left join volunteer_by_student v on v.student_code=s.student_code
    left join public.sa_rotc_term_progress(p_year, ARRAY(SELECT student_code FROM scope_students)) terms
      on terms.student_code=s.student_code
  ),
  all_attendance as materialized (
    select a.student_code,a.status
    from public.sa_rotc_attendance a
    join scope_students s on s.student_code=a.student_code
    where a.academic_year=p_year
  ),
  attendance_student as (
    select a.student_code,count(*)::integer as total,
           count(*) filter (where status='PRESENT')::integer as present
    from all_attendance a group by a.student_code
  ),
  company_rows as (
    select s.company,count(*)::integer as students,
           count(*) filter (where s.year_passed)::integer as passed,
           count(*) filter (where not s.year_passed)::integer as not_passed,
           round(sum(s.minutes)::numeric/60,1) as hours
    from scoped_progress s group by s.company
  ),
  grade_rows as (
    select s.grade_level,count(*)::integer as students,
           count(*) filter (where s.year_passed)::integer as passed,
           round(sum(s.minutes)::numeric/60,1) as hours
    from scoped_progress s group by s.grade_level
  ),
  type_rows as (
    select v.activity_type,count(*)::integer as activities,
           round(coalesce(sum(v.earned_minutes),0)::numeric/60,1) as hours
    from all_volunteers v where v.pre_status='APPROVED' and v.post_status='PASSED'
    group by v.activity_type
  )
select jsonb_build_object(
  'students',(select count(*) from scope_students),
  'passedStudents',(select count(*) from scoped_progress where year_passed),
  'notPassedStudents',(select count(*) from scoped_progress where not year_passed),
  'passPercent',(select coalesce(round(100.0*count(*) filter(where year_passed) / nullif(count(*),0),1),0) from scoped_progress),
  'activities',(select count(*) from public.sa_rotc_activities x where x.academic_year=p_year and (p_company='ทุกกองร้อย' or x.company in ('ทุกกองร้อย',p_company))),
  'pending',(select count(*) from all_volunteers where pre_status='PENDING'),
  'pendingEvidence',(select count(*) from all_volunteers where pre_status='APPROVED' and post_status in ('NOT_SUBMITTED','REVIEW')),
  'volunteerRecords',(select count(*) from all_volunteers),
  'completed',(select count(*) from all_volunteers where pre_status='APPROVED' and post_status='PASSED'),
  'passedHours',(select coalesce(round(sum(earned_minutes)::numeric/60,1),0) from all_volunteers where pre_status='APPROVED' and post_status='PASSED'),
  'attendanceRecords',(select count(*) from all_attendance),
  'attendanceByStatus',(select jsonb_build_object(
     'PRESENT',count(*) filter(where status='PRESENT'),
     'ABSENT',count(*) filter(where status='ABSENT'),
     'LEAVE',count(*) filter(where status='LEAVE'),
     'SICK',count(*) filter(where status='SICK')) from all_attendance),
  'volunteerStatus',(select jsonb_build_object(
     'PENDING',count(*) filter(where pre_status='PENDING'),
     'APPROVED',count(*) filter(where pre_status='APPROVED'),
     'REJECTED',count(*) filter(where pre_status='REJECTED'),
     'PASSED',count(*) filter(where pre_status='APPROVED' and post_status='PASSED'),
     'REVIEW',count(*) filter(where pre_status='APPROVED' and post_status='REVIEW'),
     'FAILED',count(*) filter(where post_status='FAILED')) from all_volunteers),
  'byCompany',(select coalesce(jsonb_agg(jsonb_build_object(
     'company',company,'students',students,'passed',passed,'notPassed',not_passed,'hours',hours
    ) order by company),'[]'::jsonb) from company_rows),
  'byGrade',(select coalesce(jsonb_agg(jsonb_build_object(
     'grade',grade_level,'students',students,'passed',passed,'hours',hours
    ) order by grade_level),'[]'::jsonb) from grade_rows),
  'byType',(select coalesce(jsonb_agg(jsonb_build_object(
     'type',activity_type,'activities',activities,'hours',hours
    ) order by activity_type),'[]'::jsonb) from type_rows),
  'topVolunteers',(select coalesce(jsonb_agg(to_jsonb(t) order by t.hours desc),'[]'::jsonb)
     from (select student_code,full_name,company,completed,round(minutes::numeric/60,1) as hours
       from scoped_progress where minutes>0 order by minutes desc,student_code limit 5) t),
  'riskStudents',(select coalesce(jsonb_agg(to_jsonb(t) order by t.present_rate,t.total desc),'[]'::jsonb)
     from (select s.student_code,s.full_name,s.company,a.total,a.present,
         round(100.0*a.present/nullif(a.total,0),1) as present_rate
       from scoped_progress s join attendance_student a on a.student_code=s.student_code
       where a.total>0 order by present_rate asc,a.total desc,s.student_code limit 8) t)
);
$$;
REVOKE ALL ON FUNCTION public.sa_rotc_dashboard_v2(text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_dashboard_v2(text,text,integer) TO service_role;


-- Atomic editing for already-published announcements. Pending registrations follow the changed announcement;
-- approved or reviewed student history is never silently rewritten.
CREATE OR REPLACE FUNCTION public.sa_rotc_update_published_activity(p_year text,p_id uuid,p_payload jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE original public.sa_rotc_activities%ROWTYPE;
        participants bigint;
        reviewed bigint;
        details_changed boolean;
        desired_start time;
        desired_end time;
BEGIN
 SELECT * INTO original FROM public.sa_rotc_activities
 WHERE id=p_id AND academic_year=p_year FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ไม่พบประกาศกิจกรรม'; END IF;
 desired_start=NULLIF(p_payload->>'start_time','')::time;
 desired_end=NULLIF(p_payload->>'end_time','')::time;
 details_changed=original.title IS DISTINCT FROM (p_payload->>'title')
   OR original.activity_date IS DISTINCT FROM (p_payload->>'activity_date')::date
   OR original.activity_type IS DISTINCT FROM (p_payload->>'activity_type')
   OR original.minutes IS DISTINCT FROM (p_payload->>'minutes')::integer
   OR original.start_time IS DISTINCT FROM desired_start
   OR original.end_time IS DISTINCT FROM desired_end
   OR original.location IS DISTINCT FROM (p_payload->>'location')
   OR original.company IS DISTINCT FROM (p_payload->>'company');
 SELECT count(*),count(*) FILTER(WHERE pre_status<>'PENDING' OR post_status<>'NOT_SUBMITTED')
 INTO participants,reviewed FROM public.sa_rotc_volunteers WHERE activity_id=p_id AND pre_status<>'REJECTED';
 IF participants>(p_payload->>'capacity')::integer THEN
   RAISE EXCEPTION 'จำนวนรับน้อยกว่าจำนวนผู้สมัครปัจจุบัน % คน',participants;
 END IF;
 IF participants>0 AND original.company IS DISTINCT FROM (p_payload->>'company') THEN
   RAISE EXCEPTION 'มีผู้สมัครแล้ว ไม่อนุญาตให้เปลี่ยนกองร้อยของประกาศ';
 END IF;
 IF reviewed>0 AND details_changed THEN
   RAISE EXCEPTION 'มีผู้สมัครที่ครูตรวจแล้ว จึงเปลี่ยนรายละเอียดย้อนหลังไม่ได้ (เปลี่ยนสถานะและจำนวนรับได้)';
 END IF;
 IF participants>0 AND details_changed THEN
   UPDATE public.sa_rotc_volunteers SET
     activity_name=p_payload->>'title',activity_type=p_payload->>'activity_type',
     activity_date=(p_payload->>'activity_date')::date,
     location=p_payload->>'location',minutes_requested=(p_payload->>'minutes')::integer,
     updated_at=now()
   WHERE activity_id=p_id AND pre_status='PENDING' AND post_status='NOT_SUBMITTED';
 END IF;
 UPDATE public.sa_rotc_activities SET
   title=p_payload->>'title',activity_type=p_payload->>'activity_type',
   activity_date=(p_payload->>'activity_date')::date,
   start_time=desired_start,end_time=desired_end,
   minutes=(p_payload->>'minutes')::integer,location=p_payload->>'location',
   capacity=(p_payload->>'capacity')::integer,company=p_payload->>'company',
   status=p_payload->>'status',updated_at=now()
 WHERE id=p_id AND academic_year=p_year;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.sa_rotc_update_published_activity(text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_update_published_activity(text,uuid,jsonb) TO service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';


-- ========= PART 2 / SA55.10.2 (นับกิจกรรมตามลำดับ) =========

-- SA55.10.2: นับการประเมิน นศท. ตามลำดับกิจกรรมที่ผ่านจริง ไม่ใช่วันที่แบ่งเทอม
-- Apply AFTER sql/SA55/11-semester-evaluation.sql from SA55.10.
-- No deletes, updates to records, or data reimports. Only replaces the progress function.
-- Back up the Supabase database first.
BEGIN;
CREATE OR REPLACE FUNCTION public.sa_rotc_term_progress(p_year text,p_codes text[])
RETURNS TABLE(student_code text, term1_total integer,term2_total integer,
  term1_counted integer,term2_counted integer,term1_extra integer,term2_extra integer,
  term1_minutes bigint,term2_minutes bigint,unassigned_total integer,
  term1_passed boolean,term2_passed boolean,year_passed boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH codes AS (
  SELECT DISTINCT unnest(p_codes) AS student_code
), eligible AS (
  SELECT v.student_code,v.id,v.activity_id,v.activity_date,v.activity_name,v.location,v.created_at,
         coalesce(v.minutes_awarded,v.minutes_requested,0)::bigint AS earned_minutes,
         CASE WHEN v.activity_id IS NOT NULL THEN 'ACT:'||v.activity_id::text
              ELSE 'SELF:'||md5(concat_ws('|',coalesce(v.activity_date::text,''),
                lower(trim(coalesce(v.activity_name,''))),lower(trim(coalesce(v.location,''))))) END AS dedup_key
  FROM public.sa_rotc_volunteers v
  JOIN codes c ON c.student_code=v.student_code
  WHERE v.academic_year=p_year AND v.pre_status='APPROVED' AND v.post_status='PASSED'
    AND coalesce(v.minutes_awarded,v.minutes_requested,0)>0
), distinct_approved AS (
  -- Same announced activity, or identical self-reported date/name/location, is counted just once PER YEAR.
  SELECT DISTINCT ON (student_code,dedup_key) *
  FROM eligible
  ORDER BY student_code,dedup_key,activity_date NULLS LAST,created_at NULLS LAST,id
), ranked AS (
  SELECT a.*,
         row_number() OVER (PARTITION BY a.student_code
           ORDER BY a.activity_date NULLS LAST,a.created_at NULLS LAST,a.id) AS activity_no
  FROM distinct_approved a
), progress AS (
  SELECT student_code,
    count(*) FILTER (WHERE activity_no BETWEEN 1 AND 5)::integer AS first_five,
    count(*) FILTER (WHERE activity_no BETWEEN 6 AND 10)::integer AS second_five,
    count(*) FILTER (WHERE activity_no > 10)::integer AS extra_count,
    coalesce(sum(earned_minutes) FILTER (WHERE activity_no BETWEEN 1 AND 5),0)::bigint AS minutes_first,
    coalesce(sum(earned_minutes) FILTER (WHERE activity_no BETWEEN 6 AND 10),0)::bigint AS minutes_second
  FROM ranked GROUP BY student_code
)
SELECT c.student_code,
  coalesce(p.first_five,0),coalesce(p.second_five,0),
  coalesce(p.first_five,0),coalesce(p.second_five,0),
  0::integer,coalesce(p.extra_count,0),
  coalesce(p.minutes_first,0),coalesce(p.minutes_second,0),
  0::integer,
  coalesce(p.first_five,0)=5,coalesce(p.second_five,0)=5,
  (coalesce(p.first_five,0)=5 AND coalesce(p.second_five,0)=5)
FROM codes c LEFT JOIN progress p USING(student_code);
$$;
REVOKE ALL ON FUNCTION public.sa_rotc_term_progress(text,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_term_progress(text,text[]) TO service_role;
COMMIT;

NOTIFY pgrst, 'reload schema';
