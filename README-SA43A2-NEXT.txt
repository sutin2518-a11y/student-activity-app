SA-43A.2.1 | NEXT: Enable database and test real volunteer workflows (20 December 2026)

STEP 1 (Local computer; run from D:\ระบบ\student-activity-app):
  node fix-SA43A.2.1.cjs --verify
  npm run build
Do not continue to DB/Deploy if either fails.

STEP 2 (Supabase SQL Editor; confirm project matches .env.local):
  Run SA-43A2-Status-READONLY.sql and look at next_step.

  RUN_01_BASE_THEN_04_UPGRADE:
      Run SA-43-Base-Apply-ONLY-IF-MISSING.sql
      Expected: READY_SA43_SOCIAL_DB
      Run SA-43A2-Additive-Upgrade.sql
      Expected: READY_SA43A2_SOCIAL_DB

  RUN_04_UPGRADE_ONLY:
      Run SA-43A2-Additive-Upgrade.sql
      Expected: READY_SA43A2_SOCIAL_DB

  READY_SA43A2_SOCIAL_DB:
      Do not rerun migrations.

  STOP_*:
      Stop and inspect the partial state. Do not forcibly re-run everything.

  CHECK_TEACHER_ROOM_ACCESS_FUNCTION:
      Inspect existing adviser RPC. Do not create new teacher records.

STEP 3:
  Run SA-43A2-Status-READONLY.sql once more. Expected: READY_SA43A2_SOCIAL_DB

STEP 4 (Local):
  npm run dev
  Test real accounts and ONE small room first:
  /student/volunteer : send activity => PENDING
  /teacher/volunteer : list appears for assigned room, approve/reject, roster and absent
  /admin/volunteer : admin review
  /admin/volunteer-special : add small ROOM activity before school-wide activity
  /admin/volunteer-reports : normal/special hours, no hour for absentees, CSV, A4

Never automatically mark PASS/FAIL and do not rerun migrations if the issue is only API/auth.
Original migration files copied verbatim from SA-43A.2 release, not rewritten.
