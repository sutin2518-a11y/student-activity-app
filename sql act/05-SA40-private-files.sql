-- Keep this CSV private. One hex-encoded row per object. Do not edit it in Excel.
SELECT 'x'||encode(convert_to(jsonb_build_object('id',id,'bucket',bucket_id,'path',name,'size',metadata->>'size','etag',metadata->>'eTag')::text,'UTF8'),'hex') AS private_item
FROM sa40_reset8.storage_manifest ORDER BY id;
