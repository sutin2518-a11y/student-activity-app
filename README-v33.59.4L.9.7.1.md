# v33.59.4L.9.7.1 — Two Team UI Fix
Requires SQL 71 from v9.7 already applied. No new SQL.
Replace src/components/group-sports/ScopedSportAwards.tsx in the existing project.
Stop dev server, npm run build, npm run dev; refresh the award page with Ctrl+F5.
Open direct award mode. Check the version marker v9.7.1. When server returns counts=[0] for flexible team awards, only ranks 1–2 are shown and bronze quantity is selected automatically. Select the actual bronze status explicitly: none, one pending, or two pending. Select distinct schools and confirm actual results. No change to server eligibility or publication safeguards. For 3+ eligible schools and other sports, the previous rules remain in place.
If the page still demands 3 schools, verify that SQL 71 was applied to the same Supabase project (do not re-run unrelated migrations). If a publication error occurs, stop and inspect it; do not invent results.
Validation: TypeScript transpile syntax passed; no full build or live database test in this environment.
