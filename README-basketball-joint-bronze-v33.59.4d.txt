PATCH v33.59.4d — Basketball Joint Third Place for All Four Categories

Included files
1) patch-basketball-joint-bronze-all-four-v33.59.4d.sql
   - Replaces four inspected production RPC functions in one transaction.
   - Includes preflight checks against the exported function body hashes.
   - Includes postflight hash checks; any mismatch raises an exception and rolls back.
   - Does not modify match scores, registrations, published result rows, medals, or certificates.

2) CertificatesDashboard_joint_bronze.tsx
   - Dashboard component based on the non-updated attachment, with the basketball single-bronze condition removed.

3) CertificatesDashboard_updated_joint_bronze.tsx
   - Newer dashboard component with the same rule fix and the existing newer UI improvements retained.

Apply steps
A. Supabase
   1. Open Supabase Dashboard > SQL Editor.
   2. Create a new query and paste the complete SQL patch file.
   3. Run once. The SQL has BEGIN/COMMIT and will stop safely if the inspected function versions no longer match.

B. Next.js source
   1. Check which dashboard component your route imports.
   2. Replace only that active component with the matching *_joint_bronze.tsx file.
   3. Keep the original import filename/path used by your route when copying it into the project.
   4. Build and deploy normally.

Expected behavior
- All four basketball categories: rank 1 = one team, rank 2 = one team, rank 3 = two distinct teams.
- Unlimited-age men's basketball continues to use the two semifinal losers as joint third.
- The three round-robin categories use the two highest-scoring non-finalists for joint third. If the second-bronze cutoff is tied with an additional team, automatic suggestion becomes ambiguous and the official must select the two bronze teams manually.
- Publication is blocked if fewer than four distinct eligible schools are available; the system will not award a duplicate school twice or silently fall back to one bronze.
- Athletics remains unchanged with one bronze placement.

The patch has been prepared from the CSV function exports supplied in this conversation. It has not been run against the production Supabase database.
