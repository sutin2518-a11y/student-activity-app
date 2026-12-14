-- SA Phase 2.2B. Run in student-activity-app, after SA-10.
-- No existing teacher/advisor/profile records changed at installation.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sa_teacher_directory_22b (
 teacher_id bigint PRIMARY KEY REFERENCES public.teachers(id) ON DELETE CASCADE,
 directory_email text NOT NULL CHECK (directory_email ~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$'),
 UNIQUE(directory_email)
);
ALTER TABLE public.sa_teacher_directory_22b ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sa_teacher_directory_22b FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.sa_teacher_directory_22b TO service_role;
CREATE OR REPLACE FUNCTION public.sa_teacher_master_save_22b(p_rows jsonb, p_mode text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE r jsonb; o jsonb; t public.teachers%ROWTYPE; tid bigint; old_email text; nm text; dept text; em text; n_added int:=0; n_updated int:=0; n_skipped int:=0;
BEGIN
 IF p_mode IS NULL OR p_mode NOT IN ('edit','import') OR p_rows IS NULL OR jsonb_typeof(p_rows)<>'array' THEN RAISE EXCEPTION 'SA22B_INVALID'; END IF;
 IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 500 OR (p_mode='edit' AND jsonb_array_length(p_rows)<>1) THEN RAISE EXCEPTION 'SA22B_INVALID'; END IF;
 LOCK TABLE public.teachers IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE public.sa_teacher_directory_22b IN SHARE ROW EXCLUSIVE MODE;
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  nm:=btrim(coalesce(r->>'full_name','')); dept:=nullif(btrim(coalesce(r->>'department','')),''); em:=nullif(lower(btrim(coalesce(r->>'directory_email',''))),'');
  IF length(nm) NOT BETWEEN 1 AND 200 OR length(coalesce(dept,''))>200 OR (em IS NOT NULL AND (length(em)>254 OR em !~ '^[a-z0-9._%+\-]+@chiangkham[.]ac[.]th$')) THEN RAISE EXCEPTION 'SA22B_INVALID'; END IF;
  tid:=(r->>'id')::bigint;
  IF tid IS NOT NULL THEN
   SELECT * INTO t FROM public.teachers WHERE id=tid FOR UPDATE;
   o:=r->'old';
   IF NOT FOUND OR o IS NULL OR t.full_name IS DISTINCT FROM (o->>'full_name') OR t.department IS DISTINCT FROM (o->>'department')  THEN RAISE EXCEPTION 'SA22B_STALE'; END IF;
   SELECT directory_email INTO old_email FROM public.sa_teacher_directory_22b WHERE teacher_id=tid;
   IF old_email IS DISTINCT FROM (o->>'directory_email') THEN RAISE EXCEPTION 'SA22B_STALE'; END IF;
   IF p_mode='import' THEN
    IF regexp_replace(lower(btrim(t.full_name)), '\s+', '', 'g')<>regexp_replace(lower(nm), '\s+', '', 'g') THEN RAISE EXCEPTION 'SA22B_STALE'; END IF;
    IF nullif(btrim(old_email),'') IS NOT NULL AND em IS NOT NULL AND lower(btrim(old_email))<>em THEN RAISE EXCEPTION 'SA22B_EMAIL_CONFLICT'; END IF;
    nm:=t.full_name; dept:=coalesce(nullif(btrim(t.department),''),dept); em:=coalesce(nullif(lower(btrim(old_email)),''),em);
   END IF;
  END IF;
  IF EXISTS(SELECT 1 FROM public.teachers x WHERE (tid IS NULL OR x.id<>tid) AND (regexp_replace(lower(btrim(x.full_name)), '\s+', '', 'g')=regexp_replace(lower(btrim(nm)), '\s+', '', 'g') )) THEN RAISE EXCEPTION 'SA22B_DUPLICATE'; END IF;
  IF em IS NOT NULL AND EXISTS(SELECT 1 FROM public.sa_teacher_directory_22b d WHERE (tid IS NULL OR d.teacher_id<>tid) AND d.directory_email=em) THEN RAISE EXCEPTION 'SA22B_DUPLICATE'; END IF;
  IF tid IS NULL THEN
   INSERT INTO public.teachers(full_name,department) VALUES(nm,dept) RETURNING id INTO tid; n_added:=n_added+1;
  ELSIF (t.full_name,t.department,old_email) IS DISTINCT FROM (nm,dept,em) THEN
   UPDATE public.teachers SET full_name=nm,department=dept WHERE id=tid; n_updated:=n_updated+1;
  ELSE n_skipped:=n_skipped+1;
  END IF;
  IF em IS NULL THEN DELETE FROM public.sa_teacher_directory_22b WHERE teacher_id=tid;
  ELSE INSERT INTO public.sa_teacher_directory_22b(teacher_id,directory_email) VALUES(tid,em)
    ON CONFLICT(teacher_id) DO UPDATE SET directory_email=excluded.directory_email WHERE sa_teacher_directory_22b.directory_email IS DISTINCT FROM excluded.directory_email;
  END IF;
 END LOOP;
 RETURN jsonb_build_object('added',n_added,'updated',n_updated,'skipped',n_skipped);
END; $$;
REVOKE ALL ON FUNCTION public.sa_teacher_master_save_22b(jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa_teacher_master_save_22b(jsonb,text) TO service_role;
COMMIT;
SELECT 'READY_SA_TEACHER_MASTER_22B' AS status;
