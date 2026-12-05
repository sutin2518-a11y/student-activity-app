# v33.59.3l — Boxing semifinal schedule
Source: official image 5 Dec 2569, 13:00 session start, 12 male semifinals, and BOXING_REPORT_2026-12-03.xlsx for existing entry matching.
1. Back up DB. Run tests/check-boxing-semifinals-readonly.sql; require exactly 12 rows READY or ALREADY_SET. Other diagnoses: stop, send output. This script does not create missing brackets or change names.
2. Run complete migration 109, then repeat read-only; expect 12 ALREADY_SET. Only fills missing scheduled_date for matched published bouts; existing times, corners, bracket links and results untouched. If completed without date, stop.
3. Copy apply-boxing-session-label.cjs into repository root; run node apply-boxing-session-label.cjs. It edits two exact labels only or stops without writing on mismatch. No new dependencies. Review git diff and npm run build. No need to copy any full TSX file.
4. Test /group-sports/boxing > combined schedule > 5 Dec. Actual per-bout times remain unset if unknown. Session begins 13:00; do not fabricate individual times.
No real Supabase execution performed. SQL uses schema from migrations 046, 101. Contains names in SQL inputs; keep private. SQL 109 is a one-time data migration; not a new public RPC. No other sports changed.
