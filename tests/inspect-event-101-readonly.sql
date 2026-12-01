-- READ ONLY: inspect why 4 registered entries are not all present in session #101.
-- Does not insert/approve/promote anyone. Run as Supabase SQL Editor administrator.
WITH target AS (
 SELECT r.session_id,r.event_id,r.kind,r.phase,r.state,ss.session_number
 FROM public.sports_ath_rounds r
 JOIN public.sports_schedule_sessions ss ON ss.id=r.session_id AND ss.event_id=r.event_id
 JOIN public.sports_events ev ON ev.id=r.event_id
 JOIN public.sports_competitions c ON c.id=ev.competition_id
 WHERE c.slug='phayao-secondary-group-sports-2569'
   AND ss.session_number::text='101'
 ORDER BY ss.session_date LIMIT 1
), entries AS (
 SELECT e.id,e.status,e.school_id,sc.name AS school_name,
   coalesce(jsonb_array_length(public.sports_ath_roster(e.id)),0) AS valid_roster_count,
   EXISTS(SELECT 1 FROM public.sports_ath_people p WHERE p.session_id=t.session_id AND p.entry_id=e.id) AS assigned,
   EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=t.event_id AND q.phase='qualifying') AS qualifying_exists,
   EXISTS(SELECT 1 FROM public.sports_ath_people p
      JOIN public.sports_ath_rounds q ON q.session_id=p.session_id
      WHERE q.event_id=t.event_id AND q.phase='qualifying' AND q.state='finished'
        AND p.entry_id=e.id AND p.qualified AND p.roster=public.sports_ath_roster(e.id)) AS qualified,
   EXISTS(SELECT 1 FROM public.sports_ath_rounds q WHERE q.event_id=t.event_id AND q.phase='qualifying' AND q.state<>'finished') AS qualifying_unfinished,
   t.kind,t.phase,t.state
 FROM target t JOIN public.sports_entries e ON e.event_id=t.event_id
 JOIN public.sports_schools sc ON sc.id=e.school_id
 WHERE e.status IN ('approved','submitted')
)
SELECT id AS entry_id,school_name,status,valid_roster_count,assigned,
 CASE
  WHEN assigned THEN 'เข้ารอบแล้ว'
  WHEN valid_roster_count <> CASE WHEN kind='relay' THEN 4 ELSE 1 END THEN 'ใบสมัครมีรายชื่อไม่ครบตามชนิดรายการ'
  WHEN phase='final' AND qualifying_unfinished THEN 'มีรอบคัดเลือกที่ยังไม่จบ'
  WHEN phase='final' AND qualifying_exists AND NOT qualified THEN 'ยังไม่ยืนยันว่าผ่านรอบคัดเลือก'
  WHEN state NOT IN ('waiting','open') THEN 'รอบถูกปิด/จบแล้ว ไม่ซิงก์เพิ่มอัตโนมัติ'
  ELSE 'พร้อมซิงก์เพิ่มเติม (ต้องใช้บัญชีเจ้าหน้าที่ที่ได้รับสิทธิ์)'
 END AS diagnosis
FROM entries ORDER BY assigned DESC,school_name,id;

-- Review all actual rounds for this event; the source program for #101 lists a final only.
SELECT ss.session_number,ss.round_name,r.phase,r.state,ss.status
FROM public.sports_schedule_sessions ss
JOIN public.sports_ath_rounds r ON r.session_id=ss.id
WHERE r.event_id=(SELECT r.event_id FROM public.sports_ath_rounds r
  JOIN public.sports_schedule_sessions ss ON ss.id=r.session_id
  JOIN public.sports_events ev ON ev.id=r.event_id
  JOIN public.sports_competitions c ON c.id=ev.competition_id
  WHERE c.slug='phayao-secondary-group-sports-2569' AND ss.session_number::text='101' LIMIT 1)
ORDER BY ss.session_date,ss.start_time;
