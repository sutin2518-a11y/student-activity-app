# v33.58 — CKW parade registration (ภูลังกาเกมส์ 2569)

Base: v33.57.16.4.1. New feature uses v33.58 to avoid colliding with previously proposed Excel edit v33.57.17. The dashboard source is byte-identical to v33.57.16.1 before adding one navigation button; later matrix patches do not modify this dashboard. No athletics Excel changes.

## Installation
1. Stop dev server. Back up local changes; copy src, supabase, tests, diagnostics into project root. If GroupSportsDashboard.tsx or auth/complete/page.tsx have other local edits, merge the small parade-specific changes rather than overwriting them.
2. Run `node tests/check-v33.58.cjs` (8/8 expected; static only), then `npm run build`.
3. Back up database. Prefer staging first. In Supabase SQL Editor run the entire `supabase/migrations/202612020089_ckw_parade_registration.sql`, then `diagnostics/verify-v33.58.sql`. Expected 5 true flags, 9 buckets, 174 total, 52 RD, 3 RLS tables. 9 buckets reflect the male/female split in position 7. No edits to existing students, sports entries, results, or certificates.
4. `npm run dev`, open `/group-sports/parade`. Existing Google Workspace OAuth redirect `/auth/complete` is reused, no new OAuth redirect URL required. If using a school sports username account, switch to CKW Google account. Students whose email local part is their student ID can only look up/register themselves. Teacher/admin roles come from existing profiles and sports admin role. If accounts do not follow those conventions, do not relax access; inspect actual provisioning first.
5. Test with real authorized accounts on staging: student self lookup, denied other code; teacher lookup; admin list/cancel; invalid code, RD unchecked, gender mismatch; last slot with two concurrent registrations. Verify counts, including zero remaining; no test student in production. Confirm only aggregate counts and own lookup are visible to students; admins only can list/cancel. Verify normal Google login unaffected.
6. Commit after validation; deploy matching migration and code. No dependencies or service keys added.

## Design choices / limitations
- This is for CKW students in `public.student_database`, not all schools. Student code comes from `student_id_card`; name, grade, classroom, no and gender come from the existing master. If is_active exists, false is excluded. Gender is read from master, not manually editable. Unknown gender cannot register for male/female quota until corrected by authorized staff.
- One active position per student; an admin can cancel with reason and the student can register again. Each active registration counts immediately. No unrestricted browser access to student or parade data. Counts refresh on page entry, successful registration/cancellation, and manual refresh; not live push.
- RD status is a declaration, not verified from a master RD roster. Organizers must check it; false declaration can be cancelled by admin. No public student name list. Teachers can register students; only admin can view complete roster or cancel.
- No registration deadline specified; remains open until quota full. If closure desired, add admin-controlled state separately. No automatic mutation of earlier sports data or reset.
- Full project build, actual SQL execution/concurrency, and browser OAuth not run in the packaging environment. The tests are static and not substitutes for staging verification.
