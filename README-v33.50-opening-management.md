# v33.50 — Opening Ceremony Management (พิธีเปิด)

## What is preserved

- The original Word template at `public/templates/school-information-phulangka-games-2569.docx` is **unchanged**.
- Schools still download a `.docx`, fill the **18 sections**, and upload the finished `.docx` (up to 10 MB) through their original page.
- Existing school records, document paths, review statuses, athlete registrations, matches, and scores are not reset.
- Existing submission and review RPCs are **not** modified.

## What is added

- `/group-sports/opening/manage`: dedicated opening ceremony reviewer page.
- Principal competition admin may register or revoke delegated **Google-confirmed** email accounts. An authorized delegate has access to opening ceremony documents only; no broad competition-admin role is granted.
- Review/return school Word submissions with optimistic `revision` checks and an audit trail.
- Download submitted `.docx` documents individually.
- Export submission **status summary** as `.xlsx` (the actual contents of each Word file are not parsed or represented in this spreadsheet).
- Export submitted Word files as ZIP sets of at most 6 schools each. Files are the original `.docx` bytes, with Thai school names in ZIP entries. No new dependency is needed for ZIP output.
- Access-controlled API endpoints; no direct authenticated-table grant is added for new delegation and audit tables.

## Installation — do one step at a time

1. **Back up** the current repository / database. Save your uncommitted local changes, if any.
2. Copy patch files over the matching relative paths in `student-activity-app`. Do not replace the whole project with an older ZIP. The new TSX page route is a new folder.
3. Run `npm run build`. If it fails, do **not** run SQL or deploy; send the full error.
4. In Supabase SQL Editor, run **only** `supabase/migrations/202611300072_sports_opening_management.sql` after earlier migrations (through 071) are present. Do not rerun earlier ones just for this feature.
5. Verify server environment has `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`; the service-role key must be server-only, never `NEXT_PUBLIC_` or committed to git.
6. Start `npm run dev`, sign in as a competition principal, and navigate to `/group-sports/opening/manage` (also accessible from the school submissions page's authorized shortcut).
7. Add a test delegate email (one verified Google account), sign in with that account and verify it can see/review/download only opening ceremony submissions. Also test that a normal school account cannot access the management URL or API.
8. Check Excel, single `.docx`, and each ZIP batch before committing/deploying. Use an actual document to verify, but do not change real review status during testing without organizer approval.
9. Commit and Push through GitHub Desktop only after these checks and your usual deployment policy.

## Notes and limitations

- The ZIP is divided into batches of up to 6 schools to avoid a single huge server response; each batch contains only **currently submitted Word documents**.
- The `.xlsx` reports school/status/submission time/Word filename; it does not extract data inside the 18-section Word forms.
- The endpoint requires `SUPABASE_SERVICE_ROLE_KEY` to read private documents on the server. Every request verifies its bearer token and either principal or delegated scope.
- Delegated accounts must have verified Google authentication in Supabase; adding an email does **not** automatically create a user or grant access to other menus.
- Because the production Supabase database is not connected to the development container, no live SQL migration or protected download has been executed here. Verify on a local test/staging environment first. A full Next.js production build could not be executed in this container due to unavailable npm dependencies; TS/TSX syntax and ZIP roundtrip were checked.
- The original school submission page remains the canonical school upload flow. Delegated managers use `/group-sports/opening/manage` to review submissions.

## Rollback

Revert the changed code files from Git. Disable delegates or remove access before removing new tables; do not drop submissions, school records or Storage objects. Migration 072 only adds new tables/functions; it doesn't remove the historical data.
