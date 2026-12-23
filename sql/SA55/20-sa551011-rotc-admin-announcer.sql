-- SA55.10.11: Scoped ROTC super-administrator and auditable announcement attribution.
-- PRECONDITION: SA55.10.10 migrations installed. BACK UP Supabase first.
-- This migration does NOT grant school-wide admin, change profiles, or rewrite past creators.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sa_rotc_admin_accounts (
  email text PRIMARY KEY,
  is_active boolean NOT NULL DEFAULT true,
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by text NOT NULL,
  CONSTRAINT sa_rotc_admin_school_email_ck
    CHECK (email=lower(btrim(email)) AND email LIKE '%@chiangkham.ac.th')
);
ALTER TABLE public.sa_rotc_admin_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa_rotc_admin_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.sa_rotc_admin_accounts TO service_role;

-- IMPORTANT: the request spells the account 'pacharpol', while some previous
-- ROTC versions used 'pacharapol'. Grant ONE verified active teacher record,
-- matching the teacher's actual name and existing school email; never both.
DO $grant$
DECLARE v_email text; v_count integer;
BEGIN
  SELECT COUNT(*), MIN(lower(btrim(email))) INTO v_count,v_email
  FROM public.sa_rotc_instructors
  WHERE is_active IS TRUE
    AND lower(btrim(email)) IN
      ('pacharpol@chiangkham.ac.th','pacharapol@chiangkham.ac.th')
    AND regexp_replace(btrim(name),'[[:space:]]','','g')
      IN ('นายพชรพลบุญประเสริฐ','พชรพลบุญประเสริฐ');
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'ต้องพบครูนายพชรพล บุญประเสริฐ ที่เปิดใช้งานเพียง 1 บัญชีในทะเบียน (พบ % บัญชี) โปรดตรวจอีเมลจริงก่อนให้สิทธิ์',v_count;
  END IF;
  INSERT INTO public.sa_rotc_admin_accounts(email,granted_by)
  VALUES(v_email,'SA55.10.11 approved migration')
  ON CONFLICT (email) DO NOTHING;
END $grant$;

-- Preserve database provenance (created_by) separately from the visible
-- announcement/organizer identity. Existing announcements are NOT mass-edited.
ALTER TABLE public.sa_rotc_activities
  ADD COLUMN IF NOT EXISTS announced_by text;
COMMENT ON COLUMN public.sa_rotc_activities.announced_by IS
 'Verified public announcer, set by ROTC admin. Original created_by is preserved for provenance.';

-- A single server-authorized operation for 1–100 explicitly selected records.
-- Audit is written inside the same transaction; if any selection fails,
-- no announcement is updated and no partial audit is committed.
CREATE OR REPLACE FUNCTION public.sa_rotc_assign_activity_announcer(
  p_year text,p_ids uuid[],p_owner text,p_actor text
) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $function$
DECLARE v_count integer; v_old public.sa_rotc_activities%ROWTYPE;
        v_owner text := lower(btrim(p_owner));
BEGIN
  IF p_ids IS NULL OR cardinality(p_ids)<1 OR cardinality(p_ids)>100
     OR cardinality(p_ids)<>(SELECT count(DISTINCT id) FROM unnest(p_ids) AS requested(id))
     OR p_year IS NULL OR p_actor IS NULL THEN
    RAISE EXCEPTION 'เลือกรายการไม่ถูกต้องหรือซ้ำกัน (สูงสุด 100 รายการ)';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.sa_rotc_instructors
                WHERE lower(btrim(email))=v_owner AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'ผู้ประกาศไม่ใช่ครู นศท. ที่เปิดสิทธิ์';
  END IF;
  PERFORM id FROM public.sa_rotc_activities
    WHERE academic_year=p_year AND id=ANY(p_ids) FOR UPDATE;
  GET DIAGNOSTICS v_count=ROW_COUNT;
  IF v_count<>cardinality(p_ids) THEN
    RAISE EXCEPTION 'ไม่พบประกาศทั้งหมดในปีการศึกษาที่เลือก';
  END IF;
  FOR v_old IN
    SELECT * FROM public.sa_rotc_activities
     WHERE academic_year=p_year AND id=ANY(p_ids)
     ORDER BY id
  LOOP
    IF v_old.announced_by IS DISTINCT FROM v_owner THEN
      UPDATE public.sa_rotc_activities
        SET announced_by=v_owner,updated_at=now()
        WHERE id=v_old.id AND academic_year=p_year;
      INSERT INTO public.sa_rotc_activity_change_audit
        (academic_year,activity_id,actor_email,before_data,after_data)
      VALUES (p_year,v_old.id,lower(btrim(p_actor)),
        jsonb_build_object('created_by',v_old.created_by,'announced_by',v_old.announced_by,'title',v_old.title),
        jsonb_build_object('created_by',v_old.created_by,'announced_by',v_owner,'title',v_old.title));
    END IF;
  END LOOP;
  RETURN v_count;
END $function$;
REVOKE ALL ON FUNCTION public.sa_rotc_assign_activity_announcer(text,uuid[],text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_rotc_assign_activity_announcer(text,uuid[],text,text)
  TO service_role;
COMMIT;
NOTIFY pgrst,'reload schema';
