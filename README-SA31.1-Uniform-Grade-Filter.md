# SA-31.1 — Remove Unassigned Grade Filters

## Purpose
Remove the hard-coded grade selector (`ทั้งหมด (ม.1-ม.3)`, `ม.1`, `ม.2`, `ม.3`) from the teacher uniform-activity page.

The activity buttons are now rendered directly from `assignedActivities`, which are returned by the authenticated `/api/teacher/activity-preview` endpoint and filtered using the signed-in teacher's SA-30 registry assignments. The page no longer offers grade choices that are not assigned to the current teacher.

For a teacher assigned only to Scout M.3, the page displays only the assigned activity button `ลูกเสือ (ม.3) · ทุกหน่วย`; no separate grade selector is shown. If a teacher has several assigned activities/grades, those authorized activity buttons are listed directly.

The header badge now reads `เฉพาะระดับชั้นที่ได้รับมอบหมาย`.

## Files
- `src/app/teacher/uniform/page.tsx` — replace this file only.
- `tests/sa31-uniform-grade-filter-test.cjs` — static regression test.

## Install
1. Extract this ZIP at the project root, preserving the `src` and `tests` folders.
2. Replace `src/app/teacher/uniform/page.tsx` when prompted.
3. Do not run SQL. Do not reinstall dependencies.
4. Run:
   `node tests/sa31-uniform-grade-filter-test.cjs`
5. Then run:
   `npm run build`
6. If build passes, run:
   `npm run dev`
   and open `/teacher/uniform`.

## Safety
- No database changes.
- No changes to the SA-30 registry or API route.
- Attendance saving remains disabled as in SA-31 preview.
- Existing group/division/unit filters remain unchanged.
- This patch removes a misleading UI filter; authorization continues to come from the server response.
