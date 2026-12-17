-- Draft/confirmed admission settings only. Existing enrollment and request RPCs unchanged.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sa40e2_club_rules (
 academic_year text NOT NULL, order_no integer NOT NULL,
 registry_title text NOT NULL, condition_text text NOT NULL CHECK(length(btrim(condition_text)) BETWEEN 1 AND 4000),
 capacity_override integer CHECK(capacity_override BETWEEN 1 AND 2000),
 capacity_reason text NOT NULL DEFAULT '',
 confirmed boolean NOT NULL DEFAULT false, open_for_admission boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid NOT NULL,
 PRIMARY KEY(academic_year,order_no),
 FOREIGN KEY(academic_year,order_no) REFERENCES public.sa_club_order_registry_24b(academic_year,order_no) ON DELETE RESTRICT,
 CHECK(NOT open_for_admission OR confirmed), CHECK(capacity_override IS NULL OR length(btrim(capacity_reason))>0)
);
CREATE TABLE IF NOT EXISTS public.sa40e2_club_rules_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), academic_year text NOT NULL, order_no integer NOT NULL,
 actor uuid NOT NULL, actor_email text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), before_data jsonb, after_data jsonb NOT NULL
);
ALTER TABLE public.sa40e2_club_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sa40e2_club_rules_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sa40e2_club_rules,public.sa40e2_club_rules_audit FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.sa40e2_club_rules,public.sa40e2_club_rules_audit TO service_role;
CREATE OR REPLACE FUNCTION public.sa40e2_save_rule(p_order integer,p_title text,p_revision integer,p_condition text,p_capacity integer,p_reason text,p_confirmed boolean,p_open boolean,p_actor uuid,p_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.sa_club_order_registry_24b%ROWTYPE; oldrow public.sa40e2_club_rules%ROWTYPE; newrow public.sa40e2_club_rules%ROWTYPE;
BEGIN
 IF (SELECT count(DISTINCT btrim(academic_year)) FROM public.system_settings)<>1 OR NOT EXISTS(SELECT 1 FROM public.system_settings WHERE btrim(academic_year)='2569') THEN RAISE EXCEPTION 'SA40E2_YEAR'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id=u.id WHERE u.id=p_actor AND lower(u.email)=lower(p_email) AND u.email_confirmed_at IS NOT NULL AND p.role='admin') THEN RAISE EXCEPTION 'SA40E2_ACTOR'; END IF;
 SELECT * INTO c FROM public.sa_club_order_registry_24b WHERE academic_year='2569' AND order_no=p_order FOR UPDATE;
 IF NOT FOUND OR c.title IS DISTINCT FROM p_title THEN RAISE EXCEPTION 'SA40E2_STALE'; END IF;
 IF p_confirmed AND (NOT c.is_active OR NOT c.transcription_reviewed) THEN RAISE EXCEPTION 'SA40E2_REGISTRY'; END IF;
 IF p_open THEN RAISE EXCEPTION 'SA40E2_NOT_ENABLED'; END IF;
 SELECT * INTO oldrow FROM public.sa40e2_club_rules WHERE academic_year='2569' AND order_no=p_order FOR UPDATE;
 IF coalesce(oldrow.revision,0) IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'SA40E2_STALE'; END IF;
 INSERT INTO public.sa40e2_club_rules(academic_year,order_no,registry_title,condition_text,capacity_override,capacity_reason,confirmed,open_for_admission,revision,updated_by)
 VALUES('2569',p_order,p_title,btrim(p_condition),p_capacity,btrim(p_reason),p_confirmed,false,p_revision+1,p_actor)
 ON CONFLICT(academic_year,order_no) DO UPDATE SET registry_title=excluded.registry_title,condition_text=excluded.condition_text,capacity_override=excluded.capacity_override,capacity_reason=excluded.capacity_reason,confirmed=excluded.confirmed,open_for_admission=false,revision=excluded.revision,updated_by=excluded.updated_by,updated_at=now() RETURNING * INTO newrow;
 INSERT INTO public.sa40e2_club_rules_audit(academic_year,order_no,actor,actor_email,before_data,after_data) VALUES('2569',p_order,p_actor,p_email,CASE WHEN oldrow.revision IS NULL THEN NULL ELSE to_jsonb(oldrow) END,to_jsonb(newrow));
 RETURN to_jsonb(newrow);
END; $$;
REVOKE ALL ON FUNCTION public.sa40e2_save_rule(integer,text,integer,text,integer,text,boolean,boolean,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sa40e2_save_rule(integer,text,integer,text,integer,text,boolean,boolean,uuid,text) TO service_role;
COMMIT;
SELECT 'READY_SA40E2_RULES' AS status, count(*) AS saved_rules FROM public.sa40e2_club_rules;
