# v33.57.16.4 — Athletics Official Matrix Excel

Base: v33.57.16.3; SQL 088 already installed. No SQL migration or dependency changes.

## Install
Copy `src` and `tests` from this ZIP over the existing project (do not nest folders). Stop dev server (Ctrl+C, Y if prompted). Run:

```
node tests/check-v33.57.16.4.cjs
npm run build
npm run dev
```
Expected 16/16 checks including real ExcelJS/SheetJS round-trip. The test uses the existing SQL 047 seed as a read-only fixture. `--static` runs the 13 parser/static checks only. Full test requires existing exceljs and xlsx packages.
Open http://localhost:3000/group-sports/athletics/bulk and download a new workbook for the correct school. No SQL changes. Never run SQL 047 again.

## Workbook
- 01 ผู้ควบคุม: ALL default coach set or event-specific override, unchanged.
- 02–07: age/sex rosters, fixed columns, all individual/relay events in the same group. 40 input rows per group (rows 6–45), enough for all permitted slots: maximum 22 distinct athletes in each 13 group and 28 in each other group if every athlete appears only once.
- 08 คำแนะนำและระเบียบ: locked reference; includes official regulation notes.
- 1 = starter, 2 = reserve, blank = not entered. One row per athlete. Individual one starter plus optional reserve subject to actual quota; relay four starters plus zero to two reserves. No arbitrary maximum number of events per athlete; one age group only.
- Freeze columns A–C and rows 1–5. Protected metadata and count/status formula rows 46–48; editable pale-yellow fields. Prefix dropdown by gender; event status dropdown; conditional color. A4 landscape fit one page per roster; check print preview before printing. Protection prevents accidental edits, not malicious changes.
- Actual live event catalog must match the official 54 distinct events (7/7/10/10/10/10), including 12 relays with quota 6. Missing/duplicate/unexpected events stop download rather than silently omit them. No hardcoded database IDs.

## Safety
The parser recomputes counts; cached formulas are never used as validation. Uploaded file must match school, sheet names and event codes. Legacy 3/4-sheet layouts remain readable. Age-group check also applies to parsed legacy files in upload UI. The new check detects cross-age registration only within the uploaded file, not across prior submissions; school must verify existing applications and actual birth years. Name-only matches can require manual review. Regulation §3.7 prohibits adding athletes after final list submission; the UI requires confirmation, but this patch does not add a new server-side final-list state. Existing registration locks remain. SQL 088 preview/commit and append-only behavior are unchanged, so existing different rosters remain conflicts, not overwritten. No changes to callroom, result, or certificate logic.

## Checks in patch environment
- Strict TypeScript for parser: passed.
- New static/parser test 13/13; v33.57.16.3 static/parser 12/12 passed.
- Catalog verified against 54 distinct codes in SQL 047 seed, not a live Supabase read.
- Full Build, ExcelJS serialization, Excel desktop GUI, A4 print layout, and actual Supabase operations not executed here (project dependencies unavailable). Run full test on your own machine before publishing. Test upload preview without committing fictitious registrations.
