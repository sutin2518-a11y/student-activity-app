SA-45.2 — Fix Build failure on /teacher/uniform (Next.js 16)

Issue: new Date() was evaluated directly during Client Component rendering:
  max={new Intl.DateTimeFormat(...).format(new Date())}
Next.js static prerender aborts with a dynamic-time error.

Fix: calculate the Bangkok local date inside useEffect/auth event and store it in
maxAttendanceDate state; render max={maxAttendanceDate || undefined}.
The date input retains the "no future dates" limit after hydration.
No SQL, database changes or email sending; only the teacher uniform page is touched.

Copy ONLY install-SA-45.2.cjs next to package.json in D:\ระบบ\student-activity-app
CMD:
  cd /d "D:\ระบบ\student-activity-app"
  node install-SA-45.2.cjs --check
  node install-SA-45.2.cjs --apply
  node install-SA-45.2.cjs --verify
  npm run build

If --check reports STOP, do not run --apply: source does not match SA-45.1.
Only Commit/Push when the complete production build finishes with no errors.
Rollback before subsequent edits: node install-SA-45.2.cjs --rollback
Do not commit the installer script. Backups are outside the repo.
