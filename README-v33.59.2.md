# v33.59.2 — Shared public cache (after v33.59.1)

## Installation
1. Commit the current project first. Apply v33.59.1 before applying this patch. Copy `src`, `tests`, `diagnostics` over project root. No SQL migration, no new dependency. Existing auth, writes, student data, parade, registration, certificates and athletics officials are not changed by this patch.
2. Run `node tests/check-v33.59.2.cjs` (10/10 expected), `node tests/check-v33.59.1.cjs` (8/8 expected), then `npm run build` and `npm run dev`.
3. Shared cache is enabled in the client build only when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are configured. Verify existing .env.local and Vercel environment variable NAMES (do not share keys). Server uses an anon JWT or publishable key only, never service-role. If variables are absent, browser uses existing direct path. `NEXT_PUBLIC_SPORTS_SHARED_CACHE=off` disables new client path at next build; redeploy after changing this variable. A previous Git commit is the rollback option.

## Design
- Public visitors with no session: public-snapshot, public-live-board, public-standings/[event UUID] APIs. Only public selected columns under anon permissions, no cookies or user JWT forwarded. Snapshot excludes draft events and related result rows; uses the existing public specialist RPCs. Existing published school director name is retained as shown by school card. Individual athlete result rows and published announcements still use existing direct reads; no individual student names, entries, student codes, profiles, certificates, or authorization data cached. Live board forces `operator=false`, `can_manage=false`, drops write tokens. Standings use existing central-standings functions, validate the event belongs to active published competition, use completed group fixtures only.
- Authenticated users: original direct database reads/writes and permissions; signed-in dashboard retains realtime subscriptions. No cross-account private cache. Public dashboard polls 90s, live board and standings 60s; hidden tabs skip refresh. Public anonymous dashboard no longer subscribes to the nine result change streams. Real-time operations for officials are unchanged. Visible data can be delayed by polling + local/CDN TTL; urgent operations should use official pages. Manual refresh of public pages still uses cache.
- 15s warm instance memory cache with one in-flight fill; 30s Vercel CDN cache; 5s local retry backoff on failure. Not globally single-flight. Each CDN region/instance/cache miss can load independently. Successful GET responses only are CDN cacheable; 400/404/503 no-store. No direct fan-out on 503; existing UI shows error/last known data and retries on polling. 404 permits original path for rolling deployment or unavailable division.
- No database settings changed. No promise of specific percentage reduction. Vercel traffic/compute may increase; monitor Vercel usage too.

## Local checks before deploying
- In an incognito window visit /group-sports. Check /api/group-sports/public-snapshot and /api/group-sports/public-live-board return 200 with version=1, generatedAt, correct data. With two requests in <15s check generatedAt unchanged. In network panel see new API calls. Localhost has no Vercel CDN.
- Check homepage, ticker, published matches, medals, central standings across sports. Compare to current published data. Check private roles and draft results do not leak via anonymous endpoints. No personal student rows in endpoint. Live board operator/can_manage false. Verify no errors for legitimate published event IDs.
- Log in as school, administrator and actual referee. Check registration, menu access, award and field pages; avoid changing real data for tests. Authenticated main reads remain direct. Test logout/login and switching tabs; ensure no stale privileged controls.
- If public API 503: check environment, Vercel logs and table/RPC schema. Do not enable service role to fix public cache. Turn feature off and redeploy/rollback if needed.

## After deployment
- Test anonymously, no session, same region. Use command twice within 30 seconds (Windows terminal): `curl.exe -s -D - -o NUL https://student-activity-app-1.vercel.app/api/group-sports/public-snapshot`.
- Check 200 and `x-vercel-cache` MISS then HIT (or HIT initially); repeated generatedAt and reduced Supabase calls. DevTools with Disable cache enabled or browser hard refresh may force revalidation; use curl normal requests. CDN headers may be consumed by Vercel. Check live-board similarly. Actual CDN HIT not proven by local tests.
- Use `diagnostics/measure-v33.59.2.sql` before/after export, compare changes in calls (not raw totals) over comparable durations and similar visitors. Organization Usage Egress, Log Ingestion are cumulative and can lag up to 1h; compare change per hour/day and per project. Do not reset statistics.

## Verification performed
10/10 mock/runtime/source tests; 8/8 v33.59.1; 12/12 v33.57.12; 9/9 v33.57.13; 9/9 v33.57.15; 4/4 v33.57.16.1; 8/8 v33.58.3. No full Next.js build, real Supabase, Vercel CDN, or browser test available in this environment; confirm on user's machine before production.
