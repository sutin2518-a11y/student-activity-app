# v33.59.3i — Medal sport filter

Base: GroupSportsDashboard.tsx from v33.59.2 Shared Public Cache (latest available patch containing this file); no later provided patch contains that path. Not a live checkout. Compare the diff with your current local file before overwriting; retain any newer local changes.

1. Commit/back up existing work. Copy `src` and `tests` into project root (not an additional nested directory). Only one existing source file is replaced. No new dependencies, SQL migrations or environment changes.
2. `node tests/check-v33.59.3i.cjs` (9/9 expected). Stop dev server, `npm run build`, then `npm run dev`.
3. Open http://localhost:3000/group-sports and select เหรียญรางวัล. Default ทุกประเภทกีฬา should match previous totals. Select boxing, table tennis, athletics, football and futsal; both rankings and details should match official published medals for that sport. Check empty sport, switching back to all, and mobile dropdown. Inspect network: selecting a sport should not initiate new requests (existing automatic refresh may still run). No need to create results for testing.
4. Commit `v33.59.3i - Medal sport filter` and push only after local checks. Revert that commit if necessary.

Design: Use existing `REGISTRATION_SPORTS` and `eventRegistrationSport` to map already-loaded medal.event_id to its event (canonical GS3 code first). All sports retains all original medals, including unknown event IDs; specific sport excludes unmatched events. Only schools with medals are ranked, preserving existing gold/silver/bronze sort and tie behavior. Details use same filter. Public snapshot and 90-second refresh remain unchanged; no database writes. Home medal panel is unchanged. Existing award/registration/permissions, opening and certificates are unchanged.

Verification here: 9/9 tests passed using actual calculation blocks, real registration-hub.ts from supplied project archive, synthetic fixtures and TypeScript transpilation. No full Next.js build, browser test or live Supabase/production access in this environment. Actual live results not verified.
