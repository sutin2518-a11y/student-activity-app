-- v33.59.3d.2.2: replace FAILED migration 098; preserve 8 audit and 8 assignment rows before retiring obsolete events.
-- Official PDF 25 Nov 2569 (5 pages): 54 events, 84 sessions. Never re-run old seed or SQL 047.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
LOCK TABLE public.sports_events IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.sports_schedule_sessions, public.sports_ath_rounds IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE _ath98_expected(session_number text PRIMARY KEY,event_code text,sport_name text,session_date date,report_time time,start_time time,round_name text,kind text,phase text) ON COMMIT DROP;
INSERT INTO _ath98_expected VALUES
('101','GS3-AT-001','กรีฑา กระโดดไกล ไม่จำกัดอายุ ชาย',DATE '2026-12-09',TIME '08:30',TIME '09:00','ชิงชนะเลิศ','field','final'),
('102','GS3-AT-002','กรีฑา ทุ่มน้ำหนัก ไม่จำกัดอายุ หญิง',DATE '2026-12-09',TIME '08:30',TIME '09:00','ชิงชนะเลิศ','field','final'),
('103','GS3-AT-003','กรีฑา วิ่ง 1,500 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-09',TIME '08:30',TIME '09:00','ชิงชนะเลิศ','track','final'),
('104','GS3-AT-004','กรีฑา วิ่ง 1,500 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-09',TIME '08:40',TIME '09:10','ชิงชนะเลิศ','track','final'),
('105','GS3-AT-005','กรีฑา วิ่ง 1,500 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-09',TIME '08:50',TIME '09:20','ชิงชนะเลิศ','track','final'),
('106','GS3-AT-006','กรีฑา วิ่ง 1,500 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-09',TIME '09:00',TIME '09:30','ชิงชนะเลิศ','track','final'),
('107','GS3-AT-007','กรีฑา วิ่ง 600 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-09',TIME '09:10',TIME '09:40','ชิงชนะเลิศ','track','final'),
('108','GS3-AT-008','กรีฑา วิ่ง 600 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-09',TIME '09:20',TIME '09:50','ชิงชนะเลิศ','track','final'),
('109','GS3-AT-009','กรีฑา กระโดดไกล ไม่เกิน 13 ปี ชาย',DATE '2026-12-09',TIME '09:30',TIME '10:00','ชิงชนะเลิศ','field','final'),
('110','GS3-AT-012','กรีฑา วิ่ง 200 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-09',TIME '09:30',TIME '10:00','คัดเลือก','track','qualifying'),
('111','GS3-AT-011','กรีฑา วิ่ง 200 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-09',TIME '09:40',TIME '10:10','คัดเลือก','track','qualifying'),
('112','GS3-AT-023','กรีฑา วิ่ง 200 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-09',TIME '09:50',TIME '10:20','คัดเลือก','track','qualifying'),
('113','GS3-AT-013','กรีฑา วิ่ง 200 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-09',TIME '10:00',TIME '10:30','คัดเลือก','track','qualifying'),
('114','GS3-AT-015','กรีฑา วิ่ง 4x300 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-09',TIME '10:10',TIME '10:40','คัดเลือก','relay','qualifying'),
('115','GS3-AT-025','กรีฑา วิ่ง 4x300 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-09',TIME '10:20',TIME '10:50','คัดเลือก','relay','qualifying'),
('116','GS3-AT-016','กรีฑา เขย่งก้าวกระโดด ไม่เกิน 15 ปี หญิง',DATE '2026-12-09',TIME '10:30',TIME '11:00','ชิงชนะเลิศ','field','final'),
('117','GS3-AT-017','กรีฑา วิ่ง 4x400 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-09',TIME '10:30',TIME '11:00','คัดเลือก','relay','qualifying'),
('118','GS3-AT-018','กรีฑา วิ่ง 4x400 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-09',TIME '10:40',TIME '11:10','คัดเลือก','relay','qualifying'),
('119','GS3-AT-019','กรีฑา วิ่ง 4x400 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-09',TIME '10:50',TIME '11:20','คัดเลือก','relay','qualifying'),
('120','GS3-AT-020','กรีฑา วิ่ง 4x400 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-09',TIME '11:00',TIME '11:30','คัดเลือก','relay','qualifying'),
('121','GS3-AT-021','กรีฑา กระโดดไกล ไม่เกิน 15 ปี ชาย',DATE '2026-12-09',TIME '13:00',TIME '13:30','ชิงชนะเลิศ','field','final'),
('122','GS3-AT-022','กรีฑา ทุ่มน้ำหนัก ไม่เกิน 15 ปี หญิง',DATE '2026-12-09',TIME '13:00',TIME '13:30','ชิงชนะเลิศ','field','final'),
('123','GS3-AT-011','กรีฑา วิ่ง 200 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-09',TIME '13:00',TIME '13:30','ชิงชนะเลิศ','track','final'),
('124','GS3-AT-012','กรีฑา วิ่ง 200 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-09',TIME '13:10',TIME '13:40','ชิงชนะเลิศ','track','final'),
('125','GS3-AT-013','กรีฑา วิ่ง 200 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-09',TIME '13:20',TIME '13:50','ชิงชนะเลิศ','track','final'),
('126','GS3-AT-023','กรีฑา วิ่ง 200 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-09',TIME '13:30',TIME '14:00','ชิงชนะเลิศ','track','final'),
('127','GS3-AT-024','กรีฑา เขย่งก้าวกระโดด ไม่เกิน 15 ปี ชาย',DATE '2026-12-09',TIME '13:40',TIME '14:10','ชิงชนะเลิศ','field','final'),
('128','GS3-AT-025','กรีฑา วิ่ง 4x300 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-09',TIME '13:40',TIME '14:10','ชิงชนะเลิศ','relay','final'),
('129','GS3-AT-015','กรีฑา วิ่ง 4x300 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-09',TIME '13:50',TIME '14:20','ชิงชนะเลิศ','relay','final'),
('130','GS3-AT-017','กรีฑา วิ่ง 4x400 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-09',TIME '14:00',TIME '14:30','ชิงชนะเลิศ','relay','final'),
('131','GS3-AT-018','กรีฑา วิ่ง 4x400 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-09',TIME '14:10',TIME '14:40','ชิงชนะเลิศ','relay','final'),
('132','GS3-AT-019','กรีฑา วิ่ง 4x400 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-09',TIME '14:20',TIME '14:50','ชิงชนะเลิศ','relay','final'),
('133','GS3-AT-020','กรีฑา วิ่ง 4x400 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-09',TIME '14:30',TIME '15:00','ชิงชนะเลิศ','relay','final'),
('201','GS3-AT-026','กรีฑา กระโดดไกล ไม่เกิน 15 ปี หญิง',DATE '2026-12-10',TIME '08:30',TIME '09:00','ชิงชนะเลิศ','field','final'),
('202','GS3-AT-027','กรีฑา วิ่ง 300 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-10',TIME '08:30',TIME '09:00','คัดเลือก','track','qualifying'),
('203','GS3-AT-028','กรีฑา วิ่ง 300 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-10',TIME '08:40',TIME '09:10','คัดเลือก','track','qualifying'),
('204','GS3-AT-029','กรีฑา วิ่ง 60 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-10',TIME '08:50',TIME '09:20','คัดเลือก','track','qualifying'),
('205','GS3-AT-030','กรีฑา วิ่ง 60 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-10',TIME '09:00',TIME '09:30','คัดเลือก','track','qualifying'),
('206','GS3-AT-031','กรีฑา วิ่ง 400 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-10',TIME '09:10',TIME '09:40','คัดเลือก','track','qualifying'),
('207','GS3-AT-032','กรีฑา วิ่ง 400 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-10',TIME '09:20',TIME '09:50','คัดเลือก','track','qualifying'),
('208','GS3-AT-033','กรีฑา วิ่ง 400 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-10',TIME '09:30',TIME '10:00','คัดเลือก','track','qualifying'),
('209','GS3-AT-034','กรีฑา วิ่ง 400 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-10',TIME '09:40',TIME '10:10','คัดเลือก','track','qualifying'),
('210','GS3-AT-035','กรีฑา เขย่งก้าวกระโดด ไม่จำกัดอายุ ชาย',DATE '2026-12-10',TIME '09:50',TIME '10:20','ชิงชนะเลิศ','field','final'),
('211','GS3-AT-036','กรีฑา วิ่ง 100 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-10',TIME '09:50',TIME '10:20','คัดเลือก','track','qualifying'),
('212','GS3-AT-037','กรีฑา วิ่ง 100 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-10',TIME '10:00',TIME '10:30','คัดเลือก','track','qualifying'),
('213','GS3-AT-038','กรีฑา วิ่ง 100 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-10',TIME '10:10',TIME '10:40','คัดเลือก','track','qualifying'),
('214','GS3-AT-039','กรีฑา วิ่ง 100 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-10',TIME '10:20',TIME '10:50','คัดเลือก','track','qualifying'),
('215','GS3-AT-040','กรีฑา วิ่ง 100 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-10',TIME '10:30',TIME '11:00','คัดเลือก','track','qualifying'),
('216','GS3-AT-041','กรีฑา วิ่ง 100 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-10',TIME '10:40',TIME '11:10','คัดเลือก','track','qualifying'),
('217','GS3-AT-027','กรีฑา วิ่ง 300 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-10',TIME '10:50',TIME '11:20','ชิงชนะเลิศ','track','final'),
('218','GS3-AT-028','กรีฑา วิ่ง 300 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-10',TIME '11:00',TIME '11:30','ชิงชนะเลิศ','track','final'),
('219','GS3-AT-042','กรีฑา กระโดดไกล ไม่จำกัดอายุ หญิง',DATE '2026-12-10',TIME '13:00',TIME '13:30','ชิงชนะเลิศ','field','final'),
('220','GS3-AT-043','กรีฑา ทุ่มน้ำหนัก ไม่เกิน 15 ปี ชาย',DATE '2026-12-10',TIME '13:00',TIME '13:30','ชิงชนะเลิศ','field','final'),
('221','GS3-AT-029','กรีฑา วิ่ง 60 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-10',TIME '13:00',TIME '13:30','ชิงชนะเลิศ','track','final'),
('222','GS3-AT-030','กรีฑา วิ่ง 60 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-10',TIME '13:10',TIME '13:40','ชิงชนะเลิศ','track','final'),
('223','GS3-AT-031','กรีฑา วิ่ง 400 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-10',TIME '13:20',TIME '13:50','ชิงชนะเลิศ','track','final'),
('224','GS3-AT-032','กรีฑา วิ่ง 400 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-10',TIME '13:30',TIME '14:00','ชิงชนะเลิศ','track','final'),
('225','GS3-AT-033','กรีฑา วิ่ง 400 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-10',TIME '13:40',TIME '14:10','ชิงชนะเลิศ','track','final'),
('226','GS3-AT-034','กรีฑา วิ่ง 400 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-10',TIME '13:50',TIME '14:20','ชิงชนะเลิศ','track','final'),
('227','GS3-AT-044','กรีฑา เขย่งก้าวกระโดด ไม่จำกัดอายุ หญิง',DATE '2026-12-10',TIME '13:50',TIME '14:20','ชิงชนะเลิศ','field','final'),
('228','GS3-AT-045','กรีฑา วิ่ง 4x100 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-10',TIME '14:00',TIME '14:30','คัดเลือก','relay','qualifying'),
('229','GS3-AT-046','กรีฑา วิ่ง 4x100 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-10',TIME '14:10',TIME '14:40','คัดเลือก','relay','qualifying'),
('230','GS3-AT-047','กรีฑา วิ่ง 4x100 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-10',TIME '14:20',TIME '14:50','คัดเลือก','relay','qualifying'),
('231','GS3-AT-048','กรีฑา วิ่ง 4x100 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-10',TIME '14:30',TIME '15:00','คัดเลือก','relay','qualifying'),
('232','GS3-AT-049','กรีฑา วิ่ง 4x100 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-10',TIME '14:40',TIME '15:10','คัดเลือก','relay','qualifying'),
('233','GS3-AT-050','กรีฑา วิ่ง 4x100 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-10',TIME '14:50',TIME '15:20','คัดเลือก','relay','qualifying'),
('301','GS3-AT-051','กรีฑา กระโดดไกล ไม่เกิน 13 ปี หญิง',DATE '2026-12-11',TIME '12:30',TIME '13:00','ชิงชนะเลิศ','field','final'),
('302','GS3-AT-052','กรีฑา ทุ่มน้ำหนัก ไม่จำกัดอายุ ชาย',DATE '2026-12-11',TIME '12:30',TIME '13:00','ชิงชนะเลิศ','field','final'),
('303','GS3-AT-036','กรีฑา วิ่ง 100 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-11',TIME '12:30',TIME '13:00','ชิงชนะเลิศ','track','final'),
('304','GS3-AT-037','กรีฑา วิ่ง 100 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-11',TIME '12:35',TIME '13:05','ชิงชนะเลิศ','track','final'),
('305','GS3-AT-038','กรีฑา วิ่ง 100 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-11',TIME '12:40',TIME '13:10','ชิงชนะเลิศ','track','final'),
('306','GS3-AT-039','กรีฑา วิ่ง 100 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-11',TIME '12:45',TIME '13:15','ชิงชนะเลิศ','track','final'),
('307','GS3-AT-040','กรีฑา วิ่ง 100 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-11',TIME '12:50',TIME '13:20','ชิงชนะเลิศ','track','final'),
('308','GS3-AT-041','กรีฑา วิ่ง 100 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-11',TIME '12:55',TIME '13:25','ชิงชนะเลิศ','track','final'),
('309','GS3-AT-053','กรีฑา วิ่ง 800 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-11',TIME '13:00',TIME '13:30','ชิงชนะเลิศ','track','final'),
('310','GS3-AT-054','กรีฑา วิ่ง 800 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-11',TIME '13:10',TIME '13:40','ชิงชนะเลิศ','track','final'),
('311','GS3-AT-055','กรีฑา วิ่ง 800 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-11',TIME '13:20',TIME '13:50','ชิงชนะเลิศ','track','final'),
('312','GS3-AT-056','กรีฑา วิ่ง 800 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-11',TIME '13:30',TIME '14:00','ชิงชนะเลิศ','track','final'),
('313','GS3-AT-045','กรีฑา วิ่ง 4x100 เมตร ไม่เกิน 13 ปี หญิง',DATE '2026-12-11',TIME '13:40',TIME '14:10','ชิงชนะเลิศ','relay','final'),
('314','GS3-AT-046','กรีฑา วิ่ง 4x100 เมตร ไม่เกิน 13 ปี ชาย',DATE '2026-12-11',TIME '13:50',TIME '14:20','ชิงชนะเลิศ','relay','final'),
('315','GS3-AT-047','กรีฑา วิ่ง 4x100 เมตร ไม่เกิน 15 ปี หญิง',DATE '2026-12-11',TIME '14:00',TIME '14:30','ชิงชนะเลิศ','relay','final'),
('316','GS3-AT-048','กรีฑา วิ่ง 4x100 เมตร ไม่เกิน 15 ปี ชาย',DATE '2026-12-11',TIME '14:10',TIME '14:40','ชิงชนะเลิศ','relay','final'),
('317','GS3-AT-049','กรีฑา วิ่ง 4x100 เมตร ไม่จำกัดอายุ หญิง',DATE '2026-12-11',TIME '14:20',TIME '14:50','ชิงชนะเลิศ','relay','final'),
('318','GS3-AT-050','กรีฑา วิ่ง 4x100 เมตร ไม่จำกัดอายุ ชาย',DATE '2026-12-11',TIME '14:30',TIME '15:00','ชิงชนะเลิศ','relay','final');
DO $guard$
DECLARE comp uuid; fk record; tbl record; predicate text; linked boolean; n int; target_count int; audit_count int; archived_count int; referee_count int;
BEGIN
 SELECT id INTO STRICT comp FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 -- Exact identity check; do not delete an event whose code has been repurposed.
 IF EXISTS (SELECT 1 FROM public.sports_events e WHERE e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014') AND
  (e.event_type IS DISTINCT FROM 'athletics' OR e.sport_name IS DISTINCT FROM CASE e.event_code WHEN 'GS3-AT-010' THEN 'กรีฑา วิ่ง 200 เมตร ไม่เกิน 13 ปี ชาย' ELSE 'กรีฑา วิ่ง 4x300 เมตร ไม่จำกัดอายุ ชาย' END)) THEN
  RAISE EXCEPTION 'STOP: obsolete code identity mismatch'; END IF;
 SELECT count(*) INTO target_count FROM public.sports_events WHERE competition_id=comp AND event_code IN ('GS3-AT-010','GS3-AT-014');
 IF target_count NOT IN (0,2) THEN RAISE EXCEPTION 'STOP: expected two obsolete events or neither; found %',target_count; END IF;
 -- The remaining event codes and names must be exactly the 54 official ones.
 IF EXISTS ((SELECT DISTINCT event_code,sport_name FROM _ath98_expected EXCEPT SELECT event_code,sport_name FROM public.sports_events WHERE competition_id=comp AND event_type='athletics' AND event_code NOT IN ('GS3-AT-010','GS3-AT-014'))
 UNION ALL (SELECT event_code,sport_name FROM public.sports_events WHERE competition_id=comp AND event_type='athletics' AND event_code NOT IN ('GS3-AT-010','GS3-AT-014') EXCEPT SELECT DISTINCT event_code,sport_name FROM _ath98_expected))
 OR (SELECT count(*) FROM public.sports_events WHERE competition_id=comp AND event_type='athletics')<>54+target_count THEN RAISE EXCEPTION 'STOP: athletics event set differs from official PDF'; END IF;
 -- Compare all 84 sessions in both directions (including duplicate counts and round kind/phase).
 IF EXISTS (WITH actual AS (SELECT s.session_number, e.event_code, e.sport_name, s.session_date, s.report_time, s.start_time, s.round_name,
       r.kind, r.phase
FROM public.sports_schedule_sessions s
JOIN public.sports_events e ON e.id=s.event_id AND e.competition_id=s.competition_id
JOIN public.sports_competitions c ON c.id=e.competition_id
LEFT JOIN public.sports_ath_rounds r ON r.session_id=s.id AND r.event_id=e.id
WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_type='athletics'
  AND s.status<>'cancelled' )
  (SELECT * FROM _ath98_expected EXCEPT ALL SELECT * FROM actual)
  UNION ALL (SELECT * FROM actual EXCEPT ALL SELECT * FROM _ath98_expected)) THEN
  RAISE EXCEPTION 'STOP: live schedule differs from official PDF; run read-only audit'; END IF;
 IF (SELECT count(*) FROM public.sports_schedule_sessions s JOIN public.sports_events e ON e.id=s.event_id WHERE e.competition_id=comp AND e.event_type='athletics')<>84
 OR (SELECT count(*) FROM public.sports_ath_rounds r JOIN public.sports_events e ON e.id=r.event_id WHERE e.competition_id=comp AND e.event_type='athletics')<>84 THEN RAISE EXCEPTION 'STOP: unexpected athletics sessions/rounds including cancelled'; END IF;
 IF target_count=0 THEN RAISE NOTICE 'Already clean: 54 events / 84 sessions'; RETURN; END IF;
 -- Only approved exceptions: four audit rows and four active assignment rows per obsolete event.
 -- All DDL and data movement are inside this same transaction; any later STOP rolls everything back.
 LOCK TABLE public.sports_event_referee_audit, public.sports_event_referees IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE contype='f' AND confrelid='public.sports_event_referee_audit'::regclass)
 OR EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.sports_event_referee_audit'::regclass AND NOT tgisinternal AND tgenabled<>'D') THEN
   RAISE EXCEPTION 'STOP: unexpected audit dependencies or triggers; inspect manually';
 END IF;
 IF EXISTS (SELECT 1 FROM public.sports_events e LEFT JOIN public.sports_event_referee_audit a ON a.event_id=e.id
   WHERE e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014')
   GROUP BY e.id HAVING count(a.event_id)<>4) THEN
   RAISE EXCEPTION 'STOP: audit count changed; expected 4 rows per event';
 END IF;
 IF EXISTS (SELECT 1 FROM public.sports_event_referee_audit a JOIN public.sports_events e ON e.id=a.event_id
   WHERE e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014') AND a.competition_id IS DISTINCT FROM comp) THEN
   RAISE EXCEPTION 'STOP: audit competition mismatch';
 END IF;
 -- Verify the newly discovered assignment rows before archiving anything.
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE contype='f' AND confrelid='public.sports_event_referees'::regclass)
 OR EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.sports_event_referees'::regclass AND NOT tgisinternal AND tgenabled<>'D') THEN
   RAISE EXCEPTION 'STOP: unexpected assignment dependencies or triggers';
 END IF;
 IF EXISTS (SELECT 1 FROM public.sports_events e LEFT JOIN public.sports_event_referees a ON a.event_id=e.id
   WHERE e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014')
   GROUP BY e.id HAVING count(a.event_id)<>4 OR count(a.event_id) FILTER (WHERE a.is_active IS TRUE)<>4) THEN
   RAISE EXCEPTION 'STOP: assignment count or active status changed; expected 4 active rows per event';
 END IF;
 IF EXISTS (SELECT 1 FROM public.sports_event_referees a JOIN public.sports_events e ON e.id=a.event_id
   WHERE e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014') AND a.competition_id IS DISTINCT FROM comp) THEN
   RAISE EXCEPTION 'STOP: assignment competition mismatch';
 END IF;
 -- Dedicated, non-public archive. No FK to the retired events; store their full original JSON snapshots.
 -- Intentionally fail if this schema already exists while obsolete events still exist.
 CREATE SCHEMA sports_archive_098;
 REVOKE ALL ON SCHEMA sports_archive_098 FROM PUBLIC, anon, authenticated;
 CREATE TABLE sports_archive_098.referee_audit (
   source_audit_id bigint PRIMARY KEY,
   event_code text NOT NULL,
   event_snapshot jsonb NOT NULL,
   audit_snapshot jsonb NOT NULL,
   archived_at timestamptz NOT NULL DEFAULT now()
 );
 ALTER TABLE sports_archive_098.referee_audit ENABLE ROW LEVEL SECURITY;
 REVOKE ALL ON TABLE sports_archive_098.referee_audit FROM PUBLIC, anon, authenticated;
 INSERT INTO sports_archive_098.referee_audit(source_audit_id,event_code,event_snapshot,audit_snapshot)
 SELECT a.id,e.event_code,to_jsonb(e),to_jsonb(a)
 FROM public.sports_event_referee_audit a JOIN public.sports_events e ON e.id=a.event_id
 WHERE e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014');
 GET DIAGNOSTICS archived_count=ROW_COUNT;
 IF archived_count<>8 OR EXISTS (
   SELECT 1 FROM public.sports_event_referee_audit a JOIN public.sports_events e ON e.id=a.event_id
   LEFT JOIN sports_archive_098.referee_audit b ON b.source_audit_id=a.id
   WHERE e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014')
   AND (b.audit_snapshot IS DISTINCT FROM to_jsonb(a) OR b.event_snapshot IS DISTINCT FROM to_jsonb(e) OR b.event_code IS DISTINCT FROM e.event_code)
 ) THEN RAISE EXCEPTION 'STOP: archive verification failed'; END IF;
 -- The original assignment key is (event_id,email). Preserve each full row and event snapshot.
 CREATE TABLE sports_archive_098.referee_assignments (
   source_event_id uuid NOT NULL,
   source_email text NOT NULL,
   event_code text NOT NULL,
   event_snapshot jsonb NOT NULL,
   assignment_snapshot jsonb NOT NULL,
   archived_at timestamptz NOT NULL DEFAULT now(),
   PRIMARY KEY (source_event_id,source_email)
 );
 ALTER TABLE sports_archive_098.referee_assignments ENABLE ROW LEVEL SECURITY;
 REVOKE ALL ON TABLE sports_archive_098.referee_assignments FROM PUBLIC, anon, authenticated;
 INSERT INTO sports_archive_098.referee_assignments(source_event_id,source_email,event_code,event_snapshot,assignment_snapshot)
 SELECT a.event_id,a.email,e.event_code,to_jsonb(e),to_jsonb(a)
 FROM public.sports_event_referees a JOIN public.sports_events e ON e.id=a.event_id
 WHERE e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014');
 GET DIAGNOSTICS archived_count=ROW_COUNT;
 IF archived_count<>8 OR EXISTS (
   SELECT 1 FROM public.sports_event_referees a JOIN public.sports_events e ON e.id=a.event_id
   LEFT JOIN sports_archive_098.referee_assignments b ON b.source_event_id=a.event_id AND b.source_email=a.email
   WHERE e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014')
   AND (b.assignment_snapshot IS DISTINCT FROM to_jsonb(a) OR b.event_snapshot IS DISTINCT FROM to_jsonb(e) OR b.event_code IS DISTINCT FROM e.event_code)
 ) THEN RAISE EXCEPTION 'STOP: assignment archive verification failed'; END IF;
 DELETE FROM public.sports_event_referees a USING public.sports_events e,sports_archive_098.referee_assignments b
 WHERE a.event_id=e.id AND e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014')
 AND b.source_event_id=a.event_id AND b.source_email=a.email AND b.assignment_snapshot=to_jsonb(a);
 GET DIAGNOSTICS referee_count=ROW_COUNT;
 IF referee_count<>8 THEN RAISE EXCEPTION 'STOP: expected to move 8 assignment rows, got %',referee_count; END IF;
 DELETE FROM public.sports_event_referee_audit a USING public.sports_events e, sports_archive_098.referee_audit b
 WHERE a.event_id=e.id AND e.competition_id=comp AND e.event_code IN ('GS3-AT-010','GS3-AT-014')
 AND b.source_audit_id=a.id AND b.audit_snapshot=to_jsonb(a);
 GET DIAGNOSTICS audit_count=ROW_COUNT;
 IF audit_count<>8 THEN RAISE EXCEPTION 'STOP: expected to move 8 audit rows, got %',audit_count; END IF;
 -- Now apply every original dependency guard. A failure also rolls back the archive and audit deletion.
 -- Block ANY referenced row, even if FK has CASCADE or SET NULL. Lock child tables to prevent races.
 FOR fk IN SELECT k.oid,k.conrelid,k.conkey,k.confkey,ns.nspname AS schema_name,cl.relname AS table_name
  FROM pg_catalog.pg_constraint k JOIN pg_catalog.pg_class cl ON cl.oid=k.conrelid JOIN pg_catalog.pg_namespace ns ON ns.oid=cl.relnamespace
  WHERE k.contype='f' AND k.confrelid='public.sports_events'::regclass ORDER BY ns.nspname,cl.relname,k.oid LOOP
  EXECUTE format('LOCK TABLE %I.%I IN SHARE ROW EXCLUSIVE MODE',fk.schema_name,fk.table_name);
  SELECT string_agg(format('d.%I=e.%I',ca.attname,pa.attname),' AND ' ORDER BY u.ord) INTO predicate
  FROM unnest(fk.conkey,fk.confkey) WITH ORDINALITY AS u(ca_no,pa_no,ord)
  JOIN pg_catalog.pg_attribute ca ON ca.attrelid=fk.conrelid AND ca.attnum=u.ca_no
  JOIN pg_catalog.pg_attribute pa ON pa.attrelid='public.sports_events'::regclass AND pa.attnum=u.pa_no;
  IF predicate IS NULL THEN RAISE EXCEPTION 'STOP: unable to inspect FK %',fk.oid; END IF;
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I d JOIN public.sports_events e ON %s WHERE e.competition_id=$1 AND e.event_code IN (''GS3-AT-010'',''GS3-AT-014''))',fk.schema_name,fk.table_name,predicate) INTO linked USING comp;
  IF linked THEN RAISE EXCEPTION 'STOP: existing dependent data in %.%; no deletion',fk.schema_name,fk.table_name; END IF;
 END LOOP;
 -- Also inspect conventional public sports tables using event_id even without a declared FK.
 FOR tbl IN SELECT ns.nspname AS schema_name,cl.relname AS table_name
  FROM pg_catalog.pg_class cl JOIN pg_catalog.pg_namespace ns ON ns.oid=cl.relnamespace
  JOIN pg_catalog.pg_attribute a ON a.attrelid=cl.oid AND a.attname='event_id' AND a.attnum>0 AND NOT a.attisdropped
  WHERE ns.nspname='public' AND cl.relkind IN ('r','p') AND cl.relname LIKE 'sports\_%' ESCAPE '\' ORDER BY cl.relname LOOP
  EXECUTE format('LOCK TABLE %I.%I IN SHARE ROW EXCLUSIVE MODE',tbl.schema_name,tbl.table_name);
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I d JOIN public.sports_events e ON d.event_id::text=e.id::text WHERE e.competition_id=$1 AND e.event_code IN (''GS3-AT-010'',''GS3-AT-014''))',tbl.schema_name,tbl.table_name) INTO linked USING comp;
  IF linked THEN RAISE EXCEPTION 'STOP: existing event_id data in %.%; no deletion',tbl.schema_name,tbl.table_name; END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.sports_events'::regclass AND NOT tgisinternal AND tgenabled<>'D' AND (tgtype & 8)<>0) THEN
   RAISE EXCEPTION 'STOP: unexpected event DELETE trigger; inspect manually';
 END IF;
 DELETE FROM public.sports_events WHERE competition_id=comp AND event_type='athletics' AND event_code IN ('GS3-AT-010','GS3-AT-014');
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>2 OR (SELECT count(*) FROM public.sports_events WHERE competition_id=comp AND event_type='athletics')<>54 THEN RAISE EXCEPTION 'STOP: unexpected deletion count'; END IF;
 -- Compare all 84 sessions in both directions (including duplicate counts and round kind/phase).
 IF EXISTS (WITH actual AS (SELECT s.session_number, e.event_code, e.sport_name, s.session_date, s.report_time, s.start_time, s.round_name,
       r.kind, r.phase
FROM public.sports_schedule_sessions s
JOIN public.sports_events e ON e.id=s.event_id AND e.competition_id=s.competition_id
JOIN public.sports_competitions c ON c.id=e.competition_id
LEFT JOIN public.sports_ath_rounds r ON r.session_id=s.id AND r.event_id=e.id
WHERE c.slug='phayao-secondary-group-sports-2569' AND e.event_type='athletics'
  AND s.status<>'cancelled' )
  (SELECT * FROM _ath98_expected EXCEPT ALL SELECT * FROM actual)
  UNION ALL (SELECT * FROM actual EXCEPT ALL SELECT * FROM _ath98_expected)) THEN
  RAISE EXCEPTION 'STOP: live schedule differs from official PDF; run read-only audit'; END IF;
 IF (SELECT count(*) FROM public.sports_schedule_sessions s JOIN public.sports_events e ON e.id=s.event_id WHERE e.competition_id=comp AND e.event_type='athletics')<>84
 OR (SELECT count(*) FROM public.sports_ath_rounds r JOIN public.sports_events e ON e.id=r.event_id WHERE e.competition_id=comp AND e.event_type='athletics')<>84 THEN RAISE EXCEPTION 'STOP: unexpected athletics sessions/rounds including cancelled'; END IF;
 RAISE NOTICE 'Archived 8 referee audit rows and 8 assignment rows; removed 2 obsolete events; 54 athletics events / 84 sessions retained';
END $guard$;
COMMIT;
