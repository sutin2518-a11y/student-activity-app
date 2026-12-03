# v33.59.3d.1 — Batch prefix review

Base: installed v33.59.3d + SQL 096. Only prefix-review UI, its pure selection/filter model, SQL 097 and tests are changed. No new dependencies. Based on the exact uploaded v33.59.3d patch, not a fresh GitHub checkout.

## Install
1. Backup/commit existing source. Merge `src`, `supabase`, `tests` into project root (do not delete existing directories). The included old `check-v33.59.3d.cjs` is updated only for the v2 client RPC contract.
2. `node tests/check-v33.59.3d.1.cjs` (9/9), `node tests/check-v33.59.3d.cjs` (8/8), then `npm run build`.
3. Run `supabase/migrations/202612030097_sports_prefix_review_batch.sql` in a test database with 096 already installed. If it raises STOP/error, do not proceed. Installation creates v2 RPCs and a private validation helper only; no names are edited on install. Existing v1 RPCs and audit table are retained.
4. Run `tests/verify-v33.59.3d.1-readonly.sql` as database owner (10 synthetic cases; all `pass` should be true). This is read-only. Do not share actual student data in logs.
5. `npm run dev`, login as principal admin, open `/group-sports/admin/prefix-review`, then scan.

## Use
- Summary counts are global for the latest scan. Filter by school, sport, issue (missing/abbreviated/unclear) or eligibility; search can be combined with filters. A filter change clears selection to avoid invisible writes. Expand the blocked-reason summary, or select status `ต้องตรวจเพิ่มเติม` to see individual reasons. Filters and batch selection run locally: no extra database call on each interaction.
- Review actual official records. `เลือกที่แก้ได้ สูงสุด 50` adds only eligible visible candidates, up to 50 distinct IDs. Clear selection or uncheck any person. Never save solely on age-group inference. No auto-save, no select-by-default.
- For eligible inferred missing titles only, choose the official title within the known sex (เด็กชาย/นาย or เด็กหญิง/นางสาว). Abbreviations preserve their original title. Changing a title deselects that row so it must be reviewed and selected again. Unknown sex, protected rows and full titles cannot be overridden. Actual personal identity should be verified against official school records.
- After explicit confirmation, v2 RPC rechecks authority, competition, protection rules, old and proposed names, batch cap and override restrictions, then updates name + entry timestamp and logs old/actual new name in the existing private audit transaction. On success refreshes the list automatically; if refresh fails the UI reports that saving succeeded and requires a fresh scan. For any uncertain outcome scan before retrying. No score, medal, certificate, photo, athletics or boxing edits. Keep the maintenance window free of concurrent school edits/uploads/award publishing; existing 096 photo and other protections still apply. No bulk correction of the blocked rows.
- Start by testing 1–2 verified rows on staging, check roster/registration display and audit. Test both normal and unauthorized sessions, stale preview, protected rows, and wrong prefix. Do not run fake edits in the real competition database. A real batch can be split into 50/50/24 if 124 verified eligible rows remain; counts change after each successful batch.

## Local verification
9/9 new tests (real pure model behavior and static contracts/TSX transpilation), strict TypeScript check for the pure model, and 61/61 regression checks (8+9+9+10+8+9+8). No live PostgreSQL execution, Full Next.js build, browser or production tests performed here. SQL read-only cases supplied but not executed here. GitHub repo contents after the last upload were not directly fetched.

Rollback UI: restore previous committed source; the old v1 RPCs remain available. This does not undo already confirmed data corrections; use audit and a reviewed correction process instead of mass reversal.
