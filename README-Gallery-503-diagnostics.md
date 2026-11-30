# Gallery 503 diagnostics — v33.49 (local development only)

This patch changes one file: `src/app/api/group-sports/gallery/[id]/route.ts` based on v33.48.

It does **not** change API response statuses, gallery data, database schemas, images, or production logs.

## Steps

1. Back up the existing route.ts and copy this patch into the same path.
2. Restart `npm run dev`.
3. Reload `/group-sports` and look for `[group-sports/gallery/image] HTTP 503:` in Terminal.
4. Share only the reason code, not `.env.local` values, any URL containing credentials, or the Apps Script secret.
5. After identifying the cause, revert this diagnostic file or keep only the safe dev-only log as desired.

### Reasons
- `CONFIG_MISSING_OR_INVALID_SECRET`: `SPORTS_GALLERY_SCRIPT_URL`/`SPORTS_GALLERY_SCRIPT_SECRET` missing or secret format invalid
- `CONFIG_INVALID_SCRIPT_URL`: Apps Script URL malformed
- `APPS_SCRIPT_HTTP_...`: Apps Script endpoint returned HTTP error
- `APPS_SCRIPT_UNAUTHORIZED`: secret/signature rejected
- `APPS_SCRIPT_DRIVE_OPERATION_FAILED`: Apps Script could not read image in Drive
- `APPS_SCRIPT_TIMEOUT`: fetch timed out
- `APPS_SCRIPT_NETWORK_FAILURE`: outbound network failure
- `APPS_SCRIPT_NON_JSON_RESPONSE`: Apps Script returned non-JSON content
- `INVALID_IMAGE_RESPONSE`: image data invalid, not WebP, or too large
- `OTHER_GALLERY_IMAGE_ERROR`: inspect the route/database in a controlled debugging session
