-- v33.59.3k: move day 1/2/3 to 6/7/9 Dec 2026. Run the read-only preview first.
-- Only RoV in the named competition. No changes to scores, participants, status, times or reset cutoff.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
-- Briefly serialize match/session writes during the migration; no long-running maintenance.
LOCK TABLE public.sports_events,public.sports_esports_matches,public.sports_schedule_sessions IN SHARE ROW EXCLUSIVE MODE;
DO $migration$
DECLARE
 comp uuid;
 ids uuid[];
 marked int;
 nm int;
 ns int;
 marker constant text := '[RoV-108] กำหนดใหม่ 6–7 และ 9 ธันวาคม 2569 (เว้น 8 ธันวาคม)';
BEGIN
 SELECT id INTO STRICT comp FROM public.sports_competitions WHERE slug='phayao-secondary-group-sports-2569';
 SELECT array_agg(id ORDER BY event_code) INTO ids FROM public.sports_events WHERE competition_id=comp AND event_code IN ('GS3-ES-SM','GS3-ES-SF');
 IF coalesce(cardinality(ids),0)<>2 THEN RAISE EXCEPTION 'STOP: expected two RoV events'; END IF;
 SELECT count(*) INTO marked FROM public.sports_events WHERE id=ANY(ids) AND strpos(coalesce(notes,''),marker)>0;
 IF marked=2 THEN
   IF EXISTS(SELECT 1 FROM public.sports_esports_matches WHERE competition_id=comp AND event_id=ANY(ids) AND match_status<>'cancelled' AND scheduled_date NOT IN (DATE '2026-12-06',DATE '2026-12-07',DATE '2026-12-09')) OR EXISTS(SELECT 1 FROM public.sports_schedule_sessions WHERE competition_id=comp AND event_id=ANY(ids) AND status<>'cancelled' AND session_date NOT IN (DATE '2026-12-06',DATE '2026-12-07',DATE '2026-12-09')) THEN RAISE EXCEPTION 'STOP: already migrated, but later schedule differs; inspect manually'; END IF;
   RAISE NOTICE 'SQL 108 already applied; no changes'; RETURN;
 ELSIF marked<>0 THEN RAISE EXCEPTION 'STOP: partial migration marker'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_matches WHERE event_id=ANY(ids)) THEN RAISE EXCEPTION 'STOP: unexpected generic match records; inspect before migration'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_esports_matches WHERE competition_id=comp AND event_id=ANY(ids) AND (match_status='completed' OR score1 IS NOT NULL OR score2 IS NOT NULL)) THEN RAISE EXCEPTION 'STOP: existing RoV results; preserve historical schedule and inspect'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ids) AS t(event_id) WHERE public.sports_award_is_published(t.event_id)) THEN RAISE EXCEPTION 'STOP: awards already published'; END IF;
 IF EXISTS(SELECT 1 FROM public.sports_esports_matches WHERE competition_id=comp AND event_id=ANY(ids) AND match_status<>'cancelled' AND scheduled_date NOT IN (DATE '2026-12-05',DATE '2026-12-06',DATE '2026-12-07')) OR EXISTS(SELECT 1 FROM public.sports_schedule_sessions WHERE competition_id=comp AND event_id=ANY(ids) AND status<>'cancelled' AND session_date NOT IN (DATE '2026-12-05',DATE '2026-12-06',DATE '2026-12-07')) THEN RAISE EXCEPTION 'STOP: non-original dates found; review before moving'; END IF;
 -- Existing history trigger records each updated match.
 PERFORM set_config('app.esports_reason','เลื่อนวันแข่งขัน RoV ตามกำหนดใหม่ 6–7 และ 9 ธันวาคม 2569',true);
 UPDATE public.sports_esports_matches SET scheduled_date=CASE scheduled_date WHEN DATE '2026-12-05' THEN DATE '2026-12-06' WHEN DATE '2026-12-06' THEN DATE '2026-12-07' WHEN DATE '2026-12-07' THEN DATE '2026-12-09' END
 WHERE competition_id=comp AND event_id=ANY(ids) AND match_status<>'cancelled' AND scheduled_date IN (DATE '2026-12-05',DATE '2026-12-06',DATE '2026-12-07');
 GET DIAGNOSTICS nm=ROW_COUNT;
 UPDATE public.sports_schedule_sessions SET session_date=CASE session_date WHEN DATE '2026-12-05' THEN DATE '2026-12-06' WHEN DATE '2026-12-06' THEN DATE '2026-12-07' WHEN DATE '2026-12-07' THEN DATE '2026-12-09' END
 WHERE competition_id=comp AND event_id=ANY(ids) AND status<>'cancelled' AND session_date IN (DATE '2026-12-05',DATE '2026-12-06',DATE '2026-12-07');
 GET DIAGNOSTICS ns=ROW_COUNT;
 UPDATE public.sports_events SET notes=concat_ws(E'\n',nullif(replace(coalesce(notes,''),'แข่งขันวันที่ 5–7 ธันวาคม 2569 ตามหน้าปกและกำหนดการหน้า 8; ','') ,''),marker),updated_at=now() WHERE competition_id=comp AND id=ANY(ids);
 IF EXISTS(SELECT 1 FROM public.sports_esports_matches WHERE competition_id=comp AND event_id=ANY(ids) AND match_status<>'cancelled' AND scheduled_date NOT IN (DATE '2026-12-06',DATE '2026-12-07',DATE '2026-12-09')) OR EXISTS(SELECT 1 FROM public.sports_schedule_sessions WHERE competition_id=comp AND event_id=ANY(ids) AND status<>'cancelled' AND session_date NOT IN (DATE '2026-12-06',DATE '2026-12-07',DATE '2026-12-09')) THEN RAISE EXCEPTION 'STOP: unexpected final date'; END IF;
 RAISE NOTICE 'RoV match dates changed: %, session dates changed: %',nm,ns;
END $migration$;
COMMIT;
SELECT 'READY: v33.59.3k' AS status;
