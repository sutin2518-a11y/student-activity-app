# v33.59.3c — Direct Award Recording (after v33.59.3b)

## Install (test database first)
1. Commit/backup the current project; confirm v33.59.3b, SQL 088 (relay reserves), SQL 093 and SQL 094 are installed. This patch was prepared from the uploaded project plus prior patches, not a live GitHub checkout.
2. Copy the `src`, `supabase`, `tests` folders into the project root, merging folders. Do not replace whole project folders.
3. Run `node tests/check-v33.59.3c.cjs`, then `npm run build`. No new packages.
4. In a TEST Supabase project's SQL Editor, execute all of `supabase/migrations/202612030095_sports_direct_awards.sql`. It is transactional. If `STOP` appears, do not bypass the hash guard; report the exact error. The installation creates two RPCs and a private audit table, and narrowly adjusts the existing ROV correction slot count. It does not change existing registrations, fixtures, scores, placements or certificates during installation. The existing automatic publisher is not replaced.
5. Run `tests/verify-v33.59.3c-readonly.sql` to verify RPC installation and grants, then start `npm run dev`. Localhost can still be connected to Production; use a separate test database to submit test awards. Do not send credentials or keys.

## Use
- `/group-sports/officials/my` -> choose event -> `บันทึกอันดับ 1–3 / เกียรติบัตร` -> `บันทึกอันดับโดยตรง`.
- Choose the actual winners from eligible entry dropdowns, confirm the official result and save once. The existing automatic option is retained. Published events cannot be published a second time through the new RPC.
- Normal team sports (football/futsal/basketball/volleyball/takraw/table tennis/petanque) do not require completed fixtures or scheduled times in direct mode. Entries must be received/approved and event must not be a draft. Existing bronze rule is preserved. If the automatic proposal is ready, direct ranks must agree.
- ROV: choose the officially confirmed one or two bronze awards (one only if a third-place match is completed); recorded final/third-place results are checked. The correction function keeps the chosen count. No changes to ROV score or global admin permissions.
- Boxing: retains verified draw, award rules, eligibility and completed/BYE semifinal status so the number of bronze medals is not guessed; final score is not required by the direct RPC. Small draws can have zero or one bronze. Existing boxing correction restrictions remain.
- Athletics: requires actual eligible final competitors from the existing completed final roster/award eligibility helper, including one actual runner or four relay runners rather than all reserves. This is intentionally NOT a score-free award path for athletics without that roster; two unmanaged events are not guessed or auto-created. The existing public final-round display uses marks. The fully score-free athletics workflow (and boxing without semifinal data) is not implemented here.
- The ledger, medal rows, existing certificate issuer and receipt checks run atomically. An additional check compares the issued athlete names and ranks against the eligible roster. Duplicate participants and duplicate same-school same-medal rows are rejected (existing ledger limitation). Audit is private; no public endpoints/cache modifications.
- Direct mode relies on the assigned official attesting that actual competition has ended. Do not use before official results are known. A later partial match score need not be complete to publish manually; reconcile inconsistent partial scores before official publication. No simulated scores are created.

## Verification
Local TSX transpilation and static checks: 9/9 new. Existing tests: 9/9 unified officials, 10/10 shared cache (mock), 8/8 request optimization, 9/9 officials assignment, 8/8 parade. Total 53/53 across these suites. Not a live PostgreSQL execution, full typecheck/build, browser permission test, or real publication test. No database changes were executed remotely.

Before production: test admin and assigned/unassigned official; direct award with zero fixture results; invalid/out-of-event entries; duplicate entry; retry after publication; certificate recipients and medal counts; ROV 1 and 2 bronzes/correction; special sports eligibility; automatic path. Use an isolated test database. No fake winners in the real event. Public cache remains as in v33.59.2 (public data may take its normal refresh interval to show changes).
