-- v33.59.3g / SQL 102. Install after 100. No registration/result writes on install.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
DECLARE r record; actual text;
BEGIN
 FOR r IN SELECT * FROM (VALUES
 ('public.sports_direct_award_context_v1(uuid)','d403794b60303bae31e2752c9c4208e7','b6f13506af0bd327b0fa12d480cee190'),
 ('public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean)','9b36f76d63ebe82808f42c5d5ab16b0b','f62a6aeed327c7fe6693e12cab324270')
 ) v(fn,before_hash,after_hash) LOOP
  SELECT md5(replace(prosrc,chr(13),'')) INTO actual FROM pg_catalog.pg_proc WHERE oid=to_regprocedure(r.fn);
  IF actual IS NULL OR actual NOT IN (r.before_hash,r.after_hash) THEN RAISE EXCEPTION 'STOP: unexpected definition of % (%)',r.fn,actual; END IF;
 END LOOP;
 IF to_regprocedure('public.sports_boxing_eligible(uuid,uuid)') IS NULL OR to_regprocedure('public.sports_boxing_import_bouts_v1(uuid,uuid[],jsonb,text,boolean,boolean)') IS NULL THEN RAISE EXCEPTION 'STOP: install boxing 046/101 first'; END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.sports_direct_award_context_v1(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $ctx$
DECLARE e public.sports_events%rowtype; slots int; opts jsonb; reason text:=''; boxing boolean; ath boolean; rov boolean; small_field boolean:=false; boxing_counts jsonb:='[]'::jsonb; max_bronze int; min_bronze int;
BEGIN
 SELECT ev.* INTO e FROM public.sports_events ev JOIN public.sports_competitions c ON c.id=ev.competition_id
 WHERE ev.id=p_event AND c.slug='phayao-secondary-group-sports-2569';
 IF NOT FOUND OR NOT coalesce(public.sports_cert_can_record(p_event),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ประกาศอันดับรายการนี้' USING ERRCODE='42501'; END IF;
 IF public.sports_award_is_published(p_event) THEN RETURN jsonb_build_object('event_id',p_event,'allowed',false,'reason','ประกาศผลแล้ว','entries','[]'::jsonb,'counts','[]'::jsonb); END IF;
 IF e.event_code IS NULL OR e.event_code !~ '^GS3-(FB|FS|BB|VB|ST|PT|TT|BX|AT|ES)-' OR e.status='draft' THEN reason:='รายการยังไม่เปิดใช้งานหรือไม่รองรับ'; END IF;
 boxing:=public.sports_is_boxing(p_event); ath:=e.event_type='athletics' OR e.event_code LIKE 'GS3-AT-%'; rov:=e.event_code LIKE 'GS3-ES-%';
 slots:=CASE WHEN ath OR (public.sports_is_basketball(p_event) AND e.event_code<>'GS3-BB-UM') THEN 1 ELSE 2 END;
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
 -- v33.59.3e.2: a joint-bronze team event may have just three actual teams.
 -- Eligibility count is not proof of attendance: the official must certify actual results.
 -- Only three distinct eligible schools; do not relax boxing, athletics, or RoV rules.
 IF slots=2 AND NOT boxing AND NOT ath AND NOT rov AND e.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT)-' AND jsonb_array_length(opts)=3
    AND (SELECT count(DISTINCT en.school_id) FROM public.sports_entries en JOIN jsonb_array_elements(opts) o ON en.id=(o->>'id')::uuid WHERE en.event_id=p_event AND en.competition_id=e.competition_id)=3 THEN
   slots:=1; small_field:=true;
 END IF;
 IF jsonb_array_length(opts)<2+slots AND NOT rov AND reason='' THEN reason:=CASE WHEN ath THEN 'กรีฑา: ต้องยืนยันผู้แข่งขันจริงรอบชิงก่อน เพื่อไม่ออกเกียรติบัตรให้ตัวสำรองที่ไม่ได้ลงแข่ง' ELSE 'รายชื่อใบสมัครที่ผ่านเงื่อนไขยังไม่ครบตามจำนวนรางวัล' END; END IF;
 -- RoV third-place fixture may be a placeholder. An official must choose the confirmed rule.
 -- A completed third-place fixture cannot be declared joint bronze via this path.
 RETURN jsonb_build_object('event_id',p_event,'allowed',reason='' AND jsonb_array_length(opts)>=CASE WHEN rov THEN 3 ELSE 2+slots END,'reason',CASE WHEN reason='' AND rov AND jsonb_array_length(opts)<3 THEN 'ใบสมัคร ROV ยังไม่ครบ' ELSE reason END,
 'entries',opts,'three_team_exception',small_field,'boxing_direct',boxing,'counts',CASE WHEN boxing THEN boxing_counts WHEN rov AND EXISTS(SELECT 1 FROM public.sports_esports_matches m WHERE m.event_id=p_event AND m.stage='third_place' AND m.match_status='completed') THEN jsonb_build_array(1) WHEN rov THEN jsonb_build_array(1,2) ELSE jsonb_build_array(slots) END);
END $ctx$;
CREATE OR REPLACE FUNCTION public.sports_direct_award_submit_v1(p_event uuid,p_awards jsonb,p_bronze integer,p_confirm boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $submit$
DECLARE v_event public.sports_events%rowtype; v_expected int; v_status text; ctx jsonb; v_preview jsonb; rec jsonb;
BEGIN
 IF NOT coalesce(public.sports_cert_can_record(p_event),false) THEN RAISE EXCEPTION 'ไม่มีสิทธิ์ประกาศผลรายการนี้' USING ERRCODE='42501'; END IF;
 IF p_confirm IS DISTINCT FROM true THEN RAISE EXCEPTION 'ต้องรับรองผลทางการก่อนประกาศ'; END IF;
 IF p_bronze IS NULL OR p_bronze NOT BETWEEN 0 AND 2 OR p_awards IS NULL OR jsonb_typeof(p_awards)<>'array' THEN RAISE EXCEPTION 'ข้อมูลอันดับไม่ถูกต้อง'; END IF;
 v_expected:=2+p_bronze;
 IF jsonb_array_length(p_awards)<>v_expected THEN RAISE EXCEPTION 'จำนวนอันดับไม่ครบ'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event::text),94723);
 SELECT * INTO STRICT v_event FROM public.sports_events WHERE id=p_event FOR SHARE;
 -- Lock source rows consistently with existing publisher. No score or fixture writes.
 PERFORM 1 FROM public.sports_football_matches WHERE event_id=p_event ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.sports_esports_matches WHERE event_id=p_event ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.sports_entries WHERE event_id=p_event ORDER BY id FOR SHARE;
 ctx:=public.sports_direct_award_context_v1(p_event);
 IF NOT coalesce((ctx->>'allowed')::boolean,false) OR NOT (ctx->'counts' @> jsonb_build_array(p_bronze)) THEN RAISE EXCEPTION 'ไม่พร้อมประกาศอันดับ: %',ctx->>'reason'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) WHERE x.rank IS NULL OR x.slot IS NULL OR x.entry_id IS NULL OR NOT ((x.rank IN (1,2) AND x.slot=1) OR (x.rank=3 AND x.slot BETWEEN 1 AND p_bronze)) OR NOT (ctx->'entries' @> jsonb_build_array(jsonb_build_object('id',x.entry_id))))
 OR (SELECT count(DISTINCT (x.rank,x.slot)) FROM jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid))<>v_expected
 OR (SELECT count(DISTINCT x.entry_id) FROM jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid))<>v_expected THEN RAISE EXCEPTION 'อันดับซ้ำ หรือผู้แข่งขันไม่อยู่ในใบสมัครที่ผ่านเงื่อนไข'; END IF;
 SELECT jsonb_agg(jsonb_build_object('rank',x.rank,'slot',x.slot,'entry_id',x.entry_id) ORDER BY x.rank,x.slot) INTO p_awards FROM jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid);
 -- Medal table cannot represent two medals of same type for same school/event.
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) JOIN public.sports_entries en ON en.id=x.entry_id GROUP BY x.rank,en.school_id HAVING count(*)>1) THEN RAISE EXCEPTION 'พบเหรียญชนิดเดียวกันซ้ำในโรงเรียนเดียว กรุณาติดต่อผู้ดูแล'; END IF;
 IF v_event.event_type<>'athletics' AND NOT public.sports_is_boxing(p_event) AND (SELECT count(DISTINCT en.school_id) FROM jsonb_to_recordset(p_awards) x(rank int,slot int,entry_id uuid) JOIN public.sports_entries en ON en.id=x.entry_id)<>v_expected THEN RAISE EXCEPTION 'โรงเรียนซ้ำในหลายอันดับ'; END IF;
 -- Boxing: never contradict an existing completed bout, even if the rest of the
 -- bracket is incomplete. Do not generate fixtures, medical checks or scores.
 IF public.sports_is_boxing(p_event) AND EXISTS (
  SELECT 1 FROM public.sports_boxing_bouts b
  CROSS JOIN LATERAL (SELECT CASE WHEN b.winner_entry=b.red_entry THEN b.blue_entry ELSE b.red_entry END AS loser) l
  WHERE b.event_id=p_event AND b.status='completed' AND (
   b.winner_entry IS NULL OR b.red_entry IS NULL OR b.blue_entry IS NULL OR b.winner_entry NOT IN (b.red_entry,b.blue_entry)
   OR (b.round_name='รอบชิงชนะเลิศ' AND (
    NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) WHERE x.rank=1 AND x.entry_id=b.winner_entry)
    OR NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) WHERE x.rank=2 AND x.entry_id=l.loser)))
   OR (b.round_name='รอบรองชนะเลิศ' AND (
    NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) WHERE x.rank IN (1,2) AND x.entry_id=b.winner_entry)
    OR NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) WHERE x.rank=3 AND x.entry_id=l.loser)))
   OR (b.round_name NOT IN ('รอบชิงชนะเลิศ','รอบรองชนะเลิศ') AND EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(entry_id uuid) WHERE x.entry_id=l.loser))
  )
 ) THEN RAISE EXCEPTION 'อันดับมวยขัดกับผลชกที่บันทึกแล้ว กรุณาตรวจผลจริง'; END IF;
 -- A published final with known participants constrains the two finalists even
 -- if the winner is not yet in this database.
 IF public.sports_is_boxing(p_event) AND EXISTS(
  SELECT 1 FROM public.sports_boxing_bouts b CROSS JOIN LATERAL unnest(ARRAY[b.red_entry,b.blue_entry]) u(entry_id)
  WHERE b.event_id=p_event AND b.round_name='รอบชิงชนะเลิศ' AND b.status IN ('published','completed') AND u.entry_id IS NOT NULL
   AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) WHERE x.rank IN (1,2) AND x.entry_id=u.entry_id)
 ) THEN RAISE EXCEPTION 'อันดับ 1–2 ไม่ตรงกับคู่ชิงที่บันทึกไว้'; END IF;
 -- A recorded RoV final/third-place result must agree with manually chosen ranks.
 IF v_event.event_code LIKE 'GS3-ES-%' AND EXISTS(
  SELECT 1 FROM public.sports_esports_matches m
  LEFT JOIN public.sports_esports_group_teams a ON a.id=m.team1_id AND a.event_id=m.event_id AND a.competition_id=m.competition_id
  LEFT JOIN public.sports_esports_group_teams b ON b.id=m.team2_id AND b.event_id=m.event_id AND b.competition_id=m.competition_id
  WHERE m.event_id=p_event AND m.competition_id=v_event.competition_id AND m.match_status='completed' AND m.stage IN ('final','third_place') AND (
   m.score1 IS NULL OR m.score2 IS NULL OR m.score1=m.score2 OR a.school_name IS NULL OR b.school_name IS NULL OR
   NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) JOIN public.sports_entries en ON en.id=x.entry_id JOIN public.sports_schools sc ON sc.id=en.school_id WHERE x.rank=CASE WHEN m.stage='final' THEN 1 ELSE 3 END AND regexp_replace(regexp_replace(btrim(sc.name),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g')=regexp_replace(regexp_replace(btrim(CASE WHEN m.score1>m.score2 THEN a.school_name ELSE b.school_name END),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g')) OR
   (m.stage='final' AND NOT EXISTS(SELECT 1 FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) JOIN public.sports_entries en ON en.id=x.entry_id JOIN public.sports_schools sc ON sc.id=en.school_id WHERE x.rank=2 AND regexp_replace(regexp_replace(btrim(sc.name),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g')=regexp_replace(regexp_replace(btrim(CASE WHEN m.score1>m.score2 THEN b.school_name ELSE a.school_name END),'^โรงเรียน[[:space:]]*',''),'[[:space:]]+','','g')))
  )) THEN RAISE EXCEPTION 'อันดับ ROV ขัดกับผลรอบชิงหรือชิงที่ 3 ที่บันทึกแล้ว'; END IF;
 -- If the automatic proposal is complete, prohibit conflicting official results.
 v_preview:=public.sports_unified_preview_v1(p_event);
 IF v_preview->>'status'='ready' AND EXISTS(
  (SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid) EXCEPT ALL SELECT x.rank,x.entry_id FROM jsonb_to_recordset(v_preview->'placements') x(rank int,entry_id uuid))
  UNION ALL (SELECT x.rank,x.entry_id FROM jsonb_to_recordset(v_preview->'placements') x(rank int,entry_id uuid) EXCEPT ALL SELECT x.rank,x.entry_id FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid))) THEN RAISE EXCEPTION 'อันดับขัดกับผลการแข่งขันที่ครบแล้ว กรุณาตรวจสอบผลเดิม'; END IF;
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

 -- Receipt checks the award ledger; additionally verify the actual athlete names
 -- in the issued documents (a coach-only certificate must not satisfy a winner).
 IF EXISTS(
   (SELECT x.entry_id,x.rank,n.name FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid)
    JOIN LATERAL jsonb_array_elements(ctx->'entries') en ON en->>'id'=x.entry_id::text
    CROSS JOIN LATERAL jsonb_array_elements_text(en->'athletes') n(name)
    EXCEPT ALL SELECT i.entry_id,i.award_rank,i.recipient_name FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.certificate_kind='award' AND i.recipient_type='athlete' AND i.is_active AND i.revoked_at IS NULL)
   UNION ALL
   (SELECT i.entry_id,i.award_rank,i.recipient_name FROM public.sports_certificates_issued i WHERE i.event_id=p_event AND i.certificate_kind='award' AND i.recipient_type='athlete' AND i.is_active AND i.revoked_at IS NULL
    EXCEPT ALL SELECT x.entry_id,x.rank,n.name FROM jsonb_to_recordset(p_awards) x(rank int,entry_id uuid)
    JOIN LATERAL jsonb_array_elements(ctx->'entries') en ON en->>'id'=x.entry_id::text
    CROSS JOIN LATERAL jsonb_array_elements_text(en->'athletes') n(name))
 ) THEN RAISE EXCEPTION 'รายชื่อนักกีฬาบนเกียรติบัตรไม่ตรงกับผู้ได้รับรางวัล ระบบยกเลิกการประกาศทั้งหมด'; END IF;
 INSERT INTO public.sports_direct_award_audit_v1(event_id,competition_id,actor,placements,bronze_count) VALUES(p_event,v_event.competition_id,auth.uid(),p_awards,p_bronze);
 rec:=public.sports_award_receipt(p_event);
 RETURN rec;
END $submit$;
REVOKE ALL ON FUNCTION public.sports_direct_award_context_v1(uuid),public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_direct_award_context_v1(uuid),public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean) TO authenticated;
DO $verify$
DECLARE r record; actual text;
BEGIN
 FOR r IN SELECT * FROM (VALUES
 ('public.sports_direct_award_context_v1(uuid)','b6f13506af0bd327b0fa12d480cee190'),
 ('public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean)','f62a6aeed327c7fe6693e12cab324270')
 ) v(fn,expected) LOOP
  SELECT md5(replace(prosrc,chr(13),'')) INTO actual FROM pg_catalog.pg_proc WHERE oid=to_regprocedure(r.fn);
  IF actual IS DISTINCT FROM r.expected THEN RAISE EXCEPTION 'STOP: post-change hash differs: %',r.fn; END IF;
 END LOOP;
END $verify$;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'READY: v33.59.3g' AS status;
