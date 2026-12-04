-- v33.59.3e.2.1: SQL 100 single-line correction anchor fix. No data writes at installation.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
DECLARE src text; h text;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_direct_award_submit_v1(uuid,jsonb,integer,boolean)') AND md5(replace(prosrc,chr(13),''))='9b36f76d63ebe82808f42c5d5ab16b0b') THEN RAISE EXCEPTION 'STOP: direct publisher differs from 095'; END IF;
 SELECT md5(replace(prosrc,chr(13),'')) INTO h FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_direct_award_context_v1(uuid)');
 IF h IS DISTINCT FROM 'd403794b60303bae31e2752c9c4208e7' THEN
  IF h IS DISTINCT FROM 'cb03bee3cb02b064e4c26a6a248a2c79' THEN RAISE EXCEPTION 'STOP: unexpected definition of public.sports_direct_award_context_v1(uuid)'; END IF;
  SELECT replace(pg_get_functiondef(to_regprocedure('public.sports_direct_award_context_v1(uuid)')),chr(13),'') INTO src;
  IF length(src)-length(replace(src,$old0$rov boolean;$old0$,''))<>length($old0$rov boolean;$old0$) THEN RAISE EXCEPTION 'STOP: unexpected replacement anchor 0'; END IF;
  src:=replace(src,$old0$rov boolean;$old0$,$new0$rov boolean; small_field boolean:=false;$new0$);
  IF length(src)-length(replace(src,$old1$ IF jsonb_array_length(opts)<2+slots AND NOT rov AND reason='' THEN$old1$,''))<>length($old1$ IF jsonb_array_length(opts)<2+slots AND NOT rov AND reason='' THEN$old1$) THEN RAISE EXCEPTION 'STOP: unexpected replacement anchor 1'; END IF;
  src:=replace(src,$old1$ IF jsonb_array_length(opts)<2+slots AND NOT rov AND reason='' THEN$old1$,$new1$ -- v33.59.3e.2: a joint-bronze team event may have just three actual teams.
 -- Eligibility count is not proof of attendance: the official must certify actual results.
 -- Only three distinct eligible schools; do not relax boxing, athletics, or RoV rules.
 IF slots=2 AND NOT boxing AND NOT ath AND NOT rov AND e.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT)-' AND jsonb_array_length(opts)=3
    AND (SELECT count(DISTINCT en.school_id) FROM public.sports_entries en JOIN jsonb_array_elements(opts) o ON en.id=(o->>'id')::uuid WHERE en.event_id=p_event AND en.competition_id=e.competition_id)=3 THEN
   slots:=1; small_field:=true;
 END IF;
 IF jsonb_array_length(opts)<2+slots AND NOT rov AND reason='' THEN$new1$);
  IF length(src)-length(replace(src,$old2$ 'entries',opts,'counts',CASE$old2$,''))<>length($old2$ 'entries',opts,'counts',CASE$old2$) THEN RAISE EXCEPTION 'STOP: unexpected replacement anchor 2'; END IF;
  src:=replace(src,$old2$ 'entries',opts,'counts',CASE$old2$,$new2$ 'entries',opts,'three_team_exception',small_field,'counts',CASE$new2$);
  EXECUTE src;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_direct_award_context_v1(uuid)') AND md5(replace(prosrc,chr(13),''))='d403794b60303bae31e2752c9c4208e7') THEN RAISE EXCEPTION 'STOP: post-change function hash differs'; END IF;
 END IF;
 SELECT md5(replace(prosrc,chr(13),'')) INTO h FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_admin_correct_published_result(uuid,jsonb,text,timestamptz)');
 IF h IS DISTINCT FROM '95c4a2a97126ca501a10d9d9efb7c0ff' THEN
  IF h IS DISTINCT FROM '29e36b376267af656dff077efa0f805d' THEN RAISE EXCEPTION 'STOP: unexpected definition of public.sports_admin_correct_published_result(uuid,jsonb,text,timestamptz)'; END IF;
  SELECT replace(pg_get_functiondef(to_regprocedure('public.sports_admin_correct_published_result(uuid,jsonb,text,timestamptz)')),chr(13),'') INTO src;
  -- Match a single line, independent of SQL Editor newline indentation.
  IF length(src)-length(replace(src,$old0$if v_event.event_code LIKE 'GS3-ES-%' then$old0$,''))<>length($old0$if v_event.event_code LIKE 'GS3-ES-%' then$old0$) THEN RAISE EXCEPTION 'STOP: unexpected correction anchor'; END IF;
  src:=replace(src,$old0$if v_event.event_code LIKE 'GS3-ES-%' then$old0$,$new0$if v_event.event_code LIKE 'GS3-ES-%' OR (v_expected=4 AND v_event.event_code ~ '^GS3-(FB|FS|BB|VB|ST|PT|TT)-' AND EXISTS(SELECT 1 FROM public.sports_direct_award_audit_v1 a WHERE a.event_id=p_event AND a.competition_id=v_event.competition_id AND a.bronze_count=1)) then$new0$);
  EXECUTE src;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc WHERE oid=to_regprocedure('public.sports_admin_correct_published_result(uuid,jsonb,text,timestamptz)') AND md5(replace(prosrc,chr(13),''))='95c4a2a97126ca501a10d9d9efb7c0ff') THEN RAISE EXCEPTION 'STOP: post-change function hash differs'; END IF;
 END IF;
END $guard$;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'READY: v33.59.3e.2.1' AS status;
