# v33.59.4k — Home CTA to Parade Assembly Navigation

## Purpose
Replace the homepage banner action "ดูโปรแกรมวันนี้" with an eye-catching action labeled "ตำแหน่งนำทางสู่จุดตั้งขบวน". Clicking it opens the existing **ข้อมูลทั่วไป → แผนที่และการนำทาง** section.

## Reuse / safety
- Reuses the existing `school_info` tab and `navigation` section.
- Reuses the existing `SchoolInformationHub` and published `sports_school_information` records.
- Does not create a new page, database table, migration, route, or Google Maps link.
- Existing admin controls and the current `ParadeRouteShortcut` remain unchanged.
- No changes to competition entries, schedules, results, medals, certificates, or parade registration.

## Files changed
- `src/components/group-sports/GroupSportsDashboard.tsx`
  - Adds `navigation` handling to `goToSportsSection`.
  - Replaces the homepage banner's full-image "ดูโปรแกรมวันนี้" click target with an overlay CTA that opens the existing navigation section.
  - Corrects the image's intrinsic height attribute to 302px (matching the asset's actual 2172 × 302 dimensions).
- `src/app/group-sports/sports-games-theme.css`
  - Adds a gold high-visibility pulsing CTA style, responsive sizing, focus styling, and reduced-motion support.
- `tests/home-parade-navigation-cta-v33-59-4k.test.mjs`
  - Static checks for navigation wiring, reuse of the existing hub, responsive CTA, and accessibility.

## Test
Run:

```bash
node --test tests/home-parade-navigation-cta-v33-59-4k.test.mjs
```

Then run the project's normal `npm run build` before committing and deploying.

## Install
Extract the patch archive at the project root and allow the two source files to be overwritten. The test and README are additive. No SQL is required.
