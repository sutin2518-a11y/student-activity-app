PHULANGKA GAMES 2026 - Match Action Style v1

1. Copy install-match-action-style.cjs into student-activity-app (next to package.json).
2. Stop local server (Ctrl+C). Run: node install-match-action-style.cjs
3. If CHECK READY, run: node install-match-action-style.cjs --apply
4. npm run build
5. npm run start
6. Test opening and closing match forms without saving fictional results in production.
7. Review GitHub Desktop Changes. Only the 11 source files (or subset already updated) need committing; the installer is optional. Backups are outside the project, in OS temp.

Installer changes only button className values, using TypeScript's JSX parser. It requires the expected labels/handlers and refuses to write if any is missing. Blue #0755ce, white text, darker hover, focus outline and disabled appearance. Includes match edit, match form save, knockout entry buttons, athletics result, RoV MatchCard submit, and the football scoring controls in the referee center. It leaves unrelated buttons (registration, reset, delete, brackets correction, etc.) untouched. No SQL or dependency changes. Does not change handlers, disabled predicates or the inline editor layout.

Tests: dry run and apply on available project snapshot with inline edit, second apply unchanged, 24 className values in 11 files verified, all other source unchanged; no full project build or browser test in this environment.
