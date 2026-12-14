# SA Phase 2.2C.1 — Complete Teacher & Advisor Source Repair

Combines the exact source files from 2.2A, 2.2B and 2.2C, using the newest version of each path. No SQL, database changes or sports files. Requires SA-10/11/12 to have been installed successfully for the corresponding functionality.

1. Stop dev server. Back up or commit local changes before overwriting. Extract this ZIP and MERGE src into the project root; do not delete the existing src folder. Overwrite only the six included paths.
2. Run Test-Path .\src\app\admin\teachers\TeacherMaster.tsx (expected True).
3. Run npm run build and then npm run dev. Open /admin/teachers and hard refresh. Test both tabs.

All six paths and their local relative imports verified against the ZIP. No source logic changed; full Next.js build and live database not tested here. Do not re-run SQL merely to fix a missing module. If SA-10/11/12 were not installed, follow original instructions separately. This package contains the official order data already present in 2.2A; keep within the authorized project.
