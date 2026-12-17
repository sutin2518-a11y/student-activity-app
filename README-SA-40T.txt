SA-40T — Student Test Mode (development-only, read-only catalog)
Prerequisite: installed SA-40E.3AB and its SQL; admin Google Workspace session and existing STUDENT_ADMIN_EMAILS configuration.
Stop npm run dev. Copy src and tests into project root. Add STUDENT_TEST_MODE=true to .env.local (server only; do not use NEXT_PUBLIC_). Restart npm run dev.
Run node tests/sa40t-student-test.cjs, node tests/sa39g-club-admission-test.cjs, npm run build, then npm run dev.
Open http://localhost:3000/admin/student-test or the link in /student/club admin mode.
Choose synthetic profile, choose an available club from live read-only catalog, fill reason, simulate submit and approve/reject. Exit or refresh clears simulation. No real student identity, no Google account creation, no database writes, no storage of simulated requests. Grade and room are illustrative only, not actual school classification. Grade/room automatic eligibility checks and transactional capacity checks belong to SA-40E.4. Approval simulation does not prove real approval workflow. Real Google Login and end-to-end write tests need a separate test account and isolated database.
Server gate: existing verified Google school admin role + email allowlist; NODE_ENV development; STUDENT_TEST_MODE=true; VERCEL != 1. Never expose a developer server publicly. Turn flag off after testing. No SQL or npm install required.
