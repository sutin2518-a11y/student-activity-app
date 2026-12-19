-- Emergency rollback ONLY with the old UI. Keep all rows and photos.
BEGIN;
DROP POLICY IF EXISTS gs_late_new_photo_911 ON storage.objects;
REVOKE ALL ON FUNCTION public.sports_official_add_911(uuid,uuid,uuid,integer,jsonb),public.sports_official_roster_911(uuid),public.sports_late_photo_911(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sports_official_add_910(uuid,uuid,uuid,integer,text[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'GS_910_RESTORED' AS result;
