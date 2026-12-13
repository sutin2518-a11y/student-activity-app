Patch v33.59.4L.7 — Personnel Registry (phase 1)

1. Run sql/46-personnel-register-rollback-test.sql in Supabase SQL Editor.
   Expected status READY_PERSONNEL_REGISTER_594L7. Check sports_numbered, sports_pending,
   next_no_estimate and parade_source_count. This rolls back all changes.
2. Only if 46 succeeds, run sql/47-personnel-register-apply.sql. Same SQL but COMMIT.
3. Copy src into the existing student-activity-app root, preserving all other files.
   Only existing file replaced: src/app/group-sports/certificates/numbering/page.tsx
   (adds navigation above existing OfficialCertificateNumbering component).
4. npm run build, Commit, Push, Deploy. No new npm dependency (uses existing xlsx).
5. As super-admin open /group-sports/certificates/personnel or click the new link above numbering.
   Download Excel Template; enter organizer, judge, helper rows; import with preview.
   Judges require sport. Student code is optional, only for helper rows; store as text in Excel.
   Exact normalized manual duplicates are skipped; inactive duplicates remain inactive until explicitly restored.
   Same person with different duties may have separate rows. No automatic merging of similar names.
   Parade sync imports active CKW registrations keyed by student code + position; historical positions remain inactive.
   Use existing parade registry for changes, then resync. Do not import parade as manual helper unless genuinely a separate duty.

This patch does NOT issue personnel certificates, allocate new numbers, or change existing sport certificates,
number ranges, templates, school access, event results or registrations. Personnel registration is separate
because existing issued certificates require real sport event/entry foreign keys.
Next phase must integrate personnel with the common number ledger under the same transaction lock and
extend print/verification/revocation without fabricating event entries. The estimate is not reserved.
Validation: TypeScript syntax transpile 3 files; SQL test/apply identical except transaction ending.
No live Supabase test or full Next.js build performed here.
