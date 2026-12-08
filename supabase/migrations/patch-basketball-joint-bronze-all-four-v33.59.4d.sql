-- v33.59.4d: Basketball joint third place for all four categories
-- Based on the production function definitions exported on 2026-12-08.
-- Changes only award calculation/validation functions. No match, score,
-- registration, published-result, medal, or certificate rows are modified.
-- All four basketball categories require exactly two distinct bronze teams.
-- If fewer than four eligible schools exist, direct publishing remains blocked.
-- For round-robin categories, automatic suggestions select the two highest
-- scoring non-finalists; a tie at the second-bronze cutoff requires official
-- manual selection through the existing direct-award flow.

BEGIN;

DO $preflight$
BEGIN
  IF (SELECT count(*)
      FROM public.sports_events e
      JOIN public.sports_competitions c ON c.id=e.competition_id
      WHERE c.slug='phayao-secondary-group-sports-2569'
        AND e.event_code IN ('GS3-BB-15M','GS3-BB-15F','GS3-BB-UM','GS3-BB-UF')) <> 4 THEN
    RAISE EXCEPTION 'Expected all four basketball events in competition phayao-secondary-group-sports-2569';
  END IF;
  IF (SELECT md5(replace(p.prosrc,chr(13),''))
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='sports_direct_award_context_v1'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid)='p_event uuid')
      IS DISTINCT FROM 'b6f13506af0bd327b0fa12d480cee190' THEN
    RAISE EXCEPTION 'Function sports_direct_award_context_v1 changed after inspection; stop and re-export current definitions before applying this patch';
  END IF;
  IF (SELECT md5(replace(p.prosrc,chr(13),''))
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='sports_award_suggestions'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid)='p_event uuid')
      IS DISTINCT FROM '1bf633e849965ad576eaa5ace9eae1fd' THEN
    RAISE EXCEPTION 'Function sports_award_suggestions changed after inspection; stop and re-export current definitions before applying this patch';
  END IF;
  IF (SELECT md5(replace(p.prosrc,chr(13),''))
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='sports_cert_submit'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid)='p_event uuid, p_awards jsonb')
      IS DISTINCT FROM '470b4d0b9862250c2c7c14e8435fd5ec' THEN
    RAISE EXCEPTION 'Function sports_cert_submit changed after inspection; stop and re-export current definitions before applying this patch';
  END IF;
  IF (SELECT md5(replace(p.prosrc,chr(13),''))
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='sports_admin_correct_published_result'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid)='p_event uuid, p_awards jsonb, p_reason text, p_expected_updated_at timestamp with time zone')
      IS DISTINCT FROM '95c4a2a97126ca501a10d9d9efb7c0ff' THEN
    RAISE EXCEPTION 'Function sports_admin_correct_published_result changed after inspection; stop and re-export current definitions before applying this patch';
  END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public.sports_direct_award_context_v1(p_event uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE e public.sports_events%rowtype; slots int; opts jsonb; reason text:=''; boxing boolean; ath boolean; rov boolean; small_field boolean:=false; boxing_counts jsonb:='[]'::jsonb; max_bronze int; min_bronze int;
BEGIN
 SELECT ev.* INTO e FROM public.sports_events ev JOIN public.sports_competitions c ON c.id=ev.competition_id
 WHERE ev.id=p_event AND c.slug='phayao-secondary-group-sports-2569';
 IF NOT FOUND OR NOT coalesce(public.sports_cert_can_record(p_event),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ประกาศอันดับรายการนี้' USING ERRCODE='42501'; END IF;
 IF public.sports_award_is_published(p_event) THEN RETURN jsonb_build_object('event_id',p_event,'allowed',false,'reason','ประกาศผลแล้ว','entries','[]'::jsonb,'counts','[]'::jsonb); END IF;
 IF e.event_code IS NULL OR e.event_code !~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|BX|AT|ES)-' OR e.status='draft' THEN reason:='รายการยังไม่เปิดใช้งานหรือไม่รองรับ'; END IF;
 boxing:=public.sports_is_boxing(p_event); ath:=e.event_type='athletics' OR e.event_code LIKE 'GS3-AT-%'; rov:=e.event_code LIKE 'GS3-ES-%';
 slots:=CASE WHEN ath THEN 1 ELSE 2 END;
 IF boxing THEN
  -- A draft must be reviewed/removed through the existing safe workflow first.
  -- A published draw is preserved, but a missing draw is not a prerequisite.
  slots:=0;
  IF EXISTS(SELECT 1 FROM public.sports_boxing_draws d WHERE d.event_id=p_event AND NOT d.published) THEN
   reason:='มวย: มีสายฉบับร่าง กรุณาตรวจสอบหรือยกเลิกสายฉบับร่างตามขั้นตอนเดิมก่อน';
  END IF;
 END IF;
 IF ath AND NOT public.sports_ath_managed(p_event) THEN reason:='กรีฑา: ยังไม่มีรอบแข่งขันที่ยืนยันรายชื่อนักกีฬาจริงได้'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',en.id,'school_name',s.name,'entry_name',en.entry_name,'athletes',
   (SELECT coalesce(jsonb_agg(a.full_name ORDER BY a.roster_position NULLS LAST,a.full_name),'[]'::jsonb) FROM public.sports_athletes a WHERE a.entry_id=en.id AND (NOT ath OR public.sports_ath_certificate_athlete_v1(p_event,en.id,a.id,'award')))) ORDER BY s.name,en.entry_name,en.id),'[]'::jsonb) INTO opts
 FROM public.sports_entries en JOIN public.sports_schools s ON s.id=en.school_id
 WHERE en.event_id=p_event AND en.competition_id=e.competition_id
 AND (en.status='approved' OR (ath AND (public.sports_ath_individual_v1(p_event) OR public.sports_ath_relay_v1(p_event)) AND en.status='submitted'))
 AND (NOT boxing OR (public.sports_boxing_eligible(p_event,en.id) AND (NOT EXISTS(SELECT 1 FROM public.sports_boxing_draws d WHERE d.event_id=p_event) OR EXISTS(SELECT 1 FROM public.sports_boxing_draws d WHERE d.event_id=p_event AND d.published AND en.id=ANY(d.seed_entries)))))
 AND EXISTS(SELECT 1 FROM public.sports_athletes a WHERE a.entry_id=en.id AND (NOT ath OR public.sports_ath_certificate_athlete_v1(p_event,en.id,a.id,'award')));
 IF boxing THEN
  -- Eligible entries are not evidence of actual attendance. The official must
  -- confirm the actual medal count; already recorded semifinals set a lower bound.
  max_bronze:=least(2,jsonb_array_length(opts)-2);
  SELECT count(*) INTO min_bronze FROM public.sports_boxing_bouts b
   WHERE b.event_id=p_event AND b.round_name='รอบรองชนะเลิศ' AND b.status='completed';
  IF EXISTS(SELECT 1 FROM public.sports_boxing_draws d WHERE d.event_id=p_event AND d.published AND d.award_rule_confirmed)
     AND NOT EXISTS(SELECT 1 FROM public.sports_boxing_bouts b WHERE b.event_id=p_event AND b.round_name='รอบรองชนะเลิศ' AND b.status NOT IN ('completed','bye')) THEN
   max_bronze:=least(max_bronze,min_bronze);
  END IF;
  SELECT coalesce(jsonb_agg(g.n ORDER BY g.n),'[]'::jsonb) INTO boxing_counts FROM generate_series(min_bronze,max_bronze) g(n);
  IF reason='' AND jsonb_array_length(boxing_counts)=0 THEN reason:='มวย: ต้องมีใบสมัครอนุมัติและผ่านตรวจอย่างน้อย 2 คน และเพียงพอกับอันดับที่มีผลบันทึกแล้ว'; END IF;
 END IF;
 -- Legacy three-team/single-bronze exception remains for other team sports only.
 -- Basketball always requires two distinct bronze schools and at least four schools total.
 IF slots=2 AND NOT boxing AND NOT ath AND NOT rov AND NOT public.sports_is_basketball(p_event) AND e.event_code ~ '^GS3-(FB|FS|VB|ST|PT|TT)-' AND jsonb_array_length(opts)=3
    AND (SELECT count(DISTINCT en.school_id) FROM public.sports_entries en JOIN jsonb_array_elements(opts) o ON en.id=(o->>'id')::uuid WHERE en.event_id=p_event AND en.competition_id=e.competition_id)=3 THEN
   slots:=1; small_field:=true;
 END IF;
 IF jsonb_array_length(opts)<2+slots AND NOT rov AND reason='' THEN reason:=CASE WHEN ath THEN 'กรีฑา: ต้องยืนยันผู้แข่งขันจริงรอบชิงก่อน เพื่อไม่ออกเกียรติบัตรให้ตัวสำรองที่ไม่ได้ลงแข่ง' ELSE 'รายชื่อใบสมัครที่ผ่านเงื่อนไขยังไม่ครบตามจำนวนรางวัล' END; END IF;
 IF public.sports_is_basketball(p_event) AND reason='' AND (SELECT count(DISTINCT en.school_id) FROM public.sports_entries en JOIN jsonb_array_elements(opts) o ON en.id=(o->>'id')::uuid WHERE en.event_id=p_event AND en.competition_id=e.competition_id)<4 THEN reason:='บาสเกตบอลทุกประเภทต้องมีอย่างน้อย 4 โรงเรียนที่แตกต่างกัน เพื่อกำหนดอันดับ 1, 2 และอันดับ 3 ร่วม 2 โรงเรียน'; END IF;
 -- RoV third-place fixture may be a placeholder. An official must choose the confirmed rule.
 -- A completed third-place fixture cannot be declared joint bronze via this path.
 RETURN jsonb_build_object('event_id',p_event,'allowed',reason='' AND jsonb_array_length(opts)>=CASE WHEN rov THEN 3 ELSE 2+slots END,'reason',CASE WHEN reason='' AND rov AND jsonb_array_length(opts)<3 THEN 'ใบสมัคร ROV ยังไม่ครบ' ELSE reason END,
 'entries',opts,'three_team_exception',small_field,'boxing_direct',boxing,'counts',CASE WHEN boxing THEN boxing_counts WHEN rov AND EXISTS(SELECT 1 FROM public.sports_esports_matches m WHERE m.event_id=p_event AND m.stage='third_place' AND m.match_status='completed') THEN jsonb_build_array(1) WHEN rov THEN jsonb_build_array(1,2) ELSE jsonb_build_array(slots) END);
END $function$;

CREATE OR REPLACE FUNCTION public.sports_award_suggestions(p_event uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_event public.sports_events%rowtype; v_source text; v_matches jsonb;
 v_final jsonb; v_semi jsonb; v_names text[]; v_winners text[]; v_name text;
 v_entry uuid; v_count int; v_bronze text; v_bronze2 text; v_ties int; v_ties_total int; v_rank int; v_slot int; v_i int:=0; v_awards jsonb:='[]'::jsonb;
begin
 if not public.sports_cert_can_record(p_event) then raise exception 'ไม่มีสิทธิ์อ่านผลรายการนี้' using errcode='42501'; end if;
 select * into strict v_event from public.sports_events where id=p_event;
 if public.sports_ath_managed(p_event) then return public.sports_ath_awards(p_event);end if;
 if public.sports_is_boxing(p_event) then return public.sports_boxing_awards(p_event);end if;
 if v_event.event_type <> 'team' and not public.sports_is_tabletennis(p_event) then return jsonb_build_object('status','manual','placements','[]'::jsonb); end if;
 if public.sports_is_volleyball(p_event) and (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and volleyball_reviewed)<>public.sports_volleyball_expected(p_event) then return jsonb_build_object('status','incomplete','source','football','placements','[]'::jsonb); end if;
 if public.sports_is_petanque(p_event) and (select count(*) from public.sports_football_matches where event_id=p_event and not petanque_bye and status='completed' and petanque_reviewed)<>public.sports_petanque_expected(p_event) then return jsonb_build_object('status','incomplete','source','football','placements','[]'::jsonb); end if;
 if public.sports_is_tabletennis(p_event) and (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and tt_reviewed)<>public.sports_tt_expected(p_event) then return jsonb_build_object('status','incomplete','source','football','placements','[]'::jsonb); end if;
 if public.sports_is_takraw(p_event) and (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and takraw_reviewed)<>public.sports_takraw_expected(p_event) then return jsonb_build_object('status','incomplete','source','football','placements','[]'::jsonb); end if;
 if public.sports_is_basketball(p_event) and v_event.event_code<>'GS3-BB-UM' then
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and basketball_reviewed)<>(case when v_event.event_code='GS3-BB-15M' then 7 else 11 end) then return jsonb_build_object('status','incomplete','source','football','placements','[]'::jsonb); end if;
  select array[case when m.score1>m.score2 then m.team1_name else m.team2_name end,case when m.score1>m.score2 then m.team2_name else m.team1_name end] into v_names from public.sports_football_matches m where m.event_id=p_event and m.stage='final' and m.status='completed';
  if v_names is null then return jsonb_build_object('status','incomplete','source','football','placements','[]'::jsonb); end if;
  with pts as (
   select t.school_name,
     2*(select count(*) from public.sports_football_matches m
        where m.event_id=p_event and m.stage='group' and m.status='completed'
          and t.school_name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) points
   from public.sports_football_group_teams t
   where t.event_id=p_event and not (t.school_name=any(v_names))
  ), ranked as (
   select school_name,points,row_number() over(order by points desc,school_name) rn
   from pts
  )
  select max(school_name) filter(where rn=1),
         max(school_name) filter(where rn=2),
         count(*) filter(where points=(select points from ranked where rn=2)),
         (select count(*) from ranked where points=(select points from ranked where rn=2))
    into v_bronze,v_bronze2,v_ties,v_ties_total
  from ranked where rn<=2;
  if v_bronze2 is null or v_ties_total>v_ties then
   return jsonb_build_object('status','ambiguous','source','football','placements','[]'::jsonb);
  end if;
  v_names:=array_append(v_names,v_bronze);
  v_names:=array_append(v_names,v_bronze2);
  foreach v_name in array v_names loop
   select count(*),min(en.id::text)::uuid into v_count,v_entry from public.sports_entries en join public.sports_schools sc on sc.id=en.school_id where en.event_id=p_event and en.competition_id=v_event.competition_id and en.status='approved' and sc.name=v_name;
   if v_count<>1 then return jsonb_build_object('status','ambiguous','source','football','placements','[]'::jsonb); end if;
   v_i:=v_i+1;
   v_rank:=least(v_i,3);
   v_slot:=case when v_i=4 then 2 else 1 end;
   v_awards:=v_awards||jsonb_build_array(jsonb_build_object('rank',v_rank,'slot',v_slot,'entry_id',v_entry));
  end loop;
  return jsonb_build_object('status','ready','source','football','placements',v_awards);
 end if;
 if public.sports_is_basketball(p_event) and (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and basketball_reviewed)<>25 then return jsonb_build_object('status','incomplete','source','football','placements','[]'::jsonb); end if;
 if exists(select 1 from public.sports_football_matches where event_id=p_event and competition_id=v_event.competition_id) then
  v_source:='football';
  select coalesce(jsonb_agg(jsonb_build_object('stage',m.stage,'done',m.status='completed',
   'winner',case when m.score1>m.score2 or (m.score1=m.score2 and m.penalty1>m.penalty2) then m.team1_name when m.score2>m.score1 or (m.score1=m.score2 and m.penalty2>m.penalty1) then m.team2_name end,
   'loser',case when m.score1>m.score2 or (m.score1=m.score2 and m.penalty1>m.penalty2) then m.team2_name when m.score2>m.score1 or (m.score1=m.score2 and m.penalty2>m.penalty1) then m.team1_name end) order by m.match_no),'[]'::jsonb) into v_matches
   from public.sports_football_matches m where m.event_id=p_event and m.competition_id=v_event.competition_id and m.stage in ('final','semifinal') and m.status<>'cancelled';
 elsif exists(select 1 from public.sports_esports_matches where event_id=p_event and competition_id=v_event.competition_id) then
  v_source:='esports';
  select coalesce(jsonb_agg(jsonb_build_object('stage',m.stage,'done',m.match_status='completed',
   'winner',case when m.score1>m.score2 then a.school_name when m.score2>m.score1 then b.school_name end,
   'loser',case when m.score1>m.score2 then b.school_name when m.score2>m.score1 then a.school_name end) order by m.match_no),'[]'::jsonb) into v_matches
   from public.sports_esports_matches m left join public.sports_esports_group_teams a on a.id=m.team1_id and a.event_id=m.event_id and a.competition_id=m.competition_id
   left join public.sports_esports_group_teams b on b.id=m.team2_id and b.event_id=m.event_id and b.competition_id=m.competition_id
   where m.event_id=p_event and m.competition_id=v_event.competition_id and m.stage in ('final','semifinal') and m.match_status<>'cancelled';
 else return jsonb_build_object('status','manual','placements','[]'::jsonb); end if;
 if (select count(*) from jsonb_array_elements(v_matches) x where x->>'stage'='final')<>1
 or (select count(*) from jsonb_array_elements(v_matches) x where x->>'stage'='semifinal')<>2
 or exists(select 1 from jsonb_array_elements(v_matches) x where x->>'done' is distinct from 'true' or nullif(btrim(x->>'winner'),'') is null or nullif(btrim(x->>'loser'),'') is null)
 then return jsonb_build_object('status','incomplete','source',v_source,'placements','[]'::jsonb); end if;
 select x into v_final from jsonb_array_elements(v_matches) x where x->>'stage'='final';
 select jsonb_agg(x) into v_semi from jsonb_array_elements(v_matches) x where x->>'stage'='semifinal';
 v_names:=array[v_final->>'winner',v_final->>'loser',v_semi->0->>'loser',v_semi->1->>'loser'];
 v_winners:=array[v_semi->0->>'winner',v_semi->1->>'winner'];
 if not (v_names[1]=any(v_winners) and v_names[2]=any(v_winners)) or (select count(distinct n) from unnest(v_names) n)<>4 then
 return jsonb_build_object('status','ambiguous','source',v_source,'placements','[]'::jsonb); end if;
 foreach v_name in array v_names loop
  select count(*),min(en.id::text)::uuid into v_count,v_entry from public.sports_entries en join public.sports_schools s on s.id=en.school_id
   where en.event_id=p_event and en.competition_id=v_event.competition_id and en.status='approved' and regexp_replace(regexp_replace(btrim(s.name),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g')=regexp_replace(regexp_replace(btrim(v_name),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g');
  if v_count<>1 then return jsonb_build_object('status','ambiguous','source',v_source,'placements','[]'::jsonb); end if;
  v_i:=v_i+1; v_rank:=least(v_i,3); v_slot:=case when v_i=4 then 2 else 1 end;
  v_awards:=v_awards||jsonb_build_array(jsonb_build_object('rank',v_rank,'slot',v_slot,'entry_id',v_entry));
 end loop;
 return jsonb_build_object('status','ready','source',v_source,'placements',v_awards);
end $function$;

CREATE OR REPLACE FUNCTION public.sports_cert_submit(p_event uuid, p_awards jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_event public.sports_events%rowtype;
 v_expected int;
 v_num int;
 v_status text;
 v_box jsonb;
begin
 if not public.sports_cert_can_record(p_event) then
   raise exception 'ไม่มีสิทธิ์ประกาศผลรายการนี้' using errcode='42501';
 end if;
 select * into strict v_event from public.sports_events where id=p_event for share;
 if public.sports_ath_managed(p_event) then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
   v_box:=public.sports_ath_awards(p_event);
   if v_box->>'status'<>'ready' or p_awards is null or not (p_awards @> (v_box->'placements') and (v_box->'placements') @> p_awards) then raise exception 'อันดับกรีฑาต้องตรงกับผลรอบชิงที่ยืนยันแล้ว';end if;
 end if;
 if public.sports_is_boxing(p_event) then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
   v_box:=public.sports_boxing_awards(p_event);
   if v_box->>'status'<>'ready' then raise exception 'ยังไม่พร้อมประกาศผลมวยหรือกติการางวัลยังไม่ได้รับการยืนยัน';end if;
   v_expected:=jsonb_array_length(v_box->'placements');
   if p_awards is null or jsonb_typeof(p_awards)<>'array' or jsonb_array_length(p_awards)<>v_expected or not (p_awards @> (v_box->'placements') and (v_box->'placements') @> p_awards) then raise exception 'อันดับมวยต้องตรงกับผลที่ยืนยัน';end if;
 else
 v_expected:=case when v_event.event_type='athletics' then 3 else 4 end;
 if p_awards is null or jsonb_typeof(p_awards)<>'array' or jsonb_array_length(p_awards)<>v_expected then
   raise exception 'จำนวนอันดับไม่ครบตามประเภทการแข่งขัน';
 end if;
 if exists(
   select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid)
   where x.rank is null or x.slot is null or x.entry_id is null
      or x.rank not between 1 and 3 or x.slot not between 1 and 2
      or (x.rank<>3 and x.slot<>1)
      or (v_event.event_type='athletics' and x.slot<>1)
 ) then raise exception 'ข้อมูลอันดับไม่ถูกต้อง'; end if;
 if (select count(distinct (x.rank,x.slot)) from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid)) <> v_expected
   or (select count(distinct x.entry_id) from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid)) <> v_expected
   or not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=1 and slot=1)
   or not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=2 and slot=1)
   or not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=3 and slot=1)
   or (v_expected=4 and not exists(select 1 from jsonb_to_recordset(p_awards) as x(rank int,slot int,entry_id uuid) where rank=3 and slot=2))
 then raise exception 'อันดับซ้ำหรือผู้ได้รับรางวัลซ้ำ กรุณาตรวจสอบ'; end if;

 end if;

 -- Registration is considered received when the school submits it. The existing
 -- auto-receive trigger normalizes new sports_entries to status='approved'.
 select count(*) into v_num from public.sports_entries en
 where en.event_id=p_event and en.competition_id=v_event.competition_id
   and (en.status='approved' OR ((public.sports_ath_individual_v1(p_event) OR public.sports_ath_relay_v1(p_event)) AND en.status='submitted'))
   and en.id in (select x.entry_id from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid));
 if v_num<>v_expected then
   raise exception 'ต้องเลือกใบสมัครที่โรงเรียนส่งข้อมูลแล้วจากรายการนี้เท่านั้น';
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 if public.sports_is_volleyball(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and volleyball_reviewed)<>public.sports_volleyball_expected(p_event) then raise exception 'วอลเลย์บอลยังแข่งขันไม่ครบหรือโปรแกรมยังไม่ได้ยืนยัน'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงวอลเลย์บอล'; end if;
 end if;
 if public.sports_is_petanque(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and not petanque_bye and status='completed' and petanque_reviewed)<>public.sports_petanque_expected(p_event) then raise exception 'เปตองยังแข่งขันไม่ครบ'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงเปตอง'; end if;
 end if;
 if public.sports_is_tabletennis(p_event) then
  if (select count(distinct en.school_id) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id)<>4 then raise exception 'อันดับเทเบิลเทนนิสต้องเป็นผู้เข้าแข่งขัน 4 รายที่แตกต่างกันตามสาย'; end if;
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and tt_reviewed)<>public.sports_tt_expected(p_event) then raise exception 'เทเบิลเทนนิสยังแข่งขันไม่ครบ'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงเทเบิลเทนนิส'; end if;
 end if;
 if public.sports_is_takraw(p_event) then
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and takraw_reviewed)<>public.sports_takraw_expected(p_event) then raise exception 'เซปักตะกร้อยังแข่งขันไม่ครบหรือโปรแกรมยังไม่ได้ยืนยัน'; end if;
  if (select count(*) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where exists(select 1 from public.sports_football_matches m where m.event_id=p_event and m.status='completed' and ((x.rank=1 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or (x.rank=2 and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) or (x.rank=3 and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end))))<>4 then raise exception 'อันดับรางวัลไม่ตรงผลรอบรอง/ชิงเซปักตะกร้อ'; end if;
 end if;
 if public.sports_is_basketball(p_event) then
  if (select count(distinct en.school_id) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) join public.sports_entries en on en.id=x.entry_id)<>4 then raise exception 'บาสเกตบอลต้องมีผู้ได้รับรางวัลจาก 4 โรงเรียนที่แตกต่างกัน รวมอันดับ 3 ร่วม 2 โรงเรียน'; end if;
  if (select count(*) from public.sports_football_matches where event_id=p_event and status='completed' and basketball_reviewed)<>(case v_event.event_code when 'GS3-BB-15M' then 7 when 'GS3-BB-UM' then 25 else 11 end) then raise exception 'บาสเกตบอลยังแข่งขันไม่ครบหรือโปรแกรมยังไม่ได้ยืนยัน'; end if;
  if not exists(select 1 from public.sports_football_matches m join jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) on x.rank=1 join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where m.event_id=p_event and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) or not exists(select 1 from public.sports_football_matches m join jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) on x.rank=2 join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where m.event_id=p_event and m.stage='final' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end) then raise exception 'อันดับ 1–2 ไม่ตรงกับผลรอบชิง'; end if;
  if v_event.event_code='GS3-BB-UM' and (select count(*) from public.sports_football_matches m join jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) on x.rank=3 join public.sports_entries en on en.id=x.entry_id join public.sports_schools sc on sc.id=en.school_id where m.event_id=p_event and m.stage='semifinal' and sc.name=case when m.score1>m.score2 then m.team2_name else m.team1_name end)<>2 then raise exception 'อันดับ 3 ร่วมต้องตรงกับผู้แพ้รอบรอง'; end if;
  if v_event.event_code<>'GS3-BB-UM' and exists(
    with points as (
      select t.school_name,
        2*(select count(*) from public.sports_football_matches m
           where m.event_id=p_event and m.stage='group' and m.status='completed'
             and t.school_name=case when m.score1>m.score2 then m.team1_name else m.team2_name end) points
      from public.sports_football_group_teams t where t.event_id=p_event
    ),
    picked as (
      select x.rank,sc.name
      from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid)
      join public.sports_entries en on en.id=x.entry_id
      join public.sports_schools sc on sc.id=en.school_id
    ),
    bronze_stats as (
      select count(distinct picked.name) filter(where picked.rank=3 and points.school_name is not null) matched_bronze_count,
             min(points.points) filter(where picked.rank=3) bronze_cutoff
      from picked left join points on points.school_name=picked.name
    )
    select 1 from bronze_stats b
    where b.matched_bronze_count<>2
       or exists(
         select 1 from points other
         where other.school_name not in(select name from picked where rank in (1,2,3))
           and other.points>b.bronze_cutoff
       )
  ) then raise exception 'อันดับ 3 ร่วมต้องเป็น 2 ทีมที่มีคะแนนสูงสุดในทีมที่ไม่ได้ชิงอันดับ 1–2'; end if;
 end if;
 select status into v_status from public.sports_certificate_results where event_id=p_event for update;
 if v_status='published' then
   raise exception 'รายการนี้ประกาศผลแล้ว หากต้องแก้ไขให้ใช้กระบวนการยกเลิก/ออกเกียรติบัตรฉบับใหม่';
 end if;
 if v_status is not null and v_status not in ('submitted','rejected','approved') then
   raise exception 'ไม่สามารถประกาศผลจากสถานะปัจจุบันได้';
 end if;

 -- Publish immediately in the same transaction as the placements.
 insert into public.sports_certificate_results(
   event_id,competition_id,status,rejection_reason,submitted_by,submitted_at,
   approved_by,approved_at,published_at,updated_at
 ) values(p_event,v_event.competition_id,'published','',auth.uid(),now(),null,null,now(),now())
 on conflict(event_id) do update set
   status='published',rejection_reason='',submitted_by=auth.uid(),submitted_at=now(),
   approved_by=null,approved_at=null,published_at=now(),updated_at=now();

 delete from public.sports_certificate_placements where event_id=p_event;
 insert into public.sports_certificate_placements(event_id,competition_id,entry_id,rank,slot)
 select p_event,v_event.competition_id,x.entry_id,x.rank,x.slot
 from jsonb_to_recordset(p_awards) x(rank smallint,slot smallint,entry_id uuid);

 -- Sync the central individual/athletics results shown on the public results page.
 -- Clear only the previous rank, retaining any previously recorded performance data.
 update public.sports_event_results set rank=null where event_id=p_event;
 insert into public.sports_event_results(event_id,entry_id,school_id,entry_name,rank,recorded_at)
 select p_event,en.id,en.school_id,en.entry_name,p.rank,now()
 from public.sports_certificate_placements p
 join public.sports_entries en on en.id=p.entry_id
 where p.event_id=p_event
 on conflict(event_id,entry_id) do update set
   school_id=excluded.school_id,
   entry_name=excluded.entry_name,
   rank=excluded.rank,
   recorded_at=now();

 if public.sports_ath_managed(p_event) then
  insert into public.sports_event_results(event_id,entry_id,school_id,entry_name,rank,performance_value,performance_unit,result_text,recorded_at)
  select p_event,en.id,en.school_id,case when r.kind<>'relay' then p.roster->0->>'name' else en.entry_name end,pl.rank,p.mark,case when r.kind='field' then 'เมตร' else 'วินาที' end,p.result_status,now()
  from public.sports_ath_rounds r join public.sports_ath_people p on p.session_id=r.session_id join public.sports_entries en on en.id=p.entry_id left join public.sports_certificate_placements pl on pl.event_id=p_event and pl.entry_id=p.entry_id where r.event_id=p_event and r.phase='final' and r.state='finished'
  on conflict(event_id,entry_id) do update set entry_name=excluded.entry_name,rank=excluded.rank,performance_value=excluded.performance_value,performance_unit=excluded.performance_unit,result_text=excluded.result_text,recorded_at=excluded.recorded_at;
 end if;
 -- Replace the medal rows for this event from the committee's submitted placements.
 delete from public.sports_medals where event_id=p_event;
 insert into public.sports_medals(competition_id,event_id,school_id,medal_type)
 select v_event.competition_id,p_event,en.school_id,
   case p.rank when 1 then 'gold' when 2 then 'silver' else 'bronze' end
 from public.sports_certificate_placements p
 join public.sports_entries en on en.id=p.entry_id
 where p.event_id=p_event
 on conflict do nothing;

 -- Awards become available to each school's certificate-print page immediately.
 perform public.sports_cert_issue_internal(p_event,'award');
 if not coalesce((public.sports_award_receipt(p_event)->>'consistent')::boolean,false) then
   raise exception 'ผลอันดับ เหรียญ หรือเกียรติบัตรไม่ครบ ระบบยกเลิกการบันทึกทั้งหมด กรุณาตรวจใบสมัครและติดต่อผู้ดูแล';
 end if;
 return jsonb_build_object('status','published','count',v_expected,'published_at',now());
end; $function$;

CREATE OR REPLACE FUNCTION public.sports_admin_correct_published_result(p_event uuid, p_awards jsonb, p_reason text, p_expected_updated_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_event public.sports_events%rowtype;
 v_result public.sports_certificate_results%rowtype;
 v_comp uuid;
 v_expected int;
 v_num int;
 v_old jsonb;
 v_new jsonb;
 v_reason text:=btrim(coalesce(p_reason,''));
 v_change uuid:=gen_random_uuid();
 v_revoked int:=0;
 v_issued int:=0;
 v_athletes int:=0;
 v_coaches int:=0;
 v_timestamp timestamptz:=now();
begin
 if public.sports_ath_managed(p_event) then raise exception 'แก้ผลกรีฑาหลังประกาศต้องตรวจสอบผลรอบชิงและเอกสารก่อน';end if;
 if public.sports_is_boxing(p_event) then raise exception 'การแก้ผลมวยหลังประกาศต้องตรวจสอบสายและเกียรติบัตรโดยผู้ดูแลก่อน';end if;
 if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบ Admin' using errcode='42501'; end if;
 select * into v_event from public.sports_events where id=p_event;
 if not found or not public.sports_stage3_admin(v_event.competition_id) then
   raise exception 'เฉพาะ Admin หลักเท่านั้นที่แก้ผลหลังประกาศได้' using errcode='42501';
 end if;
 v_comp:=v_event.competition_id;
 if length(v_reason)<8 or length(v_reason)>1000 then
   raise exception 'กรุณาระบุเหตุผลการแก้ไขอย่างน้อย 8 และไม่เกิน 1,000 ตัวอักษร';
 end if;
 v_expected:=case when v_event.event_type='athletics' then 3 else 4 end;
 if v_event.event_code LIKE 'GS3-ES-%' OR (NOT public.sports_is_basketball(p_event) AND v_expected=4 AND v_event.event_code ~ '^GS3-(FB|FS|VB|ST|PT|TT)-' AND EXISTS(SELECT 1 FROM public.sports_direct_award_audit_v1 a WHERE a.event_id=p_event AND a.competition_id=v_event.competition_id AND a.bronze_count=1)) then
  v_expected:=coalesce((select 2+a.bronze_count from public.sports_direct_award_audit_v1 a where a.event_id=p_event order by a.id desc limit 1),v_expected);
 end if;
 if p_awards is null or jsonb_typeof(p_awards)<>'array' or jsonb_array_length(p_awards)<>v_expected then
   raise exception 'ต้องกรอกอันดับให้ครบตามประเภทกีฬา';
 end if;
 if exists(select 1 from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid)
   where x.rank is null or x.slot is null or x.entry_id is null
     or x.rank not between 1 and 3 or x.slot not between 1 and 2
     or (x.rank<>3 and x.slot<>1)
     or (v_event.event_type='athletics' and x.slot<>1)) then
   raise exception 'ข้อมูลอันดับไม่ถูกต้อง';
 end if;
 if (select count(distinct (x.rank,x.slot)) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid))<>v_expected
  or (select count(distinct x.entry_id) from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid))<>v_expected
  or not exists(select 1 from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) where rank=1 and slot=1)
  or not exists(select 1 from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) where rank=2 and slot=1)
  or not exists(select 1 from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) where rank=3 and slot=1)
  or (v_expected=4 and not exists(select 1 from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) where rank=3 and slot=2)) then
   raise exception 'อันดับซ้ำหรือผู้แข่งขันได้รับหลายอันดับ';
 end if;
 select count(*) into v_num from public.sports_entries en
 where en.event_id=p_event and en.competition_id=v_comp and en.status='approved'
   and en.id in (select x.entry_id from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid));
 if v_num<>v_expected then raise exception 'กรุณาเลือกเฉพาะใบสมัครที่โรงเรียนส่งแล้วในรายการนี้'; end if;
 if public.sports_is_basketball(p_event) AND (SELECT count(DISTINCT en.school_id) FROM jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) JOIN public.sports_entries en ON en.id=x.entry_id)<>4 THEN RAISE EXCEPTION 'บาสเกตบอลต้องมีผู้ได้รับรางวัลจาก 4 โรงเรียนที่แตกต่างกัน รวมอันดับ 3 ร่วม 2 โรงเรียน'; END IF;

 -- Same lock used by the assigned-official publisher; then the certificate lock.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94724);
 select * into v_result from public.sports_certificate_results where event_id=p_event for update;
 if not found or v_result.status<>'published' then
   raise exception 'รายการนี้ยังไม่ประกาศผล หรือสถานะถูกเปลี่ยนไปแล้ว';
 end if;
 if p_expected_updated_at is null or v_result.updated_at is distinct from p_expected_updated_at then
   raise exception 'มีการเปลี่ยนแปลงผลระหว่างที่เปิดหน้า กรุณาโหลดข้อมูลล่าสุดก่อนแก้ไข';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('rank',p.rank,'slot',p.slot,'entry_id',p.entry_id)
   order by p.rank,p.slot),'[]'::jsonb) into v_old
 from public.sports_certificate_placements p where p.event_id=p_event;
 select coalesce(jsonb_agg(jsonb_build_object('rank',x.rank,'slot',x.slot,'entry_id',x.entry_id)
   order by x.rank,x.slot),'[]'::jsonb) into v_new
 from jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid);
 if v_old=v_new then raise exception 'อันดับยังเหมือนเดิม ไม่จำเป็นต้องออกเกียรติบัตรใหม่'; end if;

 -- Invalidate ALL unrevoked award documents for this event, including temporarily
 -- inactive ones. Keep old snapshots, QR tokens, reasons and serial numbers forever.
 update public.sports_certificates_issued
   set is_active=false,revoked_at=v_timestamp,revoked_by=auth.uid(),
       revocation_reason='แก้ผลหลังประกาศโดย Admin: '||v_reason
 where event_id=p_event and certificate_kind='award' and revoked_at is null;
 get diagnostics v_revoked=row_count;

 delete from public.sports_certificate_placements where event_id=p_event;
 insert into public.sports_certificate_placements(event_id,competition_id,entry_id,rank,slot)
 select p_event,v_comp,x.entry_id,x.rank,x.slot
 from jsonb_to_recordset(p_awards) x(rank smallint,slot smallint,entry_id uuid);

 update public.sports_certificate_results
 set status='published',published_at=v_timestamp,updated_at=v_timestamp
 where event_id=p_event;

 -- Preserve match scores and athletics performance values; modify only ranks.
 update public.sports_event_results set rank=null where event_id=p_event;
 insert into public.sports_event_results(event_id,entry_id,school_id,entry_name,rank,recorded_at)
 select p_event,en.id,en.school_id,en.entry_name,p.rank,v_timestamp
 from public.sports_certificate_placements p
 join public.sports_entries en on en.id=p.entry_id
 where p.event_id=p_event
 on conflict(event_id,entry_id) do update set school_id=excluded.school_id,
    entry_name=excluded.entry_name,rank=excluded.rank,recorded_at=excluded.recorded_at;

 delete from public.sports_medals where event_id=p_event;
 insert into public.sports_medals(competition_id,event_id,school_id,medal_type)
 select v_comp,p_event,en.school_id,
  case p.rank when 1 then 'gold' when 2 then 'silver' else 'bronze' end
 from public.sports_certificate_placements p
 join public.sports_entries en on en.id=p.entry_id
 where p.event_id=p_event
 on conflict do nothing;

 -- Generate entirely new immutable award documents. The ordinary issue_internal
 -- cannot be reused: the UNIQUE key of a canceled original remains reserved.
 with eligible as (
   select en.id entry_id,en.school_id,s.name school_name,a.full_name recipient_name,
     'athlete:'||coalesce(a.roster_position::text,
       row_number() over(partition by en.id order by a.roster_position nulls last,a.full_name)::text) base_key,
     p.rank award_rank
   from public.sports_certificate_placements p
   join public.sports_entries en on en.id=p.entry_id
   join public.sports_schools s on s.id=en.school_id
   join public.sports_athletes a on a.entry_id=en.id
   where p.event_id=p_event
 )
 insert into public.sports_certificates_issued(
   competition_id,event_id,entry_id,school_id,recipient_type,recipient_key,
   recipient_name,school_name,event_name,competition_name,certificate_title,
   award_rank,certificate_kind,signer_name,signer_position
 )
 select v_comp,p_event,a.entry_id,a.school_id,'athlete',
   left('correction:'||v_change::text||':'||a.base_key,200),
   a.recipient_name,a.school_name,v_event.sport_name,c.name,coalesce(cfg.title,'เกียรติบัตร'),
   a.award_rank,'award',coalesce(cfg.signer_name,''),coalesce(cfg.signer_position,'')
 from eligible a join public.sports_competitions c on c.id=v_comp
 left join public.sports_certificate_settings cfg on cfg.competition_id=v_comp;
 get diagnostics v_athletes=row_count;

 with ranked as (
   select en.id entry_id,en.school_id,s.name school_name,p.rank award_rank,
     coalesce(nullif(st.coaches,'[]'::jsonb),
       case when nullif(btrim(coalesce(en.coach_name,'')),'') is not null
         then jsonb_build_array(jsonb_build_object('name',en.coach_name)) else '[]'::jsonb end) staff
   from public.sports_certificate_placements p
   join public.sports_entries en on en.id=p.entry_id
   join public.sports_schools s on s.id=en.school_id
   left join public.sports_roster_staff st on st.entry_id=en.id
   where p.event_id=p_event
 ), expanded as (
   select en.*,staff.pos,btrim(coalesce(staff.person->>'name','')) coach_name
   from ranked en cross join lateral jsonb_array_elements(en.staff) with ordinality staff(person,pos)
 )
 insert into public.sports_certificates_issued(
   competition_id,event_id,entry_id,school_id,recipient_type,recipient_key,
   recipient_name,school_name,event_name,competition_name,certificate_title,
   award_rank,certificate_kind,signer_name,signer_position
 )
 select v_comp,p_event,en.entry_id,en.school_id,'coach',
   left('correction:'||v_change::text||':coach:'||en.pos::text,200),
   en.coach_name,en.school_name,v_event.sport_name,c.name,coalesce(cfg.title,'เกียรติบัตร'),
   en.award_rank,'award',coalesce(cfg.signer_name,''),coalesce(cfg.signer_position,'')
 from expanded en join public.sports_competitions c on c.id=v_comp
 left join public.sports_certificate_settings cfg on cfg.competition_id=v_comp
 where en.coach_name<>'';
 get diagnostics v_coaches=row_count;
 v_issued:=v_athletes+v_coaches;
 if v_issued=0 then
   raise exception 'ไม่พบรายชื่อนักกีฬา/ครูผู้ควบคุมสำหรับออกเกียรติบัตรใหม่ ระบบจึงไม่แก้ไขผลและไม่ยกเลิกเอกสารเดิม';
 end if;

 -- Connect 1:1 matching recipients to the new document without mis-linking
 -- different people with the same name. Old QR stays revoked in all cases.
 with candidate as (
   select old.id old_id,new.id new_id,
     count(*) over(partition by old.id) matches_old,
     count(*) over(partition by new.id) matches_new
   from public.sports_certificates_issued old
   join public.sports_certificates_issued new
     on new.event_id=old.event_id and new.entry_id=old.entry_id
      and new.recipient_type=old.recipient_type and new.recipient_name=old.recipient_name
   where old.event_id=p_event and old.certificate_kind='award'
     and old.revoked_at=v_timestamp
     and new.recipient_key like ('correction:'||v_change::text||':%')
 ), pairs as (
   select old_id,new_id from candidate where matches_old=1 and matches_new=1
 )
 update public.sports_certificates_issued old
    set replaced_by=pairs.new_id,replacement_reason=v_reason
 from pairs where old.id=pairs.old_id;

 -- Historical predecessor QRs should point to the newest replacement as well.
 with recursive linked(ancestor_id,replacement_id) as (
   select i.id,i.replaced_by from public.sports_certificates_issued i
   where i.event_id=p_event and i.revoked_at=v_timestamp and i.replaced_by is not null
   union all
   select prior.id,linked.replacement_id
   from public.sports_certificates_issued prior
   join linked on prior.replaced_by=linked.ancestor_id
   where prior.id<>linked.replacement_id
 )
 update public.sports_certificates_issued old set replaced_by=linked.replacement_id
 from linked where old.id=linked.ancestor_id and old.replaced_by is distinct from linked.replacement_id;

 -- Set replaces_id only when an unambiguous immediate predecessor exists.
 with pairs as (
   select old.id old_id,new.id new_id,
      count(*) over(partition by new.id) n_new,
      count(*) over(partition by old.id) n_old
   from public.sports_certificates_issued old
   join public.sports_certificates_issued new on new.id=old.replaced_by
   where old.event_id=p_event and old.revoked_at=v_timestamp
     and new.recipient_key like ('correction:'||v_change::text||':%')
 )
 update public.sports_certificates_issued new set replaces_id=pairs.old_id
 from pairs where new.id=pairs.new_id and pairs.n_new=1 and pairs.n_old=1
   and new.replaces_id is null;

 insert into public.sports_result_admin_corrections(
  id,event_id,competition_id,corrected_by,correction_reason,
  previous_placements,corrected_placements,previous_published_at,corrected_at,
  revoked_award_certificates,newly_issued_award_certificates
 ) values (
  v_change,p_event,v_comp,auth.uid(),v_reason,
  v_old,v_new,v_result.published_at,v_timestamp,v_revoked,v_issued
 );
 if not coalesce((public.sports_award_receipt(p_event)->>'consistent')::boolean,false) then
   raise exception 'ผลที่แก้ไขยังเชื่อมโยงไม่ครบ ระบบคืนข้อมูลเดิมทั้งหมด กรุณาตรวจใบสมัครและเหรียญรางวัล';
 end if;
 return jsonb_build_object('status','published','correction_id',v_change,
   'revoked_award_certificates',v_revoked,
   'new_award_certificates',v_issued,
   'updated_at',v_timestamp);
end; $function$;

DO $postflight$
BEGIN
  IF (SELECT md5(replace(p.prosrc,chr(13),''))
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='sports_direct_award_context_v1'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid)='p_event uuid')
      IS DISTINCT FROM 'ef60caefc2ecb9da62ac29d5d0072e2d' THEN
    RAISE EXCEPTION 'Postflight verification failed for function sports_direct_award_context_v1; transaction rolled back';
  END IF;
  IF (SELECT md5(replace(p.prosrc,chr(13),''))
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='sports_award_suggestions'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid)='p_event uuid')
      IS DISTINCT FROM 'fb59ddb1f8ee916e7e33bc1129481d16' THEN
    RAISE EXCEPTION 'Postflight verification failed for function sports_award_suggestions; transaction rolled back';
  END IF;
  IF (SELECT md5(replace(p.prosrc,chr(13),''))
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='sports_cert_submit'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid)='p_event uuid, p_awards jsonb')
      IS DISTINCT FROM '412b03f131cdafccfd91777a3b596e06' THEN
    RAISE EXCEPTION 'Postflight verification failed for function sports_cert_submit; transaction rolled back';
  END IF;
  IF (SELECT md5(replace(p.prosrc,chr(13),''))
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='sports_admin_correct_published_result'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid)='p_event uuid, p_awards jsonb, p_reason text, p_expected_updated_at timestamp with time zone')
      IS DISTINCT FROM 'cc59f1d9edaaf0473a4825c153a3ea62' THEN
    RAISE EXCEPTION 'Postflight verification failed for function sports_admin_correct_published_result; transaction rolled back';
  END IF;
END $postflight$;

COMMIT;
