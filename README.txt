Athletics Menu Access v1 (Unified Navigation v1 hotfix)
1. SQL: supabase/migrations/202611280065_sports_athletics_menu_access.sql
   Adds only a read-only boolean RPC; checks actual athletics call/field/both duty
   using the existing sports_ath_access(event,'read') helper from migration 047.
   Run on test DB first. Expected athletics_menu_access = READY.
2. Copy install-athletics-menu-access.cjs into student-activity-app root.
   node install-athletics-menu-access.cjs
   If CHECK READY, run node install-athletics-menu-access.cjs --apply
   The installer changes only GroupSportsDashboard.tsx, saving a backup outside
   the repository. Stops if required anchors are absent. No full-file overwrite.
3. Stop old server, npm run build, npm run start.
4. Verify RoV-only staff: no programme management / athletics link.
   Athletics staff with active call/field/both assignment: link visible.
   Competition admin: existing programme management unchanged.
   School/anonymous: no athletics staff menu (public sports page remains).
   Other roles remain unchanged. Read-only check fails closed if RPC unavailable.
5. This is navigation only, not a change to database authorization for direct URLs.
   Existing match forms and RoV reset/test controls are not modified.
   SQL/production build and actual role sessions must be tested on your system.
