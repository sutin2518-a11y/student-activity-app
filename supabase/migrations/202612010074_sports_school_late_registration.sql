-- v33.56: school-owned NEW registrations remain possible after event/match progress.
-- NO updates to sports_events.status, matches, scores, awards, existing registrations.
-- IMPORTANT: apply only after taking a database backup and testing on a staging DB.
BEGIN;
SET LOCAL lock_timeout='5s';

-- Permit ONLY a signed-in school manager for their own school in this competition.
-- A team can join only once; individual/athletics may accept multiple forms.
-- Do not treat any past schedule/results as a registration close trigger.
CREATE OR REPLACE FUNCTION public.sports_school_late_reg_allowed_v1(p_event uuid,p_school uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $late$
 SELECT auth.uid() IS NOT NULL AND EXISTS (
   SELECT 1 FROM public.sports_events e
   JOIN public.sports_competitions c ON c.id=e.competition_id
   WHERE e.id=p_event AND c.slug='phayao-secondary-group-sports-2569'
     AND e.status IN ('scheduled','registration','closed')
     AND EXISTS (
       SELECT 1 FROM public.sports_user_roles r
       WHERE r.user_id=auth.uid() AND r.is_active AND r.role='school_manager'
         AND r.school_id=p_school
         AND (r.competition_id IS NULL OR r.competition_id=e.competition_id)
     )
     AND (
       e.event_type IN ('individual','athletics') AND coalesce(e.event_code,'') NOT LIKE 'GS3-TT-%'
       OR NOT EXISTS (
         SELECT 1 FROM public.sports_entries en
         WHERE en.event_id=p_event AND en.school_id=p_school AND en.status<>'withdrawn'
       )
     )
 )
$late$;
REVOKE ALL ON FUNCTION public.sports_school_late_reg_allowed_v1(uuid,uuid) FROM PUBLIC,anon,authenticated;

-- Server-side audit of late submissions. Only the fact of registration is stored,
-- without exposing athlete personal data.
CREATE TABLE IF NOT EXISTS public.sports_late_registration_audit_v1(
 entry_id uuid PRIMARY KEY,
 event_id uuid NOT NULL,
 school_id uuid NOT NULL,
 actor_id uuid,
 event_status_at_submission text NOT NULL,
 submitted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.sports_late_registration_audit_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sports_late_registration_audit_v1 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sports_capture_late_registration_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $audit$
DECLARE v_status text;
BEGIN
 SELECT e.status INTO v_status FROM public.sports_events e
 JOIN public.sports_competitions c ON c.id=e.competition_id
 WHERE e.id=NEW.event_id AND c.slug='phayao-secondary-group-sports-2569';
 IF v_status IS NOT NULL AND (
   v_status<>'registration' OR
   EXISTS(SELECT 1 FROM public.sports_football_matches m WHERE m.event_id=NEW.event_id AND m.status='completed') OR
   EXISTS(SELECT 1 FROM public.sports_esports_matches m WHERE m.event_id=NEW.event_id AND m.match_status='completed') OR
   EXISTS(SELECT 1 FROM public.sports_boxing_draws d WHERE d.event_id=NEW.event_id) OR
   EXISTS(SELECT 1 FROM public.sports_ath_rounds r WHERE r.event_id=NEW.event_id AND r.roster_ready) OR
   public.sports_award_is_published(NEW.event_id)
 ) THEN
   INSERT INTO public.sports_late_registration_audit_v1(entry_id,event_id,school_id,actor_id,event_status_at_submission)
   VALUES(NEW.id,NEW.event_id,NEW.school_id,auth.uid(),v_status)
   ON CONFLICT(entry_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $audit$;
REVOKE ALL ON FUNCTION public.sports_capture_late_registration_v1() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS sports_capture_late_registration_v1 ON public.sports_entries;
CREATE TRIGGER sports_capture_late_registration_v1
 AFTER INSERT ON public.sports_entries FOR EACH ROW
 EXECUTE FUNCTION public.sports_capture_late_registration_v1();

-- Atomic, fail-closed surgery on the *deployed* RPC definitions. If even one
-- guard differs from the reviewed version, STOP and roll back the WHOLE migration.
-- Unlike replacing functions from old files, this retains all other live fixes.
DO $patch$
DECLARE spec jsonb; rule jsonb; source_sql text; old_guard text; new_guard text;
 actual_count int; wanted_count int; target text;
BEGIN
 FOR spec IN SELECT value FROM jsonb_array_elements($manifest$[
  {
    "sig": "public.sports_register_roster(uuid,uuid,uuid,text,text,text,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if e.stage3_source is not null and e.status <> 'registration' and p_entry is null then",
        "new": "if e.stage3_source is not null and e.status <> 'registration' and p_entry is null and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then",
        "count": 1
      },
      {
        "old": "if exists(select 1 from public.sports_boxing_draws where event_id=p_event) or public.sports_award_is_published(p_event) then raise exception 'มวยจับสายแล้ว ไม่สามารถแก้ใบสมัคร';end if;",
        "new": "if (exists(select 1 from public.sports_boxing_draws where event_id=p_event) or public.sports_award_is_published(p_event)) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'มวยจับสายแล้ว ไม่สามารถแก้ใบสมัคร';end if;",
        "count": 1
      },
      {
        "old": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "new": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "count": 3
      },
      {
        "old": "if e.status<>'registration' or public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เทเบิลเทนนิสปิดลงทะเบียนหรือเริ่มแข่งแล้ว'; end if;",
        "new": "if (e.status<>'registration' or public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เทเบิลเทนนิสปิดลงทะเบียนหรือเริ่มแข่งแล้ว'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_football_register(uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if not v_admin and v_event.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if not v_admin and v_event.status<>'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_football_register_v3333(uuid,uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if ev.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if ev.status<>'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_basketball_register(uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if v_event.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if v_event.status<>'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      },
      {
        "old": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศอันดับแล้ว ไม่อนุญาตแก้ทะเบียน'; end if;",
        "new": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'เริ่มแข่งขันหรือประกาศอันดับแล้ว ไม่อนุญาตแก้ทะเบียน'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_futsal_register(uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if v_event.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if v_event.status<>'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      },
      {
        "old": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศอันดับแล้ว ไม่อนุญาตแก้ทะเบียน'; end if;",
        "new": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'เริ่มแข่งขันหรือประกาศอันดับแล้ว ไม่อนุญาตแก้ทะเบียน'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_volleyball_save_form(uuid,uuid,uuid,text,text,text,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if e.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if e.status<>'registration' and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      },
      {
        "old": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "new": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_takraw_save_form(uuid,uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if e.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if e.status<>'registration' and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      },
      {
        "old": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "new": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_tt_save_form(uuid,uuid,uuid,jsonb,jsonb,text)",
    "replacements": [
      {
        "old": "if e.status<>'registration' or public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เทเบิลเทนนิสปิดลงทะเบียนหรือเริ่มแข่งแล้ว'; end if;",
        "new": "if (e.status<>'registration' or public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เทเบิลเทนนิสปิดลงทะเบียนหรือเริ่มแข่งแล้ว'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_register_individual_batch(uuid,uuid,text,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if e.stage3_source is not null and e.status <> 'registration' then",
        "new": "if e.stage3_source is not null and e.status <> 'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then",
        "count": 1
      }
    ]
  }
]$manifest$::jsonb) LOOP
   target:=spec->>'sig';
   IF to_regprocedure(target) IS NULL THEN
     RAISE EXCEPTION 'STOP: Missing registration RPC: %',target;
   END IF;
   source_sql:=pg_get_functiondef(to_regprocedure(target));
   IF position('sports_school_late_reg_allowed_v1' in source_sql)>0 THEN
     RAISE EXCEPTION 'STOP: already patched: %, do not run twice',target;
   END IF;
   FOR rule IN SELECT value FROM jsonb_array_elements(spec->'replacements') LOOP
     old_guard:=rule->>'old'; new_guard:=rule->>'new'; wanted_count:=(rule->>'count')::int;
     actual_count:=(length(source_sql)-length(replace(source_sql,old_guard,'')))/length(old_guard);
     IF actual_count<>wanted_count THEN
       RAISE EXCEPTION 'STOP: unexpected deployed function guard in % (expected %, found %). No changes committed.',target,wanted_count,actual_count;
     END IF;
     source_sql:=replace(source_sql,old_guard,new_guard);
   END LOOP;
   EXECUTE source_sql;
   RAISE NOTICE 'Updated registration gate: %', target;
 END LOOP;
END $patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'v33.56 READY: new school entries unlocked; no existing match/result changed' AS status;
