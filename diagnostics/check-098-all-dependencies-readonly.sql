-- Read-only diagnostic for the failed migration 098 (v33.59.3d.2.1).
-- Run the whole query in a new SQL Editor tab as the database admin.
-- Counts only; no personal names, email addresses, writes or DDL.
WITH fk_paths AS (
  SELECT k.conrelid AS relid, n.nspname AS schema_name, c.relname AS table_name,
         k.conname::text AS reference_name,
         string_agg(format('d.%I=e.%I', ca.attname, pa.attname), ' AND ' ORDER BY u.ord) AS predicate
  FROM pg_catalog.pg_constraint k
  JOIN pg_catalog.pg_class c ON c.oid=k.conrelid
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  CROSS JOIN LATERAL unnest(k.conkey,k.confkey) WITH ORDINALITY AS u(ca_no,pa_no,ord)
  JOIN pg_catalog.pg_attribute ca ON ca.attrelid=k.conrelid AND ca.attnum=u.ca_no
  JOIN pg_catalog.pg_attribute pa ON pa.attrelid=k.confrelid AND pa.attnum=u.pa_no
  WHERE k.contype='f' AND k.confrelid='public.sports_events'::regclass
  GROUP BY k.oid,k.conrelid,n.nspname,c.relname,k.conname
), conventional_paths AS (
  SELECT c.oid AS relid,n.nspname AS schema_name,c.relname AS table_name,
         'event_id (column scan)'::text AS reference_name,
         'd.event_id::text=e.id::text'::text AS predicate
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attname='event_id'
    AND a.attnum>0 AND NOT a.attisdropped
  WHERE n.nspname='public' AND c.relkind IN ('r','p')
    AND c.relname LIKE 'sports\_%' ESCAPE '\'
    AND NOT EXISTS (SELECT 1 FROM fk_paths f WHERE f.relid=c.oid AND f.predicate='d.event_id=e.id')
), paths AS (
  SELECT * FROM fk_paths UNION ALL SELECT * FROM conventional_paths
), targets AS (
  SELECT e.event_code FROM public.sports_events e
  JOIN public.sports_competitions c ON c.id=e.competition_id
  WHERE c.slug='phayao-secondary-group-sports-2569'
    AND e.event_type='athletics' AND e.event_code IN ('GS3-AT-010','GS3-AT-014')
), checks AS MATERIALIZED (
  SELECT p.*, t.event_code,
    query_to_xml(format(
      'SELECT count(*) AS n, count(*) FILTER (WHERE %s) AS active_n FROM %I.%I d JOIN public.sports_events e ON %s JOIN public.sports_competitions c ON c.id=e.competition_id WHERE c.slug=%L AND e.event_type=%L AND e.event_code=%L',
      CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a WHERE a.attrelid=p.relid AND a.attname='is_active' AND a.atttypid='boolean'::regtype AND a.attnum>0 AND NOT a.attisdropped) THEN 'd.is_active IS TRUE' ELSE 'FALSE' END,
      p.schema_name,p.table_name,p.predicate,'phayao-secondary-group-sports-2569','athletics',t.event_code),false,false,'') AS counts
  FROM paths p CROSS JOIN targets t
), results AS (
  SELECT schema_name,table_name,reference_name,event_code,
    ((xpath('/table/row/n/text()',counts))[1])::text::bigint AS linked_rows,
    CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a WHERE a.attrelid=checks.relid AND a.attname='is_active' AND a.atttypid='boolean'::regtype AND a.attnum>0 AND NOT a.attisdropped)
      THEN ((xpath('/table/row/active_n/text()',counts))[1])::text::bigint END AS active_flag_rows,
    (SELECT count(*) FROM pg_catalog.pg_constraint k WHERE k.contype='f' AND k.confrelid=checks.relid) AS inbound_fk_count,
    (SELECT count(*) FROM pg_catalog.pg_trigger tr WHERE tr.tgrelid=checks.relid AND NOT tr.tgisinternal AND tr.tgenabled<>'D') AS enabled_user_triggers
  FROM checks
)
SELECT *, to_regnamespace('sports_archive_098') IS NOT NULL AS archive_schema_exists
FROM results ORDER BY linked_rows DESC NULLS FIRST,schema_name,table_name,reference_name,event_code;
