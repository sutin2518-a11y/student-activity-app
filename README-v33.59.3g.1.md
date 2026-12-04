# v33.59.3g.1 — Clean award entry UI

Base: exact ScopedSportAwards.tsx from Patch v33.59.3g. Only this component changes. Shared by /group-sports/results/event?event=... for the 10 supported sports. No SQL, RPC, permissions, award rules, dependencies, certificate templates, or database changes. Does not replace the general certificate printing dashboard, corrections screen, or individual sport dashboards.

## Install
1. Back up or commit local edits first. Overlay `src` and `tests` into project root, not a nested folder. Review the one component diff in GitHub Desktop. If the current component was edited separately, merge rather than blindly overwrite.
2. Run `node tests/check-v33.59.3g.1.cjs` (12/12 expected), then `npm run build`. Stop existing dev server before building. Run `npm run dev` after build passes.
3. From `/group-sports/officials/my`, choose a sport and event, then click `บันทึกอันดับ 1–3 / เกียรติบัตร`. Verify football and boxing (2 fighters, 3 fighters, optional joint bronze), three-team exception, auto mode, no-permission, and already-published view. Use only authorized real results on production; no dummy awards. Commit and deploy after checking.
4. No new migration; do not rerun SQL 102 or older SQL just for this UI update. Prerequisite: previous v33.59.3g installed and its SQL 102 verified.

## Changes
- Compact header, event name once, keep event code, back links, reload and mode buttons.
- Remove always-visible preparatory text, progress bar, routine explanations, and constant blue/yellow guidance on a permitted direct form. Keep actual error/blocker, loading and successful publication feedback.
- Fixed award count: rank inputs immediately shown (including boxing); multiple counts: explicit bronze selector still required, no assumed choice. Remove only redundant fixed-count selector.
- Keep the short mandatory acknowledgement, including special three-team and boxing conditions. Original final confirmation dialog remains unchanged, including warnings about boxing lock and lack of normal correction. Keep compact admin registration link.
- Automatic mode shows actual calculated placements when ready, not placeholder cards while blocked. Published results remain read-only; receipt and correction link unchanged in function.
- No changes to pre-render logic (state, callbacks, RPC, duplicate check, confirmation, permissions, receipt). No publication by installation.

## Test and rollback
12/12 local checks passed: TSX transpile, exact SHA-256 match of pre-render source, mocked JSX render cases across ten sport codes, fixed/variable bronze, duplicate options, confirmation, busy/blocked/no permission, automatic and published read-only. Mocked state is not a real React/browser test; full Next.js build and live Supabase tests have not been run in this environment. Restore the previous v33.59.3g component to roll back UI only. No database rollback required.
