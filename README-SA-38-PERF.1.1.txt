SA-38-PERF.1.1 — Cumulative dependency fix
Includes all src files from SA-38B.3A plus PERF.1 (PERF.1 wins on overlaps), and the relevant tests. No need to install 3A separately. Requires previously installed SA-38B.2A and earlier project patches. Does not change ACL/RLS, environment, sports files or database data.
Note: SA-38B.3A intentionally pauses legacy self-assignment, public lookup and CSV write paths pending secure APIs; current admin registry CRUD remains. Read README-SA-38B.3A.md for those scope changes; its old installation/ACL status is superseded by this README and actual database state.
Stop dev server, back up current code (Git), extract src and tests into project root, overwrite. Run:
node tests/sa38-perf1-registry-test.cjs
node tests/sa38-perf1-membership-test.cjs
node tests/sa38b3a-activity-security-test.cjs
node tests/sa31-uniform-preview-test.cjs
npm run build
npm run dev
All four mock tests passed against reconstructed project files in preparation environment; full build/live DB/production timings not verified. Old 3A test mock now returns exact count compatible with PERF.1. No npm install or SQL required. Verify dashboard and registry menus locally, then commit/push and compare Vercel timings. If still slow use DevTools Network; Supabase usage limits may independently affect performance.
