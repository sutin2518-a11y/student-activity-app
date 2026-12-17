SA-40A — Club UI & Regression Tests
Baseline: student-activity-app-SA39-LATEST.zip (17 Dec 2026), through PERF.4.2A.

Installation: stop dev server (Ctrl+C); back up project or create a local Git checkpoint.
Extract this ZIP into project root; overwrite src and tests files only. No SQL, npm install, or env changes needed for this patch.

Changes:
- Sidebar: group existing club menus; add direct links to club-health and club-attendance; preserve existing routes and active-path handling.
- Attendance club picker: reuse shared ClubChoicePicker with generic item types and exact IDs, searchable by display label/group/order, keyboard and dropdown support. Typing does not clear the current attendance roster; selecting a different club still requires existing unsaved-change confirmation. One-club automatic loading remains unchanged. Existing admission picker continues clearing its choice while typing.
- SA-39C test: render actual shared monitor and wrapper; verify no current-time read during render, Bangkok date after mount, current-week auto-fetch after auth, manual date selection and sign-out.
- SA-39G test: normalize CRLF to LF solely for rollback-test EOF assertion; preserve other assertions.
- New SA-40A mock tests: picker, cancelled selection, exact group identity, keyboard selection and routes.

Local checks performed: all 31 tests/sa*.cjs passed using Node 22 and globally available TypeScript. Tests use mocks/static assertions and transpilation, not full TypeScript project checking, browser E2E, Supabase or Production Build. No API routes, SQL, data, or sports files modified.

Windows CMD test sequence:
  node tests/sa39c-prerender-date-test.cjs
  node tests/sa39g-club-admission-test.cjs
  node tests/sa40a-club-ui-test.cjs
  node tests/sa39-perf2-on-demand-test.cjs
  npm run build
  npm run dev

Browser: /teacher/club (select and search; check cancellation with unsaved changes without saving fake records); /admin/club-attendance and /admin/club-health (direct sidebar links). Verify admission pages /student/club and /admin/students still select a club correctly. Test actual permissions using authorized accounts before production deployment. Do not alter real attendance just to test UI.
