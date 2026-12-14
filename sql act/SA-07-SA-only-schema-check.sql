-- Run in the student-activity-app project ONLY. Read-only.
-- One result set to export as CSV. No student records or credentials.
WITH items AS (
  SELECT 'COLUMN'::text AS record_type, table_name::text AS source,
    jsonb_build_object('column',column_name,'type',data_type,'nullable',is_nullable,'default',column_default,'identity',is_identity) AS payload
  FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('teachers','classroom_advisors')
  UNION ALL
  SELECT 'CONSTRAINT',t.relname::text,jsonb_build_object('name',c.conname,'definition',pg_get_constraintdef(c.oid))
  FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
  WHERE n.nspname='public' AND t.relname IN ('teachers','classroom_advisors')
  UNION ALL
  SELECT 'INDEX',tablename::text,jsonb_build_object('name',indexname,'definition',indexdef)
  FROM pg_indexes WHERE schemaname='public' AND tablename IN ('teachers','classroom_advisors')
  UNION ALL
  SELECT 'TRIGGER',t.relname::text,jsonb_build_object('name',g.tgname,'definition',pg_get_triggerdef(g.oid),'enabled',g.tgenabled)
  FROM pg_trigger g JOIN pg_class t ON t.oid=g.tgrelid JOIN pg_namespace n ON n.oid=t.relnamespace
  WHERE n.nspname='public' AND t.relname IN ('teachers','classroom_advisors') AND NOT g.tgisinternal
  UNION ALL
  SELECT 'POLICY',tablename::text,jsonb_build_object('name',policyname,'command',cmd,'roles',roles,'using',qual,'with_check',with_check)
  FROM pg_policies WHERE schemaname='public' AND tablename IN ('teachers','classroom_advisors')
  UNION ALL
  SELECT 'ADVISOR_2569','classroom_advisors',jsonb_build_object('id',to_jsonb(a)->'id','teacher_id',to_jsonb(a)->'teacher_id','name',a.teacher_name,'email',a.teacher_email,'grade',a.grade_level,'room',a.classroom,'year',a.academic_year)
  FROM public.classroom_advisors a WHERE a.academic_year::text='2569'
  UNION ALL
  SELECT 'TEACHER','teachers',jsonb_build_object('id',to_jsonb(t)->'id','name',t.full_name,'department',t.department,'email',coalesce(to_jsonb(t)->'email',to_jsonb(t)->'teacher_email'),'status',to_jsonb(t)->'status','is_active',to_jsonb(t)->'is_active')
  FROM public.teachers t
)
SELECT record_type,source,payload FROM items ORDER BY record_type,source,payload::text;
