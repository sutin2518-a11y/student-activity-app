SA-44.2 — Fix activity login landing to main homepage (CKW)

Problem observed 21 Dec 2026: logging into /login could lead directly to /teacher/club
rather than the home page. SA-44.1 used landing(profile.role, activityHint) and
PENDING_ACTIVATION had a hardcoded /teacher/club redirect.

Changes:
- Verified Google Workspace activity login now redirects to / for existing
  staff/admin/student profiles, numeric student accounts and verified new teachers.
- Explicit sports/gallery/parade login flows are left intact.
- The homepage can recognize an unprovisioned school teacher through the
  existing server-side verified, read-only club-preview API. It labels the
  teacher role as pending; this is for navigation only, NEVER grants permission.
  Backend/RLS guards still decide which data the teacher can access.
- No SQL, no new accounts, no edits to existing activity or sports records.

INSTALL (Windows CMD from your repository, after SA-44.1):
  cd /d "D:\ระบบ\student-activity-app"
  node install-SA-44.2.cjs --check
  node install-SA-44.2.cjs --apply
  node install-SA-44.2.cjs --verify
  npm run build

If --check prints STOP, do not apply. Send the terminal output for review.
If --check prints ALREADY INSTALLED, skip apply and run --verify.

If build succeeds, check GitHub Desktop diff, Commit, Push origin, and verify
Vercel Deployment READY. Keep installer (and backup) out of the commit.

ROLLBACK (same computer, if not edited again):
  node install-SA-44.2.cjs --rollback

Acceptance test:
- Visit /login, login with approved school Google: land at /, not /teacher/club.
- Visit /login?activity=teacher.club with an expired session: after sign-in
  land at / and teacher can open club from the homepage.
- Visit /login?sports=1: sports target still works as before.
- Verified school teacher with no profiles row: homepage uses read-only
  directory verification and displays teacher role with pending marker.
- A non-verified user is NOT granted teacher role by email text alone.
- Leaving and returning in the same browser reuses the existing Supabase session.

Do not attempt to fix profile provisioning via this patch; that is a separate
admin/account reconciliation task. The homepage displays pending teacher
explicitly and does not auto-create accounts.
