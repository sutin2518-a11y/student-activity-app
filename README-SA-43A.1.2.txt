SA-43A.1.2 | Fix Next.js 16 prerender error (/teacher/volunteer and /student/volunteer)

CAUSE
  todayThailand() calls new Date() during the Client Component's initial render.
  Next.js 16 rejects this while prerendering without a Suspense fallback.

SOLUTION
  Both volunteer pages initialize date fields as empty strings.
  On browser mount, useEffect sets today's date using Asia/Bangkok timezone.
  The date input maximum reads from React state, not the clock during render.
  The patch skips student page if SA-43A.1.1 was applied already.

FROM PROJECT ROOT, e.g. D:\ระบบ\student-activity-app
  1. Extract this ZIP into the project root (do not overwrite source code manually).
  2. node fix-SA43A.1.2-Prerender.cjs --check
  3. node fix-SA43A.1.2-Prerender.cjs --apply
  4. npm run build

ROLLBACK IF NEEDED
  node fix-SA43A.1.2-Prerender.cjs --rollback

CHANGES
  src/app/volunteer/page.tsx  (only if the earlier fix is not yet applied)
  src/app/teacher/volunteer/page.tsx  (3 small changes)
  No SQL, API, admin, reporting, student register, history, or third-party dependency changes.
  If source differs from the previous SA-43A.1 patch, installation stops rather than overwrites it.

Note: `npm run build` must run on your machine; tests here exercise the patch safely on project copies.
