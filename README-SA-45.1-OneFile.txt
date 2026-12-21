SA-45.1 ONE-FILE INSTALLER — School teacher uniform attendance
=================================================================
This corrects SA-45 STOP: Missing patch file. The previous ZIP contained two patch-files,
but they were not copied into the project folder. SA-45 was NOT applied by those STOP outputs.

SA-45.1 packages both patch source files INSIDE a single standalone installer.
Only copy `install-SA-45.1-OneFile.cjs` into D:\ระบบ\student-activity-app
next to package.json. No patch-files or tests directory is needed.

CMD in the project folder:
  cd /d "D:\ระบบ\student-activity-app"
  node install-SA-45.1-OneFile.cjs --check
  node install-SA-45.1-OneFile.cjs --apply
  node install-SA-45.1-OneFile.cjs --verify
  node install-SA-45.1-OneFile.cjs --test
  npm run build

Only proceed from --check to --apply when it says READY SA-45.1.
If --check says STOP: Changed source / unsupported version, don't force install;
source files were modified since our known SA-42.1 base. Ask for review.

This installer only touches:
  src/app/teacher/uniform/page.tsx
  src/app/api/teacher/uniform-attendance/route.ts
It does not run SQL, touch Supabase records, or send emails.
It checks exact source SHA-256 to prevent overwriting unrecognized changes.
Backup is stored outside the git project at ~/.ckw-sa-backups/SA-45.1-<hash>.
Rollback: node install-SA-45.1-OneFile.cjs --rollback (only if not edited since apply).
Do not commit installation helper files or backups. Commit/push only the two changed source files.
