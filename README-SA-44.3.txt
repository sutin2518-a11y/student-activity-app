SA-44.3 — Header balance: hide Menu of Mine, align account pill to right

Scope: EXACTLY src/app/page.tsx from SA-44.2. No SQL, no login/role changes.
- Users with established role: show name, role, logout only.
- Guests: retain login button.
- Sports-only / unlinked account: retain relevant action button.
- Desktop: right-align within the full banner width (24 px outer padding on large screens).
- Mobile: account pill aligns right below banner.

INSTALL in Windows CMD (after SA-44.2):
 cd /d "D:\ระบบ\student-activity-app"
 node install-SA-44.3.cjs --check
 node install-SA-44.3.cjs --apply
 node install-SA-44.3.cjs --verify
 npm run build

If --check says STOP, do not run --apply. The file may differ from SA-44.2.
Rollback (if not edited since):
 node install-SA-44.3.cjs --rollback

After build passes, inspect GitHub Desktop Changes then Commit, Push and verify Vercel Ready.
Do not commit install-SA-44.3.cjs or temporary backups.
