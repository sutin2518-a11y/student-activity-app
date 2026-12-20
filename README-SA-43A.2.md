# SA-43A.2 — Social Activity GAS Workflow Upgrade

This patch extends the already installed SA-43A.1 (including SA-43A.1.2 date-prerender fix). It **does not** delete or replace any student master, history, legacy volunteer record, club/uniform attendance, student profile, or evaluation result.

## What changes

- Student: up to 4 photos (school's existing GAS uploader); their verified login is the only identity allowed; requests always need teacher approval.
- Teacher: auto-uses the 2-adviser/current-year classroom access already in SA, records group activity with an editable attendance roster, reviews an individual's request and can reduce approved hours. Shows normal/special/combined hours per student and exports CSV.
- Admin: launches special activities for room, all lower secondary, all upper secondary, or the whole school; may add activities to an activity catalog; has recent group-event attendance corrections and a central report.
- Records use `event_key` (one group activity) and **one attendance row per target student** with `participated` boolean; absent students have zero credited minutes. Large groups are inserted atomically by **one** DB request. Corrections use a service-only transactional SQL function with revision checks and change audit.
- Central report separates normal / special / absent, CSV and A4 print. Legacy records remain viewable separately with year unknown; no automatic pass/fail determination.
- Existing teacher verification and admin access rules are preserved. **No anonymous login from GAS** and no trusting only a drawn signature for approval. Teacher approval is tied to the signed-in, verified Google Workspace account.

## Install (from project root)

Make a backup / Git commit before any database migration. **Do not install SA-43A.1 again** if it is already present.

1. Extract to `D:\ระบบ\student-activity-app` (the same level as `package.json`).
2. Run:
   ```cmd
   node install-SA-43A.2.cjs --check
   node install-SA-43A.2.cjs --apply
   node test-SA-43A.2.cjs
   npm run build
   ```
3. Run `patch-files/sql/SA43/00-SA43A2-Preflight-READONLY.sql` in your **same Supabase project** used by `.env.local`.
   - If `sa43_base_table_ready` or `sa43_audit_table_ready` is **false**, first run `01-SA43-Apply-ONLY-IF-MISSING.sql` (from SA-43A.1). This must return `READY_SA43_SOCIAL_DB`.
   - Then run `04-SA43A2-Additive-Upgrade.sql` once (safe to rerun if no unexpected schema changes). It must return `READY_SA43A2_SOCIAL_DB`.
   - Rerun `00-SA43A2-Preflight-READONLY.sql` and confirm all relevant checks are true.
4. Test with real authorized accounts on localhost (`npm run dev`):
   - `/volunteer` or `/student/volunteer`: student posts a short activity and up to 4 photos; stays PENDING.
   - `/teacher/volunteer`: the adviser sees the assigned roster, records attendance for a room, edits attendance, approves a student's activity with adjusted time.
   - `/admin/volunteer-special`: admin selects an actual schoolwide scope and records one special event; check a student who is absent gets **zero** hours. Try a room first before whole school.
   - `/admin/volunteer-reports`: verify normal + special + total + absences, print A4/export CSV.
   - Confirm no `/admin/volunteer` red error persists. If it does, use the message and code from the API and server terminal; do not rerun arbitrary SQL.
5. Deploy via your existing Git/Vercel flow only after the local test and SQL succeed.

## Limits and safeguards

- Maximum 4 images, 5MB each via school's existing GAS endpoint (must be accessible and configured). This endpoint is an integration to check on real devices; not verified in this environment.
- A group can contain up to 4,500 unique active, assigned students (enough for the current school scale). The screen initially renders 100 matches; search & select-all still work across the complete roster.
- Group-attendance corrections can change **present/absent** in the existing group; cannot silently add new students or change the group hours/activity name. Admin can edit schoolwide events and cancel an entire event without deleting its audit/history. All changes are audited.
- These pages do not delete old records, decide `ผ/มผ`, or issue certificates.
- A backup and rollback script are included for **code only**. SQL is additive, not auto-rolled-back to avoid data loss.
- Test runner validates source structure, TypeScript/JSX syntax if `typescript` is available, installer manifests and business logic invariants. It does not run a real Next.js build, send emails, upload real photos or connect to production Supabase.

## How to roll back the code (if not subsequently edited)

```cmd
node install-SA-43A.2.cjs --rollback
```

Rollback does not undo database schema. The added columns/tables are inert when running older application code.
