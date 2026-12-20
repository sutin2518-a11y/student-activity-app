SA-43A.1.1 — Fix Next.js 16 prerender /student/volunteer

Issue:
  Cannot access current time from a Client Component without Suspense boundary.
  src/app/volunteer/page.tsx -> useState(todayThailand()) and max={todayThailand()}.

Fix (only src/app/volunteer/page.tsx):
  1. Keep date state blank for prerender, instead of calling todayThailand() while rendering.
  2. Set today/day after mount in useEffect (browser only).
  3. Use the 'today' state to set the maximum allowed activity date.

Install from D:\ระบบ\student-activity-app after extracting this ZIP to project root:
  node fix-SA43A.1-Prerender.cjs --check
  node fix-SA43A.1-Prerender.cjs --apply
  npm run build

Rollback if needed:
  node fix-SA43A.1-Prerender.cjs --rollback

No SQL, no npm dependency changes, no student data or history changes.
If the script stops because source code differs, do not force overwrite it.
