# SA55.10.12 — Fix 0/5 ROTC semester evaluation display after SA55.10.11 merge

**Symptom:** SA55.10.11 on Vercel shows 0/5, 0 minutes for students previously shown as 5/5.

**Root cause (verified in provided patch):** The `src/app/rotc/page.tsx` UI from SA55.10.6 reads `term_counted`, `term_minutes`, `term_passed`, and `term_result`, whereas the merged `GET /api/rotc?view=evaluations` in SA55.10.11 returns only the underlying `term1_counted`/`term2_counted` data without projecting fields for the requested `semester`. The UI displays `0/5` when the projected fields are undefined. This does not indicate deletion of Supabase volunteer records.

## Changes
- Restore reading and validating `semester=1|2` on the server.
- Project the RPC fields into term-specific display fields, preserving original counts in the payload.
- Display an explicit error if the RPC fails to return a record for any requested student, instead of silently showing 0/5.
- Preserve all SA55.10.11 announcement/admin logic unchanged.
- No SQL migration. Read-only optional SQL to verify live progress data.

## Install (after deployed SA55.10.11, preferably on new feature branch)
1. Back up the project and confirm the working tree is clean: `git status -sb`.
2. `git switch -c fix-SA55.10.12-evaluation` (if not yet created).
3. Extract ZIP into project root, replacing **only** `src/app/api/rotc/route.ts` and adding test/diagnostic files.
4. `node tests\sa55.10.12-evaluation-display.cjs`
5. `node tests\sa55.10.11-rotc-admin.cjs`
6. `npm run build`
7. When all pass, `git add src/app/api/rotc/route.ts tests/sa55.10.12-evaluation-display.cjs sql/SA55/22-sa551012-diagnose-progress-readonly.sql README-SA55.10.12.md` then `git commit -m "SA55.10.12 restore semester-specific ROTC evaluation counts"`.
8. Merge to `main` using `git switch main` and `git merge --ff-only fix-SA55.10.12-evaluation`, and push through an authorized GitHub account.
9. Confirm Vercel deployment Ready, then re-open `/rotc` → ประเมินผล and check both semesters.

## Important
- **No database writes** / no Excel import / do not rerun old migrations.
- If the optional SQL still returns 235 term-1 passes, data remains intact.
- This ZIP was built from the *exact SA55.10.11 Post-Pull Integrated 7Files* patch supplied earlier; if you have newer uncommitted edits to route.ts, stop and compare changes before replacing.
- Production Build and real Supabase access must be tested on your school environment. This packaged file passes syntax and local regression tests only.
