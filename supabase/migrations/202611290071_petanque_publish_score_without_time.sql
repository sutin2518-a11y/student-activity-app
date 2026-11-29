-- v33.41 / migration 071: Petanque bracket approval without fixed match times/courts.
-- Only explicit admin action can publish. Does not change registration or any result.
-- Uses the existing petanque scoring RPC, which already allows a published,
-- reviewed, non-BYE match only when both real competitors are resolved.
-- Depends on migrations 044, 060/061 (unrelated), and 069. Run once after 070 if using v33.40.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $dependencies$
BEGIN
  IF to_regprocedure('public.sports_petanque_expected(uuid)') IS NULL
     OR to_regprocedure('public.sports_petanque_sync(uuid)') IS NULL
     OR to_regprocedure('public.sports_petanque_save(uuid,timestamp with time zone,jsonb)') IS NULL
     OR to_regprocedure('public.sports_stage3_admin(uuid)') IS NULL
     OR to_regprocedure('public.sports_award_is_published(uuid)') IS NULL
  THEN RAISE EXCEPTION 'Missing petanque dependencies; no data changed'; END IF;
END;
$dependencies$;


-- CRITICAL: the original football_matches CHECK disallows NULL start_time for
-- every published/completed fixture, even PT and TT. We must replace its
-- timing portion with an event-aware trigger; all OTHER sports keep the
-- original date+start requirement. Do not invent times such as 00:00.
DO $relax_original_time_check$
DECLARE
  item record;
BEGIN
  FOR item IN
    SELECT c.conname
    FROM pg_catalog.pg_constraint c
    WHERE c.conrelid='public.sports_football_matches'::regclass
      AND c.contype='c'
      AND pg_catalog.pg_get_constraintdef(c.oid) ILIKE '%status%'
      AND pg_catalog.pg_get_constraintdef(c.oid) ILIKE '%scheduled_date%'
      AND pg_catalog.pg_get_constraintdef(c.oid) ILIKE '%start_time%'
  LOOP
    EXECUTE pg_catalog.format('ALTER TABLE public.sports_football_matches DROP CONSTRAINT %I',item.conname);
  END LOOP;
END;
$relax_original_time_check$;

-- Retain the date constraint for ALL sports including petanque/table tennis.
ALTER TABLE public.sports_football_matches
  DROP CONSTRAINT IF EXISTS sports_football_matches_published_date_v33_41;
ALTER TABLE public.sports_football_matches
  ADD CONSTRAINT sports_football_matches_published_date_v33_41
  CHECK (status NOT IN ('published','completed') OR scheduled_date IS NOT NULL);

CREATE OR REPLACE FUNCTION public.sports_football_match_time_guard_v33_41()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $guard$
DECLARE
  code text;
BEGIN
  IF NEW.status IN ('published','completed') AND NEW.start_time IS NULL THEN
    SELECT e.event_code INTO code FROM public.sports_events e
      WHERE e.id=NEW.event_id AND e.competition_id=NEW.competition_id;
    IF code IS NULL OR code !~ '^GS3-(TT|PT)-' THEN
      RAISE EXCEPTION 'ต้องกำหนดเวลาเริ่มก่อนเผยแพร่/บันทึกผลการแข่งขันกีฬานี้'
        USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$guard$;
REVOKE ALL ON FUNCTION public.sports_football_match_time_guard_v33_41() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sports_football_match_time_guard_v33_41 ON public.sports_football_matches;
CREATE TRIGGER sports_football_match_time_guard_v33_41
  BEFORE INSERT OR UPDATE OF status,scheduled_date,start_time,event_id,competition_id
  ON public.sports_football_matches
  FOR EACH ROW EXECUTE FUNCTION public.sports_football_match_time_guard_v33_41();

CREATE OR REPLACE FUNCTION public.sports_petanque_publish_no_time_v33_41(p_event uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='5s'
AS $function$
DECLARE
  comp uuid;
  ev public.sports_events%rowtype;
  expected_count integer;
  real_count integer;
  new_count integer;
BEGIN
  SELECT id INTO STRICT comp FROM public.sports_competitions
   WHERE slug='phayao-secondary-group-sports-2569';
  IF auth.uid() IS NULL OR NOT public.sports_stage3_admin(comp) THEN
    RAISE EXCEPTION 'เฉพาะแม่แอดมินอนุมัติเผยแพร่โปรแกรมเปตองได้' USING ERRCODE='42501';
  END IF;
  -- Match existing sports publishers: lock competition then event for consistency.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(comp::text),252541);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
  SELECT * INTO STRICT ev FROM public.sports_events
    WHERE id=p_event AND competition_id=comp FOR SHARE;
  IF ev.event_code IS NULL OR ev.event_code NOT IN ('GS3-PT-15M','GS3-PT-15F','GS3-PT-UM','GS3-PT-UF')
    OR ev.status NOT IN ('registration','scheduled','closed')
    OR public.sports_award_is_published(p_event) THEN
    RAISE EXCEPTION 'ไม่ใช่เปตองรุ่นที่รองรับ หรือสถานะรายการ/รางวัลไม่อนุญาต';
  END IF;
  PERFORM 1 FROM public.sports_football_matches
    WHERE event_id=p_event AND competition_id=comp ORDER BY id FOR UPDATE;

  expected_count:=public.sports_petanque_expected(p_event);
  SELECT count(*) INTO real_count FROM public.sports_football_matches
    WHERE event_id=p_event AND competition_id=comp AND NOT petanque_bye;
  IF expected_count IS NULL OR expected_count<=0 OR real_count<>expected_count THEN
    RAISE EXCEPTION 'จำนวนคู่จริงเปตองไม่ตรงต้นฉบับ (%/%); ไม่เปลี่ยนข้อมูล',real_count,expected_count;
  END IF;
  -- Do not silently approve deleted, duplicated, cancelled or malformed fixtures.
  IF EXISTS (
    SELECT 1 FROM public.sports_football_matches m
    WHERE m.event_id=p_event AND m.competition_id=comp AND
    (m.match_no IS NULL OR m.match_no<1 OR m.scheduled_date IS NULL
     OR m.petanque_phase NOT BETWEEN 1 AND 6
     OR btrim(coalesce(m.source_participants,''))=''
     OR btrim(split_part(coalesce(m.source_participants,''),' | ',1))=''
     OR btrim(split_part(coalesce(m.source_participants,''),' | ',2))=''
     OR btrim(coalesce(m.team1_name,''))=''
     OR btrim(coalesce(m.team2_name,''))=''
     OR (NOT m.petanque_bye AND m.status NOT IN ('draft','published','completed'))
     OR (m.petanque_bye AND m.status NOT IN ('draft','cancelled'))
     OR (m.petanque_bye AND split_part(m.source_participants,' | ',2)<>'X'))
  ) OR EXISTS (
    SELECT 1 FROM public.sports_football_matches
    WHERE event_id=p_event AND competition_id=comp
    GROUP BY match_no HAVING count(*)>1
  ) THEN
    RAISE EXCEPTION 'พบคู่แข่งขันไม่ครบ/ซ้ำ/ไม่ตรงสาย หรือสถานะผิดปกติ กรุณาตรวจสอบก่อนอนุมัติ';
  END IF;
  -- Admin's affirmative confirmation constitutes approval of all displayed
  -- organiser notes. No fake times, court numbers, winners or scores are stored.
  -- Existing completed results are NEVER updated here.
  PERFORM public.sports_petanque_sync(p_event);
  SELECT count(*) INTO new_count FROM public.sports_football_matches
    WHERE event_id=p_event AND competition_id=comp AND status='draft' AND NOT petanque_bye;
  UPDATE public.sports_football_matches
     SET petanque_reviewed=true
   WHERE event_id=p_event AND competition_id=comp AND status IN ('draft','published')
     AND petanque_reviewed IS DISTINCT FROM true;
  UPDATE public.sports_football_matches
     SET status=CASE WHEN petanque_bye THEN 'cancelled' ELSE 'published' END
   WHERE event_id=p_event AND competition_id=comp AND status='draft';
  -- Report ONLY newly published actual matches; BYE isn't a scored fixture.
  RETURN new_count;
END;
$function$;
REVOKE ALL ON FUNCTION public.sports_petanque_publish_no_time_v33_41(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sports_petanque_publish_no_time_v33_41(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'READY - PETANQUE schedule can publish and score without a start time' AS petanque_v33_41;
