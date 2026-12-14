-- Run in the CKW digital media library project ONLY.
-- Read-only export; no credentials, phone numbers, or unrelated contact details.
WITH src AS (
  SELECT 'school_teachers'::text AS source, to_jsonb(t) AS j FROM public.school_teachers t
  UNION ALL
  SELECT 'school_teacher_contacts', to_jsonb(t) FROM public.school_teacher_contacts t
), records AS (
  SELECT source, coalesce((SELECT jsonb_object_agg(e.key,e.value)
    FROM jsonb_each(j) e
    WHERE lower(e.key) IN (
      'id','teacher_id','school_teacher_id','full_name','fullname','name','teacher_name',
      'display_name','prefix','title','first_name','last_name','firstname','lastname',
      'name_th','full_name_th','thai_name','english_name','name_en',
      'email','email_address','school_email','work_email','teacher_email','contact_email',
      'department','subject_group','group_name','learning_area','status','is_active','active',
      'contact_type','type','is_primary','is_verified','verified_at','updated_at','deleted_at'
    ) OR (jsonb_typeof(e.value)='string' AND (e.value #>> '{}') ~* '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$')
  ),'{}'::jsonb) AS payload FROM src
), schema_info AS (
  SELECT table_name AS source, jsonb_build_object('column_name',column_name,'data_type',data_type) AS payload
  FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('school_teachers','school_teacher_contacts')
)
SELECT * FROM (
  SELECT 'COLUMN' AS record_type,source,payload FROM schema_info
  UNION ALL SELECT 'TEACHER_DATA',source,payload FROM records
) q ORDER BY record_type,source,payload::text;
