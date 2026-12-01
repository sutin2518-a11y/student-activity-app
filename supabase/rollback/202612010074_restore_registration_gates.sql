-- v33.56 rollback: RESTORE ONLY old registration gates from current deployed RPCs.
-- Does not erase any registrations/results/scores/late-registration audit rows.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $patch$
DECLARE spec jsonb; rule jsonb; source_sql text; target text; a text; b text; n integer;
BEGIN
 FOR spec IN SELECT value FROM jsonb_array_elements($manifest$[
  {
    "sig": "public.sports_register_roster(uuid,uuid,uuid,text,text,text,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if e.stage3_source is not null and e.status <> 'registration' and p_entry is null and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then",
        "new": "if e.stage3_source is not null and e.status <> 'registration' and p_entry is null then",
        "count": 1
      },
      {
        "old": "if (exists(select 1 from public.sports_boxing_draws where event_id=p_event) or public.sports_award_is_published(p_event)) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'มวยจับสายแล้ว ไม่สามารถแก้ใบสมัคร';end if;",
        "new": "if exists(select 1 from public.sports_boxing_draws where event_id=p_event) or public.sports_award_is_published(p_event) then raise exception 'มวยจับสายแล้ว ไม่สามารถแก้ใบสมัคร';end if;",
        "count": 1
      },
      {
        "old": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "new": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "count": 3
      },
      {
        "old": "if (e.status<>'registration' or public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เทเบิลเทนนิสปิดลงทะเบียนหรือเริ่มแข่งแล้ว'; end if;",
        "new": "if e.status<>'registration' or public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เทเบิลเทนนิสปิดลงทะเบียนหรือเริ่มแข่งแล้ว'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_football_register(uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if not v_admin and v_event.status<>'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if not v_admin and v_event.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_football_register_v3333(uuid,uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if ev.status<>'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if ev.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_basketball_register(uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if v_event.status<>'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if v_event.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      },
      {
        "old": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'เริ่มแข่งขันหรือประกาศอันดับแล้ว ไม่อนุญาตแก้ทะเบียน'; end if;",
        "new": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศอันดับแล้ว ไม่อนุญาตแก้ทะเบียน'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_futsal_register(uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if v_event.status<>'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if v_event.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      },
      {
        "old": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then raise exception 'เริ่มแข่งขันหรือประกาศอันดับแล้ว ไม่อนุญาตแก้ทะเบียน'; end if;",
        "new": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศอันดับแล้ว ไม่อนุญาตแก้ทะเบียน'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_volleyball_save_form(uuid,uuid,uuid,text,text,text,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if e.status<>'registration' and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if e.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      },
      {
        "old": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "new": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_takraw_save_form(uuid,uuid,uuid,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if e.status<>'registration' and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "new": "if e.status<>'registration' then raise exception 'รายการนี้ยังไม่เปิดรับสมัคร'; end if;",
        "count": 1
      },
      {
        "old": "if (public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "new": "if public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เริ่มแข่งขันหรือประกาศผลแล้ว'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_tt_save_form(uuid,uuid,uuid,jsonb,jsonb,text)",
    "replacements": [
      {
        "old": "if (e.status<>'registration' or public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed')) and not (p_entry is null and public.sports_school_late_reg_allowed_v1(p_event,p_school)) then raise exception 'เทเบิลเทนนิสปิดลงทะเบียนหรือเริ่มแข่งแล้ว'; end if;",
        "new": "if e.status<>'registration' or public.sports_award_is_published(p_event) or exists(select 1 from public.sports_football_matches where event_id=p_event and status='completed') then raise exception 'เทเบิลเทนนิสปิดลงทะเบียนหรือเริ่มแข่งแล้ว'; end if;",
        "count": 1
      }
    ]
  },
  {
    "sig": "public.sports_register_individual_batch(uuid,uuid,text,jsonb,jsonb)",
    "replacements": [
      {
        "old": "if e.stage3_source is not null and e.status <> 'registration' and not public.sports_school_late_reg_allowed_v1(p_event,p_school) then",
        "new": "if e.stage3_source is not null and e.status <> 'registration' then",
        "count": 1
      }
    ]
  }
]$manifest$::jsonb) LOOP
   target:=spec->>'sig';
   IF to_regprocedure(target) IS NULL THEN RAISE EXCEPTION 'STOP rollback: Missing %',target; END IF;
   source_sql:=pg_get_functiondef(to_regprocedure(target));
   FOR rule IN SELECT value FROM jsonb_array_elements(spec->'replacements') LOOP
     a:=rule->>'old';b:=rule->>'new';
     n:=(length(source_sql)-length(replace(source_sql,a,'')))/length(a);
     IF n<>(rule->>'count')::int THEN
       RAISE EXCEPTION 'STOP rollback: unexpected deployed body in %',target;
     END IF;
     source_sql:=replace(source_sql,a,b);
   END LOOP;
   EXECUTE source_sql;
 END LOOP;
END $patch$;
DROP TRIGGER IF EXISTS sports_capture_late_registration_v1 ON public.sports_entries;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'v33.56 registration gates restored; audit history kept' AS status;
