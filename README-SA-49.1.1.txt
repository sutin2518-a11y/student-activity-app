SA-49.1.1 — Fix TypeScript Build errors TS18046 / TS2538

Problem: src/app/api/teacher/uniform-evaluation/route.ts treated request body.results as unknown after validation.
Solution: Narrow submittedResults to a validated array, and independently validate id and result types before indexing.
Changes only: src/app/api/teacher/uniform-evaluation/route.ts
No SQL. No evaluation or attendance data altered. Original file backed up.

Copy install-SA-49.1.1.cjs to project root D:\ระบบ\student-activity-app
Run one command at a time:
 node install-SA-49.1.1.cjs --check
 node install-SA-49.1.1.cjs --apply
 node install-SA-49.1.1.cjs --verify
 node install-SA-49.1.1.cjs --test
 npm run build

If --check says STOP, do NOT run --apply. This patch is strictly for unmodified SA-49.1 route.
If npm run build passes, Commit and Push origin using GitHub Desktop, then verify Vercel Ready.
No need to rerun SA49 SQL (READY_SA49_UNIFORM_EVALUATION already confirmed).

Rollback: node install-SA-49.1.1.cjs --rollback (only if route unmodified after patch).
NOTE: Original SA-49.1 --verify uses full-file hashes; after applying this layered fix, use SA-49.1.1 --verify instead.
