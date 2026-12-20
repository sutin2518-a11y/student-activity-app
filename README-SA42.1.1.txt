SA-42.1.1 — Build Error TS2352 Hotfix
======================================
This corrects ONLY the TypeScript cast in
src/app/api/teacher/uniform-attendance/route.ts (old line 27).

Original:
    rows.push(...data as Row[]);
Fixed:
    rows.push(...(data as unknown as Row[]));

Copy fix-SA42.1-TS2352.cjs into the student-activity-app project root.
Run in VS Code terminal in that directory:

    node fix-SA42.1-TS2352.cjs --check
    node fix-SA42.1-TS2352.cjs --apply
    npm run build

If necessary, undo only this hotfix:

    node fix-SA42.1-TS2352.cjs --undo

The script backs up the complete original route.ts to
.sa42-backups/SA42.1-TS2352/route.ts before changing one line.
It refuses to overwrite nonmatching code. It does not change data or SQL.

IMPORTANT:
This fixes the reported TS2352 error, but a full Next.js build has not
been run here because the project's npm dependencies are not installed
in the local sandbox environment. If another compiler error appears,
share the new build output.
