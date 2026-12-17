SA-40B.2 Teacher Master Integration (phase 1)
Base: SA39-LATEST + SA-40A + SA-40B + SA-40B.1.
Install src and tests over current project after earlier patches. No SQL migration or npm install.
Adds central teacher edit links from club and uniform assignments; classroom adviser link; selected teacher read-only workload report for rooms, clubs, uniform.
Use existing admin-only teacher API and existing master edit/import flow. Reload original assignment page after editing master data (save pending assignment drafts first). Changing directory email may affect access for linked activities; verify the owner before saving. Classroom adviser email is separate and not updated automatically. Name matches are candidates, not proof of identity or access. Volunteer/guidance and new phone/position/employment status fields are not implemented in this patch; require schema and access review.
Run node tests/sa40b2-teacher-integration-test.cjs then npm run build and npm run dev.
Test /admin/teachers, /admin/clubs, /admin/uniform. Test admin and denied non-admin accounts. No production database test or full build was performed in patch environment.
