GS 9.16.1 | Admin: enable red save for completed-event coach correction
===============================================================
Fixes: red button previously disabled for settled results; generic full-team save blocked
by database guards. Now red button routes coach name/phone corrections to a guarded batch RPC.
Two or more existing coaches are corrected in ONE database transaction (all or nothing).

Scope and guarantees intended by design:
- Mother admin can change existing team coaches' names/phones even after competition
  results and certificates have been published, without changing roster count.
- Changing a coach name revokes prior active certificates / invalidates old QR;
  issues replacements with NEW QR and transfers their SAME official number & central claim.
- Phone-only corrections do NOT reissue certificates.
- Competition results, medals, rankings, event assignments, athletes and other teams untouched.
- Other sports share roster tables, so one mechanism applies to all 10 sports.
- Existing athlete names can be corrected individually in the blue correction form.
- Changing athlete count, adding/removing coaches, switching teams/events or changing
  already-published scoring is NOT performed by the red save (safe guard remains).
- If any one coach or number transfer fails, SQL transaction rolls back all changes.

Installation (use the actual current project student-activity-app):
  1. Make sure you have a RESTORABLE Supabase backup.
  2. Supabase SQL Editor: run complete GS-9.16.1-01-Admin-Recipient-Reissue.sql once.
     Expect READY_GS9161. This installs secured functions; it does NOT alter existing
     registered people or certificates on installation. If STOP/ERROR, do not proceed.
     (This single SQL also installs GS9.16 dependencies, so no separate 9.16 SQL is required.)
  3. Unzip install-GS-9.16.1.cjs, test-GS-9.16.1.cjs and patch-files folder into
     D:\ระบบ\student-activity-app at same level as package.json.
  4. VS Code CMD:
       node install-GS-9.16.1.cjs --check
       node install-GS-9.16.1.cjs --apply
       node test-GS-9.16.1.cjs
       npm run build
       npm run dev
  5. Mother Admin: /group-sports/admin -> find roster -> edit coaches in existing
     coach boxes -> provide reason (>= 8 chars) -> RED save button.
     Confirm in SweetAlert. Do not click repeatedly if slow.
  6. Before deploying: inspect ONLY ONE authorized REAL roster on localhost. Verify
     the certificate number for changed coach is retained, old QR is invalid,
     new QR is valid, previous ranking unchanged, and other coaches unaffected.
  7. After verification, commit only changed source file, not .gs9161-backups.

Installer: --check / --apply / --undo. It checks SHA256 of older source (GS9.15.3)
and previous GS9.16 web patch; if source differs, it refuses to overwrite.
The user must NEVER copy an entire old project ZIP over their newer local project.

Cautions:
- SQL has guards for known schema; if trigger definitions changed, it intentionally
  stops and must be reviewed rather than bypassed.
- No live database is accessible to the patch author. Static/installer smoke tests
  do not prove end-to-end production certificate replacement.
- Undo only restores the web file; DB changes after a real edit must retain audits.
