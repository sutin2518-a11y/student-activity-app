# SA-35 — Club Teacher Access Preview (read-only)

Prerequisites: SA-33 and SA-34 Apply successfully installed; SA-34.3 registry review in progress; SA-31.2 code (this patch preserves the SA-31.2 uniform/admin API branch). Use existing project, no migration or npm install required.

1. Stop dev server (Ctrl+C). Extract ZIP and overwrite `src` and `tests` in project root. Keep existing SQL/registry data.
2. `node tests/sa35-club-access-test.cjs`
3. `node tests/sa31-uniform-preview-test.cjs`
4. `npm run build`, then `npm run dev`.
5. Open http://localhost:3000/teacher/club with admin and separately with a real teacher. Admin requires verified school Google account, profiles.role=admin and server STUDENT_ADMIN_EMAILS. Teacher requires verified school Google account, profiles.role=teacher, unique teacher directory email and master ID, active approved adviser assignment, active reviewed club, and approved group mapping to view members. Admin can also inspect pending registered groups; teacher sees no students from pending mappings. Cover Dance and Cover Dance 2 remain separate; no shared teaching rights are inferred. Admin must explicitly assign teachers to both if appropriate.
6. Confirm group mapping and student counts against the admin screen; mismatched, inactive, ambiguous or conflicting memberships may reduce displayed counts. Duplicate rows for the same student/scope are collapsed, never deleted. Only current-year 2569 roster is read; if system_settings year differs, the preview fails closed. Existing attendance history is deliberately not loaded, since year is not reliably separated. No write buttons or API mutation added.
7. Do not deploy before the legacy table RLS/other access paths are audited. The API uses service-role only server-side with freshly verified authorization per request; this patch is not a complete RLS fix. Existing registry CRUD untouched. No SQL needed. If testing reveals a role or directory mismatch, do not weaken checks; verify the staff registry first.

Tests run with mock Supabase responses: SA35 access, SA31 uniform preview and admin access static, SA34.3 bulk review. TypeScript pure helper checked with tsc; changed files transpile syntax checked. No full Next.js build or live Supabase test performed here.
