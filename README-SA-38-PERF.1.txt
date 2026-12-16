SA-38-PERF.1 — Admin read performance
Base: SA-38B.2A + SA-38B.3A; retain all ACL changes.
Install src and tests over project; no SQL, no environment changes.
Run: node tests/sa38-perf1-registry-test.cjs
Run: node tests/sa38-perf1-membership-test.cjs
Then npm run build; npm run dev; verify admin dashboard, student master, teacher master.
Dashboard independent requests run in parallel, stale year response ignored. Registry scans up to 1000 rows per request (no truncation when server cap is lower); no shared caches; API auth unchanged.
Regression tests are mocked, no live DB or production benchmark. If still slow, inspect DevTools Network request timing and Supabase usage/health. No sports changes. Existing volunteer direct read unchanged pending SA-38B.4.
