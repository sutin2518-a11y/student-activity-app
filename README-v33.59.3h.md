# v33.59.3h — Opening direct submission

- School submits Word via existing upload/RPC. Submitted and historical accepted both display as ส่งแล้ว. No approval step. Returned is a separate status, not included in ready/sent counts.
- Opening managers (existing verified Google delegates) and principal can download all uploaded Word files, individual/ZIP, and status XLSX without approval. ZIP still includes returned files; check status before using those documents.
- Optional return only, with mandatory reason, for submitted or historically accepted documents. No automatic status changes on install. Historical accepted files remain locked for schools until an authorized opening manager returns them; ordinary submitted files can be revised under existing rules. Existing approval RPC retained for compatibility with older code, but new UI and management PATCH no longer offer approval.
- School page retains original submission permission and access boundaries; delegate uses dedicated /group-sports/opening/manage. Principal assigns opening managers as before. No changes to Storage policy, template, export contents except status label, or other sports.

## Install
1. Back up DB and commit current local changes. Source base for these three files is the supplied โปรเจค(6).zip (SQL 072/078); later supplied patches do not include these three paths. Compare diffs before replacing, especially if there were edits outside those patches.
2. Copy src, supabase, tests into project root. Run `node tests/check-v33.59.3h.cjs` then `npm run build`. Do not deploy if either fails.
3. Run only `supabase/migrations/202612040103_sports_opening_direct_submission.sql` after testing on staging. SQL creates a scoped return RPC and grants authenticated execute (function checks manager scope). No existing row updates on install. Verify using `tests/verify-v33.59.3h-readonly.sql`: all true.
4. `npm run dev`. Test /group-sports/school-submissions and /group-sports/opening/manage. Verify counts, new upload, delegate download, unauthorized account denied, and optional return + resubmit using staging or an authorized real correction only. Check individual Word and ZIP. Commit/push only after tests pass.

## Tests and limitations
10/10 local static contracts and TS transpile checks passed; not a full typecheck/build, browser run, or PostgreSQL execution. Supabase live permissions/data not inspected. No change to existing submission or approval RPCs. The SQL return function requires existing 072/078 tables and functions. To rollback revert the three code files; leave the additive RPC in place or revoke its execute privilege after verifying no caller uses it. Do not delete documents or undo legitimate corrections.
