# v33.59.3b — Unified Officials (after v33.59.3a)

## Install
1. Keep a Git commit of the working v33.59.3a. Compare the two replaced TSX files with current local changes before overwriting; the base here is the previously uploaded project ZIP + patches through 3a, not a live checkout of your GitHub repository.
2. Copy `src`, `supabase`, `tests` and this README over the project. Do not overwrite other files. Run `node tests/check-v33.59.3b.cjs` and `npm run build`.
3. On a test Supabase project with the same migrations, run `supabase/migrations/202612030094_sports_unified_officials.sql` in SQL Editor. Requires 093 already applied. If STOP/error, do not bypass. Installation creates four functions only; no rows modified on install. Run `tests/verify-v33.59.3b-readonly.sql` to check function existence and grants.
4. Run `npm run dev`. Localhost uses the database in `.env.local`; do not enter fake results/assignments against the production database. Test real behavior in an isolated database before deploying. Do not copy `.env.local` or keys into chat.

## One assignment
At `/group-sports/officials`, choose `กรรมการประจำรายการ / บันทึกผลและอันดับ`, enter Google email, choose events, confirm. Existing ordinary sports use the existing registry and score routes. Managed athletics also grants field duty using the audited 085 RPC, preserves existing call-room duty. Existing athletics assignments are not mass-upgraded; explicitly reapply to the selected field officials if needed. Do not reapply to call-only officials just to test. Call-room duties, explicit award-only, print-only and legacy whole-ROV administrator rights are retained; revoking the unified assignment does not revoke separately granted legacy rights. Check these separately if removing all access. Old call-only rights are not changed by this patch.

ROV `?sport=ES` opens ordinary event assignment rather than global administrator assignment. Assigned ROV referees without legacy administrator rights follow `/group-sports/officials/my` → score button → `/group-sports/officials/my/rov?event=...`. Board and writes are restricted to verified Google referee or principal administrator for the selected ROV event. First official BO3 result only; no reset, no registration/schedule changes, no rewrite of prior scores. Propagates winner/loser only to safe pre-existing knockout slots; if bracket needs repair/generation or a score needs correction, use established administrator workflow. Event must be non-draft, both teams identified; published awards lock score writes. Existing history trigger records actions. Legacy whole-ROV administrators retain original dashboard. A legacy ROV administrator who lacks an award assignment can be assigned the relevant events in the unified center.

## Test matrix (isolated database)
- Principal admin: assignment works, no warning from 093 on award page.
- Assigned TT/other existing sports referee: existing score button and award permission; unrelated event denied.
- ROV male referee: score and award male; female and other sports rejected unless separately assigned. Try direct RPC using foreign match ID; reject. Invalid BO3, duplicate/stale score, published award, empty teams reject. Verify safe winner and loser routing for real knockout fixtures; test conflicted slots reject atomically. No global reset privilege.
- Athletics track/field: new assignment enables field + award; existing call duty stays; an existing call-only account is unchanged; unmanaged event assignment rejects atomically. Verify call-room workflow and actual lineup independently.
- School account, print-only account, anonymous and revoked referee: no new score permission. Verify separately granted legacy rights remain as documented.
- Registration, relay, parade, certificate publishing and public cache smoke tests before production.

## Scope and limits
3b does not implement direct award entry without match results for all sports (3c) or full common UX (3d). Existing award rules and prerequisites remain. Does not modify public cache, registration, parade or certificate generation code. No dependencies added. This is a source patch, not a live deployment. Tests run on reconstructed source: 3b 9/9 static/TSX checks, 33.57.13 9/9 (updated assertion to accept v2), 33.59.2 10/10 mock/cache checks, 33.59.1 8/8, 33.58.3 8/8. Older relay suite reached 14 checks then lacked exceljs; older 33.58.2 assertion expects old finite quota predicate superseded by 33.58.3. Full Next.js build, PostgreSQL execution, RLS/actual account tests not run here. Do not deploy until validated.

Commit: `v33.59.3b - Unified event officials and scoped ROV score entry`
