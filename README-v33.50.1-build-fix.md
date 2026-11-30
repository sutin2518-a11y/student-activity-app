# v33.50.1 — Next.js Cache Components build hotfix

## Root cause
Next.js 16.4.2 project has `cacheComponents: true`, which is incompatible with explicit `export const dynamic = 'force-dynamic'` and explicit `export const runtime = 'nodejs'` on the two opening-management API routes.

## Fix scope
- Remove these route-segment config exports **only** in `src/app/api/group-sports/opening-management/route.ts` and `src/app/api/group-sports/opening-management/export/route.ts` (if the latter exists).
- Keep the GET/POST/PATCH route handlers and all authorization, Word, XLSX, ZIP logic unchanged.
- Preserve no-store response headers; no database changes.

## Recommended install (safe for both variants)
1. Back up/commit current local changes first.
2. Place `fix-opening-cachecomponents-v33.50.1.ps1` in your project root `student-activity-app`.
3. Open **CMD Terminal** at that directory and run:

   `powershell -NoProfile -ExecutionPolicy Bypass -File ".\fix-opening-cachecomponents-v33.50.1.ps1"`

4. The script creates timestamped `.backup-*` files alongside any modified route file. It only removes conflicting `runtime` and `dynamic` declarations in these two routes; existing API logic is unchanged.
5. Run `npm run build` and share the next error if one appears.

## Alternate manual install
- Copy the packaged fixed `src/app/api/group-sports/opening-management/route.ts` over your matching project file.
- Open your existing `src/app/api/group-sports/opening-management/export/route.ts` and remove only these lines if present:

  `export const runtime = 'nodejs';`

  `export const dynamic = 'force-dynamic';`

**Important:** Do not overwrite the `/export/route.ts` with a guessed file. Its full contents were not present in the supplied v33.50 patch. This hotfix script edits the user's original in place, without deleting its functionality.

Migration 072 should not be run until Production Build succeeds.
