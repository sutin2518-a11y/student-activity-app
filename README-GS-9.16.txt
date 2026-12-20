GS 9.16 — Mother Admin: post-result recipient correction + reuse existing registered number

Scope:
- Existing athlete: correct name / student code without deleting athlete or altering team membership.
- Existing team coach: correct name / phone without rewriting other coaches.
- The same workflow applies to all 10 sports because it edits the shared sports_athletes / sports_roster_staff rows.
- If a recipient's NAME changes, revoked original document retains its old QR and history; issue a replacement with a NEW QR, transfer its SAME official year/number AND shared claim in one transaction.
- No change to results, medals, placements, match scoring, other schools, or other recipients.
- Does not rewrite specialist application data; changing the entire roster size, swapping events, and published scores is NOT included in this release.

INSTALLATION (once):
1. Restoreable database backup recommended before production migration.
2. In Supabase SQL Editor, execute GS-9.16-01-Admin-Recipient-Reissue.sql once. Result: READY_GS916.
   This installs functions/triggers and audit table; it does not edit existing roster/certificate rows.
3. Unzip the 2 JS scripts and patch-files directory into D:\\ระบบ\\student-activity-app (same level as package.json).
4. CMD terminal:
     node install-GS-9.16.cjs --check
     node install-GS-9.16.cjs --apply
     node test-GS-9.16.cjs
     npm run build
     npm run dev
5. Mother Admin -> /group-sports/admin -> select school + sport + roster -> GS9.16 blue correction box.
6. Change ONE REAL recipient and provide reason, confirm. Check new recipient's certificate number and QR verification; old QR must be invalid.
7. Once verified on localhost, GitHub Desktop commit only changed source, excluding .gs916-backups and installers unless you deliberately maintain patch scripts in project.

SAFEGUARDS:
- SQL blocks if schema or existing number claim mismatches, if another record changed, or if same new recipient already has active certificate.
- Ordinary school/referee registration guard stays in force.
- Replacement is atomic, with immutable historical document and separate gs_admin_916.number_transfers audit.
- If the production DB has unexpected trigger variants, SQL intentionally aborts; do NOT bypass locks or rerun altered SQL.
- Test suite is structural; successful real Supabase migration + one authorized functional test are still necessary.
- The old full-team replace button is disabled for settled events to avoid destroying sport-specific records; for corrections use the new individual workflow.
- If you need to restore the web file only: node install-GS-9.16.cjs --undo
- Database rollback cannot blindly revert after a real correction. Preserve history.
