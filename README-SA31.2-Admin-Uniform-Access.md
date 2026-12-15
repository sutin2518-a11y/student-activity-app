# SA-31.2 — Admin Read-Only Access for Uniform Activities

## Purpose
Separate the system administrator from uniform-activity teaching assignments.

- A teacher sees only activity/grade combinations returned from their SA-30 registry assignment.
- A system administrator can inspect all current-year uniform activity/grade combinations represented by the teacher registry and/or student uniform roster.
- Admin-wide access is checked on the server using the authenticated Google school account, `profiles.role = 'admin'`, and the `STUDENT_ADMIN_EMAILS` server allowlist. The browser cannot request admin mode by changing a query parameter.
- Admin access uses the server-only Supabase secret client only after the server checks pass. Teacher access continues to use the caller JWT and existing registry assignment path.
- Admin mode is read-only: attendance buttons, evaluation controls, and mark-all controls are disabled/hidden. This does not create a teacher assignment and does not change SA-30 data.

## Files in this patch
- `src/app/teacher/uniform/page.tsx`
- `src/app/api/teacher/activity-preview/route.ts`
- `tests/sa31-2-admin-uniform-access-test.cjs`

## Install
1. Extract this ZIP at the root of the existing `student-activity-app` project.
2. Replace the two files under `src/app/...` when prompted.
3. Place the test under the existing `tests` folder.
4. Do not run SQL and do not reinstall packages.
5. Run:
   `node tests/sa31-2-admin-uniform-access-test.cjs`
6. Run:
   `npm run build`
7. Run:
   `npm run dev`
   Then open `/teacher/uniform` while signed in as the administrator and test with a teacher account separately.

## Required existing configuration
The administrator's exact Google school email must already be present in the server-side `STUDENT_ADMIN_EMAILS` environment variable, and the authenticated user's `profiles.role` must be `admin`. Do not add or change environment values unless the API reports that the administrator is not allowlisted.

## Safety
- No database schema or data changes.
- No SQL migration.
- No writes are added to the preview page.
- No teacher receives access to another teacher's activities.
- No admin identity is hard-coded by name or email.
