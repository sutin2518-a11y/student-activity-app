BEGIN;
SET LOCAL lock_timeout='4s';
DO $patch$
DECLARE state text; original text; updated text; body text; candidate text; needle text; replacement text;
BEGIN
WITH fn AS (
 SELECT to_regprocedure('public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)') AS f,
 to_regprocedure('public.sports_ath_lock_roster()') AS guard_fn,
 to_regclass('sports_ath_594e_private.permit') AS permit,
 to_regprocedure('public.sports_official_roster_911(uuid)') AS roster
), cfg AS (
 SELECT f, md5(btrim(replace(pr.prosrc,chr(13),''),E'\n\t ')) AS sig,
 coalesce(pr.prosecdef AND has_function_privilege('authenticated',f,'EXECUTE') AND
 NOT has_function_privilege('anon',f,'EXECUTE') AND has_function_privilege('authenticated',roster,'EXECUTE'), false) AS rpc_ok,
 coalesce(permit IS NOT NULL AND NOT has_table_privilege('authenticated',permit,'INSERT')
 AND NOT has_table_privilege('anon',permit,'INSERT')
 AND strpos(g.prosrc,'sports_ath_594e_private.permit')>0
 AND strpos(g.prosrc,'k.kind=''reserve''')>0
 AND EXISTS (SELECT FROM pg_trigger t WHERE t.tgfoid=guard_fn AND t.tgrelid=to_regclass('public.sports_athletes') AND t.tgenabled IN ('O','A')),false) AS guard_ok
 FROM fn LEFT JOIN pg_proc pr ON pr.oid=f LEFT JOIN pg_proc g ON g.oid=guard_fn
)
SELECT CASE WHEN NOT rpc_ok THEN 'CHECK_SQL_78'
 WHEN NOT guard_ok THEN 'REVIEW_ATH_LOCK'
 WHEN sig='91f514d366b3103d5c382219a3a69529' THEN 'READY_913'
 WHEN sig='d350a4b1ae96657648d3b5bd0f4ee94e' THEN 'CAN_APPLY_79'
 ELSE 'REVIEW_FUNCTION' END INTO state FROM cfg;
 IF state='READY_913' THEN RETURN; END IF;
 IF state IS DISTINCT FROM 'CAN_APPLY_79' THEN RAISE EXCEPTION 'STOP GS913: %',state; END IF;

 SELECT replace(pg_get_functiondef(p.oid),chr(13),''),replace(p.prosrc,chr(13),'')
 INTO STRICT original,body FROM pg_proc p WHERE p.oid='public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)'::regprocedure;
 needle:=concat_ws(chr(10),
    '  INSERT INTO public.sports_athletes(entry_id,full_name,roster_position,status,ign,team_role,student_code,grade_level,play_position)',
    '  VALUES(en,nm,pos,''active'',ign_value,tag,v_student,v_grade,CASE WHEN ev.sport=''ES'' THEN nullif(btrim(p->>''play_position''),'''') END) RETURNING id INTO STRICT aid;') || chr(10);
 replacement:=concat_ws(chr(10),
    '  -- GS913: authorize one exact insert on an existing athletics entry only.',
    '  IF ev.sport=''AT'' AND p_entry IS NOT NULL AND EXISTS (',
    '    SELECT 1 FROM public.sports_ath_people ap WHERE ap.entry_id=en',
    '  ) THEN',
    '    INSERT INTO sports_ath_594e_private.permit(tx,actor,kind,entry_id,name,student_code,pos)',
    '      VALUES(pg_catalog.txid_current(),auth.uid(),''reserve'',en,nm,v_student,pos);',
    '  END IF;',
    '  INSERT INTO public.sports_athletes(entry_id,full_name,roster_position,status,ign,team_role,student_code,grade_level,play_position)',
    '  VALUES(en,nm,pos,''active'',ign_value,tag,v_student,v_grade,CASE WHEN ev.sport=''ES'' THEN nullif(btrim(p->>''play_position''),'''') END) RETURNING id INTO STRICT aid;',
    '  IF ev.sport=''AT'' AND p_entry IS NOT NULL THEN',
    '    DELETE FROM sports_ath_594e_private.permit',
    '     WHERE tx=pg_catalog.txid_current() AND actor=auth.uid() AND kind=''reserve''',
    '       AND entry_id=en AND name=nm AND student_code IS NOT DISTINCT FROM v_student;',
    '  END IF;') || chr(10);
 IF length(body)-length(replace(body,needle,''))<>length(needle)
    OR length(original)-length(replace(original,needle,''))<>length(needle) THEN
   RAISE EXCEPTION 'STOP GS913A: insert block missing or ambiguous';
 END IF;
 candidate:=replace(body,needle,replacement);
 IF md5(btrim(candidate,chr(10)||chr(9)||' '))<>'91f514d366b3103d5c382219a3a69529' THEN
   RAISE EXCEPTION 'STOP GS913A: unexpected candidate hash';
 END IF;
 updated:=replace(original,needle,replacement);
 EXECUTE updated;
 IF (SELECT md5(btrim(replace(prosrc,chr(13),''),E'\n\t ')) FROM pg_proc
    WHERE oid='public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)'::regprocedure)
    IS DISTINCT FROM '91f514d366b3103d5c382219a3a69529' THEN RAISE EXCEPTION 'STOP GS913: verification failed'; END IF;
END $patch$;
ROLLBACK;
SELECT CASE WHEN md5(btrim(replace(prosrc,chr(13),''),chr(10)||chr(9)||' '))='d350a4b1ae96657648d3b5bd0f4ee94e'
 THEN 'PREVIEW_ROLLED_BACK' ELSE 'CHECK_CURRENT_VERSION' END AS status
 FROM pg_proc WHERE oid='public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb)'::regprocedure;
