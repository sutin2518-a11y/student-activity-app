SA-45 Compact Uniform Attendance | โรงเรียนเชียงคำวิทยาคม
=======================================================
Goal: Open teacher attendance roster immediately on /teacher/uniform.

UI:
- Compact toolbar with back, title, teacher, date, refresh.
- Searchable activity selector (only when >1 available assignments).
- Collapsible group/brigade/unit filters (default closed).
- One-line attendance counters and "เช็คมาทั้งหมด" action.
- Attendance table directly beneath toolbar; tighter row spacing.
- Mobile hides auxiliary unit/history columns but preserves marks.
- Sticky save action kept at bottom.

Performance:
- Previous UI made two sequential authorized API requests: activity-preview -> uniform-attendance.
- Now loads assignments AND first roster in ONE request using existing SA-42 ?initial=1 GET endpoint.
- Server batches register validation reads up to four batches concurrently and indexes master/scope rows.
- The server still verifies Google sign-in, teacher registry, year, student roster, attendance revision and audit on save.
- These changes reduce round-trips but do not guarantee a specific loading time. Performance depends on Supabase.

Requirements: SA-42.1 (uniform attendance) installed; SA-42.1.1 TS hotfix may be installed.
This update DOES NOT alter SQL, Supabase data, user roles, saved attendance or SA-44 homepage.

INSTALL (run at project root; unZIP package, move the entire 'SA-45-Compact-Uniform-Attendance' contents to project root, preserving patch-files folder)
  cd /d "D:\\ระบบ\\student-activity-app"
  node install-SA-45.cjs --check
  node install-SA-45.cjs --apply
  node install-SA-45.cjs --verify
  node tests\\test-SA45.cjs
  npm run build

Only then commit changed source files and Push origin in GitHub Desktop.
Do not commit installer, tests, backups, or untracked ZIP files.

For rollback (if source files have not been edited since installation):
  node install-SA-45.cjs --rollback

If --check says STOP, do not apply. The project file may have been edited after SA-42.1; never overwrite those edits.

Tests: TypeScript TSX/TS syntax transpile checks passed, code assertions passed, installer dry-run/verify/rollback tested on an isolated project copy. Full Next.js build and live school Supabase tests have NOT been run here. Run npm run build on the school machine before Deploy.
