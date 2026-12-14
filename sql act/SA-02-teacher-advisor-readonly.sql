-- SA Phase 2.1: schema and aggregate diagnostics only (no personal names or email values).
SELECT table_name,column_name,data_type,is_nullable,column_default
FROM information_schema.columns
WHERE table_schema='public' AND table_name IN ('teachers','classroom_advisors','system_settings')
ORDER BY table_name,ordinal_position;

SELECT t.relname AS table_name, c.conname AS constraint_name, pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
WHERE n.nspname='public' AND t.relname IN ('teachers','classroom_advisors') ORDER BY 1,2;

SELECT tablename,indexname,indexdef FROM pg_indexes
WHERE schemaname='public' AND tablename IN ('teachers','classroom_advisors') ORDER BY 1,2;

SELECT tablename,policyname,cmd,roles,qual,with_check FROM pg_policies
WHERE schemaname='public' AND tablename IN ('teachers','classroom_advisors') ORDER BY 1,2;

SELECT academic_year, grade_level, classroom, count(*) AS advisor_rows,
 count(DISTINCT nullif(lower(trim(teacher_email::text)),'')) AS distinct_emails,
 count(*) FILTER (WHERE nullif(trim(teacher_email::text),'') IS NULL) AS missing_email
FROM public.classroom_advisors GROUP BY 1,2,3 ORDER BY 1,2,3;
