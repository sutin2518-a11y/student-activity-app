# v33.55 — School Award KPI / Donut Dashboard

## Scope

Changes only the **โรงเรียน** tab's school cards. Add a donut on the top-right of each school card, medal counts for 1st/2nd/3rd, and a click-to-open detailed results dialog (sport, event/age/sex, rank). The existing schools table, registration statistics, director editor, live results banner, standings and school management workflows remain unchanged.

### Files

- `src/components/group-sports/GroupSportsDashboard.tsx` — reuse the existing medals / events fetched by this page; group by school ID and render the KPI widget.
- `src/components/group-sports/SchoolAwardInsights.tsx` — accessible donut, medal badges and detailed modal (filter by 1st/2nd/3rd, Escape to close).
- `src/lib/group-sports/school-award-performance.ts` — pure award calculation: count distinct sport categories for donut; count medals separately.
- `tests/school-award-performance.test.cjs` — 9 pure calculation tests.

## KPI interpretation (important)

- **Denominator** = distinct registered sport families (`sport_count`) from existing `sports_school_public_stats_v1` RPC (approved applications).
- **Numerator** = distinct sport families with one or more **official published awards** in `sports_medals` for that school. More than one medal from the same sport counts only once for the donut.
- **Donut %** = numerator / denominator × 100, rounded to a whole number.
- **🥇🥈🥉** counts = individual award rows in `sports_medals`, not the number of sport families.
- Only awards already written to the official medal table are shown; preliminary match scores are not treated as medals. This is a **latest published results** view, not a forecast or a final assessment of sports still in progress.
- While participation counts are loading, or denominator is zero / inconsistent with award data, show `—` rather than a misleading percentage.
- The `0` medal counters mean "not yet recorded as an official medal"; they do not mean the school lost.

## Installation

1. Start from your running project **v33.54** and back up `src/components/group-sports/GroupSportsDashboard.tsx`.
2. Extract this ZIP **into the project root**, preserving paths; overwrite only `GroupSportsDashboard.tsx`.
3. Stop `npm run dev` with Ctrl+C. Run `npm run build`, then `npm run dev`.
4. Go to `/group-sports`, choose **โรงเรียน**. Check cards for a school with medals, click the donut, click each medal badge, and check sport, division, rank. Also check a school with no published awards, a small screen and iPad.
5. Only after Build and UI checks pass, commit/push through GitHub Desktop.

**No SQL migration, no additional dependencies, no database writes.** Existing awards and approved registration statistics are reused. No change to official results / registration, and no changes to the blue latest-results strip.

## Tests

Run `node --test tests/school-award-performance.test.cjs` after `npm install` (TypeScript is already a dev dependency).

## Validation status

Static TS / TSX syntax checks passed. Nine pure calculation tests passed. Full Next.js Production Build and live Supabase integration could **not** be executed in this offline preparation environment; run `npm run build` on your machine.
